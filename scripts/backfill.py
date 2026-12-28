"""옛 자료를 한 번만 받아 data/history.json을 만든다. 평소에는 실행하지 않는다.

필요한 것: pip install openpyxl
사용법: python3 scripts/backfill.py <세계은행 월별 원자재 xlsx> <코인메트릭스 btc.csv> <eth.csv>
코스피는 OECD 월평균 지수를 1997~1999년 실제 코스피에 맞춰 환산한다.
"""
import csv, json, sys
from collections import defaultdict
from datetime import date
from statistics import mean, median
import openpyxl
from update import DATA, fred, yahoo

xlsx, btc, eth = sys.argv[1:]
mid = lambda y, m: date(y, m, 15).isoformat()
out = {}

rows = list(openpyxl.load_workbook(xlsx, read_only=True, data_only=True)["Monthly Prices"].iter_rows(values_only=True))
head = next(r for r in rows if r and any(str(c).strip() == "Gold" for c in r if c))
for key, name in (("gold", "Gold"), ("silver", "Silver")):
    col = next(i for i, c in enumerate(head) if c and str(c).strip() == name)
    out[key] = [[mid(int(r[0][:4]), int(r[0][5:7])), r[col]] for r in rows
                if r[0] and len(str(r[0])) == 7 and str(r[0])[4] == "M" and "1970" <= r[0][:4] <= "2000" and isinstance(r[col], (int, float))]

for key, f in (("btc", btc), ("eth", eth)):
    out[key] = [[r["time"][:10], float(r["PriceUSD"])] for r in csv.DictReader(open(f)) if r.get("PriceUSD") and r["time"] < "2018"]

oecd, by = fred("SPASTT01KRM661N"), defaultdict(list)
for d, v in yahoo("^KS11").items():
    by[d.replace(day=1)].append(v)
k = mean(mean(by[d]) / oecd[d] for d in by if d in oecd and 1997 <= d.year <= 1999)
err = [abs(oecd[d] * k / mean(by[d]) - 1) * 100 for d in by if d in oecd and d.year >= 1997]
print("코스피 환산 배율", round(k, 4), "/ 겹치는 달 오차 중앙값 %", round(median(err), 2), "최대 %", round(max(err), 2))
out["kospi"] = [["1980-01-04", 100]] + [[mid(d.year, d.month), round(v * k, 2)] for d, v in oecd.items() if d.year < 1997]

(DATA / "history.json").write_text(json.dumps(out, separators=(",", ":")))
for a, b in out.items():
    print(a, len(b), b[0], b[-1])
