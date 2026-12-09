import { createClient, deesseServer } from "deesse/react"
import type { DeesseRuntime } from "@workspace/deessejs"

export const client = createClient({ server: deesseServer<DeesseRuntime>() })
