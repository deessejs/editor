"use client"

import { useForm } from "@tanstack/react-form"
import { useState } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { client } from "@/lib/deesse-client"

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function LoginForm() {
  const router = useRouter()
  const [submitError, setSubmitError] = useState("")
  const form = useForm({
    defaultValues: { email: "", password: "" },
    onSubmit: async ({ value }) => {
      setSubmitError("")
      try {
        const result = await client.auth.signIn.email(value)
        if (result.error) {
          setSubmitError("Sign in failed. Check your email and password.")
          return
        }
        router.replace("/home")
        router.refresh()
      } catch {
        setSubmitError("Sign in failed. Check your email and password.")
      }
    },
  })

  return (
    <form
      className="mt-8 grid gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault()
        event.stopPropagation()
        void form.handleSubmit()
      }}
    >
      <form.Field
        name="email"
        validators={{
          onBlur: ({ value }) => {
            if (!value.trim()) return "Enter your email address."
            if (!emailPattern.test(value)) return "Enter a valid email address."
          },
          onSubmit: ({ value }) => {
            if (!value.trim()) return "Enter your email address."
            if (!emailPattern.test(value)) return "Enter a valid email address."
          },
        }}
      >
        {(field) => {
          const error = field.state.meta.errors[0]
          return (
            <label className="grid gap-2 text-sm font-medium" htmlFor={field.name}>
              Email
              <Input
                autoComplete="email"
                aria-describedby={error ? `${field.name}-error` : undefined}
                aria-invalid={Boolean(error)}
                aria-required="true"
                id={field.name}
                name={field.name}
                onBlur={field.handleBlur}
                onChange={(event) => {
                  setSubmitError("")
                  field.handleChange(event.target.value)
                }}
                type="email"
                value={field.state.value}
              />
              {error && (
                <span className="text-sm font-normal text-destructive" id={`${field.name}-error`}>
                  {error}
                </span>
              )}
            </label>
          )
        }}
      </form.Field>
      <form.Field
        name="password"
        validators={{
          onBlur: ({ value }) => (!value ? "Enter your password." : undefined),
          onSubmit: ({ value }) => (!value ? "Enter your password." : undefined),
        }}
      >
        {(field) => {
          const error = field.state.meta.errors[0]
          return (
            <label className="grid gap-2 text-sm font-medium" htmlFor={field.name}>
              Password
              <Input
                autoComplete="current-password"
                aria-describedby={error ? `${field.name}-error` : undefined}
                aria-invalid={Boolean(error)}
                aria-required="true"
                id={field.name}
                name={field.name}
                onBlur={field.handleBlur}
                onChange={(event) => {
                  setSubmitError("")
                  field.handleChange(event.target.value)
                }}
                type="password"
                value={field.state.value}
              />
              {error && (
                <span className="text-sm font-normal text-destructive" id={`${field.name}-error`}>
                  {error}
                </span>
              )}
            </label>
          )
        }}
      </form.Field>
      {submitError && (
        <p aria-live="polite" className="text-sm text-destructive" role="alert">
          {submitError}
        </p>
      )}
      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(isSubmitting) => (
          <Button disabled={isSubmitting} type="submit">
            {isSubmitting ? "Signing in…" : "Sign in"}
          </Button>
        )}
      </form.Subscribe>
    </form>
  )
}
