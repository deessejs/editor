# Repository guidance

Use pnpm workspaces and keep frontend routes in `apps/web`. Shared UI belongs in `packages/ui`. Keep framework and plugin composition in `packages/deessejs/src/runtime.ts`; feature plugins are opt-in. Review generated Drizzle migrations before applying them. Do not add startup DDL.
