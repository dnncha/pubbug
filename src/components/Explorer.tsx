"use client";
import { reviewLine } from "@/lib/domain/result-check";
import { useState, useEffect, useMemo, useRef } from "react";
import { FollowOptions, followingKey, QuickFollowButton, syncFollowingUnread, useList } from "./Following";
import { openedEvent, readOpened } from "./Discovery";
import { count as recordCount } from "@/lib/participation";
import { ReaderVote } from "./ReaderVote";
import {
  compareImpact,
  DOMAIN_RISK_LABELS,
  formatCitationsShort,
  IMPACT_TIER_LABELS,
  impactPillClass,
  matchesImpactFilter,
  type CaseImpactSummary,
  type ImpactFilter,
} from "@/lib/impact";
import {
  EVIDENCE_LABELS,
  EPISTEMIC_LABELS,
  STATUS_LABELS,
  type CaseStatus,
  type EpistemicClass,
  type EvidenceBlockKind,
} from "@/lib/ledger-labels";
import { paperMatcher, type PaperIdentifierCarrier } from "@/lib/domain/paper-id";
import type { PriorityTier, StructuralSeverity } from "@/lib/ledger";
import {
  TRIAGE_PRESETS,
  matchesTriagePreset,
  type TriagePresetId,
} from "@/lib/domain/finding-brief";
import { ChevronDown, Search, X } from "lucide-react";
import styles from "./Explorer.module.css";
import {
  commentKinds,
  paperLink,
  type CommentKind,
} from "@/lib/community";
import { methods, normalizeIdentifier, type ProofMethod } from "@/lib/proof";
import { searchIdentifier } from "@/lib/domain/paper-directory";

export type ExplorerCase = {
  path: string;
  group: string;
  version: string;
  eligible: boolean;
  lead: string;
  boundary: string;
  revisionHash: string | null;
  revisionNote: string | null;
  response: string | null;
  source: string;
  caseId: string;
  slug: string;
  pbId?: string | undefined;
  origin: "curated" | "bunsen" | "community";
  title: string;
  readingTitle: string;
  change?: string;
  canonicalPath: string;
  doi: string;
  pmid?: string | undefined;
  pmcid?: string | undefined;
  works: Array<PaperIdentifierCarrier & { citations?: number | null | undefined }>;
  paperTitle: string;
  journal: string;
  year: number;
  location: string;
  excerpt: string;
  question: string;
  summary: string;
  category?: string | undefined;
  handle?: string | undefined;
  credit?: string | undefined;
  score?: number | undefined;
  status: CaseStatus;
  epistemicClass: EpistemicClass;
  reproductions: number;
  challenges: number;
  commentCount: number;
  impact: CaseImpactSummary;
  evidenceBlocks: Array<{ kind: EvidenceBlockKind }>;
  triage?: {
    structuralSeverity: StructuralSeverity;
    priorityTier: PriorityTier;
    downstreamImpact: { totalCitations: number | null };
  } | undefined;
  proofMethod: ProofMethod | null;
  reviews: { agentReports:number; independent:number; human:number; automated:number } | null;
};

export type ExplorerComment = {
  number: number;
  handle: string;
  created: number;
  score?: number | undefined;
  comment: {
    doi: string;
    kind: CommentKind;
    location: string;
    excerpt: string;
    body: string;
    authorDeclared?: boolean | undefined;
    meta?: { paperTitle?: string | undefined; journal?: string | undefined } | undefined;
  };
};

function includesQuery(text: string, query: string) {
  const searchable = text.toLowerCase();
  return query.split(/\s+/).every(word => searchable.includes(word));
}

type GroupKey =
  | "all"
  | "executable_math"
  | "data_workbook"
  | "figure_image"
  | "methods_text"
  | "stats"
  | "diagnostic"
  | "counts"
  | "ci"
  | "comments";

const reviewLabels = {
  independent:"Independent human match",
  human:"Human review",
  automated:"AI review",
  pending:"Open without a recorded review"
};

type StatusFilter = "all" | "unresolved" | CaseStatus;

type SortMode =
  | "impact"
  | "unread"
  | "citations"
  | "velocity"
  | "newest"
  | "year"
  | "verified"
  | "open";

const VALID_PRESETS = new Set<string>(TRIAGE_PRESETS.map((p) => p.id));
function legacyMethodGroup(method: string): "stats" | "diagnostic" | "counts" | "ci" {
  if (["t", "F", "chi2", "r", "z", "eta", "fisher2x2", "oddsRatio2x2"].includes(method)) {
    return "stats";
  }
  if (["accuracyRange", "f1Bound", "ppv", "npv"].includes(method)) {
    return "diagnostic";
  }
  if (["frequency", "grim", "percent", "sum", "sum4"].includes(method)) {
    return "counts";
  }
  return "ci";
}

