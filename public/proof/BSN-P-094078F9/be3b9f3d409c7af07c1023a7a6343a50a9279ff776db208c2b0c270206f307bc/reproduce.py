from hashlib import sha256
from math import ceil, erfc, log, sqrt
from statistics import NormalDist
from urllib.request import urlopen
from xml.etree import ElementTree as ET
import re

url = "https://pmc-oa-opendata.s3.amazonaws.com/PMC12920688.1/PMC12920688.1.xml"
with urlopen(url, timeout=45) as response:
    raw = response.read()
if sha256(raw).hexdigest() != "35dac67d03f99ec426cdadf9e4c164a6958600e767663ae8e362509ebb579c36":
    raise ValueError("The archived article has changed")
def text(node):
    return " ".join("".join(node.itertext()).split())
article = ET.fromstring(raw)
death_count, = re.findall(r"with (\d+) participants experiencing the event of death", text(article))
deaths = int(death_count)
table, = [t for t in article.iter("table-wrap") if (t.findtext("label") or "").strip() == "Table 2"]
rows = [[text(c) for c in row] for row in table.iter("tr")]
assert deaths == 17 and rows[0] == ["Predictor", "HR", "95% CI", "P-value"]
print("Table 2. Unweighted Cox model, binary predictors and model-based Wald tests")
print("Smallest possible standard error", 2 / sqrt(deaths))
for label in ("Myosteatosis", "Female sex"):
    (_, hr, ci, p), = [row for row in rows if row[0] == label]
    low, high = map(float, ci.split(" – "))
    print(label, "HR", hr, "CI", ci, "p", p)
    b = log(float(hr) + .005)
    minimum_p = erfc(b * sqrt(deaths / 8))
    need = ceil(4 * (NormalDist().inv_cdf(1 - (float(p) + .0005) / 2) / b) ** 2)
    max_se = log((high + .005) / (low - .005)) / (2 * NormalDist().inv_cdf(.975))
    print("Minimum p allowing for rounding", minimum_p)
    print("Minimum deaths for reported HR and p", need)
    print("Largest standard error compatible with the printed interval", max_se)
    assert minimum_p > .05 and need > deaths and max_se < 2 / sqrt(deaths)
