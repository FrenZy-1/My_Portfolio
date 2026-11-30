/**
 * POST /api/contact — portfolio contact form backend (Vercel Function).
 *
 * Pipeline: validate -> honeypot check -> rate limit -> de-duplicate ->
 * deliver through the Resend REST API (no SDK dependency).
 *
 * Required environment variables (configure in the Vercel dashboard — never
 * in code, never committed):
 *   RESEND_API_KEY  API key from https://resend.com (server-side only).
 *   CONTACT_EMAIL   The inbox that should receive form submissions.
 *   CONTACT_FROM    Optional "From" identity. Defaults to
 *                   "Portfolio Contact <onboarding@resend.dev>", the testing
 *                   identity Resend provides before a custom domain is
 *                   verified. With a verified domain, set it to e.g.
 *                   "Portfolio Contact <hello@yourdomain.dev>".
 *
 * Responses:
 *   200 { ok: true }                       -> delivered
 *   200 { ok: true }                       -> honeypot tripped (silently dropped)
 *   400 { errors: { field: message } }     -> validation failure
 *   429 { error: "rate_limited" }          -> too many submissions from this IP
 *   429 { error: "duplicate" }             -> same message sent very recently
 *   503 { error: "not_configured" }        -> email provider not set up yet
 *   502 { error: "delivery_failed" }       -> provider rejected the request
 */

const MAX_JSON_BYTES = 32 * 1024;
const LIMITS = {
    name: { min: 1, max: 100 },
    email: { min: 3, max: 200 },
    subject: { min: 1, max: 150 },
    message: { min: 10, max: 5000 },
};
const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW = 60 * 60 * 1000; // 1 hour
const DEDUPE_WINDOW = 15 * 60 * 1000; // 15 minutes

// Per-serverless-instance stores. Good enough as basic spam mitigation for a
// personal site; a durable store (e.g. Upstash) can replace them later
// without touching the client code.
const hits = new Map(); // ip -> [timestamps]
const seen = new Map(); // messageHash -> timestamp

function json(res, status, body) {
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("Cache-Control", "no-store");
    res.end(JSON.stringify(body));
}

function clientIp(req) {
    const forwarded = req.headers["x-forwarded-for"];
    if (typeof forwarded === "string" && forwarded.length > 0) {
        return forwarded.split(",")[0].trim();
    }
    return req.socket?.remoteAddress ?? "unknown";
}

function readBody(req) {
    return new Promise((resolve, reject) => {
        const chunks = [];
        let size = 0;
        req.on("data", (chunk) => {
            size += chunk.length;
            if (size > MAX_JSON_BYTES) {
                reject(Object.assign(new Error("payload too large"), { tooLarge: true }));
                req.destroy();
                return;
            }
            chunks.push(chunk);
        });
        req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
        req.on("error", reject);
    });
}

function validate(fields) {
    const errors = {};
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

    for (const key of ["name", "email", "subject", "message"]) {
        const value = typeof fields[key] === "string" ? fields[key].trim() : "";
        const { min, max } = LIMITS[key];

        if (value.length < min) {
            errors[key] = "This field is required.";
        } else if (value.length > max) {
            errors[key] = `Must be ${max} characters or fewer.`;
        }
    }

    if (!errors.email && !emailRe.test(fields.email.trim())) {
        errors.email = "Please enter a valid email address.";
    }

    return errors;
}

async function rateLimit(ip) {
    const now = Date.now();
    const stamps = (hits.get(ip) ?? []).filter((t) => now - t < RATE_LIMIT_WINDOW);

    if (stamps.length >= RATE_LIMIT_MAX) {
        hits.set(ip, stamps);
        return false;
    }

    stamps.push(now);
    hits.set(ip, stamps);

    // Opportunistic cleanup of the dedupe store.
    for (const [hash, at] of seen) {
        if (now - at > DEDUPE_WINDOW) seen.delete(hash);
    }

    return true;
}

function hashMessage(fields) {
    const raw = `${fields.email}|${fields.subject}|${fields.message}`.toLowerCase();
    // FNV-1a — small, dependency-free, collision-safe enough for de-duplication.
    let hash = 0x811c9dc5;
    for (let i = 0; i < raw.length; ++i) {
        hash ^= raw.charCodeAt(i);
        hash = Math.imul(hash, 0x01000193);
    }
    return (hash >>> 0).toString(36);
}

function buildEmail(fields) {
    const text = [
        `New message from the portfolio contact form.`,
        ``,
        `Name:    ${fields.name}`,
        `Email:   ${fields.email}`,
        `Subject: ${fields.subject}`,
        ``,
        `Message:`,
        fields.message,
    ].join("\n");

    return {
        from: process.env.CONTACT_FROM || "Portfolio Contact <onboarding@resend.dev>",
        to: [process.env.CONTACT_EMAIL],
        reply_to: fields.email,
        subject: `[Portfolio] ${fields.subject}`,
        text,
    };
}

async function deliver(fields) {
    const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
            Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            "Content-Type": "application/json",
        },
        body: JSON.stringify(buildEmail(fields)),
    });

    if (!response.ok) {
        const detail = await response.text().catch(() => "");
        // Log provider feedback server-side only.
        console.error(
            `[api/contact] provider ${response.status}: ${detail.slice(0, 300)}`,
        );
        return false;
    }

    return true;
}

export default async function handler(req, res) {
    if (req.method !== "POST") {
        res.setHeader("Allow", "POST");
        return json(res, 405, { error: "method_not_allowed" });
    }

    let fields;
    try {
        const raw = await readBody(req);
        fields = JSON.parse(raw || "{}");
        if (typeof fields !== "object" || fields === null || Array.isArray(fields)) {
            throw new Error("not an object");
        }
    } catch (error) {
        return json(res, 400, {
            errors: { form: error.tooLarge ? "Payload too large." : "Invalid request body." },
        });
    }

    // Honeypot: real visitors never fill this hidden field. Pretend success
    // so bots do not learn anything, and simply drop the message.
    if (typeof fields.website === "string" && fields.website.trim() !== "") {
        return json(res, 200, { ok: true });
    }

    const errors = validate(fields);
    if (Object.keys(errors).length > 0) {
        return json(res, 400, { errors });
    }

    const ip = clientIp(req);
    if (!(await rateLimit(ip))) {
        return json(res, 429, { error: "rate_limited" });
    }

    if (!process.env.RESEND_API_KEY || !process.env.CONTACT_EMAIL) {
        console.error(
            "[api/contact] Missing RESEND_API_KEY and/or CONTACT_EMAIL env vars.",
        );
        return json(res, 503, { error: "not_configured" });
    }

    const messageHash = hashMessage(fields);
    const lastSeen = seen.get(messageHash);
    if (lastSeen && Date.now() - lastSeen < DEDUPE_WINDOW) {
        return json(res, 429, { error: "duplicate" });
    }

    const delivered = await deliver(fields);
    if (!delivered) {
        return json(res, 502, { error: "delivery_failed" });
    }

    seen.set(messageHash, Date.now());
    return json(res, 200, { ok: true });
}
