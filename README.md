# editor

A minimal DeesseJS application built as a pnpm and Turborepo monorepo. The starter includes the framework runtime, PostgreSQL and Better Auth baseline, a small Next.js app, TanStack Form for client-side forms, and a shared shadcn/ui package. It intentionally registers no feature plugins.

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
