import { Suspense } from "react";
import { subscription } from "@/lib/domain/investigations";
import { scopeOfFinding } from "@/lib/domain/scope";
import { reviewStanding } from "@/lib/domain/result-check";
import { revisionLabel, sourceLinks } from "@/lib/domain/finding-context";
import styles from "./cases.module.css";
import {
  Explorer,
  type ExplorerCase,
  type ExplorerComment,
  type ExplorerInitialFilters,
} from "@/components/Explorer";
import { JsonLd } from "@/components/JsonLd";
import { SyncStatus } from "@/components/SurfaceChrome";
import { caseReading } from "@/lib/domain/case-reading";
import { compareImpact } from "@/lib/impact";
import {
  resolutionCounts,
  STATUS_LABELS,
  unifiedCases,
  type UnifiedCase,
} from "@/lib/ledger";
import {
  breadcrumbJsonLd,
  buildMetadata,
  collectionListJsonLd,
} from "@/lib/seo";
import { community } from "@/lib/store";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 24;

const CASES_OG_IMAGE = {
  url: "/api/og/page-cases",
  width: 1200,
  height: 630,
  type: "image/png",
  alt: "Research findings and corrections",
} as const;

function firstParam(value: string | string[] | undefined): string {
  return typeof value === "string"
    ? value
    : Array.isArray(value)
      ? (value[0] ?? "")
      : "";
}

function parseSearchParams(
  params: Record<string, string | string[] | undefined>,
) {
  const rawPage = Number(firstParam(params.page));
  const page =
    Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1;
  const filters: ExplorerInitialFilters = {
    q: firstParam(params.q),
    journal: firstParam(params.journal),
    status: firstParam(params.status),
    impact: firstParam(params.impact),
    group: firstParam(params.group),
    preset: firstParam(params.preset),
    sort: firstParam(params.sort),
    kind: firstParam(params.kind),
    method: firstParam(params.method),
    review: firstParam(params.review),
  };
  return { page, filters };
}

