import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto"
import { Sandbox } from "@vercel/sandbox"
import { NextResponse } from "next/server"
import { headers } from "next/headers"
import { sql } from "drizzle-orm"
import { database } from "@workspace/database/client"
import { deesse } from "@workspace/deessejs"
import {
  appendBoundedOutput,
  getRunConfig,
  runAfterAdmission,
  sandboxRunOptions,
  validateRun,
  type RunEntry,
  type RunResult,
} from "@/lib/run-policy"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"
export const maxDuration = 30
const RUN_TIMEOUT_MS = 8_000
const SESSION_TIMEOUT_MS = 12_000
const MAX_OUTPUT_BYTES = 16_384
const COOKIE_NAME = "deesse_run_identity"

type Actor = { actorKey: string; networkKey: string | null; cookieToSet?: string }
type ReserveResult =
  | { kind: "reserved"; id: string; day: string }
  | { kind: "replay" }
  | { kind: "denied"; code: string; message: string }
type RunExecution =
  | { accepted: false; decision: ReserveResult }
  | { accepted: true; decision: ReserveResult; result: RunResult }
function queryRows<T>(result: unknown): T[] {
  return result as T[]
}

function config() {
  return getRunConfig(process.env)
}
function error(status: number, code: string, message: string, headers?: HeadersInit) {
  return NextResponse.json({ code, message }, { status, headers })
}
function mac(value: string, secret: string) {
  return createHmac("sha256", secret).update(value).digest("hex")
}
function hash(value: string, secret: string) {
  return mac(value, secret)
}

function actorIdentity(
  request: Request,
  secret: string,
  userId: string | null,
): Actor | { initializeCookie: string } | null {
  if (userId) return { actorKey: hash(`account:${userId}`, secret), networkKey: null }
  const rawCookie = request.headers
    .get("cookie")
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE_NAME}=`))
    ?.slice(COOKIE_NAME.length + 1)
  let identity: string | null = null
  if (rawCookie) {
    const [id, signature] = rawCookie.split(".")
    if (id && signature && signature.length === 64) {
      const expected = mac(id, secret)
      if (timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) identity = id
    }
  }
  if (!identity) {
    const id = randomUUID()
    return {
      initializeCookie: `${COOKIE_NAME}=${id}.${mac(id, secret)}; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=2592000`,
    }
  }
  const ip = request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim()
  if (!ip) return null
  return { actorKey: hash(`guest:${identity}`, secret), networkKey: hash(`network:${ip}`, secret) }
}

async function currentUserId() {
  const session = await deesse.auth.api.getSession({ headers: await headers() })
  return session?.user?.id ?? null
}

async function reserveRun(
  actor: Actor,
  key: string,
  requestHash: string,
  isSignedIn: boolean,
  limits: NonNullable<ReturnType<typeof config>>,
): Promise<ReserveResult> {
  const day = new Date().toISOString().slice(0, 10)
  const actorLimit = isSignedIn ? 20 : 5
  const networkLimit = 25
  const reservationId = randomUUID()
  return database.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(82719842)`)
    const stale = await tx.execute(
      sql`select id, actor_key as "actorKey", network_key as "networkKey", run_date as "runDate" from code_run_reservations where status = 'running' and created_at < now() - interval '2 minutes' for update`,
    )
    for (const run of queryRows<{
      id: string
      actorKey: string
      networkKey: string | null
      runDate: string
    }>(stale)) {
      const staleKeys = [
        `actor:${run.actorKey}`,
        "global",
        ...(run.networkKey ? [`network:${run.networkKey}`] : []),
      ]
      for (const bucketKey of staleKeys)
        await tx.execute(
          sql`update code_run_buckets set active = greatest(0, active - 1) where bucket_key = ${bucketKey} and bucket_date = ${run.runDate}::date`,
        )
      await tx.execute(
        sql`update code_run_reservations set status = 'failed' where id = ${run.id}::uuid`,
      )
    }
    await tx.execute(
      sql`delete from code_run_reservations where created_at < now() - interval '30 days' and status <> 'running'`,
    )
    await tx.execute(sql`delete from code_run_buckets where bucket_date < current_date - 30`)
    const previous = await tx.execute(
      sql`select request_hash as "requestHash", status from code_run_reservations where actor_key = ${actor.actorKey} and idempotency_key = ${key} limit 1`,
    )
    const previousRow = queryRows<{ requestHash: string; status: string }>(previous)[0]
    if (previousRow) {
      if (previousRow.requestHash !== requestHash)
        return {
          kind: "denied",
          code: "IDEMPOTENCY_KEY_REUSED",
          message: "This Run key was already used for a different draft.",
        }
      if (previousRow.status === "running")
        return {
          kind: "denied",
          code: "RUN_ALREADY_ACTIVE",
          message: "This Run is already being processed.",
        }
      return { kind: "replay" }
    }
    const activeRun = await tx.execute(
      sql`select id from code_run_reservations where actor_key = ${actor.actorKey} and status = 'running' limit 1`,
    )
    if (queryRows<unknown>(activeRun).length)
      return {
        kind: "denied",
        code: "RUN_CONCURRENCY_LIMIT",
        message: "Only one Run may be active for this account or browser identity.",
      }
    const actorBucket = `actor:${actor.actorKey}`
    const networkBucket = actor.networkKey ? `network:${actor.networkKey}` : null
    const keys = [actorBucket, "global", ...(networkBucket ? [networkBucket] : [])]
    for (const bucketKey of keys) {
      await tx.execute(
        sql`insert into code_run_buckets (bucket_key, bucket_date) values (${bucketKey}, ${day}::date) on conflict do nothing`,
      )
    }
    const buckets = await tx.execute(
      sql`select bucket_key as "bucketKey", accepted, active, budget_cents as "budgetCents" from code_run_buckets where bucket_key in (${sql.join(
        keys.map((value) => sql`${value}`),
        sql`,`,
      )}) and bucket_date = ${day}::date for update`,
    )
    const byKey = new Map(
      queryRows<{ bucketKey: string; accepted: number; active: number; budgetCents: number }>(
        buckets,
      ).map((row) => [row.bucketKey, row] as const),
    )
    const userBucket = byKey.get(actorBucket)
    const globalBucket = byKey.get("global")
    const ipBucket = networkBucket ? byKey.get(networkBucket) : undefined
    if (!userBucket || !globalBucket || (networkBucket && !ipBucket))
      return {
        kind: "denied",
        code: "ADMISSION_UNAVAILABLE",
        message: "Run admission is temporarily unavailable.",
      }
    if (Number(userBucket.active) >= 1)
      return {
        kind: "denied",
        code: "RUN_CONCURRENCY_LIMIT",
        message: "Only one Run may be active for this account or browser identity.",
      }
    if (Number(userBucket.accepted) >= actorLimit)
      return {
        kind: "denied",
        code: "RUN_RATE_LIMITED",
        message: `Daily Run limit reached (${actorLimit}). Try again tomorrow.`,
      }
    if (ipBucket && Number(ipBucket.accepted) >= networkLimit)
      return {
        kind: "denied",
        code: "RUN_NETWORK_LIMIT",
        message: "This network has reached its daily preview Run limit.",
      }
    if (
      Number(globalBucket.accepted) >= limits.globalDailyLimit ||
      Number(globalBucket.budgetCents) + limits.maxCostCents > limits.globalBudgetCents
    )
      return {
        kind: "denied",
        code: "GLOBAL_RUN_CAP_REACHED",
        message: "Preview Runs are paused because the configured daily capacity is full.",
      }
    for (const bucketKey of keys)
      await tx.execute(
        sql`update code_run_buckets set accepted = accepted + 1, active = active + 1, budget_cents = budget_cents + case when bucket_key = 'global' then ${limits.maxCostCents} else 0 end where bucket_key = ${bucketKey} and bucket_date = ${day}::date`,
      )
    await tx.execute(
      sql`insert into code_run_reservations (id, actor_key, idempotency_key, request_hash, status, network_key, run_date) values (${reservationId}::uuid, ${actor.actorKey}, ${key}, ${requestHash}, 'running', ${actor.networkKey}, ${day}::date)`,
    )
    return { kind: "reserved", id: reservationId, day }
  })
}

