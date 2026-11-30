/**
 * Contact section: alternative contact links plus a terminal-styled popup
 * form (name, email, subject, message) submitted to the /api/contact Vercel
 * Function. Client-side validation mirrors the server; the honeypot field
 * ("website") is visually hidden from humans but present in the markup.
 *
 * States: idle -> sending -> success | error (field errors, rate limits,
 * backend-not-configured). Duplicate submissions are prevented while a
 * request is in flight. The native <dialog> element supplies focus trapping,
 * Escape handling and focus restoration.
 */

export function initContact() {
    const section = document.getElementById("contact");
    if (!section) return { destroy() {} };

    const openButton = section.querySelector('[data-action="open-contact"]');
    const dialog = document.getElementById("contactDialog");
    if (!openButton || !dialog || typeof dialog.showModal !== "function") {
        // Without <dialog> support the section still renders the static links.
        return { destroy() {} };
    }

    const form = dialog.querySelector("#contactForm");
    const closeButton = dialog.querySelector('[data-action="close-contact"]');
    const submitButton = form?.querySelector('button[type="submit"]');
    const formStatus = form?.querySelector('[data-slot="form-status"]');
    const successView = dialog.querySelector('[data-slot="form-success"]');
    const successClose = successView?.querySelector('[data-action="close-contact"]');
    const againButton = successView?.querySelector('[data-action="contact-again"]');

    let sending = false;

    /* ---------------- validation ---------------- */

    const validators = {
        name: (value) => {
            if (!value.trim()) return "Name is required.";
            if (value.trim().length > 100) return "Name must be 100 characters or fewer.";
            return null;
        },
        email: (value) => {
            if (!value.trim()) return "Email is required.";
            if (value.trim().length > 200) return "Email must be 200 characters or fewer.";
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value.trim()))
                return "Please enter a valid email address.";
            return null;
        },
        subject: (value) => {
            if (!value.trim()) return "Subject is required.";
            if (value.trim().length > 150) return "Subject must be 150 characters or fewer.";
            return null;
        },
        message: (value) => {
            if (!value.trim()) return "Message is required.";
            if (value.trim().length < 10) return "Message should be at least 10 characters.";
            if (value.trim().length > 5000) return "Message must be 5000 characters or fewer.";
            return null;
        },
    };

    function fieldError(name) {
        const input = form.querySelector(`[name="${name}"]`);
        return validators[name]?.(input?.value ?? "") ?? null;
    }

    function showFieldErrors(errors) {
        form.querySelectorAll(".contact-form__error").forEach((el) => {
            el.textContent = "";
            el.hidden = true;
        });
        form.querySelectorAll("[aria-invalid]").forEach((el) => el.removeAttribute("aria-invalid"));

        for (const [name, message] of Object.entries(errors)) {
            const errorEl = form.querySelector(`[data-error-for="${name}"]`);
            const input = form.querySelector(`[name="${name}"]`);
            if (errorEl && message) {
                errorEl.textContent = message;
                errorEl.hidden = false;
            }
            if (input && message) {
                input.setAttribute("aria-invalid", "true");
            }
        }
    }

    function setStatus(message, kind = "info") {
        if (!formStatus) return;
        formStatus.textContent = message;
        formStatus.dataset.kind = kind;
        formStatus.hidden = !message;
    }

    /* ---------------- submission ---------------- */

    async function submit(event) {
        event.preventDefault();
        if (sending) return;

        const errors = {};
        for (const name of Object.keys(validators)) {
            const error = fieldError(name);
            if (error) errors[name] = error;
        }
        if (Object.keys(errors).length > 0) {
            showFieldErrors(errors);
            setStatus("Fix the highlighted fields and try again.", "error");
            return;
        }

        showFieldErrors({});
        sending = true;
        submitButton.disabled = true;
        submitButton.textContent = "sending…";
        setStatus("", "info");

        const payload = {
            name: form.name.value,
            email: form.email.value,
            subject: form.subject.value,
            message: form.message.value,
            website: form.website.value, // honeypot — expected to stay empty
        };

        let outcome = { ok: false, status: 0, data: null };
        try {
            const response = await fetch("/api/contact", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });
            let data = null;
            try {
                data = await response.json();
            } catch {
                data = null;
            }
            outcome = { ok: response.ok, status: response.status, data };
        } catch {
            outcome = { ok: false, status: 0, data: null };
        }

        sending = false;
        submitButton.disabled = false;
        submitButton.textContent = "send message";

        if (outcome.ok) {
            form.reset();
            form.hidden = true;
            if (formStatus) formStatus.hidden = true;
            successView?.removeAttribute("hidden");
            successClose?.focus();
            return;
        }

        if (outcome.status === 400 && outcome.data?.errors) {
            showFieldErrors(outcome.data.errors);
            setStatus("Fix the highlighted fields and try again.", "error");
            return;
        }

        const messages = {
            429: "Too many attempts — please wait a while before trying again.",
            503: "The form backend is not configured yet. Meanwhile, the GitHub link on the left works.",
            502: "Delivery failed on the server. Please try again, or reach out via GitHub.",
        };

        const message =
            outcome.status === 429 && outcome.data?.error === "duplicate"
                ? "Looks like that exact message was just sent."
                : (messages[outcome.status] ??
                    "Something went wrong sending the message. Please try again, or reach out via GitHub.");

        setStatus(message, "error");
    }

    /* ---------------- dialog plumbing ---------------- */

    function openDialog() {
        form.hidden = false;
        successView?.setAttribute("hidden", "");
        showFieldErrors({});
        setStatus("", "info");
        dialog.showModal();
    }

    openButton.addEventListener("click", openDialog);
    closeButton?.addEventListener("click", () => dialog.close());
    successClose?.addEventListener("click", () => dialog.close());
    againButton?.addEventListener("click", () => {
        successView?.setAttribute("hidden", "");
        form.hidden = false;
        form.name.focus();
    });

    // "Cancel" fires on Escape; closing resets the sending state cleanly.
    dialog.addEventListener("cancel", () => {
        if (!sending) return;
        // Escape during an in-flight request: let the dialog close; the
        // response is simply ignored when it arrives.
        sending = false;
    });

    dialog.addEventListener("close", () => {
        sending = false;
        if (submitButton) {
            submitButton.disabled = false;
            submitButton.textContent = "send message";
        }
        form.reset();
        showFieldErrors({});
        form.hidden = false;
        successView?.setAttribute("hidden", "");
    });

    // Live validation feedback once a field has been touched.
    form?.addEventListener("blur", (event) => {
        const name = event.target?.name;
        if (!name || !validators[name]) return;
        const errorEl = form.querySelector(`[data-error-for="${name}"]`);
        const error = fieldError(name);
        if (errorEl) {
            errorEl.textContent = error ?? "";
            errorEl.hidden = !error;
            if (error) event.target.setAttribute("aria-invalid", "true");
            else event.target.removeAttribute("aria-invalid");
        }
    }, true);

    form?.addEventListener("submit", submit);

    return {
        destroy() {
            if (dialog.open) dialog.close();
        },
    };
}
