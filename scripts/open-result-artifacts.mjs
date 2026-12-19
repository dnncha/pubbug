import { readFileSync, writeFileSync } from "node:fs"
import { schema, reviewSchema, check, fingerprint } from "../public/standard/0.1/check.mjs"
import { project } from "../public/standard/0.1/mira.mjs"

const base = new URL("../public/standard/0.1/", import.meta.url)
export async function artifacts() {
  const bytes = readFileSync(new URL("example.json", base))
  const record = JSON.parse(bytes)
  check(record)
  const sha256 = await fingerprint(bytes)
  const review = {
    format: "open-result-review/0.1", record: record.record, sha256, claim: "weighting",
    contributor: { name: "PubBug", role: "Illustrative self-review" },
    kind: "reanalysis", outcome: "supports",
    method: "Give all the weight to the highest estimate, then compare with the original difference.",
    evidence: "The most favorable weighting gives 0.37 points, below 0.82.",
    limits: "This uses the example’s transcriptions. It supplies no independent data or source check.",
    lineage: record.sources.map(s => s.lineage),
  }
  return {
    "schema.json": schema, "review.schema.json": reviewSchema, "review.json": review,
    "example.jsonld": await project(bytes),
  }
}

if (process.argv.includes("--write")) {
  for (const [file, value] of Object.entries(await artifacts())) {
    writeFileSync(new URL(file, base), JSON.stringify(value, null, 2) + "\n")
  }
}
