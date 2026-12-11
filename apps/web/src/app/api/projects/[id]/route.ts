import { NextResponse } from "next/server"
import { headers } from "next/headers"
import { sql } from "drizzle-orm"
import { database } from "@workspace/database/client"
import { deesse } from "@workspace/deessejs"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
type Entry = { path: string; kind: "file" | "directory"; content?: string }
function queryRows<T>(result: unknown): T[] {
  return result as T[]
}
const fail = (status: number, code: string, message: string) =>
  NextResponse.json({ code, message }, { status })
async function actor() {
  const session = await deesse.auth.api.getSession({ headers: await headers() })
  return session?.user?.id ?? null
}
function validate(entries: unknown) {
  if (!Array.isArray(entries) || entries.length > 200) return false
  let files = 0
  let total = 0
  const paths = new Map<string, "file" | "directory">()
  for (const entry of entries as Entry[]) {
    if (
      !entry ||
      typeof entry.path !== "string" ||
      entry.path.length > 500 ||
      entry.path.startsWith("/") ||
      entry.path.includes("\\") ||
      entry.path.split("/").some((part) => !part || part === "." || part === "..") ||
      paths.has(entry.path)
    )
      return false
    const parts = entry.path.split("/")
    if (
      parts
        .slice(1)
        .some((_part, index) => paths.get(parts.slice(0, index + 1).join("/")) === "file")
    )
      return false
    if (
      entry.kind === "file" &&
      [...paths.keys()].some((path) => path.startsWith(`${entry.path}/`))
    )
      return false
    paths.set(entry.path, entry.kind)
    if (entry.kind === "file") {
      if (
        typeof entry.content !== "string" ||
        Array.from(entry.content).length > 100_000 ||
        ++files > 50 ||
        (total += Array.from(entry.content).length) > 500_000
      )
        return false
    } else if (entry.kind !== "directory") return false
  }
  return true
}

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const owner = await actor()
  if (!owner) return fail(401, "UNAUTHENTICATED", "Sign in to open saved projects.")
  const { id } = await params
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))
    return fail(404, "PROJECT_NOT_FOUND", "This project is unavailable.")
  const result = await database.execute(
    sql`select id, name, revision, entries, updated_at as "updatedAt" from code_projects where id = ${id}::uuid and owner_user_id = ${owner} limit 1`,
  )
  const projectRow = queryRows<Record<string, unknown>>(result)[0]
  if (!projectRow) return fail(404, "PROJECT_NOT_FOUND", "This project is unavailable.")
  const { entries, ...project } = projectRow
  return NextResponse.json({ project, entries })
}

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const owner = await actor()
  if (!owner) return fail(401, "UNAUTHENTICATED", "Sign in before saving a project.")
  const { id } = await params
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))
    return fail(404, "PROJECT_NOT_FOUND", "This project is unavailable.")
  let body: Record<string, unknown>
  try {
    body = (await request.json()) as Record<string, unknown>
  } catch {
    return fail(400, "INVALID_INPUT", "The project payload is invalid.")
  }
  if (
    typeof body.name !== "string" ||
    !body.name.trim() ||
    body.name.length > 80 ||
    !Number.isInteger(body.expectedRevision) ||
    !validate(body.entries)
  )
    return fail(
      413,
      "PROJECT_LIMIT_EXCEEDED",
      "Check project paths and keep projects under 50 files, 100,000 characters per file, and 500,000 characters total.",
    )
  const name = body.name.trim()
  const expectedRevision = body.expectedRevision as number
  try {
    const result = await database.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${id}))`)
      const current = await tx.execute(
        sql`select revision from code_projects where id = ${id}::uuid and owner_user_id = ${owner} limit 1`,
      )
      const currentRow = queryRows<{ revision: number }>(current)[0]
      if (!currentRow) return { type: "missing" as const }
      if (Number(currentRow.revision) !== expectedRevision)
        return { type: "conflict" as const, revision: currentRow.revision }
      const updated = await tx.execute(
        sql`update code_projects set name = ${name}, entries = ${JSON.stringify(body.entries)}::jsonb, revision = revision + 1, updated_at = now() where id = ${id}::uuid and owner_user_id = ${owner} returning id, name, revision, updated_at as "updatedAt"`,
      )
      return { type: "saved" as const, project: queryRows<Record<string, unknown>>(updated)[0] }
    })
    if (result.type === "missing")
      return fail(404, "PROJECT_NOT_FOUND", "This project is unavailable.")
    if (result.type === "conflict")
      return NextResponse.json(
        {
          code: "REVISION_CONFLICT",
          message: "A newer saved version exists. Your local text is still available.",
          revision: result.revision,
        },
        { status: 409 },
      )
    return NextResponse.json({ project: result.project })
  } catch {
    return fail(
      503,
      "SAVE_UNAVAILABLE",
      "The project could not be saved. Your latest changes are still in this browser.",
    )
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const owner = await actor()
  if (!owner) return fail(401, "UNAUTHENTICATED", "Sign in to delete projects.")
  const { id } = await params
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id))
    return fail(404, "PROJECT_NOT_FOUND", "This project is unavailable.")
  const result = await database.execute(
    sql`delete from code_projects where id = ${id}::uuid and owner_user_id = ${owner} returning id`,
  )
  if (!queryRows<unknown>(result).length)
    return fail(404, "PROJECT_NOT_FOUND", "This project is unavailable.")
  return NextResponse.json({ deleted: true })
}
