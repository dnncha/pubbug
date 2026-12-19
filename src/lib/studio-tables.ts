import type { Proof } from "./proof";

const roles = {
  count: /^(?:count|numerator|events|responders|successes)$/i,
  total: /^(?:total|denominator|group size|sample size|total n|n total)$/i,
  percent: /^(?:%|percent|percentage|pct\.?|percent(?:age)?\s*\(%\))$/i,
};
const integer = /^(?:\d{1,12}|\d{1,3}(?:,\d{3}){1,3})$/;
const percent = /^(\d{1,3}(?:\.\d{1,9})?)\s*(%)?$/;
const separators = ["\t","|",",",";"];
const adjusted = /\b(?:weighted|adjusted|estimated|modelled|standardized|standardised|imputed|approximate)\b/i;

function fields(line: string, separator: string) {
  const clean = separator === "|" ? line.replace(/^\||\|$/g,"") : line;
  return clean.split(separator).map(cell => cell.trim().replace(/^"([^"]*)"$/,"$1"));
}

function columns(line: string) {
  const separator = separators.find(value => line.includes(value));
  if (!separator) return;
  const cells = fields(line,separator);
  if (cells.length < 3 || adjusted.test(line)) return;
  function one(role: keyof typeof roles) {
    const indices = cells.flatMap((cell,i) => roles[role].test(cell) ? [i] : []);
    return indices.length === 1 ? indices[0] : undefined;
  }
  const count = one("count");
  const total = one("total");
  const percentage = one("percent");
  if (count === undefined || total === undefined || percentage === undefined) return;
  return {count,total,percentage,separator,width:cells.length,labels:cells,rows:[] as SourceRow[]};
}

type SourceRow = {line:number; cells:string[]};
export type SourceTable = {labels:string[]; rows:SourceRow[]; active:number; unit:"line" | "row"};

export function tablePercentages(text: string) {
  const results: {excerpt: string; position: number; line: number; proof: Proof; limit: string; table: SourceTable}[] = [];
  if (!/[\t|,;]/.test(text)) return results;
  let header: ReturnType<typeof columns>;
  let previousLine = "";
  let qualified = false;
  let offset = 0;
  let lineNo = 0;
  for (const raw of text.split("\n")) {
    lineNo++;
    const line = raw.trim();
    const prior = previousLine;
    previousLine = line;
    const position = offset + raw.indexOf(line);
    offset += raw.length + 1;
    if (line.length > 400 || !line) {
      header = undefined;
      continue;
    }
    const next = columns(line);
    if (next) {
      header = next;
      qualified = prior.length <= 200 && adjusted.test(prior);
      continue;
    }
    if (!header) continue;
    const cells = fields(line,header.separator);
    if (cells.length !== header.width || cells.some(cell => Object.values(roles).some(role => role.test(cell)))) {
      header = undefined;
      continue;
    }
    if (header.separator === "|" && cells.every(cell => /^:?-{2,}:?$/.test(cell))) continue;
    header.rows.push({line:lineNo, cells});
    const numerator = cells[header.count] ?? "";
    const denominator = cells[header.total] ?? "";
    const match = percent.exec(cells[header.percentage] ?? "");
    const reported = match?.[1];
    if (!integer.test(numerator) || !integer.test(denominator) || !reported) continue;
    const count = Number(numerator.replaceAll(",",""));
    const total = Number(denominator.replaceAll(",",""));
    if (!total || count > total || Number(reported) > 100) continue;
    const proof: Proof = {method:"percent", operator:"=", inputs:[count,total],reported};
    const limit = !match[2] && Number(reported) > 0 && Number(reported) <= 1
      ? "Confirm whether this column gives proportions or percentages."
      : qualified || adjusted.test(line) ? "This row may use weighting or adjustment." : "";
    const table: SourceTable = {labels:header.labels, rows:header.rows, active:header.rows.length-1, unit:"line"};
    results.push({excerpt:line,position,line:lineNo,proof,limit,table});
  }
  return results;
}
