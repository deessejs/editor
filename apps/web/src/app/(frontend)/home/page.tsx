import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { deesse } from "@workspace/deessejs"
import { ProjectsDashboard } from "@/components/projects-dashboard"

export default async function HomeDashboard() {
  const session = await deesse.auth.api.getSession({ headers: await headers() })
  if (!session) redirect("/login")
  return <ProjectsDashboard />
}