async function releaseRun(actor: Actor, day: string, reservationId: string, result: RunResult) {
  const keys = [
    `actor:${actor.actorKey}`,
    "global",
    ...(actor.networkKey ? [`network:${actor.networkKey}`] : []),
  ]
  await database.transaction(async (tx) => {
    for (const key of keys)
      await tx.execute(
        sql`update code_run_buckets set active = greatest(0, active - 1) where bucket_key = ${key} and bucket_date = ${day}::date`,
      )
    await tx.execute(
      sql`update code_run_reservations set status = ${result.status} where id = ${reservationId}::uuid`,
    )
  })
}

async function executeSnapshot(
  entries: RunEntry[],
  entryPath: string,
  image: string,
): Promise<RunResult> {
  let sandbox: Awaited<ReturnType<typeof Sandbox.create>> | null = null
  let output = ""
  let limited = false
  try {
    sandbox = await Sandbox.create({
      ...sandboxRunOptions,
      image,
      timeout: SESSION_TIMEOUT_MS,
    } as Parameters<typeof Sandbox.create>[0])
    const session = sandbox.currentSession()
    if (sandbox.persistent !== false || session.networkPolicy !== "deny-all" || sandbox.vcpus !== 1)
      throw new Error("Sandbox settings did not match the preview policy.")
    for (const entry of entries)
      if (entry.kind === "directory")
        await sandbox.fs.mkdir(`/vercel/sandbox/${entry.path}`, { recursive: true })
    await sandbox.writeFiles(
      entries
        .filter((entry) => entry.kind === "file")
        .map((entry) => ({ path: entry.path, content: entry.content ?? "" })),
    )
    const tsArgs = entryPath.endsWith(".ts") ? ["--experimental-strip-types"] : []
    const command = await sandbox.runCommand({
      cmd: "node",
      args: [...tsArgs, entryPath],
      detached: true,
      timeoutMs: RUN_TIMEOUT_MS,
    })
    const stream = (async () => {
      for await (const log of command.logs()) {
        const next = appendBoundedOutput(output, log.data, MAX_OUTPUT_BYTES)
        output = next.output
        if (next.limited) {
          limited = true
          await command.kill("SIGKILL")
          break
        }
      }
    })()
    const result = await command.wait()
    await stream
    if (limited) return { status: "output_limited", output, exitCode: result.exitCode }
    if (result.durationMs !== undefined && result.durationMs >= RUN_TIMEOUT_MS)
      return { status: "timed_out", output, exitCode: result.exitCode }
    return { status: "completed", output, exitCode: result.exitCode }
  } catch {
    return {
      status: "failed",
      output: appendBoundedOutput(output, "\nPreview execution failed.", MAX_OUTPUT_BYTES).output,
      exitCode: null,
    }
  } finally {
    if (sandbox) {
      try {
        await sandbox.stop()
      } catch {
        /* Delete below is still attempted. */
      }
      try {
        await sandbox.delete({ deleteOrphanSnapshots: true })
      } catch {
        /* Best-effort final cleanup after stop. */
      }
    }
  }
}

