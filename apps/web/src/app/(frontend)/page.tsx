import { headers } from "next/headers"
import { deesse } from "@workspace/deessejs"
import { EditorWorkspace } from "@/components/editor-workspace"

export default async function HomePage() {
  const session = await deesse.auth.api.getSession({ headers: await headers() })
  return <EditorWorkspace authenticated={Boolean(session)} />
}
