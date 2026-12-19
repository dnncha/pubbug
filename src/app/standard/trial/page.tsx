import { readFileSync } from "node:fs"
import { buildMetadata } from "@/lib/seo"
import { Reader, type Paper } from "./reader"
import s from "../standard.module.css"
import { displayNumber } from "./numbers"

export const metadata = buildMetadata({
  title: "We tried Open Result on 42 papers | PubBug",
  description: "See what the checker missed, rerun comparisons on publisher spreadsheets and inspect all 42 tests plus three rounding examples.",
  path: "/standard/trial",
})

type RecordBody = Paper["test"]["record"]
type Row = Omit<Paper, "test"> & {
  test: Paper["test"] | RecordBody
  result: {
    before: string
    after: {
      status: string; exact: number; total: number; matched: number; low: number; high: number
      reported: string; unit: string; actual: number
    }
  }
}

function evidence(row: Row) {
  return "recipe" in row.test ? row.test.record : row.test
}

function outcome(row: Row) {
  const a = row.result.after
  if (row.kind === "xlsx") return a.matched + " of " + a.total + " within the limit. " + a.exact + " exact after the calculation."
  if (a.status === "manual") return "Needs a human check in both versions."
  if (a.status === "mismatch") return "Both versions give a total of " + a.actual + "."
  const range = a.low === a.high ? displayNumber(a.low) : displayNumber(a.low) + " to " + displayNumber(a.high)
  return "Printed " + a.reported + " " + a.unit + ". Calculated " + range + " " + a.unit + ". " +
    (a.status === "compatible" ? "Compatible after rounding." : "Outside the range under the stated assumptions.")
}

export default function Trial() {
  const rows: Row[] = JSON.parse(readFileSync("public/standard/0.2/trial.json", "utf8"))
  const interactive = rows.filter((row): row is Paper & Row => "recipe" in row.test)
  return <div className={s.page}>
    <div className={s.kicker}><a href="/standard">Open Result Standard</a><span>Field test · Draft 0.2</span></div>
    <h1>The total was right. One count was impossible.</h1>
    <p className={s.lead}>We took seven counts of 20 and changed the first two to 19 and 21.
      The total still came to 140. Our first checker accepted the sum, even though each count covered only 20 rows.</p>
    <p>We made that change ourselves. In the <a href="https://doi.org/10.1038/s41586-020-03045-2">original Watson study</a>,
      the team investigated how immune cells use lactic acid. Their spreadsheet has seven selected pairs of columns
      whose values agree across all 20 rows. The new checker reads those cells directly.
      Shared measurements could explain the agreement. The spreadsheet alone cannot tell us why it happened.</p>
    <div className={s.links}>
      <a className="cta" href="#rerun">Try a real example</a>
      <a href="#papers">Inspect every result</a>
      <a href="/standard/trial/kit.zip" download>Download the trial kit</a>
    </div>
    <section>
      <h2>What could we check?</h2>
      <p>We picked one comparison per paper from 42 existing PubBug cases. We counted a comparison only
        when the software could run it directly from the stated inputs. A disagreement counts as a completed check.</p>
      {[["Draft 0.1", 2], ["With the 0.2 checks", 34]].map(([label, count]) =>
        <div key={label}>
          <div className={s.measure}>{label}<strong>{count} of 42</strong></div>
          <div className={s.track}><div style={{width: Number(count) / 42 * 100 + "%"}} /></div>
        </div>)}
      <p>We used 31 papers to develop the changes. Coverage rose from 2 to 24.
        We then froze the rules and ran the remaining 11. The original checker handled none of those comparisons.
        The new one handled 10.</p>
      <p className={s.note}>These papers were already known to PubBug. We chose them because each had a specific
        calculation or comparison. This measures what the format can express. It tells us nothing about the frequency
        of errors in science or how well a search would find them.</p>
      <h2>How much did rounding matter?</h2>
      <p>We downloaded 21 publisher workbooks. Each file matched its recorded fingerprint.
        The 30 selected pairs produced 19,639 row comparisons. All met the previously chosen limits.
        Only 10,468 matched exactly after applying the stated scale and offset.</p>
      <p>In <a href="#BSN-P-62CF22AC">one workbook</a>, every one of 985 rows met the limit, yet
        no row matched exactly. An instrument’s precision or an export step can matter here.
        Readers need to see the tolerance and decide whether the comparison makes sense.</p>
      <p>For 20 other papers we used numbers transcribed by PubBug. We could run 13 comparisons.
        Each differed under the stated assumptions. Some have other plausible interpretations.
        <a href="#PB-001"> One concerns an earlier version that was corrected.</a> These are existing examples.</p>
      <p>Eight checks still need human work in this draft. They involve a drawing in a PDF, a whole-person
        percentage, an F test, two Fisher exact tests and three predictive values.</p>
    </section>
    <section id="rerun">
      <h2>Run the comparison yourself.</h2>
      <p>Use a publisher’s spreadsheet or try changing a printed percentage.
        In <a href="#SOCIAL">one study</a>, 13 of 21 rounds to 62%. Try 61% and see what changes.</p>
      <Reader papers={interactive} />
      <p>We also tried three ordinary percentages from replication studies, outside the 42 cases.
        All three agreed after rounding. Moving one column down a row broke the full match in all 30 pairs.
        An altered file stopped the check in all 21 workbooks. None of these exercises repeats an experiment.</p>
    </section>
    <section>
      <h2>Keep the evidence with the test.</h2>
      <p>The <a href="/standard/0.2/spec.md">0.2 extension</a> wraps an unchanged 0.1 record with the exact
        calculation to run. The receipt identifies the test and distinguishes an original workbook from a transcription.
        You can run it offline with Node.js 22 and Python 3.</p>
      <div className={s.links}>
        <a href="/standard/trial/kit.zip" download>Download all 45 examples</a>
        <a href="/standard/0.2/trial.json" download>Results as JSON</a>
        <a href="/standard/0.2/spec.md">Method and limitations</a>
      </div>
      <p className={s.note}>The kit includes the tests and results. Get publisher files separately from the links below.
        The original <a href="/standard/kit.zip">0.1 kit</a> still works independently.</p>
    </section>
    <section id="papers">
      <h2>Every comparison</h2>
      <p>Each entry links to the paper and the source. The workbook comparisons come from Bunsen’s prior work.
        PubBug selected the printed comparisons. We prepared these examples with AI assistance.</p>
      <div className={s.links}>
        <a href="#xlsx">Workbooks</a><a href="#print">Printed figures</a><a href="#pdf">PDF</a><a href="#control">Rounding examples</a>
      </div>
      {Object.entries({xlsx:"21 workbooks",print:"20 printed comparisons",pdf:"One drawing",control:"Three extra examples"}).map(([kind,label]) =>
        <section key={kind} id={kind}>
          <h2>{label}</h2>
          <ul className={s.papers}>{rows.filter(row => row.kind === kind).map(row => {
            const record = evidence(row)
            const c = record.claims[0]
            const source = record.sources[0]
            return <li id={row.id} key={row.id}>
              <small>{row.id} · {row.cohort} · {row.result.before === "manual" ? "0.1 manual" : "0.1 ran"}</small>
              <strong><a href={"https://doi.org/" + row.doi}>{row.title}</a></strong>
              <p>{kind === "xlsx" || kind === "pdf" ? c.method : c.statement}</p>
              <p><strong>{outcome(row)}</strong></p>
              <p className={s.note}>{c.assumptions[0]}</p>
              <a href={source.url}>{source.locator}</a>
            </li>
          })}</ul>
        </section>)}
    </section>
  </div>
}
