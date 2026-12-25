import { JsonLd } from "@/components/JsonLd";
import { paperLink } from "@/lib/community";
import { observationCatalog } from "@/lib/paper-observations";
import {
  breadcrumbJsonLd,
  buildMetadata,
  collectionListJsonLd,
} from "@/lib/seo";
import styles from "@/components/PaperRecord.module.css";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 40;
const DESCRIPTION =
  "Short checks of published tables and source data. Each observation links to the paper and shows the calculation.";

function sortedObservations() {
  return observationCatalog().papers.toSorted((a, b) =>
    (b.notes[0]?.date ?? "").localeCompare(a.notes[0]?.date ?? ""),
  );
}

function resolvePage(raw: string | undefined, total: number) {
  const last = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const page = Math.min(last, Math.max(1, Math.floor(Number(raw) || 1)));
  return { page, last };
}

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const papers = sortedObservations();
  const { page } = resolvePage((await searchParams).page, papers.length);
  const path = page > 1 ? `/observations?page=${page}` : "/observations";
  const title =
    page > 1
      ? `Statistical observations in published papers — Page ${page}`
      : "Statistical observations in published papers";
  return buildMetadata({
    path,
    canonical: path,
    title,
    description: DESCRIPTION,
  });
}

export default async function Observations({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const papers = sortedObservations();
  const { page, last } = resolvePage((await searchParams).page, papers.length);
  const visible = papers.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const path = page > 1 ? `/observations?page=${page}` : "/observations";
  const name =
    page > 1
      ? `Statistical observations in published papers — Page ${page}`
      : "Statistical observations in published papers";
  return (
    <>
      <JsonLd
        data={[
          collectionListJsonLd({
            name,
            description: DESCRIPTION,
            path,
            items: visible.map((p) => ({
              name: `${p.title} (${p.journal}${p.year > 0 ? `, ${p.year}` : ""})`,
              path: paperLink(p.doi) + "#observations",
              description: p.notes[0]?.text,
            })),
          }),
          breadcrumbJsonLd([
            { name: "PubBug", path: "/" },
            { name: "Statistical observations", path: "/observations" },
          ]),
        ]}
      />
      <div className={styles.record}>
        <div className={styles.back}>
          <a href="/?papers=1">Find a paper</a> / Observations
        </div>
        <h1>Statistical observations in published papers</h1>
        <p>
          {papers.reduce((sum, p) => sum + p.notes.length, 0)} observations
          across {papers.length} papers. Open a paper to see the calculation and
          the source.
        </p>
        {visible.map((p) => (
          <article key={p.doi} className={styles.case}>
            <div className={styles.byline}>
              {p.journal} · {p.year}
              {p.notes[0] &&
                "workbook" in p.notes[0] &&
                p.notes[0].reports && (
                  <>
                    {" · Earlier work by "}
                    {p.notes[0].reports.map((r) => r.label).join(" and ")}
                  </>
                )}
            </div>
            <h2 className={styles.sectionTitle}>
              <a href={paperLink(p.doi) + "#observations"}>{p.title}</a>
            </h2>
            <p>{p.notes[0]?.text}</p>
            <div className={styles.caseFoot}>
              <a href={paperLink(p.doi) + "#observations"}>
                {p.notes.length === 1
                  ? "See calculation"
                  : "See all " + p.notes.length + " observations"}{" "}
                →
              </a>
              <span>{p.doi}</span>
            </div>
          </article>
        ))}
        {last > 1 && (
          <nav aria-label="Observation pages" className={styles.caseFoot}>
            {page > 1 && (
              <a
                href={page === 2 ? "/observations" : "/observations?page=" + (page - 1)}
                rel="prev"
              >
                ← Previous
              </a>
            )}
            <span>
              Page {page} of {last}
            </span>
            {page < last && (
              <a href={"/observations?page=" + (page + 1)} rel="next">
                Next →
              </a>
            )}
          </nav>
        )}
      </div>
    </>
  );
}
