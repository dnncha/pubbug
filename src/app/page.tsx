import { observationCatalog } from "@/lib/paper-observations";
import { journalLabel, revisionLabel } from "@/lib/domain/finding-context";
import { hasAuthorReply } from "@/lib/domain/accountability";
import { scopeOfFinding } from "@/lib/domain/scope";
import { reviewStanding } from "@/lib/domain/result-check";
import { scheduled, currentWeek } from "@/lib/weekly";
import { leads } from "@/lib/checks";
import { impactTarget } from "@/lib/domain/disputes";
import { subscription } from "@/lib/domain/investigations";
import { traceFor } from "@/lib/trace-index";
import { findingVisual } from "@/lib/domain/finding-visual";
import { filmFor } from "@/lib/domain/films";
import { caseReading } from "@/lib/domain/case-reading";
import { community } from "@/lib/store";
import { redirect } from "next/navigation";
import { Coverage } from "@/components/Coverage";
import { PaperDirectory } from "@/components/PaperDirectory";
import { paperDirectory } from "@/lib/domain/paper-directory";
import { STATUS_LABELS, unifiedCases } from "@/lib/ledger";
import { buildMetadata } from "@/lib/seo";

export const metadata = buildMetadata({
  title: "PubBug · Does the result hold up?",
  absoluteTitle: true,
  description:
    "Check your draft privately before you publish. Look up a paper by title or DOI to see what readers checked and whether the journal published a correction.",
  path: "/",
});

export default async function Page({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const filters = new URLSearchParams();
  for (const key of ["q", "method", "review", "group", "journal", "status", "impact", "sort", "preset"]) {
    const value = params[key];
    if (typeof value === "string" && value) filters.set(key, value);
  }
  if (filters.size && !(filters.size === 1 && filters.has("q"))) redirect("/cases?" + filters);
  const snapshot = await community().catch(() => null);
  const cases = unifiedCases(snapshot);
  const picks = ["BSN-P-18D730A1", "PB-001", "BSN-P-3F1D3400", "BSN-P-8DE30EA2", "PB-004", "PB-003", "PB-007"];
  const rank = (id: string) => picks.includes(id) ? picks.indexOf(id) : picks.length;
  const findings = cases.map((c) => {
    const { title: readingTitle, lead: readingLead } = caseReading(c);
    const { context, caution, inactive, impactWithdrawn } = scopeOfFinding(c);
    const change = revisionLabel(c);
    const jLabel = journalLabel(c);
    const authorReply = hasAuthorReply(c, snapshot);
    const retired = inactive || impactWithdrawn;
    const title = retired ? caution : readingTitle;
    const lead = retired ? "" : readingLead;
    const invitation = retired
      ? caution
      : [change || jLabel, readingTitle, context?.limit || caution]
          .filter(Boolean)
          .join(" · ");
    const film = filmFor(c);
    const trace = traceFor(c);
    const standing = reviewStanding(c, snapshot);
    const walkthrough =
      !film &&
      Boolean(
        findingVisual(c) ||
          (trace && !["withdrawn", "overturned", "retracted"].includes(c.baseStatus)),
      );
    return {
      title,
      lead,
      ...(context?.limit ? { boundary: context.limit } : {}),
      ...(change ? { change } : {}),
      ...(authorReply ? { authorReply: true } : {}),
      ...(invitation && invitation !== title ? { invitation } : {}),
      ...(standing ? { standing } : {}),
      ...(walkthrough ? { walkthrough: true } : {}),
      ...(film ? { film: film.slug, caption: film.caption, aspect: film.aspect } : {}),
      ...(c.proof ? { assumption: c.assumption ?? "", proof: c.proof } : {}),
      ...subscription(c),
      paper: c.paperTitle,
      year: c.year,
      status:
        !snapshot && c.status === "open"
          ? "Review unavailable"
          : jLabel || STATUS_LABELS[c.status],
      caseId: c.caseId,
      ...(c.claimRevisionHash ? { hash: c.claimRevisionHash } : {}),
      community: c.origin === "community",
      id: c.pbId || c.caseId,
      ...(c.response ? { response: c.response } : {}),
      ...(c.revisionNote ? { revision: c.revisionNote } : {}),
      eligible: ["open", "reproduced", "disputed"].includes(c.status) && !c.corrected,
      impact: impactTarget(c),
      open: c.status === "open" && !c.corrected,
      slug: c.slug,
      reviews: c.reproductions,
      challenges: c.challenges,
      comments: c.commentCount,
      target: trace ? "#replay" : c.proof ? "#calculation" : "#repeat",
      source: c.source,
      location: c.location,
      question: c.question,
    };
  }).toSorted((a, b) => rank(a.film ? a.caseId : a.id) - rank(b.film ? b.caseId : b.id) || b.year - a.year);
  const rows = paperDirectory(cases, snapshot, observationCatalog().papers);
  for (const row of rows) {
    row.caseIds = [...new Set(row.caseIds.filter(Boolean))];
  }
  const weekly = leads.find(item => item.slug === scheduled(currentWeek()));
  return <PaperDirectory checkClaim={params.claim==="1"} browsePapers={params.papers==="1"} coverage={<Coverage published={cases.length} corrected={cases.filter(c=>c.baseStatus==="corrected").length} retracted={cases.filter(c=>c.baseStatus==="retracted").length}/>} weekly={weekly ? {slug:weekly.slug, question:weekly.question} : null} following={params.following==="1"} findings={findings} rows={rows} live={Boolean(snapshot)} initial={filters.get("q") || ""} />;
}
