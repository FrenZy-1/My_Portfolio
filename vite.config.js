import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";

/**
 * Dev-only middleware that mounts the Vercel Functions under `api/` so
 * `vite dev` behaves exactly like the production deployment. In production
 * Vercel serves /api/github and /api/contact natively; in dev the same
 * handler modules are invoked through Connect middleware.
 */
function vercelFunctionDev() {
    const mountAll = (middlewares) => {
        const mount = (route, handlerModule) => {
            middlewares.use(route, async (req, res) => {
                try {
                    const { default: handler } = await handlerModule();
                    await handler(req, res);
                } catch (error) {
                    console.error(`[dev-api] ${route} failed:`, error);
                    res.statusCode = 500;
                    res.setHeader("Content-Type", "application/json");
                    res.end(JSON.stringify({ error: "internal_error" }));
                }
            });
        };

        mount("/api/github", () => import("./api/github.js"));
        mount("/api/contact", () => import("./api/contact.js"));
    };

    return {
        name: "vercel-function-dev",
        configureServer(server) {
            mountAll(server.middlewares);
        },
        configurePreviewServer(server) {
            // `vite preview` (serving dist/) gets the same functions so the
            // production bundle behaves like the Vercel deployment locally.
            mountAll(server.middlewares);
        },
    };
}

export default defineConfig({
    plugins: [tailwindcss(), vercelFunctionDev()],
});
