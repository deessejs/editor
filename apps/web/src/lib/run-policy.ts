export type RunEntry = { path: string; kind: "file" | "directory"; content?: string }
export type RunResult = {
  status: "completed" | "timed_out" | "output_limited" | "failed"
  output: string
  exitCode: number | null
}
export type RunConfig = {
  enabled: boolean
  globalDailyLimit: number
  globalBudgetCents: number
  maxCostCents: number
  identitySecret: string
  sandboxImage: string
}
export const sandboxRunOptions = {
  persistent: false,
  networkPolicy: "deny-all" as const,
  timeout: 12_000,
  resources: { vcpus: 1 },
  ports: [] as number[],
} as const

export function getRunConfig(env: Record<string, string | undefined>): RunConfig | null {
  const positive = (value: string | undefined) =>
    value && /^\d+$/.test(value) && Number(value) > 0 ? Number(value) : null
  const globalDailyLimit = positive(env.RUN_GLOBAL_DAILY_LIMIT)
  const globalBudgetCents = positive(env.RUN_GLOBAL_BUDGET_CENTS)
  const maxCostCents = positive(env.RUN_MAX_COST_CENTS)
  const identitySecret = env.RUN_IDENTITY_SECRET
  const sandboxImage = env.RUN_SANDBOX_IMAGE
  const pinnedNode24Image = Boolean(
    sandboxImage &&
    /^(?:vcr\.vercel\.com\/)?vercel\/sandbox\/node:al-24@sha256:[a-f0-9]{64}$/.test(sandboxImage),
  )
  if (
    env.VERCEL_ENV !== "preview" ||
    env.RUN_PREVIEW_ENABLED !== "true" ||
    env.RUN_PREVIEW_PROTECTED !== "true" ||
    !globalDailyLimit ||
    !globalBudgetCents ||
    !maxCostCents ||
    maxCostCents > globalBudgetCents ||
    !identitySecret ||
    identitySecret.length < 32 ||
    !sandboxImage ||
    !pinnedNode24Image
  )
    return null
  return {
    enabled: true,
    globalDailyLimit,
    globalBudgetCents,
    maxCostCents,
    identitySecret,
    sandboxImage,
  }
}

export function validateRun(input: unknown): { entries: RunEntry[]; entryPath: string } | null {
  if (!input || typeof input !== "object") return null
  const body = input as Record<string, unknown>
  if (
    !Array.isArray(body.entries) ||
    body.entries.length > 200 ||
    typeof body.entryPath !== "string"
  )
    return null
  const entries: RunEntry[] = []
  const paths = new Map<string, "file" | "directory">()
  let count = 0
  let total = 0
  for (const raw of body.entries) {
    if (!raw || typeof raw !== "object") return null
    const item = raw as Record<string, unknown>
    if (
      typeof item.path !== "string" ||
      item.path.length > 500 ||
      item.path.startsWith("/") ||
      item.path.includes("\\") ||
      item.path.split("/").some((part) => !part || part === "." || part === "..") ||
      paths.has(item.path)
    )
      return null
    const parts = item.path.split("/")
    if (
      parts
        .slice(1)
        .some((_part, index) => paths.get(parts.slice(0, index + 1).join("/")) === "file")
    )
      return null
    if (item.kind === "file" && [...paths.keys()].some((path) => path.startsWith(`${item.path}/`)))
      return null
    paths.set(item.path, item.kind as "file" | "directory")
    if (item.kind === "directory") entries.push({ path: item.path, kind: "directory" })
    else if (item.kind === "file" && typeof item.content === "string") {
      count++
      const length = Array.from(item.content).length
      total += length
      if (count > 50 || length > 100_000 || total > 500_000) return null
      entries.push({ path: item.path, kind: "file", content: item.content })
    } else return null
  }
  const target = entries.find((entry) => entry.path === body.entryPath && entry.kind === "file")
  if (!target || !/\.(?:[cm]?js|ts)$/.test(target.path)) return null
  return { entries, entryPath: target.path }
}

export function appendBoundedOutput(current: string, chunk: string, maxBytes: number) {
  const bytes = Buffer.byteLength(current, "utf8")
  const remaining = maxBytes - bytes
  if (remaining <= 0) return { output: current, limited: chunk.length > 0 }
  let addition = Buffer.from(chunk).subarray(0, remaining).toString("utf8")
  while (Buffer.byteLength(addition, "utf8") > remaining) addition = addition.slice(0, -1)
  const output = current + addition
  return { output, limited: Buffer.byteLength(chunk, "utf8") > remaining }
}

export async function runAfterAdmission<T, D>(
  reserve: () => Promise<{ accepted: boolean; decision: D }>,
  createSandbox: () => Promise<T>,
) {
  const admission = await reserve()
  if (!admission.accepted) return { accepted: false as const, decision: admission.decision }
  return { accepted: true as const, decision: admission.decision, result: await createSandbox() }
}
