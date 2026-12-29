import { publicSource } from "./audit-desk";
import type { PaperRow } from "./paper-directory";
import { searchIdentifier } from "./paper-id-search";

export const paperFilters = {
  all: "All papers",
  multiple: "Several cases",
  open: "Awaiting review",
  disputed: "Disputed",
} as const;

export type PaperFilter = keyof typeof paperFilters;

export function readPaperFilter(value: unknown): PaperFilter {
  return typeof value === "string" && Object.hasOwn(paperFilters, value) ? value as PaperFilter : "all";
}

export function acceptsPaper(row: PaperRow, filter: PaperFilter) {
  switch (filter) {
    case "all": return true;
    case "multiple": return row.questions.length >= 2;
    case "open": return row.open > 0;
    case "disputed": return row.disputed > 0;
  }
}

export function looksLikeClaim(input: string) {
  const value = input.trim().normalize("NFKC");
  if (!value) return false;
  if (publicSource(value) || /\d[\d,.]*\s+(?:of|out of)\s+\d|(?:^|[\s(])\d+\s*\/\s*\d+(?=[\s,.)]|$)|\d\s*%|\bp\s*[<=>≤≥]\s*\.?\d/i.test(value)) return true;
  return !searchIdentifier(value) && (/^https?:\/\//i.test(value) || /[.!?]\s+[A-Z]|[\r\n]/.test(value) || value.length > 180);
}
