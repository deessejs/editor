import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { deesse } from "@workspace/deessejs"
import { siteName } from "@/lib/site"

export default async function HomeDashboard() {
  const session = await deesse.auth.api.getSession({ headers: await headers() })
  if (!session) redirect("/login")
  return (
    <main className="mx-auto max-w-4xl px-5 py-16">
      <p className="text-sm font-medium text-muted-foreground">Your account</p>
      <h1 className="mt-2 text-4xl font-semibold tracking-tight">Welcome back</h1>
      <p className="mt-4 text-muted-foreground">You’re signed in to {siteName}.</p>
    </main>
  )
}
