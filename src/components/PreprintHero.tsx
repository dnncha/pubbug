"use client";
import { ArrowRight, CircleCheck, CircleAlert, CircleDashed } from "lucide-react";
import examples from "@/lib/preprint-example.json";
import { validation } from "@/lib/preprint-validation";
import type { Paper } from "@/lib/preprint";
import s from "./Preprint.module.css";

const runs = examples.map(item => validation(item as Paper));

export function PreprintHero() {
  return <section className={s.hero}>
    <h1>Publish a preprint with open checks</h1>
    <p>Check your numbers privately. When you publish, readers can follow every revision and inspect the evidence.</p>
    <div className={s.actions}>
      <a className={s.primary} href="/publish">Start a preprint <ArrowRight size={17} aria-hidden="true"/></a>
      <a href="/preprints">Browse preprints</a>
    </div>
  </section>;
}

export function PreprintExample({ version, select }: { version: number; select: (version: number) => void }) {
  const paper = examples.find(item => item.version === version) ?? examples.at(-1);
  const run = paper && runs[paper.version - 1];
  if (!paper || !run) return null;
  const Status = run.green ? CircleCheck : run.questions ? CircleAlert : CircleDashed;
  return <section className={s.example} aria-label="Preprint example">
    <div className={s.sheet}>
      <span className={s.kicker}>Fictional study · Real reviews</span>
      <h2>{paper.manuscript.title}</h2>
      <div className={s.switcher} role="group" aria-label="Compare versions">
        {examples.map(item => <button key={item.version} type="button" aria-pressed={paper.version === item.version} onClick={() => select(item.version)}>v{item.version}</button>)}
      </div>
      <div aria-live="polite" aria-atomic="true">
        <strong className={run.green ? s.ok : s.warn}><Status size={18} aria-hidden="true"/> {run.green ? "" : run.status + " · "}{run.passed} of {run.steps.length - run.excluded} checks passed</strong>
        {run.excluded > 0 && <small>No figures to screen in this version.</small>}
        <p className={s.small}>{paper.manuscript.changes || "The count adds up, but the authors make a causal claim from a descriptive example."}</p>
        {run.steps.filter(step => ["Calculations","Alternative explanations","Strength of conclusions"].includes(step.name)).map(step =>
          <div className={s.line} key={step.name}>{step.name}<span className={step.status === "pass" ? s.ok : s.warn}>{step.status === "pass" ? "Passed" : step.status === "question" ? "Review" : "Incomplete"}</span></div>)}
      </div>
      <a href={"/preprints/walkthrough?v=" + paper.version + "#validation"}>Inspect the v{paper.version} checks →</a>
      <small>A pass requires reproducible counts, source checks and two independent AI reviews.</small>
    </div>
  </section>;
}
