import assert from "node:assert/strict"
import test from "node:test"
import {
  appendBoundedOutput,
  getRunConfig,
  runAfterAdmission,
  sandboxRunOptions,
  validateRun,
} from "./run-policy"

const enabledEnv = {
  VERCEL_ENV: "preview",
  RUN_PREVIEW_ENABLED: "true",
  RUN_PREVIEW_PROTECTED: "true",
  RUN_GLOBAL_DAILY_LIMIT: "100",
  RUN_GLOBAL_BUDGET_CENTS: "500",
  RUN_MAX_COST_CENTS: "2",
  RUN_IDENTITY_SECRET: "x".repeat(32),
  RUN_SANDBOX_IMAGE: "vercel/sandbox/node:al-24@sha256:" + "a".repeat(64),
}

test("preview config fails closed outside preview or without global budgets", () => {
  assert.equal(getRunConfig({ ...enabledEnv, VERCEL_ENV: "production" }), null)
  assert.equal(getRunConfig({ ...enabledEnv, RUN_PREVIEW_PROTECTED: undefined }), null)
  assert.equal(getRunConfig({ ...enabledEnv, RUN_GLOBAL_BUDGET_CENTS: undefined }), null)
  assert.equal(getRunConfig({ ...enabledEnv, RUN_PREVIEW_ENABLED: undefined }), null)
})

test("accepts a benign JavaScript fixture and creates only after admission", async () => {
  const input = validateRun({
    entryPath: "main.js",
    entries: [{ path: "main.js", kind: "file", content: "console.log(6 * 7)" }],
  })
  assert.ok(input)
  let created = false
  const result = await runAfterAdmission(
    async () => ({ accepted: true, decision: "reserved" }),
    async () => {
      created = true
      return { status: "completed", output: "42\n", exitCode: 0 }
    },
  )
  assert.equal(created, true)
  assert.deepEqual(result, {
    accepted: true,
    decision: "reserved",
    result: { status: "completed", output: "42\n", exitCode: 0 },
  })
})

test("a denied admission never invokes the sandbox factory", async () => {
  let created = false
  const result = await runAfterAdmission(
    async () => ({ accepted: false, decision: "denied" }),
    async () => {
      created = true
      return { status: "completed" }
    },
  )
  assert.equal(created, false)
  assert.deepEqual(result, { accepted: false, decision: "denied" })
})

test("the mock runner reports timeout without changing the execution boundary", async () => {
  const result = await runAfterAdmission(
    async () => ({ accepted: true, decision: "reserved" }),
    async () => ({
      status: "timed_out",
      output: "partial output",
      exitCode: null,
    }),
  )
  assert.equal(result.accepted, true)
  assert.equal(result.result?.status, "timed_out")
})

test("output collector caps UTF-8 bytes", () => {
  const first = appendBoundedOutput("", "hello", 8)
  const second = appendBoundedOutput(first.output, " world", 8)
  assert.equal(second.output, "hello wo")
  assert.equal(Buffer.byteLength(second.output, "utf8") <= 8, true)
  assert.equal(second.limited, true)
})

test("sandbox defaults are ephemeral, deny network, expose no ports, and bound resources", () => {
  assert.equal(sandboxRunOptions.persistent, false)
  assert.equal(sandboxRunOptions.networkPolicy, "deny-all")
  assert.deepEqual(sandboxRunOptions.ports, [])
  assert.equal(sandboxRunOptions.resources.vcpus, 1)
  assert.equal(sandboxRunOptions.timeout, 12_000)
})

test("Run rejects non-JS/TS files and unsafe paths", () => {
  assert.equal(
    validateRun({
      entryPath: "main.py",
      entries: [{ path: "main.py", kind: "file", content: "print(1)" }],
    }),
    null,
  )
  assert.equal(
    validateRun({
      entryPath: "../main.js",
      entries: [{ path: "../main.js", kind: "file", content: "console.log(1)" }],
    }),
    null,
  )
})
