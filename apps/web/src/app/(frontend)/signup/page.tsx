import { headers } from "next/headers"
import { redirect } from "next/navigation"
import Link from "next/link"
import { deesse } from "@workspace/deessejs"
import { SignUpForm } from "@/components/signup-form"

export default async function SignUpPage() {
  const session = await deesse.auth.api.getSession({ headers: await headers() })
  if (session) redirect("/home")
  return (
    <main className="mx-auto grid min-h-[calc(100svh-4rem)] w-full max-w-md content-center px-5 py-16">
      <h1 className="text-3xl font-semibold tracking-tight">Create your account</h1>
      <p className="mt-2 text-muted-foreground">Sign up with your email and a password.</p>
      <SignUpForm />
      <p className="mt-6 text-sm text-muted-foreground">
        Already have an account?{" "}
        <Link
          className="font-medium text-foreground underline-offset-4 hover:underline"
          href="/login"
        >
          Sign in
        </Link>
      </p>
    </main>
  )
}
