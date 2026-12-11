import { createHash, randomUUID } from "node:crypto"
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
const MAX_FILES = 50
const MAX_FILE_CHARS = 100_000
const MAX_PROJECT_CHARS = 500_000
const characterCount = (value: string) => Array.from(value).length

function normalize(name: unknown, rawEntries: unknown) {
  if (
    typeof name !== "string" ||
    !name.trim() ||
    name.trim().length > 80 ||
    !Array.isArray(rawEntries)
  )
    return null
  if (rawEntries.length > 200) return null
  const entries: Entry[] = []
  const seen = new Map<string, "file" | "directory">()
  let files = 0
  let chars = 0
  for (const raw of rawEntries) {
    if (!raw || typeof raw !== "object") return null
    const item = raw as Record<string, unknown>
    if (
      typeof item.path !== "string" ||
      item.path.length > 500 ||
      item.path.startsWith("/") ||
      item.path.includes("\\") ||
      item.path.split("/").some((part) => !part || part === "." || part === "..")
    )
      return null
    if (seen.has(item.path) || (item.kind !== "file" && item.kind !== "directory")) return null
    const parts = item.path.split("/")
    if (
      parts
        .slice(1)
        .some((_part, index) => seen.get(parts.slice(0, index + 1).join("/")) === "file")
    )
      return null
    if (item.kind === "file" && [...seen.keys()].some((path) => path.startsWith(`${item.path}/`)))
      return null
    seen.set(item.path, item.kind)
    if (item.kind === "directory") entries.push({ path: item.path, kind: "directory" })
    else {
      if (typeof item.content !== "string") return null
      files++
      const length = characterCount(item.content)
      chars += length
      if (length > MAX_FILE_CHARS || files > MAX_FILES || chars > MAX_PROJECT_CHARS) return null
      entries.push({ path: item.path, kind: "file", content: item.content })
    }
  }
  return { name: name.trim(), entries }
}

async function actor() {
  const session = await deesse.auth.api.getSession({ headers: await headers() })
  return session?.user?.id ?? null
}

function failure(status: number, code: string, message: string) {
  return NextResponse.json({ code, message }, { status })
}

export async function GET() {
  const owner = await actor()
  if (!owner) return failure(401, "UNAUTHENTICATED", "Sign in to view saved projects.")
  const result = await database.execute(
    sql`select id, name, revision, updated_at as "updatedAt" from code_projects where owner_user_id = ${owner} order by updated_at desc, id asc`,
  )
  return NextResponse.json({ projects: queryRows<Record<string, unknown>>(result) })
}

export async function POST(request: Request) {
  const owner = await actor()
  if (!owner) return failure(401, "UNAUTHENTICATED", "Sign in before saving a project.")
  const key = request.headers.get("idempotency-key")
  if (!key || !/^[0-9a-f-]{36}$/i.test(key))
    return failure(400, "IDEMPOTENCY_KEY_REQUIRED", "Retry the save with a valid request key.")
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return failure(400, "INVALID_INPUT", "The project payload is invalid.")
  }
  const normalized = normalize(
    (body as Record<string, unknown>)?.name,
    (body as Record<string, unknown>)?.entries,
  )
  if (!normalized)
    return failure(
      413,
      "PROJECT_LIMIT_EXCEEDED",
      "Check project paths and keep projects under 50 files, 100,000 characters per file, and 500,000 characters total.",
    )
  const digest = createHash("sha256").update(JSON.stringify(normalized)).digest("hex")
  try {
    const saved = await database.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${owner}))`)
      const prior = await tx.execute(
        sql`select id, name, revision, entries, updated_at as "updatedAt", create_hash as "createHash" from code_projects where owner_user_id = ${owner} and create_key = ${key} limit 1`,
      )
      const priorRow = queryRows<{ createHash: string } & Record<string, unknown>>(prior)[0]
      if (priorRow) return priorRow.createHash === digest ? priorRow : "IDEMPOTENCY_KEY_REUSED"
      const count = await tx.execute(
        sql`select count(*)::int as count from code_projects where owner_user_id = ${owner}`,
      )
      if (Number(queryRows<{ count: number }>(count)[0]?.count ?? 0) >= 3)
        return "PROJECT_LIMIT_REACHED"
      const id = randomUUID()
      const result = await tx.execute(
        sql`insert into code_projects (id, owner_user_id, name, entries, create_key, create_hash) values (${id}, ${owner}, ${normalized.name}, ${JSON.stringify(normalized.entries)}::jsonb, ${key}, ${digest}) returning id, name, revision, entries, updated_at as "updatedAt"`,
      )
      return queryRows<Record<string, unknown>>(result)[0]
    })
    if (saved === "PROJECT_LIMIT_REACHED")
      return failure(
        409,
        saved,
        "You can have up to three active projects. Existing projects remain available.",
      )
    if (saved === "IDEMPOTENCY_KEY_REUSED")
      return failure(
        409,
        saved,
        "This save key was already used for different project contents. Retry Save.",
      )
    return NextResponse.json(
      { project: saved, entries: (saved as Record<string, unknown>).entries },
      { status: 201 },
    )
  } catch {
    return failure(
      503,
      "SAVE_UNAVAILABLE",
      "The project could not be saved right now. Your browser draft is still available.",
    )
  }
}
