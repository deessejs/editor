# editor

A minimal DeesseJS application built as a pnpm and Turborepo monorepo. The starter includes the framework runtime, PostgreSQL and Better Auth baseline, a small Next.js app, TanStack Form for client-side forms, and a shared shadcn/ui package. It intentionally registers no feature plugins.

## Protected preview Run

Run is disabled unless the app is running as a Vercel Preview deployment behind the repository's existing deployment protection. Enable it only in that isolated preview after the project migration is applied to its preview database and Vercel Sandbox OIDC access is available to the Node.js Function. Required settings are `RUN_PREVIEW_ENABLED=true`, `RUN_PREVIEW_PROTECTED=true` (asserts that edge protection was verified), a random `RUN_IDENTITY_SECRET` of at least 32 characters, a Node 24 Vercel image pinned by digest in `RUN_SANDBOX_IMAGE`, `RUN_GLOBAL_DAILY_LIMIT`, `RUN_GLOBAL_BUDGET_CENTS`, and `RUN_MAX_COST_CENTS`. Missing configuration, admission tables, or trusted anonymous IP identity leaves Run disabled or rejects before sandbox creation.

The initial server limits are 5 anonymous Runs per signed browser identity per day, 25 per trusted IP/day as the secondary anonymous abuse limit, 20 Runs per signed-in account/day, one active Run per actor, and configured global daily and reserved-cent ceilings. Guest files are not installed as packages. The preview adapter uses Node 24, a 12-second sandbox session limit, 8-second command timeout, 1 vCPU (2 GB), 16 KiB combined output, deny-all network, no exposed ports, no persistent filesystem, and stop/delete cleanup. Do not copy these settings to production.

## Workspace

- `apps/web` — Next.js frontend and the Deesse API catch-all route.
- `packages/deessejs` — framework runtime, database/auth composition, health procedure, and the empty plugin registration point in `src/runtime.ts`.
- `packages/database` — PostgreSQL/Drizzle client, generated Deesse and Better Auth schemas, and explicit migration workflow.
- `packages/ui` — shared shadcn/ui components and styles.

The web app keeps frontend routes in `(frontend)` and Deesse endpoints in `(deesse)`. The sign-in form at `apps/web/src/components/login-form.tsx` demonstrates TanStack Form field state, blur validation, submission state, and authentication errors. There are no Blog or Admin pages and no feature plugins are enabled by default.

## Requirements

- Node.js 20.19 or newer
- pnpm 10.26.1
- PostgreSQL

## Setup

```bash
pnpm install
cp apps/web/.env.example apps/web/.env
```

Set `DATABASE_URL`, `BETTER_AUTH_SECRET` (at least 32 characters), and `BETTER_AUTH_URL` in `apps/web/.env`. The starter disables public sign-up; create an account through your chosen operator workflow before using the sign-in form.

Generate the framework and auth Drizzle schemas, then generate and review a migration before applying it:

```bash
pnpm schema:generate
pnpm db:generate
pnpm db:migrate
```

Schema generation does not apply database changes. Review generated SQL in `packages/database/drizzle/` and run migrations explicitly with `pnpm db:migrate`.

Start the web app with `pnpm dev`. The framework API is mounted at `/api/*`; `/api/health` is a minimal health endpoint. The app includes a basic sign-in flow and authenticated home screen.

## Adding a block later

`deessejs add` requires a consumer target declared in root `deesse.json`. This starter declares `web` at `apps/web`, whose root already contains a package manifest. The current add command plans block files and dependency/environment declarations within the selected target; a block intended to extend the framework runtime in `packages/deessejs` must therefore be targeted there (after adding a matching package target) or integrated by moving/adapting the generated files and dependencies. It does not automatically infer that a block should modify the runtime package. Review the planned file changes before applying them. The follow-up Blog block should add its own plugin and schema integration; this starter intentionally does not include that block.

## Repository commands

- `pnpm dev` — run the web app.
- `pnpm build` — build all workspaces.
- `pnpm lint` — lint all workspace source.
- `pnpm typecheck` — type-check all workspaces.
- `pnpm format` — check formatting.
