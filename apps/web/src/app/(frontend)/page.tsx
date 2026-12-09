import Link from "next/link"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { deesse } from "@workspace/deessejs"
import { Button } from "@workspace/ui/components/button"
import { siteDescription, siteName } from "@/lib/site"

export default async function HomePage() {
  const session = await deesse.auth.api.getSession({ headers: await headers() })
  if (session) redirect("/home")
  return (
    <main className="mx-auto flex min-h-[calc(100svh-4rem)] max-w-6xl flex-col justify-center px-5 py-20">
      <p className="mb-4 text-sm font-medium uppercase tracking-[0.18em] text-muted-foreground">
        DeesseJS foundation
      </p>
      <h1 className="max-w-3xl text-5xl font-semibold tracking-tight sm:text-7xl">
        Build your next application.
      </h1>
      <p className="mt-6 max-w-xl text-lg leading-8 text-muted-foreground">{siteDescription}</p>
      <div className="mt-9">
        <Button asChild size="lg">
          <Link href="/login">Sign in to {siteName}</Link>
        </Button>
      </div>
    </main>
  )
}
