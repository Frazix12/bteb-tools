# BTEB Sheet Generator

A Bun-powered TanStack Start application for creating, saving, and printing BTEB-style index sheets and cover pages. Documents are private to each authenticated user, and optional Gemini autofill always requires review before it changes a draft.

## Stack

- Bun, TanStack Start/Router/Query/Form
- Shadcn UI, Tailwind CSS
- Convex for the database, server functions, and actions
- Better Auth via `@convex-dev/better-auth` (Google OAuth, user/admin roles)
- Gemini Flash autofill
- Vitest and Playwright

## Local setup

Install dependencies:

```bash
bun install
```

Copy `.env.example` to `.env.local`, then configure Convex. The CLI writes
`CONVEX_DEPLOYMENT`, `VITE_CONVEX_URL`, and `VITE_CONVEX_SITE_URL` for the
selected deployment:

```bash
bunx convex dev --once
```

Set the server-side secrets and settings on the Convex deployment (these are not
read from the browser):

```bash
bunx convex env set BETTER_AUTH_SECRET=at-least-32-characters
bunx convex env set SITE_URL=http://localhost:3000
bunx convex env set GOOGLE_CLIENT_ID=your-google-client-id
bunx convex env set GOOGLE_CLIENT_SECRET=your-google-client-secret
bunx convex env set BOOTSTRAP_ADMIN_EMAIL=frazixgaming22@gmail.com
bunx convex env set GEMINI_API_KEY=optional
bunx convex env set GEMINI_MODEL=gemini-3.1-flash-lite
bunx convex env set AI_KEY_ENCRYPTION_SECRET=at-least-32-characters
```

In Google Cloud, register the Better Auth callback URL by appending
`/api/auth/callback/google` to `SITE_URL`. For the local value above, the exact
authorized redirect URI is `http://localhost:3000/api/auth/callback/google`. The
bootstrap email receives the admin role when that Google account signs in.

Idempotently seed the three built-in presets and start the app:

```bash
bun run db:seed
bun run dev
```

Run `bun run db:seed` after connecting to a fresh deployment; its slug-based
upserts make repeat runs safe. AI usage and cost reporting stores events in
Convex. Costs are estimates calculated from versioned model pricing stored by
the application, not provider invoices.

## Production deployment

Production uses the Convex production deployment (`jovial-iguana-932`) and the
Vercel project `bteb-tool`. `vercel.json` runs `bunx convex deploy --cmd 'bun run build'`
so each production build deploys the Convex functions before building the app.

Vercel Production mirrors all variables from `.env.local` with production
values (the dev-only `CONVEX_DEPLOYMENT` is replaced by `CONVEX_DEPLOY_KEY`):

```env
CONVEX_DEPLOY_KEY=... # production deploy key from `bunx convex deployment token create vercel-prod --prod`
VITE_CONVEX_URL=https://jovial-iguana-932.convex.cloud
VITE_CONVEX_SITE_URL=https://jovial-iguana-932.convex.site
VITE_APP_TITLE=BTEB Sheet Generator
VITE_SITE_URL=https://bteb-tool-code-with-frazixs-projects.vercel.app
SITE_URL=https://bteb-tool-code-with-frazixs-projects.vercel.app
BETTER_AUTH_SECRET=...
BOOTSTRAP_ADMIN_EMAIL=frazixgaming22@gmail.com
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
GEMINI_API_KEY=...
GEMINI_MODEL=gemini-3.1-flash-lite
AI_KEY_ENCRYPTION_SECRET=...
```

The server-side secrets and settings (Better Auth, Google OAuth, Gemini, and AI
key encryption) are configured on the Convex production deployment with
`bunx convex env set KEY VALUE --prod`, which is the source of truth for Convex
functions; keep the Vercel copies in sync when rotating them. `SITE_URL` must be
`https://bteb-tool-code-with-frazixs-projects.vercel.app`. Register
`https://bteb-tool-code-with-frazixs-projects.vercel.app/api/auth/callback/google`
as an authorized Google OAuth redirect URI as well. After deploying to a fresh
Convex production deployment, seed presets once with
`bunx convex run presets:seed --prod`.

## Verification

```bash
bun run test
bun run test:visual
bun run check
bun x tsc --noEmit
bun run build
```

Install Chromium once before running visual tests on a new machine:

```bash
bun x playwright install chromium
```

The visual suite runs deterministic, development-only preview fixtures and checks exact A4 print geometry and committed screenshots. The `/visual-fixtures` route returns not found in production builds. Playwright global setup seeds Convex with fixture users and sessions, then removes them in global teardown.

## Backend changes

Convex schema, queries, mutations, actions, and the Better Auth component live in
`convex/`. Run `bunx convex dev` while developing so schema and generated API
types stay in sync with the deployment. The schema in
`convex/betterAuth/schema.ts` follows the local Better Auth component install;
update it and regenerate types when Better Auth fields change.
