import test from "node:test";
import assert from "node:assert/strict";
import { require } from "./load-engine.mjs";
const { readings, sample, pilot, comparison, readingFor } = require("../src/lib/domain/second-reading.ts");
const { STATIC_CASES } = require("../src/lib/ledger.ts");
const { GET } = require("../src/app/api/second-reading/[id]/route.ts");

test("questions respect the fixed sample and reveal no editorial answer in the sheet", () => {
  for (const entry of sample.sample) {
    const current = STATIC_CASES.find(c => c.caseId === entry.caseId);
    const task = readings.find(r => r.id === entry.caseId);
    if (!current || (current.claimRevisionHash ?? null) !== entry.revision || current.impactWithdrawn ||
      ["withdrawn", "overturned", "retracted"].includes(current.baseStatus)) {
      assert.equal(task, undefined);
      continue;
    }
    assert.ok(task?.question && task.place && task.source.startsWith("https://"), entry.caseId);
    assert.ok(!JSON.stringify(task).includes(entry.title));
    assert.equal(task.doi, current.doi);
    assert.equal(task.revision, entry.revision || "original");
    assert.ok(comparison(task.id, task.revision)?.lead);
    assert.equal(comparison(task.id, "different"), null);
    for (const change of [{origin:"community"}, {baseStatus:"withdrawn"}, {impactWithdrawn:true}, {sourceStatus:"retracted"}, {claimRevisionHash:"updated"}]) {
      assert.equal(readingFor({...current,...change}), null);
    }
  }
  assert.equal(new Set(readings.map(r => r.id)).size, readings.length);
});

test("comparison requires the exact reading and provides the revision notice", async () => {
  const task = readings.find(r => r.id === pilot);
  assert.ok(task.source.endsWith("#tbl2"));
  for (const rev of ["", "earlier", task.revision]) {
    const response = await GET(new Request("https://pubbug.org/api/second-reading/"+pilot+"?revision="+rev), {params:Promise.resolve({id:pilot})});
    assert.equal(response.headers.get("cache-control"), "no-store");
    if (rev !== task.revision) {
      assert.equal(response.status, 409);
      assert.equal(await response.json(), null);
    } else {
      assert.equal(response.status, 200);
      assert.match((await response.json()).revisionNote, /withdraw/);
    }
  }
});
