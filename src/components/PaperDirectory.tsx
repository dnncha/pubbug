"use client";
import { checkNames } from "@/lib/domain/scan-check-names";
import dynamic from "next/dynamic";
import { PreprintExample, PreprintHero } from "./PreprintHero";
import { ManuscriptStart } from "./ManuscriptStart";
import type { Start } from "@/app/author-review/quick";
import { HomeChecker } from "./HomeChecker";
import { FollowNavigation } from "./FollowNavigation";
import { SearchDiscovery, useDiscovery } from "./SearchDiscovery";
import { TitleLookup } from "./TitleLookup";
import { acceptsPaper, looksLikeClaim, paperFilters, readPaperFilter, type PaperFilter } from "@/lib/domain/directory-state";
import { Following, Investigation } from "./Investigation";
import type { FindingObservation, FindingTypeId } from "@/lib/domain/finding-types";
import { useHomeFeed } from "./useHomeFeed";
import type { ObservationState } from "./Discovery";
import { Findings, type Finding } from "./Findings";
import { reviewSummary } from "@/lib/domain/review-summary-pure";
import { count } from "@/lib/participation";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Search, X, ChevronRight, ArrowLeft, CheckCircle2 } from "lucide-react";
import { directPaper, searchIdentifier } from "@/lib/domain/paper-id-search";
import type { PaperRow } from "@/lib/domain/paper-directory";
import { findingRows, instantSearch, prepareSearch } from "@/lib/domain/instant-search";
import { alternatives, normalizeWords, searchTerms } from "@/lib/domain/paper-search";
import { SCAN_SUITE_ORDER } from "@/lib/domain/scan-registry";
import type { ScanIndexStats, ScannedPaperRecord } from "@/lib/scan-index";
import { paperLink } from "@/lib/community-meta";
import styles from "./Directory.module.css";
import { LungFeature } from "./LungFeature";

const AuditDesk = dynamic(() => import("./AuditDesk").then(m=>m.AuditDesk), {
  ssr:false,
  loading: () => <p role="status">Opening private review…</p>,
});

const AuthorReview = dynamic(() => import("@/app/author-review/AuthorReview"), {
  loading: () => <p role="status">Opening manuscript checker…</p>,
});

const EMPTY_OBSERVATIONS: FindingObservation[] = [];
const EMPTY_ROWS: PaperRow[] = [];

