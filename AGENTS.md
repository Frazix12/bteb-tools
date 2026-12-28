# Repository Guidelines

## Project Structure & Module Organization

Application code lives in `src/`. TanStack Router pages are under `src/routes/`; reusable UI is in `src/components/`; domain code is grouped by capability in `src/features/` (for example, `cover-page`, `index-sheet`, and `presets`). Convex schema, functions, actions, and the local Better Auth component live in `convex/` (`convex/betterAuth/`), with generated bindings under `convex/_generated/`. Static files belong in `public/`. Unit and component tests sit beside source as `*.test.ts` or `*.test.tsx`; Playwright and visual tests live in `tests/`.

## Project Foundation & Libraries

This project was scaffolded with `bunx @tanstack/cli@latest create`. Treat `.cta.json` as the generator configuration and `package.json` as the authoritative dependency list. The application uses:

- Bun for package management and command execution; TypeScript, React 19, Vite, and Nitro for the application runtime and build.
- TanStack Start and file-based Router for the full-stack framework; Query, Form, Store, Devtools, and router SSR integration for client data and state.
- TanStack AI with React/client packages and Anthropic, Gemini, Ollama, and OpenAI adapters. Do not assume a single AI provider outside provider-specific code.
- Convex for persistence and server execution: queries, mutations, internal functions, HTTP routes, and Node actions in `convex/`.
- Better Auth via `@convex-dev/better-auth` for Google OAuth and role/bootstrapped admin handling; T3 Env and Zod for validated environment configuration.
- Tailwind CSS 4, shadcn-style components, Radix UI, Lucide React, CVA, `clsx`, `tailwind-merge`, `tw-animate-css`, and Tailwind Typography for UI.
- Streamdown and Highlight.js for rendered content. Testing uses Vitest, jsdom, Testing Library, Playwright, Pixelmatch, and PNGJS; Biome handles formatting and linting.

## Build, Test, and Development Commands

- `bun install`: install dependencies from `bun.lock`.
- `bunx convex dev --once` / `bunx convex dev`: push schema and functions and regenerate Convex API types.
- `bun run dev`: run the Vite development server on port 3000.
- `bun run build`: create the production build; `bun run preview` serves it locally.
- `bun run test`: run the Vitest suite once.
- `bun run test:visual`: run Playwright integration and screenshot tests (requires Convex configured and Chromium installed).
- `bun run check`: run Biome formatting and lint checks.
- `bun x tsc --noEmit`: type-check without emitting files.
- `bun run db:seed`: idempotently seed built-in presets into Convex (`convex run presets:seed`).

## Coding Style & Naming Conventions

Write TypeScript/TSX using tabs and double quotes, as configured in `biome.json`. Run `bun run check` before submitting. Use kebab-case filenames (`document-card.tsx`), PascalCase React component names, camelCase functions and variables, and `use-` prefixes for hooks. Prefer the `#/` alias for imports from `src/`. Do not edit generated `src/routeTree.gen.ts` or `convex/_generated/*`; regenerate routes with `bun run generate-routes` and Convex bindings with `bunx convex dev --once`.

## Testing Guidelines

Add focused Vitest tests beside changed code using the `*.test.{ts,tsx}` pattern. Put browser flows in `tests/*.spec.ts`; visual snapshots belong beside their spec in a `*-snapshots/` directory. Install Chromium once with `bun x playwright install chromium`. Run unit tests, Playwright, type-checking, and the production build for behavior that crosses layers. No numeric coverage threshold is configured, but new logic and regressions should be tested.

## Commit & Pull Request Guidelines

History follows Conventional Commits such as `feat(ui): streamline actions` and `fix(admin): restore dashboard layout`. Use an imperative, scoped subject and keep each commit focused. Pull requests should explain the user-visible change, note Convex schema/environment impacts, link relevant issues, and list verification performed. Include screenshots for UI or print-layout changes and commit updated visual snapshots when intentional.

## Security & Configuration

Copy `.env.example` to `.env.local`; never commit secrets. Browser configuration is validated through `src/env.ts`; server secrets (`BETTER_AUTH_SECRET`, `SITE_URL`, Google OAuth credentials, bootstrap admin email, Gemini settings, and `AI_KEY_ENCRYPTION_SECRET`) belong in the Convex deployment environment via `bunx convex env set`. Do not print secret values when syncing environment configuration. Schema changes are deployed with `bunx convex dev`/`bunx convex deploy`; never edit generated files by hand.

<!-- BEGIN:convex-agent-rules -->

## This is NOT the Convex you know

<!-- prettier-ignore -->
This version of Convex may differ from your training data: APIs, conventions and
recommended components may all have changed. Before writing any Convex code,
read `node_modules/convex/docs/what-to-use-when.md` first, then the relevant
guide in `node_modules/convex/docs/`. They match the installed version.

<!-- prettier-ignore -->
If your user has no Convex account, `npx convex dev` runs a backend on this
machine only. To put the app online without an account, follow
`node_modules/convex/docs/auth.md`.

`npx convex dev` adds this block back if it's removed, so commit it with your
work.

<!-- To turn this off, run npx convex ai-files disable. -->
<!-- END:convex-agent-rules -->
