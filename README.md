# portfolio

Qasim (FrenZy_1) — personal developer portfolio. Vite + vanilla JS, Tailwind CSS v4,
GSAP, Lenis, and a canvas wave background.

## Stack

- Vite 8, vanilla JavaScript (ES modules) — no frontend framework
- Tailwind CSS v4 (CSS-first `@theme` config in `src/style.css`)
- GSAP for choreography, Lenis (+ Snap) for smooth scrolling
- Vercel Functions under `api/` for the GitHub proxy and the contact form

## Develop

```bash
npm install
npm run dev        # vite dev on :3000 — /api/* runs through dev middleware
```

The dev server mounts the same handler modules Vercel deploys, so
`/api/github` and `/api/contact` behave identically locally.

## Build

```bash
npm run build      # outputs to dist/
npm run preview    # serves dist/ with the same /api/* middleware
```

## Deploy (Vercel)

Import the repository into Vercel (framework preset: **Vite**). No build
settings are needed — `vercel.json` pins `npm run build` → `dist/`.

### Environment variables (contact form)

The contact form delivers through [Resend](https://resend.com) via
`api/contact.js`. Configure in **Vercel → Project → Settings → Environment
Variables** (never in code):

| Variable         | Required | Purpose                                                            |
| ---------------- | -------- | ------------------------------------------------------------------ |
| `RESEND_API_KEY` | yes      | API key from resend.com — server-side only                         |
| `CONTACT_EMAIL`  | yes      | Your inbox address that receives form submissions                   |
| `CONTACT_FROM`   | no       | `From` identity. Defaults to Resend's testing sender
                               `Portfolio Contact <onboarding@resend.dev>`, which can only
                               send to your own account's address. After verifying a domain
                               at Resend, set e.g. `Portfolio <hello@yourdomain.dev>`. |

Until `RESEND_API_KEY` + `CONTACT_EMAIL` are set, submissions return
`503 not_configured` and the form shows an honest "backend is not configured"
message instead of pretending to succeed.

### Optional environment variables (GitHub proxy)

| Variable       | Required | Purpose                                                                 |
| -------------- | -------- | ----------------------------------------------------------------------- |
| `GITHUB_TOKEN` | no       | Personal access token (read-only) used server-side by `api/github.js` to raise the shared GitHub rate limit. Never exposed to the browser. |

Without it, the proxy uses unauthenticated GitHub requests; clients also keep a
5-hour localStorage cache and a bundled snapshot (`src/data/projects/fallback.json`)
as fallbacks, so the Projects section renders even when GitHub is unreachable.

## Data

- `src/data/projects/projects.json` — featured projects (source of truth)
- `src/data/skills/skills.json` — skill categories for the Hyprland section
- `src/data/experience/experience.json` — experience entries; set `certificate`
  to `{ "label": "...", "url": "..." }` when the certificate asset exists
- `src/data/terminal/*.json` — hero/about terminal scripts
