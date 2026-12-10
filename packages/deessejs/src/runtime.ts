import { os } from "@orpc/server"
import { drizzleAdapter } from "@deessejs/drizzle-adapter"
import { database } from "@workspace/database/client"
import { createDeesse } from "deesse"

export const deesse = createDeesse({
  database: drizzleAdapter(database),
  auth: {
    baseURL: process.env.BETTER_AUTH_URL ?? "http://localhost:3000",
    secret: process.env.BETTER_AUTH_SECRET ?? "local-only-deessejs-starter-template-secret",
    emailAndPassword: { enabled: true, disableSignUp: false },
  },
  api: { router: os.router({ health: os.handler(() => ({ status: "ok" as const })) }) },
  plugins: [],
})

export type DeesseRuntime = typeof deesse