export async function GET() {
  if (!config()) return NextResponse.json({ enabled: false, mode: "preview-only" })
  try {
    await database.execute(sql`select 1 from code_run_buckets limit 0`)
    return NextResponse.json({ enabled: true, mode: "preview-only" })
  } catch {
    return NextResponse.json({ enabled: false, mode: "preview-only" })
  }
}

export async function POST(request: Request) {
  const limits = config()
  if (!limits)
    return error(
      503,
      "RUNNER_UNAVAILABLE",
      "Run is disabled. A protected preview with configured admission limits is required.",
    )
  if (request.headers.get("origin") !== new URL(request.url).origin)
    return error(403, "INVALID_ORIGIN", "Run requests must come from this editor.")
  const idempotencyKey = request.headers.get("idempotency-key")
  if (!idempotencyKey || !/^[0-9a-f-]{36}$/i.test(idempotencyKey))
    return error(400, "IDEMPOTENCY_KEY_REQUIRED", "Retry Run with a valid request key.")
  let raw: unknown
  try {
    raw = await request.json()
  } catch {
    return error(400, "INVALID_INPUT", "Run request is invalid.")
  }
  const validated = validateRun(raw)
  if (!validated)
    return error(
      400,
      "INVALID_INPUT",
      "Run supports JS/TS entry files and bounded relative project paths only.",
    )
  const userId = await currentUserId()
  const identity = actorIdentity(request, limits.identitySecret, userId)
  if (!identity)
    return error(
      503,
      "ADMISSION_UNAVAILABLE",
      "A trusted network identity is required for anonymous Run admission.",
    )
  if ("initializeCookie" in identity)
    return error(
      428,
      "ANONYMOUS_IDENTITY_REQUIRED",
      "Retry Run to initialize a signed browser identity.",
      { "set-cookie": identity.initializeCookie },
    )
  const digest = createHash("sha256").update(JSON.stringify(validated)).digest("hex")
  let execution: RunExecution
  try {
    execution = await runAfterAdmission(
      async () => {
        const decision = await reserveRun(identity, idempotencyKey, digest, Boolean(userId), limits)
        return { accepted: decision.kind === "reserved", decision }
      },
      () => executeSnapshot(validated.entries, validated.entryPath, limits.sandboxImage),
    )
  } catch {
    return error(
      503,
      "ADMISSION_UNAVAILABLE",
      "Run admission could not be verified. No sandbox was created.",
    )
  }
  if (!execution.accepted) {
    const admission = execution.decision
    if (admission.kind === "denied")
      return error(
        admission.code === "ADMISSION_UNAVAILABLE" ? 503 : 429,
        admission.code,
        admission.message,
      )
    if (admission.kind === "replay")
      return error(
        409,
        "RUN_ALREADY_PROCESSED",
        "This Run key has already been accepted. It was not launched again.",
      )
    return error(
      503,
      "ADMISSION_UNAVAILABLE",
      "Run admission was not accepted. No sandbox was created.",
    )
  }
  const admission = execution.decision
  if (admission.kind !== "reserved")
    return error(
      503,
      "ADMISSION_UNAVAILABLE",
      "Run admission was not accepted. No sandbox was created.",
    )
  const result = execution.result
  try {
    await releaseRun(identity, admission.day, admission.id, result)
  } catch {
    return error(
      503,
      "RUN_RESULT_UNAVAILABLE",
      "Run finished, but its result could not be recorded.",
    )
  }
  return NextResponse.json({ run: result })
}