function matchesGroup(c: ExplorerCase, group: GroupKey): boolean {
  if (group === "all") return true;
  if (group === "comments") return false;
  if (
    group === "executable_math" ||
    group === "data_workbook" ||
    group === "figure_image" ||
    group === "methods_text"
  ) {
    return c.evidenceBlocks.some((b) => b.kind === group);
  }
  return Boolean(c.proofMethod && legacyMethodGroup(c.proofMethod) === group);
}

function orderScore(c: ExplorerCase): number {
  if (c.origin === "community") return 100000 + (parseInt(c.slug.replace(/\D/g, ""), 10) || 0);
  if (c.pbId) return 50000 + (parseInt(c.pbId.replace(/\D/g, ""), 10) || 0);
  return c.year * 10;
}

const SHORT_STATUS: Record<CaseStatus, string> = {
  open: "Awaiting review",
  reproduced: "Match reported",
  disputed: "Disputed",
  overturned: "Overturned",
  withdrawn: "Withdrawn",
  corrected: "Corrected",
  retracted: "Retracted",
};

function statusPillClass(status: CaseStatus) {
  if (status === "disputed" || status === "overturned" || status === "withdrawn") {
    return "pill pill-challenge";
  }
  if (status === "reproduced") return "pill pill-verified";
  if (status === "corrected") return "pill pill-corrected";
  if (status === "retracted") return "pill pill-retracted";
  return "pill";
}

function statusDotClass(status: CaseStatus) {
  if (status === "reproduced") return "tracker-dot dot-verified";
  if (status === "disputed" || status === "overturned" || status === "withdrawn") {
    return "tracker-dot dot-challenge";
  }
  if (status === "corrected") return "tracker-dot dot-corrected";
  if (status === "retracted") return "tracker-dot dot-retracted";
  return "tracker-dot dot-open";
}

const PAGE_SIZE = 24;

export type ExplorerInitialFilters = {
  q?: string | undefined;
  journal?: string | undefined;
  status?: string | undefined;
  impact?: string | undefined;
  group?: string | undefined;
  preset?: string | undefined;
  sort?: string | undefined;
  kind?: string | undefined;
  method?: string | undefined;
  review?: string | undefined;
};

const VALID_GROUPS = new Set<string>([
  "executable_math",
  "data_workbook",
  "figure_image",
  "methods_text",
  "stats",
  "diagnostic",
  "counts",
  "ci",
  "comments",
]);

const VALID_SORTS = new Set<string>([
  "impact",
  "unread",
  "citations",
  "velocity",
  "newest",
  "year",
  "verified",
  "open",
]);

const VALID_IMPACTS = new Set<string>(["high", "major", "bounded", "core"]);

function resolveInitialFilters(initial?: ExplorerInitialFilters) {
  const rawGroup = initial?.group ?? "";
  const group: GroupKey = VALID_GROUPS.has(rawGroup)
    ? (rawGroup as GroupKey)
    : "all";
  const isComments = group === "comments";
  const rawPreset = initial?.preset ?? "";
  const preset: TriagePresetId =
    !isComments && VALID_PRESETS.has(rawPreset)
      ? (rawPreset as TriagePresetId)
      : "all";
  const rawSort = initial?.sort ?? "";
  const sortBy: SortMode = VALID_SORTS.has(rawSort)
    ? (rawSort as SortMode)
    : "impact";
  const rawImpact = initial?.impact ?? "";
  const impactFilter: ImpactFilter =
    !isComments && VALID_IMPACTS.has(rawImpact)
      ? (rawImpact as ImpactFilter)
      : "all";
  const query = initial?.q ?? "";
  const journalFilter = initial?.journal ?? "";
  const rawKind = initial?.kind ?? "";
  const kind: "all" | EpistemicClass =
    !isComments && rawKind && Object.hasOwn(EPISTEMIC_LABELS, rawKind)
      ? (rawKind as EpistemicClass)
      : "all";
  const rawMethod = initial?.method ?? "";
  const method =
    !isComments && rawMethod && Object.hasOwn(methods, rawMethod)
      ? rawMethod
      : "";
  const rawReview = initial?.review ?? "";
  const review =
    !isComments && rawReview && Object.hasOwn(reviewLabels, rawReview)
      ? rawReview
      : "";
  const rawStatus = initial?.status ?? "";
  const mappedStatus =
    rawStatus === "verified"
      ? "reproduced"
      : rawStatus === "challenged"
        ? "disputed"
        : rawStatus;
  const statusFilter: StatusFilter =
    !isComments &&
    (mappedStatus === "unresolved" ||
      (mappedStatus && Object.hasOwn(STATUS_LABELS, mappedStatus)))
      ? (mappedStatus as StatusFilter)
      : "all";
  const expanded = Boolean(
    initial &&
      (initial.review ||
        initial.method ||
        initial.kind ||
        initial.status ||
        initial.impact ||
        initial.journal ||
        initial.sort ||
        initial.preset),
  );
  return {
    group,
    preset,
    sortBy,
    impactFilter,
    query,
    journalFilter,
    kind,
    method,
    review,
    statusFilter,
    expanded,
  };
}

