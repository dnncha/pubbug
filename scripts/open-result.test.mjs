import "../public/standard/0.1/conformance.mjs"
import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { artifacts } from "./open-result-artifacts.mjs"

test("Downloadable schemas, review and MIRA export match the reference implementation", async () => {
  for (const [file, value] of Object.entries(await artifacts())) {
    assert.deepEqual(JSON.parse(readFileSync(new URL("../public/standard/0.1/" + file, import.meta.url))), value)
  }
})
