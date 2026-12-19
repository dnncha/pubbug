import test from "node:test";
import assert from "node:assert/strict";
import { require } from "./load-engine.mjs";
const { STATIC_CASES, findUnifiedCase, toInvestigationPacket } = require("../src/lib/ledger.ts");
const { findCase } = require("../src/lib/registry.ts");
const { findingVisual } = require("../src/lib/domain/finding-visual.ts");

test("a retired comparison leaves a citable case, never a calculator or live mismatch", () => {
  const item = findUnifiedCase("PB-021");
  assert.equal(item.caseId, "BSN-P-D61AEB14");
  assert.equal(item.proof, undefined, "PB-021 still applies a single-table bound to separate pools");
  assert.equal(findCase("PB-021"), undefined);
  assert.equal(item.slug, "PB-021");
  assert.equal(item.epistemicClass, "documented-record");
  assert.equal(findingVisual(item)?.kind, "comparison");
  assert.equal(item.answer.record, 77);
  assert.match(item.answer.answer, /11/);
  assert.doesNotMatch(JSON.stringify(toInvestigationPacket(item)), /Does the supplement list|accuracyRange/);
  assert.ok(findCase("PB-010").proof);
});

test("the browser extension covers the entire static catalogue once per case", () => {
  const index = require("../extension/index.json");
  assert.equal(index.length, STATIC_CASES.length);
  for (const item of STATIC_CASES) {
    const rows = index.filter(row => row.keys.includes(item.doi.toLowerCase()) && row.id.replace(/^CHK-/, "") === item.slug);
    assert.equal(rows.length, 1, item.slug);
  }
});

test("bibliographies find every case on a paper without resurrecting the retired proof", async () => {
  const {GET} = require("../src/app/api/lookup/route.ts");
  const {NextRequest} = require("next/server");
  const trial = findUnifiedCase("PB-007");
  const res = await GET(new NextRequest("https://pubbug.org/api/lookup?retracted=0&doi=" + encodeURIComponent(trial.doi + ",10.1038/s41746-021-00438-z")));
  const {results} = await res.json();
  assert.equal(results[0].findingsCount,2);
  assert.equal(new Set(results[0].findings.map(f=>f.url)).size,2);
  assert.equal(results[1].findings[0].id,"PB-021");
  assert.match(results[1].findings[0].explanation,/11 estimates/);
});

test("repeat reviewers exclude reporters, agents, same day and anonymous activity",()=>{
  const {reviewCoverage} = require("../src/lib/domain/review-coverage.ts");
  const now = Date.UTC(2026,11,19,12);
  const cases = ["PB-003","PB-007"].map(id=>Object.assign({},findUnifiedCase(id),{status:"reproduced"}));
  const rows = cases.flatMap((c,i)=>["agent","reader","sameday","dnncha","private"].map((handle,j)=>({
    caseId:c.caseId, claimRevisionHash:c.claimRevisionHash, finding:c.caseId,
    action: j ? "Challenge" : "Verify", number: i*10+j+1, status:"published", handle, anonymous:j===4,
    agentMeta: j ? undefined : {model:"agent"}, created:now-(j===2?0:i)*86400000,
  })));
  const stale = {...rows[0],claimRevisionHash:"old",handle:"other"};
  const result = reviewCoverage(cases,{comments:[],reviews:[...rows,stale]},now);
  assert.deepEqual(result,{matches:2,alone:2,most:2,agents:1,other:2,returning:1,tagged:2,reports:10,human:0,community:0,bunsen:2});
});

test("RIS cites the report, never the subject paper or an anonymous member's identity",()=>{
  const {reviewCitation} = require("../src/lib/domain/review-citation.ts");
  const ris=reviewCitation({entry:{number:8,anonymous:true,handle:"hidden",agentMeta:{},claimRevisionHash:"abc"},date:Date.UTC(2026,11,18),label:"Challenge",doi:"10.1234/abc\r\nAU  - private",url:"https://pubbug.org/records/8"});
  assert.match(ris,/AU  - Anonymous/);
  assert.match(ris,/Agent account. Claim revision abc/);
  assert.doesNotMatch(ris,/hidden|^DO  -|^AU  - private/m);
});