function paginationPages(
  current: number,
  total: number,
): Array<number | string> {
  if (total <= 12) {
    return Array.from({ length: total }, (_, idx) => idx + 1);
  }
  const pages = new Set<number>([1, total]);
  for (
    let pageNum = Math.max(1, current - 2);
    pageNum <= Math.min(total, current + 2);
    pageNum++
  ) {
    pages.add(pageNum);
  }
  const sorted = [...pages].toSorted((a, b) => a - b);
  const out: Array<number | string> = [];
  for (const pageNum of sorted) {
    const prev = out.at(-1);
    if (typeof prev === "number" && pageNum - prev > 1) out.push(`gap-${prev}`);
    out.push(pageNum);
  }
  return out;
}

export function Explorer({
  cases: allCases,
  comments,
  initialPage = 1,
  initialFilters,
}: {
  cases: ExplorerCase[];
  comments: ExplorerComment[];
  initialPage?: number;
  initialFilters?: ExplorerInitialFilters;
}) {
  const following = useList();
  const [followingUnread, setFollowingUnread] = useState(0);
  const openedTargets = useMemo(
    () => allCases.map((c) => ({ path: c.canonicalPath, hash: c.revisionHash, title: c.readingTitle })),
    [allCases],
  );
  const [opened, setOpened] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    const sync = () => setFollowingUnread(syncFollowingUnread(allCases, true));
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener(followingKey, sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener(followingKey, sync);
    };
  }, [allCases]);
  useEffect(() => {
    const sync = () => setOpened(readOpened(openedTargets));
    sync();
    window.addEventListener("storage", sync);
    window.addEventListener(openedEvent, sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener(openedEvent, sync);
    };
  }, [openedTargets]);
  const init = resolveInitialFilters(initialFilters);
  const [copy,setCopy] = useState({key:"",message:""});
  const [expanded, setExpanded] = useState(init.expanded);
  const [kind, setKind] = useState<"all" | EpistemicClass>(init.kind);
  const [method,setMethod] = useState(init.method);
  const [review,setReview] = useState(init.review);
  const available = useMemo(()=>Object.entries(methods).flatMap(([key,[label]])=>{
    const count = allCases.filter(c=>c.proofMethod===key).length;
    return count ? [{key,label,count}] : [];
  }).toSorted((a,b)=>a.label.localeCompare(b.label)),[allCases]);
  const [query, set] = useState(init.query);
  const [group, setGroup] = useState<GroupKey>(init.group);
  const [preset, setPreset] = useState<TriagePresetId>(init.preset);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>(init.statusFilter);
  const [impactFilter, setImpactFilter] = useState<ImpactFilter>(init.impactFilter);
  const [journalFilter, setJournalFilter] = useState(init.journalFilter);
  const [sortBy, setSortBy] = useState<SortMode>(init.sortBy);
  const searchKey = JSON.stringify([method,review,kind,group,preset,impactFilter,journalFilter,sortBy,statusFilter,query]);
  const safeInitialPage =
    Number.isFinite(initialPage) && initialPage >= 1
      ? Math.floor(initialPage)
      : 1;
  const [pageState, setPageState] = useState(() => ({
    key: searchKey,
    page: safeInitialPage,
    limit: PAGE_SIZE,
  }));
  const mounted = useRef(false);

  const journals = useMemo(() => {
    const setJ = new Set<string>();
    for (const c of allCases) if (c.journal) setJ.add(c.journal);
    for (const c of comments) if (c.comment.meta?.journal) setJ.add(c.comment.meta.journal);
    return [...setJ].toSorted((a, b) => a.localeCompare(b));
  }, [allCases, comments]);

  const q = normalizeIdentifier(query).toLowerCase();
  const directId = searchIdentifier(query);

  const matchingCases = useMemo(() => {
    if (group === "comments") return [];
    const match = directId ? paperMatcher(directId) : null;
    const list = allCases.filter((c) => {
      if (method && c.proofMethod!==method) return false;
      if (review && !c.reviews) return false;
      if (review==="pending" && (c.status!=="open" || c.reviews?.human || c.reviews?.automated || c.reproductions || c.challenges)) return false;
      if (review==="independent" && (c.status!=="reproduced" || !c.reviews?.independent)) return false;
      if (review==="human" && !c.reviews?.human) return false;
      if (review==="automated" && !c.reviews?.automated) return false;
      if (!matchesGroup(c, group)) return false;
      if (!matchesTriagePreset(c as unknown as Parameters<typeof matchesTriagePreset>[0], preset)) return false;
      if (!matchesImpactFilter(c.impact, impactFilter)) return false;
      if (journalFilter && c.journal !== journalFilter) return false;
      if (statusFilter === "unresolved") {
        if (!["open","disputed","reproduced"].includes(c.status)) return false;
      } else if (statusFilter !== "all" && c.status !== statusFilter) return false;
      if (kind !== "all" && c.epistemicClass !== kind) return false;
      if (match) return match(c);
      if (!q) return true;
      return includesQuery([
        c.caseId,
        c.slug,
        c.pbId || "",
        c.title,
        c.readingTitle,
        c.lead,
        c.group,
        c.journal,
        c.doi,
        c.pmid ? "PMID:" + c.pmid : "",
        c.pmcid || "",
        c.category || "",
        c.paperTitle,
        c.location,
        c.excerpt,
        c.question,
        c.summary,
        c.handle || "",
        c.credit ? "Bunsen" : "",
        IMPACT_TIER_LABELS[c.impact.impactTier],
        DOMAIN_RISK_LABELS[c.impact.domainRisk],
        c.year,
      ].join(" "), q);
    });
    return list.toSorted((a, b) => {
      if (sortBy === "impact") {
        return compareImpact(a.impact, b.impact) || orderScore(b) - orderScore(a);
      }
      if (sortBy === "unread") {
        return (
          Number(opened.has(a.canonicalPath)) - Number(opened.has(b.canonicalPath)) ||
          compareImpact(a.impact, b.impact) ||
          orderScore(b) - orderScore(a)
        );
      }
      if (sortBy === "citations") {
        return (
          (b.impact.totalCitations ?? -1) - (a.impact.totalCitations ?? -1) ||
          compareImpact(a.impact, b.impact)
        );
      }
      if (sortBy === "velocity") {
        return (
          (b.impact.citationsPerYear ?? -1) - (a.impact.citationsPerYear ?? -1) ||
          compareImpact(a.impact, b.impact)
        );
      }
      if (sortBy === "year") return b.year - a.year || compareImpact(a.impact, b.impact);
      if (sortBy === "verified") {
        return b.reproductions - a.reproductions || compareImpact(a.impact, b.impact);
      }
      if (sortBy === "open") {
        return (
          Number(a.status !== "open") - Number(b.status !== "open") ||
          a.reproductions + a.challenges - (b.reproductions + b.challenges) ||
          compareImpact(a.impact, b.impact)
        );
      }
      return orderScore(b) - orderScore(a);
    });
  }, [allCases, method, review, kind, group, preset, impactFilter, journalFilter, statusFilter, q, sortBy, directId, opened]);

  const matchingComments = useMemo(() => {
    if (group !== "comments") return [];
    return comments.filter(({ comment, handle, number }) => {
      if (journalFilter && (comment.meta?.journal || "") !== journalFilter) {
        return false;
      }
      if (directId) return normalizeIdentifier(comment.doi).toLowerCase() === directId.toLowerCase();
      if (!q) return true;
      return includesQuery([
        comment.doi,
        comment.meta?.paperTitle || "",
        comment.meta?.journal || "",
        comment.location,
        comment.excerpt,
        comment.body,
        commentKinds[comment.kind] || "",
        handle,
        "D-" + number,
      ].join(" "), q);
    });
  }, [comments, group, journalFilter, q, directId]);

  const hasFilters = Boolean(
    method || review || q ||
      kind !== "all" ||
      impactFilter !== "all" ||
      journalFilter ||
      statusFilter !== "all" ||
      group !== "all" ||
      preset !== "all",
  );
  const totalMatches = matchingCases.length + matchingComments.length;
  const totalPages = Math.max(1, Math.ceil(totalMatches / PAGE_SIZE));
  const activePage =
    pageState.key === searchKey
      ? Math.min(totalPages, Math.max(1, pageState.page))
      : 1;
  const activeLimit =
    pageState.key === searchKey ? pageState.limit : PAGE_SIZE;
  const startIndex = (activePage - 1) * PAGE_SIZE;
  const endIndex = startIndex + activeLimit;
  const visibleCases = matchingCases.slice(startIndex, endIndex);
  const visibleComments = matchingComments.slice(startIndex, endIndex);

  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    const url = new URL(location.href);
    const filters = {
      method,
      review,
      kind: kind === "all" ? "" : kind,
      group: group === "all" ? "" : group,
      preset: preset === "all" ? "" : preset,
      impact: impactFilter === "all" ? "" : impactFilter,
      journal: journalFilter,
      status: statusFilter === "all" ? "" : statusFilter,
      sort: sortBy === "impact" ? "" : sortBy,
      page: activePage > 1 ? String(activePage) : "",
    };
    for (const [key, value] of Object.entries(filters)) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    if (query) url.searchParams.set("q", query);
    else url.searchParams.delete("q");
    if (location.href !== url.href) history.replaceState(history.state, "", url);
  }, [
    method,
    review,
    kind,
    group,
    preset,
    impactFilter,
    journalFilter,
    sortBy,
    statusFilter,
    query,
    activePage,
  ]);

  function pageHref(targetPage: number) {
    const params = new URLSearchParams();
    if (method) params.set("method", method);
    if (review) params.set("review", review);
    if (kind !== "all") params.set("kind", kind);
    if (group !== "all") params.set("group", group);
    if (preset !== "all") params.set("preset", preset);
    if (impactFilter !== "all") params.set("impact", impactFilter);
    if (journalFilter) params.set("journal", journalFilter);
    if (statusFilter !== "all") params.set("status", statusFilter);
    if (sortBy !== "impact") params.set("sort", sortBy);
    if (query) params.set("q", query);
    if (targetPage > 1) params.set("page", String(targetPage));
    const qs = params.toString();
    return qs ? `/cases?${qs}` : "/cases";
  }

  const journalKey = journalFilter ? "Journal · " + journalFilter : "";
  const journalFollowed = Boolean(journalKey && following.list[journalKey]);

  function download() {
    const rows = matchingCases.map(c=>({
      caseId:c.caseId, finding:c.readingTitle, summary:c.lead, limit:c.boundary,
      status:SHORT_STATUS[c.status], revision:c.change, revisionHash:c.revisionHash,
      revisionNote:c.revisionNote, response:c.response, location:c.location,
      paper:c.paperTitle, doi:c.doi,
      journal:c.journal, year:c.year || null, source:c.source,
      url:new URL(c.path,location.origin).href
    }));
    const file = new Blob([JSON.stringify({retrieved:new Date().toISOString(),results:rows},null,2)],{type:"application/json"});
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = "pubbug-findings.json";
    link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  }

  return (
    <>
      <section id="findings" className={`tracker-section ${styles.explorerWrap}`}>
        <div className="tracker-box" aria-label="Public cases">
          <div className="tracker-toolbar">
            <div className="tracker-toolbar-top">
              <div
                className="tracker-tabs"
                role="group"
                aria-label="Category filter"
              >
                {(
                  [
                    ["all", `All cases (${allCases.length})`],
                    ["executable_math", "Math & stats"],
                    ["data_workbook", "Source data"],
                    ["figure_image", "Figures"],
                    ["methods_text", "Methods & text"],
                    ["comments", `Discussions (${comments.length})`],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={group === key}
                    className={
                      group === key ? "tracker-tab active" : "tracker-tab"
                    }
                    onClick={() => {
                      setGroup(key);
                      if (key === "comments") {
                        setMethod("");
                        setReview("");
                        setStatusFilter("all");
                        setPreset("all");
                        setImpactFilter("all");
                        setKind("all");
                      }
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="tracker-search">
                <Search size={15} />
                <input
                  type="search"
                  aria-label="Search cases and discussions"
                  placeholder="Title, journal, DOI or case ID"
                  value={query}
                  onChange={(e) => set(e.target.value)}
                />
                {query && (
                  <button
                    type="button"
                    className="tracker-search-clear"
                    aria-label="Clear search"
                    onClick={() => set("")}
                  >
                    <X size={13} />
                  </button>
                )}
              </div>
            </div>

            <div className="tracker-toolbar-bottom">
              <div className="tracker-summary" role="status">
                <span>
                  {group === "comments"
                    ? startIndex > 0 && visibleComments.length > 0
                      ? `${startIndex + 1}–${startIndex + visibleComments.length} of ${totalMatches} discussion posts`
                      : `${visibleComments.length} of ${totalMatches} discussion posts`
                    : startIndex > 0 && visibleCases.length > 0
                      ? `${startIndex + 1}–${startIndex + visibleCases.length} of ${matchingCases.length} ${matchingCases.length === 1 ? "case" : "cases"}`
                      : `${visibleCases.length} of ${matchingCases.length} ${matchingCases.length === 1 ? "case" : "cases"}`}
                </span>
                {hasFilters && (
                  <button
                    type="button"
                    className="tracker-clear"
                    onClick={() => {
                      set("");
                      setSortBy("impact");
                      setImpactFilter("all");
                      setGroup("all");
                      setKind("all");
                      setPreset("all");
                      setMethod("");
                      setReview("");
                      setStatusFilter("all");
                      setJournalFilter("");
                      setPageState({ key: "", page: 1, limit: PAGE_SIZE });
                    }}
                  >
                    Clear filters
                  </button>
                )}
              </div>
              <button type="button" className={styles.filterBtn} aria-controls="case-filters" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
                <span>{expanded ? "Hide filters" : "Filter and sort"}</span>
                <ChevronDown size={14} aria-hidden="true" className={styles.filterChevron} data-open={expanded ? "true" : "false"} />
              </button>
            </div>
            <div id="case-filters" hidden={!expanded}>
            {group !== "comments" && (
              <div
                className="preset-strip"
                role="group"
                aria-label="Triage presets"
              >
                {TRIAGE_PRESETS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    title={item.description}
                    aria-pressed={preset === item.id}
                    className={
                      preset === item.id ? "preset-chip active" : "preset-chip"
                    }
                    onClick={() => setPreset(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}

              <div className="tracker-filters">
                {group !== "comments" && <>
                  <select aria-label="Filter by calculation" value={method} onChange={e=>setMethod(e.target.value)}>
                    <option value="">Any calculation</option>
                    {available.map(({key,label,count})=><option key={key} value={key}>{label} ({count})</option>)}
                    {method && !available.some(item=>item.key===method) && <option value={method}>{methods[method as ProofMethod][0]} (0)</option>}
                  </select>
                  <select aria-label="Filter by review" value={review} onChange={e=>setReview(e.target.value)}>
                    <option value="">Any review history</option>
                    {Object.entries(reviewLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}
                  </select>
                </>}
                {group !== "comments" && (
                  <select aria-label="Filter by case type" value={kind} onChange={e => setKind(e.target.value as typeof kind)}>
                    <option value="all">All case types</option>
                    {Object.entries(EPISTEMIC_LABELS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                  </select>
                )}
                <select
                  hidden={group === "comments"}
                  aria-label="Filter by impact"
                  value={impactFilter}
                  onChange={(e) => setImpactFilter(e.target.value as ImpactFilter)}
                >
                  <option value="all">All impact</option>
                  <option value="high">High impact</option>
                  <option value="major">Major impact</option>
                  <option value="bounded">Bounded impact</option>
                  <option value="core">Core claim overturned</option>
                </select>
                <select
                  aria-label="Filter by journal"
                  value={journalFilter}
                  onChange={(e) => setJournalFilter(e.target.value)}
                >
                  <option value="">All journals ({journals.length})</option>
                  {journals.map((j) => (
                    <option key={j} value={j}>
                      {j}
                    </option>
                  ))}
                </select>
                <select
                  hidden={group === "comments"}
                  aria-label="Filter by status"
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as StatusFilter)
                  }
                >
                  <option value="all">All statuses</option>
                  <option value="unresolved">Unresolved</option>
                  {Object.entries(SHORT_STATUS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select>
                <select
                  hidden={group === "comments"}
                  aria-label="Sort findings"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortMode)}
                >
                  <option value="impact">Estimated impact</option>
                  <option value="unread">Unread first</option>
                  <option value="citations">Most cited</option>
                  <option value="velocity">Citations / year</option>
                  <option value="open">Awaiting review first</option>
                  <option value="verified">Most reported matches</option>
                  <option value="newest">Featured first</option>
                  <option value="year">Publication year</option>
                </select>
              </div>
            {group !== "comments" && <p style={{margin:"0 14px 12px",fontSize:14}}>
              {review && !allCases.some(c=>c.reviews) ? "Review history is unavailable. Clear the review filter to see saved findings." : "A review can agree or disagree. An independent human match means another person reproduced this result. The match applies only to that result."}
              {" "}<a href="/tools">Check your own numbers</a>
            </p>}
            <details className="impact-explainer" hidden={group === "comments"}>
              <summary>How impact tiers and sorting work</summary>
              <p>
                PubBug estimates how much a finding could change a conclusion. The ranking also weighs
                citations and possible effects on care or guidelines. A higher rank tells you where to
                look first. It doesn’t tell you whether the finding is correct.
              </p>
            </details>
            </div>
          </div>

          <div className="result-tools">
            <button type="button" onClick={async()=>{
              try {
                await navigator.clipboard.writeText(location.href);
                setCopy({key:searchKey,message:"Link copied"});
              } catch { setCopy({key:searchKey,message:"Copy the address from your browser."}); }
            }}>Copy search link</button>
            {matchingCases.length>0 && <button type="button" onClick={download}>Download {matchingCases.length} {matchingCases.length===1 ? "finding" : "findings"} (JSON)</button>}
            {matchingCases.length>0 && <button type="button" onClick={()=>{
              recordCount("random_click");
              const seen = readOpened(matchingCases.map(c=>({path:c.canonicalPath,hash:c.revisionHash,title:c.readingTitle})));
              const pool = matchingCases.filter(c=>!seen.has(c.canonicalPath));
              const pick = pool[Math.floor(Math.random()*pool.length)];
              if (pick) window.location.assign(pick.canonicalPath);
              else setCopy({key:searchKey,message:"You’ve opened all matching cases."});
            }}>Random unread</button>}
            {journalFilter && <button type="button" aria-pressed={journalFollowed} onClick={()=>{
              if (journalFollowed) following.save(journalKey);
              else if (following.save(journalKey, allCases.filter(x=>x.journal===journalFilter).map(x=>x.version))) recordCount("follow");
            }}>{journalFollowed ? `Following ${journalFilter}` : `Follow ${journalFilter}`}</button>}
            <a href="/?following=1">{followingUnread > 0 ? `Following (${followingUnread})` : "Following"}</a>
            <span role="status">{copy.key===searchKey && copy.message}</span>
          </div>
          {directId && (
            <div className="tracker-direct-bar">
              <span>
                Paper identifier <code>{directId}</code>
              </span>
              <a href={paperLink(directId)}>Open paper record</a>
            </div>
          )}

          <div className="tracker-list">
            {visibleCases.map((c) => {
              const isCommunityProof =
                c.origin === "community" && c.slug.startsWith("C-");
              const statusLabel =
                c.status === "reproduced" && c.reproductions > 1
                  ? `${SHORT_STATUS[c.status]} · ${c.reproductions}`
                  : c.status === "disputed" && c.challenges > 1
                    ? `${SHORT_STATUS[c.status]} · ${c.challenges}`
                    : SHORT_STATUS[c.status];
              return (
                <article
                  key={c.caseId + "-" + c.slug}
                  className="tracker-row"
                >
                  <span
                    className={statusDotClass(c.status)}
                    title={STATUS_LABELS[c.status]}
                    aria-hidden="true"
                  />
                  <div className="tracker-main">
                    <h3>
                      <a href={c.canonicalPath}>{c.readingTitle}</a>
                    </h3>
                    {c.lead && <p className="tracker-snippet">{c.lead.split("\n")[0]}</p>}
                    {c.change && <a href={c.canonicalPath+"#revision"}><strong>{c.change}</strong></a>}
                    {c.doi && <a className="case-source-link" href={paperLink(c.doi)}>{c.paperTitle || c.doi}</a>}
                    <div className="tracker-meta">
                      <span className="tracker-journal">
                        {c.journal}
                        {c.year > 0 ? ` · ${c.year}` : ""}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {c.category ||
                          EVIDENCE_LABELS[
                            c.evidenceBlocks[0]?.kind || "methods_text"
                          ]}
                      </span>
                      {c.proofMethod && c.category !== methods[c.proofMethod][0] && <span>· {methods[c.proofMethod][0]}</span>}
                      <span>{reviewLine(c.reviews)}</span>
                      {c.reviews && c.reviews.automated>0 && <span>· AI review</span>}
                      {c.pbId && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="tracker-id">{c.pbId}</span>
                        </>
                      )}
                      {c.origin === "community" && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{c.handle ? `@${c.handle}` : "Anonymous"}</span>
                        </>
                      )}
                      {c.commentCount > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>
                            {c.commentCount} case comment{c.commentCount === 1 ? "" : "s"}
                          </span>
                        </>
                      )}
                      {opened.has(c.canonicalPath) && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Read</span>
                        </>
                      )}
                    </div>
                    <div className="tracker-control result-actions">
                      <details>
                        <summary>What the check found</summary>
                        {c.lead && <p>{c.lead}</p>}
                        {c.boundary && <p>{c.boundary}</p>}
                        {c.response && <p><strong>Response</strong> · {c.response}</p>}
                        <p><strong>Where to look</strong> · {c.location}</p>
                        <div className="result-tools">
                          <a href={c.canonicalPath}>Read the finding</a>
                          {/^https?:\/\//i.test(c.source) && <a href={c.source} target="_blank" rel="noreferrer">Open source ↗</a>}
                          {c.eligible && <a href={c.path+"#verify"}>Verify or challenge</a>}
                        </div>
                      </details>
                      <QuickFollowButton
                        state={following}
                        item={c}
                        items={allCases}
                        className={following.list[c.path] ? "run watched" : "run"}
                      />
                      <FollowOptions state={following} item={c} items={allCases}/>
                    <details className="tracker-control">
                      <summary>Impact and citations</summary>
                      <div className="tracker-meta">
                        <span className={impactPillClass(c.impact.impactTier)}>
                          {IMPACT_TIER_LABELS[c.impact.impactTier]}
                        </span>
                        {c.impact.totalCitations !== null && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tracker-citations">
                              {formatCitationsShort(
                                c.impact.totalCitations,
                                c.impact.citationsPerYear,
                              )}
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>{DOMAIN_RISK_LABELS[c.impact.domainRisk]}</span>
                      </div>
                    </details>
                    </div>
                  </div>
                  {isCommunityProof && (
                    <div className="tracker-control">
                      <ReaderVote
                        number={Number(c.slug.slice(2))}
                        score={c.score}
                      />
                    </div>
                  )}
                  <span
                    className={statusPillClass(c.status) + " tracker-status"}
                  >
                    {statusLabel}
                  </span>
                </article>
              );
            })}

            {visibleComments.map(
              ({ number, comment, handle, created, score }) => {
                const isAuthor =
                  comment.kind === "author-response" || comment.authorDeclared;
                return (
                  <article
                    key={"d-" + number}
                    className={
                      isAuthor
                        ? "tracker-row tracker-row-author"
                        : "tracker-row"
                    }
                  >
                    <span
                      className={
                        isAuthor
                          ? "tracker-dot dot-author"
                          : "tracker-dot dot-note"
                      }
                      aria-hidden="true"
                    />
                    <div className="tracker-main">
                      <h3>
                        <a href={paperLink(comment.doi) + "#comment-" + number}>
                          {comment.meta?.paperTitle || comment.doi}
                        </a>
                      </h3>
                      <p className="tracker-snippet">
                        <b>{comment.location}</b> · {comment.body.slice(0, 160)}
                        {comment.body.length > 160 ? "…" : ""}
                      </p>
                      <div className="tracker-meta">
                        <span className="tracker-id">D-{number}</span>
                        <span aria-hidden="true">·</span>
                        <span>{commentKinds[comment.kind] || "Comment"}</span>
                        <span aria-hidden="true">·</span>
                        <span>{handle ? `@${handle}` : "Anonymous"}</span>
                        <span aria-hidden="true">·</span>
                        <span>{new Date(created).toISOString().slice(0, 10)}</span>
                      </div>
                    </div>
                    <span
                      className={
                        (isAuthor ? "pill pill-author" : "pill") +
                        " tracker-status"
                      }
                    >
                      {commentKinds[comment.kind] || "Note"}
                    </span>
                    <div className="tracker-control">
                      <ReaderVote number={number} score={score} />
                    </div>
                  </article>
                );
              },
            )}

            {!matchingCases.length && !matchingComments.length && (
              <div className="tracker-empty">
                <p>
                  {group === "comments" ? "No discussion posts match." : "No findings match."}{" "}
                  {query.trim() && <a href={"/passed?q=" + encodeURIComponent(query.trim())}>Search papers with passed checks</a>}
                  {directId && (
                    <>
                      {" "}
                      You can{" "}
                      <a
                        href={
                          "/studio?q=" + encodeURIComponent(directId) + "#load"
                        }
                      >
                        load this paper in Studio
                      </a>{" "}
                      or <a href={paperLink(directId)}>open the paper record</a>.
                    </>
                  )}
                </p>
              </div>
            )}
          </div>

          {endIndex < totalMatches && (
            <div className="tracker-more">
              <button
                type="button"
                className="run"
                onClick={() =>
                  setPageState({
                    key: searchKey,
                    page: activePage,
                    limit: activeLimit + PAGE_SIZE,
                  })
                }
              >
                Show {Math.min(PAGE_SIZE, totalMatches - endIndex)} more{" "}
                {group === "comments" ? "posts" : "findings"}
              </button>
            </div>
          )}
          {totalPages > 1 && (
            <nav
              aria-label="Case pages"
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "center",
                gap: "6px",
                padding: "12px 16px",
                borderTop: "1px solid var(--line)",
                maxWidth: "100%",
                boxSizing: "border-box",
              }}
            >
              {activePage > 1 && (
                <a
                  href={pageHref(activePage - 1)}
                  rel="prev"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    minHeight: "34px",
                    padding: "4px 10px",
                    borderRadius: "6px",
                    border: "1px solid var(--line)",
                    background: "var(--surface)",
                    color: "var(--ink)",
                    fontSize: "13px",
                    fontWeight: 500,
                    textDecoration: "none",
                  }}
                >
                  ← Previous
                </a>
              )}
              {paginationPages(activePage, totalPages).map((entry) =>
                typeof entry === "string" ? (
                  <span
                    key={entry}
                    aria-hidden="true"
                    style={{
                      padding: "4px 6px",
                      color: "var(--dim)",
                      fontSize: "13px",
                    }}
                  >
                    …
                  </span>
                ) : (
                  <a
                    key={entry}
                    href={pageHref(entry)}
                    aria-current={entry === activePage ? "page" : undefined}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      minWidth: "34px",
                      minHeight: "34px",
                      padding: "4px 10px",
                      borderRadius: "6px",
                      border:
                        entry === activePage
                          ? "1px solid var(--action)"
                          : "1px solid var(--line)",
                      background:
                        entry === activePage
                          ? "var(--action)"
                          : "var(--surface)",
                      color:
                        entry === activePage
                          ? "var(--action-ink)"
                          : "var(--ink)",
                      fontSize: "13px",
                      fontWeight: entry === activePage ? 600 : 500,
                      textDecoration: "none",
                    }}
                  >
                    {entry}
                  </a>
                ),
              )}
              {activePage < totalPages && (
                <a
                  href={pageHref(activePage + 1)}
                  rel="next"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    minHeight: "34px",
                    padding: "4px 10px",
                    borderRadius: "6px",
                    border: "1px solid var(--line)",
                    background: "var(--surface)",
                    color: "var(--ink)",
                    fontSize: "13px",
                    fontWeight: 500,
                    textDecoration: "none",
                  }}
                >
                  Next →
                </a>
              )}
            </nav>
          )}
        </div>

      </section>
    </>
  );
}
