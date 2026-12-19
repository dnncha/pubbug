import concurrent.futures
import decimal
import hashlib
import io
import json
import posixpath
import re
import subprocess
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

root = Path(__file__).resolve().parents[1]
traces = json.loads((root / "data/trace-excerpts.json").read_text())
D = decimal.Decimal


def inspect(case):
    key, trace = case
    try:
        if not trace["url"].startswith("https://static-content.springer.com/esm/"):
            raise ValueError("unexpected host")
        raw = subprocess.check_output(["curl", "--max-time", "22", "--max-filesize", "30000000", "--proto", "=https", "-fsSL", trace["url"]], stderr=subprocess.DEVNULL)
        if hashlib.sha256(raw).hexdigest() != trace["sha256"]:
            raise ValueError("published workbook changed")
        with zipfile.ZipFile(io.BytesIO(raw)) as archive:
            book = ET.fromstring(archive.read("xl/workbook.xml"))
            sheet = next(s for s in book.findall(".//{*}sheet") if s.get("name") == trace["sheet"])
            rel = sheet.get("{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id")
            links = ET.fromstring(archive.read("xl/_rels/workbook.xml.rels"))
            target = next(x.get("Target") for x in links if x.get("Id") == rel)
            path = posixpath.normpath(posixpath.join("xl", target)).lstrip("/")
            if archive.getinfo(path).file_size > 80000000:
                raise ValueError("worksheet too large")
            cells = {}
            with archive.open(path) as stream:
                for _, cell in ET.iterparse(stream):
                    if cell.tag.endswith("}c"):
                        ref = cell.get("r")
                        column = re.match("[A-Z]+", ref)[0]
                        if column in trace["values"] and cell.get("t", "n") == "n":
                            value = cell.findtext("{*}v")
                            if value:
                                cells[ref] = D(value)
                        cell.clear()
        results = []
        for pair in trace["pairs"]:
            left, right = pair.split("/")
            def series(col):
                rows = [cells[col + str(i + trace["start"])] for i in range(len(trace["values"][col]))]
                if rows != list(map(D, trace["values"][col])):
                    raise ValueError("source excerpt changed")
                return rows
            x, y = series(left), series(right)
            if len(x) != len(y):
                raise ValueError("different series lengths")
            def close(a, b):
                return abs(a * D(trace["scale"]) + D(trace["offset"]) - b) <= D(trace["limit"])
            results.append([pair, len(x), sum(close(a,b) for a,b in zip(x,y)), sum(close(a,b) for a,b in zip(x[1:],y)), sum(a==b==0 for a,b in zip(x,y))])
        return key, results
    except Exception as error:
        return key, "unavailable: " + str(error)[:65]


if __name__ == "__main__":
    with concurrent.futures.ThreadPoolExecutor(2) as pool:
        for key, result in pool.map(inspect, [(k,v) for k,v in traces.items() if not v.get("pdf")]):
            print(key, json.dumps(result), flush=True)