function orderScore(c: UnifiedCase): number {
  if (c.origin === "community") {
    return 100000 + (parseInt(c.slug.replace(/\D/g, ""), 10) || 0);
  }
  if (c.pbId) return 50000 + (parseInt(c.pbId.replace(/\D/g, ""), 10) || 0);
  return c.year * 10;
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { page, filters } = parseSearchParams(await searchParams);
  if (filters.q?.trim()) {
    return buildMetadata({
      title: "Browse research findings and corrections",
      description:
        "Find a question about a paper’s numbers, figures or methods. Read the evidence, corrections and discussion for each result.",
      path: "/cases",
      canonical: "/cases",
      robots: { index: false, follow: true },
      ogImage: CASES_OG_IMAGE,
    });
  }
  if (filters.journal) {
    const qs = new URLSearchParams({ journal: filters.journal });
    if (page > 1) qs.set("page", String(page));
    const path = `/cases?${qs.toString()}`;
    const title =
      page > 1
        ? `Research findings in ${filters.journal} — Page ${page}`
        : `Research findings in ${filters.journal}`;
    return buildMetadata({
      title,
      description: `Questions about published research in ${filters.journal}. Read the evidence, corrections and discussion for each finding.`,
      path,
      canonical: path,
      ogImage: CASES_OG_IMAGE,
    });
  }
  const path = page > 1 ? `/cases?page=${page}` : "/cases";
  const title =
    page > 1
      ? `Browse research findings and corrections — Page ${page}`
      : "Browse research findings and corrections";
  return buildMetadata({
    title,
    description:
      "Find a question about a paper’s numbers, figures or methods. Read the evidence, corrections and discussion for each result.",
    path,
    canonical: path,
    ogImage: CASES_OG_IMAGE,
  });
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { page, filters } = parseSearchParams(await searchParams);
  const data = await community().catch(() => null);
  const cases = unifiedCases(data);
  const counts = resolutionCounts(cases);
  const explorerCases: ExplorerCase[] = cases.map((c) => {
    const scope = scopeOfFinding(c);
    const reading = caseReading(c);
    const retired = scope.inactive || scope.impactWithdrawn;
    return {
      ...subscription(c),
      lead: retired ? scope.caution : reading.lead,
      boundary: retired ? c.revisionNote || "" : scope.context?.limit || scope.caution,
      source: sourceLinks(c).paper,
      revisionHash: scope.revision,
      revisionNote: scope.revisionNote,
      response: scope.response,
      eligible: !retired && !c.corrected && ["open","reproduced","disputed"].includes(c.status) && scope.sourceStatus !== "retracted",
      caseId: c.caseId,
      slug: c.slug,
      pbId: c.pbId,
      origin: c.origin,
      title: c.title,
      readingTitle: reading.title,
      change: revisionLabel(c),
      canonicalPath: c.canonicalPath,
      pmid: c.pmid,
      pmcid: c.pmcid,
      works: c.works.map((w) => ({
        doi: w.doi,
        pmid: w.pmid,
        pmcid: w.pmcid,
        citations: w.citations,
      })),
      paperTitle: c.paperTitle,
      year: c.year,
      location: c.location,
      excerpt: c.excerpt,
      question: c.question,
      summary: c.summary,
      category: c.category,
      handle: c.handle,
      credit: c.credit,
      score: c.score,
      status: c.status,
      epistemicClass: c.epistemicClass,
      reproductions: c.reproductions,
      challenges: c.challenges,
      commentCount: c.commentCount,
      impact: c.impact,
      evidenceBlocks: c.evidenceBlocks.map((b) => ({ kind: b.kind })),
      triage: c.triage
        ? {
            structuralSeverity: c.triage.structuralSeverity,
            priorityTier: c.triage.priorityTier,
            downstreamImpact: { totalCitations: c.triage.downstreamImpact.totalCitations },
          }
        : undefined,
      reviews: reviewStanding(c,data),
      proofMethod: c.proof?.method ?? null,
    };
  });
  const explorerComments: ExplorerComment[] = (data?.comments ?? []).map((entry) => ({
    number: entry.number,
    handle: entry.handle,
    created: entry.created,
    score: entry.score,
    comment: {
      doi: entry.comment.doi,
      kind: entry.comment.kind,
      location: entry.comment.location,
      excerpt: entry.comment.excerpt,
      body: entry.comment.body,
      authorDeclared: entry.comment.authorDeclared,
      meta: entry.comment.meta
        ? {
            paperTitle: entry.comment.meta.paperTitle,
            journal: entry.comment.meta.journal,
          }
        : undefined,
    },
  }));
  const sortedCases = cases
    .filter((c) => {
      if (filters.journal && c.journal !== filters.journal) return false;
      const mappedStatus =
        filters.status === "verified"
          ? "reproduced"
          : filters.status === "challenged"
            ? "disputed"
            : filters.status;
      if (mappedStatus === "unresolved") {
        return ["open", "disputed", "reproduced"].includes(c.status);
      }
      if (
        mappedStatus &&
        Object.hasOwn(STATUS_LABELS, mappedStatus) &&
        c.status !== mappedStatus
      ) {
        return false;
      }
      return true;
    })
    .toSorted(
      (a, b) => compareImpact(a.impact, b.impact) || orderScore(b) - orderScore(a),
    );
  const totalPages = Math.max(1, Math.ceil(sortedCases.length / PAGE_SIZE));
  const currentPage = Math.min(totalPages, page);
  const pageCases = sortedCases.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );
  const hasSearchQuery = Boolean(filters.q?.trim());
  let collectionPath = "/cases";
  let collectionName = "Research findings and corrections";
  if (!hasSearchQuery && filters.journal) {
    const qs = new URLSearchParams({ journal: filters.journal });
    if (currentPage > 1) qs.set("page", String(currentPage));
    collectionPath = `/cases?${qs.toString()}`;
    collectionName =
      currentPage > 1
        ? `Research findings in ${filters.journal} — Page ${currentPage}`
        : `Research findings in ${filters.journal}`;
  } else if (!hasSearchQuery && currentPage > 1) {
    collectionPath = `/cases?page=${currentPage}`;
    collectionName = `Research findings and corrections — Page ${currentPage}`;
  }
  return (
    <>
      <JsonLd
        data={[
          collectionListJsonLd({
            name: collectionName,
            description:
              "Questions about published research, with the evidence and review history for each result.",
            path: collectionPath,
            items: pageCases.map((c) => ({
              name: `${caseReading(c).title} (${c.journal}${c.year > 0 ? `, ${c.year}` : ""})`,
              path: c.canonicalPath,
              description: caseReading(c).lead,
            })),
          }),
          breadcrumbJsonLd(
            !hasSearchQuery && filters.journal
              ? [
                  { name: "PubBug", path: "/" },
                  { name: "Cases", path: "/cases" },
                  { name: filters.journal, path: collectionPath },
                ]
              : [
                  { name: "PubBug", path: "/" },
                  { name: "Cases", path: "/cases" },
                ],
          ),
        ]}
      />
      <div className={styles.directory}>
        <h1>Browse findings</h1>
        <p className={styles.lead}>Each case examines one result. Open the finding for the evidence, or the paper for all its cases.</p>
        {!data && <SyncStatus state="static-ledger" label="Showing saved cases. Community reviews are unavailable."/>}
        <div className={styles.outcomes} role="group" aria-label="Case outcomes">
          <a href="/cases?status=unresolved">{counts.outstanding} unresolved</a>
          {Object.entries(counts).filter(([status, total]) => status !== "outstanding" && total > 0).map(([status,total]) =>
            <a key={status} href={"/cases?status="+status}>{total} {status}</a>)}
        </div>
        <Suspense fallback={<div role="status">
          <p>Loading the filterable list…</p>
          <a href="/?papers=1">Find a paper by title or DOI</a>
        </div>}>
          <Explorer
            cases={explorerCases}
            comments={explorerComments}
            initialPage={page}
            initialFilters={filters}
          />
        </Suspense>
        <div className={styles.links}>
          <a href="/tools">Check your own numbers</a>
          <a href="/checks">Find a case to review</a>
          <a href="/contribute">Report a calculation</a>
          <a href="/literature">Explore later papers</a>
          <a href="/api/cases">Cases in JSON</a>
        </div>
      </div>
    </>
  );
}
