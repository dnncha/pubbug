import argparse
import hashlib
import html
import json
import re
import subprocess
import urllib.parse
from pathlib import Path

root = Path(__file__).resolve().parents[1]
folder = root / "public" / "standard" / "0.2"
exclude = {r["doi"].lower() for r in json.loads((folder / "trial.json").read_text())}
query = 'SRC:MED AND OPEN_ACCESS:Y AND HAS_ABSTRACT:Y AND FIRST_PDATE:[2024-01-01 TO 2024-12-31] AND LANG:eng AND (ABSTRACT:"of" OR ABSTRACT:"out of")'
endpoint = "https://www.ebi.ac.uk/europepmc/webservices/rest/search"
count = r"(?:\d{1,3}(?:,\d{3})+|\d+)"
pattern = re.compile(r"(?<![\w.,/⇒<>≥≤\-])(" + count + r")(?:\s+(?:out\s+)?of\s+|\s*/\s*)(" + count + r")\s*\(\s*(\d+(?:\.\d+)?)\s*%\s*\)", re.I)


def collect():
    records = []
    scanned = 0
    cursor = "*"
    while len(records) < 100 and scanned < 5000 and cursor:
        params = dict(query=query, cursorMark=cursor, resultType="core", format="json", pageSize=250)
        url = endpoint + "?" + urllib.parse.urlencode(params)
        data = json.loads(subprocess.check_output(["curl", "--compressed", "--max-time", "60", "--retry", "2", "-fsSL", url]))
        cursor = data.get("nextCursorMark")
        for paper in data["resultList"]["result"]:
            scanned += 1
            doi = paper.get("doi", "").strip().lower()
            if not doi or doi in exclude:
                continue
            text = html.unescape(re.sub(r"<[^>]*>", " ", paper.get("abstractText", "")))
            for match in pattern.finditer(text):
                a, b = [int(raw.replace(",", "")) for raw in match.groups()[:2]]
                if b and a <= b and b <= 9007199254740991:
                    records.append(dict(doi=doi, pmid=paper["id"], count=a, total=b, reported=match[3],
                                        abstractSha256=hashlib.sha256(text.encode()).hexdigest()))
                    exclude.add(doi)
                    break
            if len(records) == 100:
                break
        print(scanned, len(records), flush=True)
    return dict(endpoint=endpoint, query=query, scanned=scanned, records=records)


def check(dataset):
    program = """
import {inspect} from './public/standard/0.2/check.mjs'
import fs from 'node:fs'
const t=JSON.parse(fs.readFileSync('public/standard/0.2/trial.json')).find(r=>r.id==='ECON').test
const answers=JSON.parse(fs.readFileSync(0)).map(({count,total,reported,changed})=>{
  t.record.sources[0].series.entries[0].value=count
  t.record.sources[0].series.entries[1].value=total
  return [reported,changed].map(n=>inspect({...t,recipe:{...t.recipe,reported:n}}).status)
})
process.stdout.write(JSON.stringify(answers))
"""
    records = dataset["records"]
    for row in records:
        places = len(row["reported"].partition(".")[2])
        factor = 10 ** places
        value = int(row["reported"].replace(".", ""))
        difference = value * row["total"] - row["count"] * 100 * factor
        row["reference"] = "compatible" if 2 * abs(difference) <= row["total"] else "outside"
        row["changed"] = f"{(value + (1 if difference >= 0 else -1)) / factor:.{places}f}"
    answers = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", program], input=json.dumps(records).encode(), cwd=root))
    assert len(answers) == len(records)
    for row, (original, edited) in zip(records, answers):
        assert original == row["reference"] and edited == "outside"
    print("Compatible", sum(r["reference"] == "compatible" for r in records), "of", len(records))
    print("Artificial changes outside", sum(a[1] == "outside" for a in answers))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Compare literal proportions in a separate sample of abstracts.")
    parser.add_argument("path", type=Path, help="Local numeric sample to write or recheck")
    parser.add_argument("--collect", action="store_true", help="Collect a new sample through Europe PMC")
    options = parser.parse_args()
    path = options.path
    if options.collect:
        dataset = collect()
        check(dataset)
        path.write_text(json.dumps(dataset, indent=2) + "\n")
    else:
        check(json.loads(path.read_text()))