export function PaperDirectory({
  checkClaim,
  browsePapers,
  scanStats,
  coverage,
  weekly,
  following,
  findings,
  observations,
  observationCounts,
  preview,
  initialFilter,
  initiallyHidden,
  initialExample,
  initial,
  live,
}: {
  checkClaim: boolean;
  browsePapers: boolean;
  scanStats?: ScanIndexStats | undefined;
  coverage: React.ReactNode;
  weekly: { slug: string; question: string } | null;
  following: boolean;
  findings: Finding[];
  observations?: FindingObservation[] | undefined;
  observationCounts?: Partial<Record<FindingTypeId, number>> | undefined;
  preview?: PaperRow[] | undefined;
  initialFilter: PaperFilter;
  initiallyHidden: boolean;
  initialExample: number;
  initial: string;
  live: boolean;
}) {
  const [paragraph, setParagraph] = useState(false);
  const [start, launch] = useState<Start>();
  const [audit,show] = useState(checkClaim);
  const [query, setQuery] = useState(initial);
  const [submitted, setSubmitted] = useState(Boolean(initial.trim()));
  const [isReport, markClaim] = useState(() => looksLikeClaim(initial));
  const [blind,hideFindings] = useState(initiallyHidden);
  const [example, setExample] = useState(initialExample);
  const [filter, setFilter] = useState(initialFilter);
  const [limit, setLimit] = useState(12);
  const feed = useHomeFeed(findings);
  const [browse, setBrowse] = useState(browsePapers || Boolean(initial.trim()));
  const [scanHits, setScanHits] = useState<{ query: string; total: number; corrections?: string[]; failed?: boolean; papers: ScannedPaperRecord[] } | null>(null);
  const [loadedRows, setLoadedRows] = useState<PaperRow[] | undefined>(undefined);
  const [rowsError, setRowsError] = useState(false);
  const loadedRowsRef = useRef<PaperRow[] | undefined>(undefined);
  const rowsFetchRef = useRef<Promise<PaperRow[]> | null>(null);
  const [loadedObservations, setLoadedObservations] = useState<FindingObservation[]>(
    observations ?? EMPTY_OBSERVATIONS,
  );
  const [observationState, setObservationState] = useState<ObservationState>(observationCounts ? "idle" : "ready");
  const obsLoadedRef = useRef(!observationCounts);
  const obsFetchRef = useRef<Promise<void> | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const byCase = useMemo(() => new Map(findings.map(item=>[item.caseId,item])), [findings]);
  const matches = useCallback((row:PaperRow) => row.caseIds.flatMap(key=>{
    const item = byCase.get(key);
    return item ? [item] : [];
  }), [byCase]);
  const readyIndex = useRef<ReturnType<typeof instantSearch> | undefined>(undefined);
  const [prepared,setPrepared] = useState<ReturnType<typeof instantSearch>>();
  const ensureRows = useCallback((): Promise<PaperRow[]> => {
    if (loadedRowsRef.current) return Promise.resolve(loadedRowsRef.current);
    if (rowsFetchRef.current) return rowsFetchRef.current;
    setRowsError(false);
    rowsFetchRef.current = (async () => {
      try {
        const res = await fetch("/api/home-data?part=rows", { signal: AbortSignal.timeout(12000) });
        if (!res.ok) {
          setRowsError(true);
          return EMPTY_ROWS;
        }
        const data = (await res.json()) as { rows?: PaperRow[] };
        if (!Array.isArray(data.rows)) throw Error();
        const next = data.rows;
        const index = await prepareSearch(next,matches);
        readyIndex.current=index;
        setPrepared(index);
        loadedRowsRef.current = next;
        setLoadedRows(next);
        setRowsError(false);
        return next;
      } catch {
        setRowsError(true);
        return EMPTY_ROWS;
      } finally {
        rowsFetchRef.current = null;
      }
    })();
    return rowsFetchRef.current;
  }, [matches]);

  useEffect(()=>{
    const connection = (navigator as Navigator & {connection?:{saveData?:boolean}}).connection;
    if (!following && !checkClaim && !connection?.saveData) void ensureRows();
  },[following,checkClaim,ensureRows]);

  const ensureObservations = useCallback(() => {
    if (obsLoadedRef.current || obsFetchRef.current) return;
    setObservationState("loading");
    obsFetchRef.current = (async () => {
      try {
        const res = await fetch("/api/home-data?part=observations", { signal: AbortSignal.timeout(12000) });
        if (!res.ok) throw Error();
        const data = (await res.json()) as { observations?: FindingObservation[] };
        if (!Array.isArray(data.observations)) throw Error();
        obsLoadedRef.current = true;
        setLoadedObservations(data.observations);
        setObservationState("ready");
      } catch {
        setObservationState("failed");
      } finally {
        obsFetchRef.current = null;
      }
    })();
  }, []);

  useEffect(() => {
    if (!loadedRows && !rowsError && (browse || audit || Boolean(query.trim()))) {
      void ensureRows();
    }
  }, [loadedRows, rowsError, browse, audit, query, ensureRows]);

  const id = searchIdentifier(query);
  const trimmedQuery = id && /^https?:\/\//i.test(query.trim()) ? query.trim().split(/[?#]/)[0] ?? id : query.trim();
  const publicId = id && /^https?:\/\/\S+$/i.test(trimmedQuery) ? trimmedQuery : id;
  const sharedQuery = isReport ? "" : publicId || (submitted ? trimmedQuery : "");
  const searching = browse || Boolean(trimmedQuery);
  const wasSearching = useRef(searching);
  useLayoutEffect(() => {
    if (searching !== wasSearching.current && document.activeElement === input.current) {
      if (searching) window.scrollTo({ top: 0, behavior: "instant" });
      else input.current?.scrollIntoView({ block: "nearest", behavior: "instant" });
    }
    wasSearching.current = searching;
  }, [searching]);

  useEffect(() => {
    if (audit || start) return;
    const url = new URL(window.location.href);
    const fields = {
      q: sharedQuery,
      paperFilter: filter === "all" ? "" : filter,
      hide: blind ? "1" : "",
      papers: browse ? "1" : "",
      example: example ? String(example) : "",
    };
    for (const [key, value] of Object.entries(fields)) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    if (url.href !== window.location.href) window.history.replaceState(window.history.state, "", url);
  }, [sharedQuery, browse, blind, filter, example, audit, start]);

  const activeRows = useMemo(() => loadedRows ?? (preview && query === initial && filter === initialFilter ? preview : findingRows(findings)), [loadedRows, preview, query, initial, filter, initialFilter, findings]);
  const directoryIndex = useMemo(()=>prepared ?? instantSearch(activeRows,matches),[prepared,activeRows,matches]);
  const searchRows = directoryIndex.search;
  const rowsLoading = !loadedRows && !rowsError && (browse || Boolean(query.trim()));
  useEffect(() => {
    function focusSearch(event:KeyboardEvent) {
      if (audit || start || event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey) return;
      if (event.target instanceof Element && event.target.closest("input,textarea,select,[contenteditable]")) return;
      if (event.key === "/" && !event.ctrlKey && !event.metaKey) {
        event.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    }
    document.addEventListener("keydown",focusSearch);
    return () => document.removeEventListener("keydown",focusSearch);
  },[audit, start]);
  const ranked = useMemo(() => {
    if (id) return { rows: activeRows.filter(row => row.identifiers.includes(id.toLowerCase())), corrections: [] };
    return query.trim() ? searchRows(query) : { rows: activeRows, corrections: [] };
  }, [activeRows, searchRows, query, id]);
  const results = useMemo(() => ranked.rows.filter(row => id || acceptsPaper(row, filter)), [ranked, filter, id]);
  const direct = directPaper(query, results, id);
  function editQuery(value: string) {
    const reference = /^https?:\/\/\S+$/i.test(value.trim()) && searchIdentifier(value);
    const claim = Boolean(value.trim()) && ((isReport && !reference) || looksLikeClaim(value));
    if (value.trim() && !claim) {
      count("searching");
      void ensureRows();
    }
    setSubmitted(false);
    markClaim(claim);
    setQuery(value);
    setLimit(12);
  }
  function rememberSearch() {
    if (sharedQuery || isReport || !trimmedQuery) return;
    const url = new URL(window.location.href);
    url.searchParams.set("q", trimmedQuery);
    window.history.replaceState(window.history.state, "", url);
  }
  function clearSearch() {
    editQuery("");
  }
  function reset() {
    clearSearch();
    setBrowse(false);
    hideFindings(false);
    setFilter("all");
  }
  function returnToFeed() {
    reset();
    input.current?.focus();
  }
  function browseResults(skipFetch = false) {
    if (!skipFetch) void ensureRows();
    setBrowse(true);
    requestAnimationFrame(() => document.getElementById("papers")?.focus());
  }
  const [draft,setDraft] = useState<string | null>(checkClaim ? "" : null);
  const [unsaved,protect] = useState(false);
  function review(value:string) {
    if (unsaved && draft!==value && !window.confirm("Replace your current review? Unsaved notes will be lost.")) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("q");
    url.searchParams.set("claim", "1");
    window.history.replaceState(window.history.state, "", url);
    void ensureRows();
    setDraft(value);
    show(true);
    requestAnimationFrame(()=>document.getElementById("audit-input")?.focus());
  }
  function back(dirty:boolean){
    const url = new URL(window.location.href);
    if (url.searchParams.has("claim")) {
      url.searchParams.delete("claim");
      window.history.replaceState(window.history.state, "", url);
    }
    protect(dirty);
    reset();
    show(false);
    requestAnimationFrame(()=>input.current?.focus());
  }
  const knownPaper = Boolean(direct && results.length);
  const searchScans = !audit && !start && sharedQuery.length >= 2 && !blind && !knownPaper &&
    (filter === "all" || !!id) && !/^(?:pb-|bsn-)/i.test(trimmedQuery) && (!id || !!loadedRows);
  useEffect(() => {
    if (!searchScans) {
      return;
    }
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const res = await fetch(
            "/api/scans?q=" + encodeURIComponent(id || trimmedQuery) + "&limit=6&sort=relevance",
            { signal: ctrl.signal },
          );
          if (!res.ok) throw Error();
          const data = (await res.json()) as {
            total: number;
            corrections?: string[];
            papers: ScannedPaperRecord[];
          };
          if (!ctrl.signal.aborted) {
            setScanHits({
              query: trimmedQuery,
              total: data.total,
              corrections: data.corrections ?? [],
              papers: data.papers,
            });
          }
        } catch {
          if (!ctrl.signal.aborted) setScanHits({ query: trimmedQuery, total: 0, papers: [], failed: true });
        }
      })();
    }, 80);
    return () => {
      window.clearTimeout(timer);
      ctrl.abort();
    };
  }, [trimmedQuery, searchScans, id]);
  const activeScanHits =
    searchScans && scanHits && scanHits.query === trimmedQuery
      ? scanHits
      : null;
  const matchedRowIds = new Set(results.flatMap((row) => row.identifiers));
  const filteredScanPapers = activeScanHits
    ? activeScanHits.papers.filter((p) => {
        const keys = [p.doi.toLowerCase(), p.pmcid.toLowerCase(), p.pmid ? "pmid:" + p.pmid : ""].filter(Boolean);
        return !keys.some((k) => matchedRowIds.has(k));
      })
    : [];
  const waiting = searchScans && !activeScanHits;
  const scanOnly = !results.length && filteredScanPapers.length > 0;
  const citationRequest = !!id && /^(?:who (?:has )?cited|citations?|replications?|contrasts?|conflicts?)\b/i.test(trimmedQuery);
  const discoveryQuery = !blind && !isReport && !audit && !start && filter==="all" &&
    trimmedQuery.length>=3 && trimmedQuery.length<=180 ? (citationRequest ? trimmedQuery : id || trimmedQuery) : "";
  const canDiscover = Boolean(sharedQuery) && (!citationRequest || submitted);
  const discovery = useDiscovery(discoveryQuery, !results.length, directoryIndex.preview, canDiscover);
  const exploring = canDiscover && !!discoveryQuery && !id && !results.length && !scanOnly && discovery.data===undefined;
  const papersView = discovery.view==="Papers";
  const corrections = scanOnly ? activeScanHits?.corrections : ranked.corrections;
  const highlightTerms = !id && trimmedQuery && trimmedQuery.length <= 240
    ? [...searchTerms(trimmedQuery).flatMap(alternatives), ...(corrections ?? []), ...(activeScanHits?.corrections ?? [])]
    : [];
  function byline(row: PaperRow) {
    if (!row.authors?.length) return row.citations?.join(" · ");
    const names = row.authors;
    const matched = names.filter(name => normalizeWords(name).split(" ").some(word =>
      highlightTerms.some(t => t === word || (t.length >= 3 && word.startsWith(t)))));
    if (matched.length && names.length>3) return "Matching names · " + matched.join(", ");
    const visible = names.slice(0,3);
    return visible.join(", ") + (names.length > visible.length ? " and " + (names.length - visible.length) + " more" : "");
  }
  function highlight(title: string) {
    if (!highlightTerms.length) return title;
    const parts = [];
    let cursor = 0;
    for (const match of title.matchAll(/[\p{L}\p{N}’']+/gu)) {
      const word = normalizeWords(match[0]);
      if (!highlightTerms.some(t => word === t || (t.length >= 3 && !/\d/.test(t) && word.startsWith(t)))) continue;
      parts.push(title.slice(cursor, match.index), <mark key={match.index}>{match[0]}</mark>);
      cursor = match.index + match[0].length;
    }
    parts.push(title.slice(cursor));
    return parts;
  }
  function navigateHits(event: React.KeyboardEvent<HTMLAnchorElement>) {
    if (event.key === "Escape") input.current?.focus();
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const hits = Array.from(document.querySelectorAll<HTMLAnchorElement>("#papers a[data-paper-hit]"));
    const next = hits.indexOf(event.currentTarget) + (event.key === "ArrowDown" ? 1 : -1);
    if (next < 0) input.current?.focus();
    else hits[next]?.focus();
  }
  const action = isReport ? "Check claim" : blind ? "Show papers" : direct && !citationRequest ? "Open paper" : query.trim() && submitted ? "Show results" : "Search";
  return (
    <>
    {start && <AuthorReview start={start} close={() => launch(undefined)}/>}
    <div hidden={!!start} className={styles.directory}>
      {draft !== null && <div hidden={!audit}><AuditDesk key={draft} initial={draft} rows={activeRows} items={findings} close={back}/></div>}
      {(!checkClaim || !audit) && <div hidden={audit}>
      <div className={styles.introGrid} data-home={!searching && !following}>
      {!following && !searching && <PreprintHero/>}
      <section className={styles.finder}>
        {searching ? <div className={styles.finderHeading}>
          <h1>{isReport ? "Check a claim" : "Find a paper"}</h1>
          <button type="button" className={styles.back} onClick={returnToFeed} aria-label={following ? "Back to Following" : "Back to findings"}>
            <ArrowLeft size={16} aria-hidden="true"/>{following ? "Following" : "Findings"}
          </button>
        </div> : following ? <h1>Following</h1> : <h2>Find a paper</h2>}
        {following && !searching && <p>New findings and corrections for your topics in this browser.</p>}
        <form role="search" onPointerEnter={() => { void ensureRows(); }} onSubmit={async event => {
          event.preventDefault();
          if (isReport) {review(query);return;}
          const term = query.trim();
          rememberSearch();
          setSubmitted(true);
          const pending = !loadedRows && term && (!direct || blind) ? await ensureRows() : null;
          const current = pending ? (id ? pending : readyIndex.current?.search(term).rows ?? results) : results;
          if (term !== input.current?.value.trim()) return;
          const destination = directPaper(term, current, id);
          if (term) count(current.length ? "paper_search" : "no_match");
          if (destination && !citationRequest && !blind) window.location.assign(paperLink(destination));
          else browseResults(Boolean(!loadedRows && term));
        }}>
          <Search size={21} aria-hidden="true"/>
          <input ref={input} aria-keyshortcuts="/ ArrowDown" onKeyDown={event => {
            if (event.key !== "ArrowDown" || event.nativeEvent.isComposing) return;
            const first = document.querySelector<HTMLAnchorElement>("#papers a[data-paper-hit]");
            if (first) {
              event.preventDefault();
              first.focus();
            }
          }} onFocus={() => { void ensureRows(); }} onPaste={event => {
            const value = event.clipboardData.getData("text");
            if (value.length <= 100000 && value.trim().includes("\n") && (looksLikeClaim(value) || !searchIdentifier(value))) {
              event.preventDefault();
              review(value);
            }
          }} type="search" aria-label="Find a paper" aria-describedby={searching || following ? undefined : "search-privacy"} placeholder="Title, author or DOI" autoComplete="off"
          value={query} onChange={event => editQuery(event.target.value)} />
          {query && <button type="button" className={styles.clear} aria-label="Clear search" onClick={()=>{clearSearch(); input.current?.focus();}}><X size={17}/></button>}
          <button className={styles.searchAction} type="submit">{action}</button>
        </form>
        {!searching && !following && <>
        <p id="search-privacy" className={styles.hint}>PubBug looks up paper IDs as you type. Other words stay here until you search or open a match.</p>
        <div className={styles.tools}>
          <button type="button" onMouseEnter={() => { void ensureRows(); }} onFocus={() => { void ensureRows(); }} onClick={()=>review(draft || "")}>{draft !== null ? "Resume review" : "Check a claim"}</button>
          <button type="button" onMouseEnter={() => { void ensureRows(); }} onFocus={() => { void ensureRows(); }} onClick={() => browseResults()}>All papers</button>
          <a href="/discussions">Discussions</a>
          <a href="/tools">More tools</a>
        </div></>}
      </section>
      {!following && !searching && <PreprintExample version={example} select={setExample}/>}
      </div>
      {!following && !searching && <ManuscriptStart launch={launch} openParagraph={() => {
        setParagraph(true);
        requestAnimationFrame(() => document.getElementById("draft-check")?.focus());
      }}/>}
      {!following && paragraph && <div hidden={searching}>
        <section className={styles.author} aria-labelledby="draft-check">
          <h2 id="draft-check" tabIndex={-1}>Check a results section</h2>
          <HomeChecker/>
          <div className={styles.draftLinks}>
            <a href="/author-review">Check a full draft</a>
            <a href="/notebook">Private notebook</a>
            <a href="/ci">GitHub Actions</a>
          </div>
        </section>
      </div>}
      {!searching ? following ? <><FollowNavigation active="topics"/><Following items={findings} live={live}/></> : <>
        <a href="/great-ai-audit" className={styles.auditLink}>Great AI Audit findings →</a>
        <LungFeature home/>
        <Findings
          feed={feed}
          weekly={weekly}
          items={findings}
          observations={loadedObservations}
          observationCounts={observationCounts}
          loadObservations={ensureObservations}
          observationState={observationState}
          live={live}
        />
        {scanStats && scanStats.totalPapers > 0 && (
          <section className={styles.scanStrip} aria-label="Automated scan index overview">
            <div className={styles.scanStripHead}>
              <div>
                <span className={styles.scanEyebrow}>Automated scan index</span>
                <h2>{scanStats.totalPapers.toLocaleString("en-US")} papers passed automated checks</h2>
                <p>
                  Open tables, spreadsheets, or figures raised no flags in these checks. Passing does not mean a study is error-free.
                </p>
              </div>
              <a className={styles.scanCta} href="/scans">Browse scanned papers</a>
            </div>
            <div className={styles.scanSuites}>
              {SCAN_SUITE_ORDER.map((sid) => {
                const st = scanStats.bySuite[sid];
                if (!st || st.passedCount === 0) return null;
                return (
                  <a key={sid} className={styles.scanSuitePill} href={"/scans?suite=" + encodeURIComponent(sid)}>
                    <CheckCircle2 size={14} aria-hidden="true" />
                    <strong>{checkNames[sid]}</strong>
                    <span>{st.passedCount.toLocaleString("en-US")}</span>
                  </a>
                );
              })}
            </div>
          </section>
        )}
        {coverage}
        <Investigation items={findings} live={live}/>
      </> : <section id="papers" tabIndex={-1} aria-label="Paper records" onClickCapture={event => {
        if (event.target instanceof Element && event.target.closest("a[data-paper-hit]")) rememberSearch();
      }}>
        {isReport ? <div className={styles.empty}>
          <p>You can check this passage in your browser without sending it to the paper search.</p>
          <p>Looking for a paper? Clear the field and enter its title or DOI.</p>
          {trimmedQuery.length <= 300 && !/^https?:/.test(trimmedQuery) && <details>
            <summary>Search for this text as a title</summary>
            <p>This puts the text in the web address and sends it to PubBug.</p>
            <button type="button" onClick={() => { markClaim(false); setSubmitted(true); }}>Search published titles</button>
          </details>}
        </div> : <>
        <SearchDiscovery key={discoveryQuery} {...discovery} navigate={navigateHits}/>
        {papersView && <>
        <div className={styles.bar}>
          <h2 aria-live="polite">{rowsLoading && !results.length ? "Searching papers…" : rowsError && !results.length ? "Could not load papers" : scanOnly ? "Scanned papers" : !results.length ? waiting ? "Searching scans…" : exploring ? "Searching findings…" : id ? blind ? "No independent check yet" : "No case or discussion yet" : trimmedQuery && !submitted ? "No local matches" : "No matching papers" : results.length + (results.length === 1 ? " paper" : " papers")}</h2>
          <label className={styles.blind}>
            <input type="checkbox" checked={blind} onChange={event=>hideFindings(event.target.checked)}/>
            Hide findings while I check
          </label>
          {!blind && !id && !trimmedQuery && <a className={styles.passed} href="/scans">Scan index</a>}
          {!id && (!trimmedQuery || results.length > 0 || filter !== "all") && <div className={styles.filters} role="group" aria-label="Filter papers">
            {Object.entries(paperFilters).map(([key, name]) =>
              <button key={key} type="button" aria-pressed={key === filter} onClick={() => {setFilter(readPaperFilter(key)); setLimit(12);}}>{name}</button>
            )}
          </div>}
        </div>
        {!id && !blind && trimmedQuery && (submitted || results.length > 0) && <div className={styles.resultTools}>
          <a href={"/discussions/search?q=" + encodeURIComponent(trimmedQuery.slice(0,240))}>Search discussions →</a>
          {!waiting && !activeScanHits?.failed && !filteredScanPapers.length && <a href={"/scans?q=" + encodeURIComponent(trimmedQuery)}>Search scanned papers</a>}
        </div>}
        {!!corrections?.length && !blind && <p className={styles.correction} role="status">Close matches for <strong>{corrections.join(", ")}</strong></p>}
        {activeScanHits?.failed && <p role="status">Couldn’t load scanned papers. <a href={"/scans?q=" + encodeURIComponent(trimmedQuery)}>Try the scan index</a></p>}
        {!live && <p role="status">Saved records only. Live reviews offline.</p>}
        {results.slice(0,limit).map(row => (
          <article key={row.id} className={styles.paperResult}>
          <a href={blind ? "/second-reading?q="+encodeURIComponent(row.id) : paperLink(row.id)} className={styles.row} data-paper-hit onKeyDown={navigateHits}>
            <span className={styles.journal}>{row.journal || "Paper record"}{row.year > 0 && <small>{row.year}</small>}</span>
            <span>
              <strong>{highlight(row.title)}</strong>
              {id && row.id.startsWith("10.") && <small className={styles.identifier}>DOI {row.id}</small>}
              {trimmedQuery && (row.authors || row.citations) && <small title={row.authorSource}>{highlight(byline(row) ?? "")}</small>}
              {row.observations?.length && !blind ? <span className={styles.question}>{row.observations[0]}</span> : !row.observations && !row.titles.length && <span className={styles.question}>Paper discussion</span>}
            </span>
            <span className={styles.count}>
              {(!row.observations || row.questions.length > 0) && <>{row.questions.length} {row.questions.length === 1 ? "case" : "cases"}</>}
              {row.observations && <small>{row.observations.length} {row.observations.length === 1 ? "observation" : "observations"}</small>}
              {row.comments > 0 && <small>{row.comments} {row.comments === 1 ? "comment" : "comments"}</small>}
            </span>
            <ChevronRight size={18} aria-hidden="true"/>
          </a>
          {!blind && trimmedQuery && row.id.startsWith("10.") && <a className={styles.worksheet} href={"/citations?id="+encodeURIComponent(row.id)}>Citation map →</a>}
          {!blind && !id && <a className={styles.worksheet} href={paperLink(row.id)+"?ask=1#compose-comment"}>Ask about this paper →</a>}
          {[...new Set(matches(row))].map((item,index)=><div key={item.path} className={styles.readChoice}>
            {!blind && <a className={styles.resultLink} href={item.path}>
              <span>{item.match ? reviewSummary(item.standing ?? null, true) : item.status}</span>{item.title}
            </a>}
            {row.id.toLowerCase()===item.doi.toLowerCase() && <a className={styles.worksheet} href={"/second-reading/"+encodeURIComponent(item.caseId)}>
              {row.questions.length>1 ? "Check result "+(index+1)+" privately" : "Check privately"} →
            </a>}
            {blind && row.id.toLowerCase()!==item.doi.toLowerCase() && <span>Related paper · <a href={"/second-reading?q=" + encodeURIComponent(item.doi)}>Check privately</a></span>}
          </div>)}
          </article>
        ))}
        {id && !blind && <div className={styles.resultTools}>
          <a href={paperLink(id)+"?ask=1#compose-comment"}>Ask about this paper →</a>
          {!/^PMC/i.test(id) && <button type="button" onClick={()=>{
            try { sessionStorage.setItem("pubbug-scan-once",id); } catch {}
            window.location.assign("/validate?q="+encodeURIComponent(id));
          }}>Run checks</button>}
          <a href={"/discussions/search?q=" + encodeURIComponent(id.slice(0,240))}>Search discussions →</a>
        </div>}
        {waiting && results.length > 0 && <p role="status">Searching scanned papers…</p>}
        {activeScanHits && filteredScanPapers.length > 0 && !blind && (
          <section className={styles.scanMatches} aria-label="Passed automated scans">
            <div className={styles.scanMatchesHead}>
              <strong>
                <CheckCircle2 size={16} aria-hidden="true" />
                {activeScanHits.total.toLocaleString("en-US")} {activeScanHits.total === 1 ? "paper" : "papers"} passed automated scans
              </strong>
              <a href={"/scans?q=" + encodeURIComponent(trimmedQuery)}>
                All results
              </a>
            </div>
            {filteredScanPapers.map((paper) => (
              <div key={paper.paperKey} className={styles.scanMatchRow}>
                <a href={paperLink(paper.paperKey) + "#scans"} className={styles.scanMatchLink} data-paper-hit onKeyDown={navigateHits}>
                  <span className={styles.scanMatchMeta}>
                    {[paper.journal || "Published article", paper.year > 0 ? String(paper.year) : "", paper.doi || paper.pmcid]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  <strong>{highlight(paper.title)}</strong>
                  <span className={styles.scanMatchPills}>
                    {paper.scans.map((pass) => (
                      <span
                        key={pass.suiteId}
                        className={styles.scanPillOk}
                      >
                        <CheckCircle2 size={12} aria-hidden="true" />
                        {checkNames[pass.suiteId]}
                      </span>
                    ))}
                  </span>
                </a>
              </div>
            ))}
          </section>
        )}
        {id && !blind && !waiting && !activeScanHits?.failed && filteredScanPapers.length === 0 && (
          <p><a href={"/scans?q=" + encodeURIComponent(trimmedQuery)}>Search scanned papers</a></p>
        )}
        {rowsLoading ? <p role="status">Loading more papers…</p> : rowsError ? <div role="alert" className={styles.empty}>
          <p>Could not load papers. <button type="button" onClick={() => { void ensureRows(); }}>Retry</button></p>
        </div> : !results.length && !scanOnly && !waiting && !exploring && <div className={styles.empty}>
          {id && blind ? <p>Findings are hidden for <strong>{id}</strong>. Try another identifier or turn off “Hide findings while I check” to look up this paper.</p>
            : id ? <p>No record for <strong>{id}</strong> yet. <a href={paperLink(id)}>Look up this paper</a> for notices or to start a check.</p>
            : filter !== "all" ? <p>Try another filter or <button type="button" onClick={()=>setFilter("all")}>search all papers</button>.</p>
            : <>
              <p>{trimmedQuery && !submitted && !blind ? "Press Search to include scanned papers and related studies." : "Try a surname, fewer words, a DOI or a PubMed ID."}</p>
              {query.trim() && <button type="button" className="run" onClick={()=>review(query)}>Check as a claim</button>}

            </>}
        </div>}
        </>}
        {!id && !blind && trimmedQuery.length >= 4 && trimmedQuery.length <= 300 && <div className={styles.empty}>
          <TitleLookup key={query} query={trimmedQuery}/>
        </div>}
        {papersView && results.length > limit && <button className="run" onClick={() => setLimit(limit + 12)}>More papers</button>}
        </>}
      </section>}
      </div>}
    </div>
    </>
  );
}
