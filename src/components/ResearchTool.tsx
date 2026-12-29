"use client";
import { useState } from "react";
import dynamic from "next/dynamic";
import type { LabImageAsset } from "./lenses/ImageLens";
import { researchCheck } from "@/lib/research-check";
import { count } from "@/lib/participation";
import { Copy } from "@/components/CopyButton";
import s from "./Calculator.module.css";

const ImageLens = dynamic(() => import("./lenses/ImageLens").then(m => m.ImageLens), {
  ssr: false,
  loading: () => <div className={s.skeleton} role="status">Loading image controls…</div>,
});

function rowTone(line: string): "match" | "warn" | "neutral" {
  if (/discrepanc|mismatch|flag|leak|different|exceed|inconsistent|error|outside/i.test(line)) return "warn";
  if (/\bmatches\b|consistent|agrees|no issues|clear/i.test(line)) return "match";
  return "neutral";
}

export function ResearchTool({ slug, example }: { slug: string; example: string }) {
  const [images, add] = useState<LabImageAsset[]>([]);
  const [draft, setDraft] = useState("");
  const [sample, setSample] = useState<string | null>(null);
  const text = sample ?? draft;
  const fieldLabel = slug === "machine-learning-data-leakage-checker" ? "Python code" :
    slug === "statistical-consistency-checker" ? "Reported results" :
    slug === "clinical-trial-registration-checker" ? "Registered and published text" : "Data to check";
  const [result, display] = useState<string[]>([]);
  const [ran, setRan] = useState(false);
  const [error, warn] = useState("");
  function edit(value: string) {
    if (sample === null) setDraft(value);
    else setSample(value);
    resetResult();
  }
  function resetResult() {
    display([]);
    setRan(false);
    warn("");
  }
  const warns = result.filter(line => rowTone(line) === "warn").length;
  const matches = result.filter(line => rowTone(line) === "match").length;
  return (
    <section className={s.instrument}>
      <div className={s.instrumentBody}>
        {slug === "western-blot-duplication-checker" ? (
          <ImageLens
            images={images}
            pdfPages={[]}
            onAddImages={items => {
              add(old => old.concat(items));
              count("start");
              display([]);
              setRan(false);
            }}
            onPackageProof={bundle => {
              display([bundle.summary, ...bundle.observations, ...bundle.caveats]);
              setRan(true);
              count("finish");
            }}
          />
        ) : (
          <form
            className={s.researchForm}
            onSubmit={e => {
              e.preventDefault();
              count("start");
              warn("");
              try {
                display(researchCheck(slug, text));
                setRan(true);
                count("finish");
              } catch (err) {
                setRan(false);
                warn((err as Error).message);
              }
            }}
          >
            <label className={s.researchLabel}>
              {sample === null ? fieldLabel : "Example · " + fieldLabel}
              <textarea
                className={s.researchTextarea}
                value={text}
                onChange={e => edit(e.target.value)}
                maxLength={200000}
                rows={5}
                placeholder={sample === null ? "Example\n" + example.split("\n").slice(0, 4).join("\n") : "Edit the example here"}
              />
            </label>
            <div className={s.actions}>
              <button className="cta" type="submit" disabled={!text.trim()}>
                Run check
              </button>
              <button
                className="run"
                type="button"
                disabled={!example}
                onClick={() => {
                  setSample(sample === null ? example : null);
                  resetResult();
                }}
              >
                {sample === null ? "Load example" : draft ? "Restore my input" : "Use my own data"}
              </button>
              {text && (
                <button className="run" type="button" onClick={() => edit("")}>
                  {sample === null ? "Clear" : "Clear example"}
                </button>
              )}
            </div>
            {sample !== null && draft && <p role="status" className={s.notice}>This is an example. Your input is still in this tab.</p>}
          </form>
        )}
        {error && <p role="alert" className={s.notice}>{error}</p>}
        <div aria-live="polite">
          {ran && !error && result.length === 0 && (
            <p className={s.notice}>No matches or issues found for this input.</p>
          )}
          {!!result.length && (
            <>
              <div className={s.resultHead}>
                <h2>Results</h2>
                <div className={s.resultSummary}>
                  {matches > 0 && <span className={s.summaryOk}>{matches} matched</span>}
                  {warns > 0 && <span className={s.summaryWarn}>{warns} to review</span>}
                </div>
              </div>
              <div className={s.resultList}>
                {(() => {
                  const seen = new Map<string, number>();
                  return result.map(line => {
                    const occurrence = (seen.get(line) ?? 0) + 1;
                    seen.set(line, occurrence);
                    const tone = rowTone(line);
                    const cls =
                      tone === "warn"
                        ? `${s.resultRow} ${s.resultRowWarn}`
                        : tone === "match"
                          ? `${s.resultRow} ${s.resultRowMatch}`
                          : s.resultRow;
                    return (
                      <div key={occurrence === 1 ? line : `${line}::${occurrence}`} className={cls}>
                        <span>{line}</span>
                        {tone !== "neutral" && (
                          <span className={s.resultRowBadge}>
                            {tone === "warn" ? "Review" : "Match"}
                          </span>
                        )}
                      </div>
                    );
                  });
                })()}
              </div>
              <div className={s.actions} style={{ marginTop: 12 }}>
                <Copy label="Copy results" value={result.join("\n")} />
              </div>
              <p className={s.footerNote} style={{ marginTop: 10 }}>
                Record the source, location, and assumptions with your result.{" "}
                <a href="/contribute">Report a calculation</a> or{" "}
                <a href="/">find the paper</a>.
              </p>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
