import { observationCatalog } from "@/lib/paper-observations";
import { scheduled, currentWeek } from "@/lib/weekly";
import { leads } from "@/lib/checks";
import { community } from "@/lib/store";
import { redirect } from "next/navigation";
import { Coverage } from "@/components/Coverage";
import { PaperDirectory } from "@/components/PaperDirectory";
import { getHomeRows, getHomeSnapshotBundle, getObservedBundle } from "@/lib/home-data";
import { getScanIndexStats } from "@/lib/scan-index";
import { acceptsPaper, looksLikeClaim, readPaperFilter } from "@/lib/domain/directory-state";
import { searchIdentifier } from "@/lib/domain/paper-id-search";
import { instantSearch } from "@/lib/domain/instant-search";
import { buildMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export const metadata = buildMetadata({
  title: "PubBug · Publish a preprint with open checks",
  absoluteTitle: true,
  description:
    "Check your manuscript privately and publish a versioned preprint with open calculations and optional AI review. Browse findings and corrections.",
  path: "/",
});

export default async function Page({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const filters = new URLSearchParams();
  for (const key of ["q", "type", "method", "review", "group", "journal", "status", "impact", "sort", "preset", "kind"]) {
    const value = params[key];
    if (typeof value === "string" && value) filters.set(key, value);
  }
  if (filters.size && !(filters.size === 1 && filters.has("q"))) redirect("/cases?" + filters);
  const snapshot = await community().catch(() => null);
  const bundle = getHomeSnapshotBundle(snapshot);
  const weekly = leads.find((item) => item.slug === scheduled(currentWeek()));
  const observed = observationCatalog().papers;
  const { initialHomeObservations, observationCounts } = getObservedBundle(observed);
  const initialQuery = filters.get("q") || "";
  const initialFilter = readPaperFilter(params.paperFilter);
  const browsePapers = params.papers === "1" || initialFilter !== "all" || params.hide === "1";
  function previewRows() {
    if (params.claim === "1" || looksLikeClaim(initialQuery) || (!browsePapers && !initialQuery)) return;
    const rows = getHomeRows(snapshot, observed);
    const id = searchIdentifier(initialQuery);
    if (id) return rows.filter(row => row.identifiers.includes(id.toLowerCase())).slice(0, 12);
    if (!initialQuery) return rows.filter(row => acceptsPaper(row, initialFilter)).slice(0, 12);
    const byCase = new Map(bundle.findings.map(item => [item.caseId, item]));
    const index = instantSearch(rows, row => row.caseIds.flatMap(key => byCase.get(key) ?? []));
    return index.search(initialQuery).rows.filter(row => acceptsPaper(row, initialFilter)).slice(0, 12);
  }
  const scanStats = getScanIndexStats();
  return (
    <PaperDirectory
      checkClaim={params.claim === "1"}
      browsePapers={browsePapers}
      initialFilter={initialFilter}
      initiallyHidden={params.hide === "1"}
      initialExample={typeof params.example === "string" && /^[1-4]$/.test(params.example) ? Number(params.example) : 0}
      scanStats={scanStats}
      coverage={
        <Coverage
          published={bundle.cases.length}
          corrected={bundle.correctedCount}
          retracted={bundle.retractedCount}
          cleanPasses={scanStats.totalPapers}
          groups={bundle.groups}
          years={bundle.yearBuckets}
        />
      }
      weekly={weekly ? { slug: weekly.slug, question: weekly.question } : null}
      following={params.following === "1"}
      findings={bundle.findings}
      observations={initialHomeObservations}
      observationCounts={observationCounts}
      preview={previewRows()}
      live={Boolean(snapshot)}
      initial={initialQuery}
    />
  );
}
