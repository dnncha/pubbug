from io import BytesIO
from urllib.request import urlopen
from zipfile import ZipFile
from hashlib import sha256
import csv

base = 'https://pmc-oa-opendata.s3.amazonaws.com/PMC8205303.1/'
data = urlopen(base + 'peerj-cs-07-591-s006.zip', timeout=60).read()
digest = '4866a2564c3a4562e38b8a2ffb6ba6ceb41322f9f8c055a86e42f5f274fafbf4'
assert sha256(data).hexdigest() == digest
archive = ZipFile(BytesIO(data))
changed = []
for site in range(1, 16):
    raw = archive.read(f'ErrorValue/ErrorValue{site}.csv')
    rows = list(csv.reader(raw.decode().splitlines()))
    assert all(r[4:8:2] == ['RMSE', 'MAPE'] for r in rows)
    def winner(i):
        best = min(float(r[i]) for r in rows)
        row, = [r for r in rows if float(r[i]) == best]
        return int(row[1]), int(row[3])
    if winner(7) != winner(5):
        changed.append(site)
        print(site, winner(7), winner(5))
assert changed == [2, 4, 5, 8, 9, 11, 15]
