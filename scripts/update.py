"""지표를 받아 data/market.json으로 저장한다. 표준 라이브러리만 쓴다.

- data/history.json: 한 번만 받아 둔 옛 자료(코스피 1996년 이전, 금·은 2000년 이전, 코인 초기)
- 받기에 실패한 지표는 지난번에 저장한 값을 그대로 둔다.
"""
import csv, io, json, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data"
EPOCH = date(1970, 1, 1)
START = date(1970, 1, 1)
DAILY_YEARS = 3  # 최근 3년은 매일, 그 앞은 주마다 마지막 값


def get(url):
    for i in range(3):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "market-data-fetch/1.0"})
            return urllib.request.urlopen(req, timeout=12).read().decode()
        except Exception:
            if i == 2:
                raise
            time.sleep(2 * (i + 1))


def fred(sid):
    rows = csv.reader(io.StringIO(get(f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={sid}")))
    next(rows)
    return {date.fromisoformat(d): float(v) for d, v in rows if v not in ("", ".")}


def yahoo(sym):
    q = urllib.parse.quote(sym)
    r = json.loads(get(f"https://query1.finance.yahoo.com/v8/finance/chart/{q}?period1=-2000000000&period2=9999999999&interval=1d"))["chart"]["result"][0]
    off = r["meta"].get("gmtoffset", 0)
    base = datetime(1970, 1, 1)
    return {(base + timedelta(seconds=t + off)).date(): c
            for t, c in zip(r["timestamp"], r["indicators"]["quote"][0]["close"]) if c}


def yoy(s):
    return {d: (v / s[d.replace(year=d.year - 1)] - 1) * 100
            for d, v in s.items() if d.replace(year=d.year - 1) in s}


def join(old, new):
    """new가 시작하기 전까지만 old를 쓴다."""
    first = min(new)
    return {**{d: v for d, v in old.items() if d < first}, **new}


def history(key):
    h = json.loads((DATA / "history.json").read_text())[key]
    return {date.fromisoformat(d): v for d, v in h}


def usdkrw():
    f = fred("DEXKOUS")
    last = max(f)
    return {**f, **{d: v for d, v in yahoo("KRW=X").items() if d > last}}


SOURCES = {
    "nasdaq": lambda: yahoo("^IXIC"),
    "kospi": lambda: join(history("kospi"), yahoo("^KS11")),
    "btc": lambda: join(history("btc"), yahoo("BTC-USD")),
    "gold": lambda: join(history("gold"), yahoo("GC=F")),
    "silver": lambda: join(history("silver"), yahoo("SI=F")),
    "eth": lambda: join(history("eth"), yahoo("ETH-USD")),
    "usdkrw": usdkrw,
    "wti": lambda: join(fred("WTISPLC"), fred("DCOILWTICO")),
    "fedfunds": lambda: fred("FEDFUNDS"),
    "us10y": lambda: fred("DGS10"),
    "krcall": lambda: fred("IRSTCI01KRM156N"),
    "cpi": lambda: yoy(fred("CPIAUCSL")),
    "unrate": lambda: fred("UNRATE"),
    "m2": lambda: yoy(fred("M2SL")),
    "curve": lambda: fred("T10Y2Y"),
    "vix": lambda: fred("VIXCLS"),
}


def thin(s):
    cut = date.today() - timedelta(days=365 * DAILY_YEARS)
    out, week = {}, {}
    for d in sorted(s):
        if d < START:
            continue
        if d >= cut:
            out[d] = s[d]
        else:
            week[d.isocalendar()[:2]] = d
    out.update({d: s[d] for d in week.values()})
    return dict(sorted(out.items()))


def pack(s):
    return {"d": [(d - EPOCH).days for d in s], "v": [float(f"{v:.6g}") for v in s.values()]}


def main():
    path = DATA / "market.json"
    old = json.loads(path.read_text())["series"] if path.exists() else {}

    def run(key):
        try:
            p = pack(thin(SOURCES[key]()))
            prev = old.get(key)
            if prev and (len(p["d"]) < len(prev["d"]) * 0.95 or p["d"][-1] < prev["d"][-1]):
                raise ValueError("지난번보다 자료가 줄었음")
            return key, p, None
        except Exception as e:
            return key, old.get(key), e

    series, failed = {}, []
    with ThreadPoolExecutor(4) as ex:
        for key, p, err in ex.map(run, SOURCES):
            if err:
                failed.append(key)
                print(f"실패 {key}: {err}", file=sys.stderr)
            if p:
                series[key] = p
                print(key, len(p["d"]), EPOCH + timedelta(p["d"][0]), EPOCH + timedelta(p["d"][-1]), p["v"][-1])
    missing = set(SOURCES) - set(series)
    if missing or len(failed) == len(SOURCES):
        sys.exit(f"저장하지 않음. 자료가 없는 지표: {missing or '전체'}")
    now = datetime.now(timezone.utc).isoformat(timespec="minutes")
    path.write_text(json.dumps({"updated": now, "failed": failed, "series": series}, separators=(",", ":")))


if __name__ == "__main__":
    main()
