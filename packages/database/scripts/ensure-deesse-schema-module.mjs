import { readFile, writeFile } from "node:fs/promises"

const path = new URL("../src/schema/deesse.ts", import.meta.url)
const schema = await readFile(path, "utf8")
if (!schema.trim()) {
  await writeFile(path, "// No feature plugins currently contribute database models.\nexport {}\n")
}
