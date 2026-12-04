import json, sys, urllib.request, datetime as dt

UA = {"User-Agent": "Mozilla/5.0 (compatible; portfolio-price-bot)"}

def get(url):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=20) as r:
        return r.read().decode("utf-8", "replace")

def yahoo(sym):
    d = json.loads(get(f"https://query1.finance.yahoo.com/v8/finance/chart/{sym}?interval=1d&range=5d"))
    m = d["chart"]["result"][0]["meta"]
    ts = m.get("regularMarketTime")
    asof = dt.datetime.fromtimestamp(ts, dt.timezone.utc).strftime("%Y-%m-%d") if ts else None
    return float(m["regularMarketPrice"]), (m.get("currency") or "EUR").upper(), asof, "yahoo"

def stooq(sym):
    s = sym.lower()
    if "." not in s:
        s += ".us"
    rows = get(f"https://stooq.com/q/l/?s={s}&f=sd2c&h&e=csv").strip().splitlines()
    sy, d, c = rows[1].split(",")[:3]
    cur = "USD" if s.endswith(".us") else "EUR"
    return float(c), cur, d, "stooq"

def main():
    tickers = json.load(open("tickers.json"))
    try:
        old = json.load(open("prices.json"))
    except Exception:
        old = {"prices": {}}
    prices = dict(old.get("prices", {}))
    ok = 0
    for name, sym in tickers.items():
        got = None
        for fn in (yahoo, stooq):
            try:
                p, cur, asof, src = fn(sym)
                if p > 0:
                    got = {"price": round(p, 4), "cur": cur, "asof": asof, "src": src}
                    break
            except Exception as e:
                print(f"{name}: {fn.__name__} chyba: {e}", file=sys.stderr)
        if got:
            prices[name] = got
            ok += 1
            print(name, got)
        else:
            print(f"{name}: ponechaná stará cena", file=sys.stderr)
    out = {"updated": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "prices": prices}
    json.dump(out, open("prices.json", "w"), indent=1)
    print(f"hotovo: {ok}/{len(tickers)} aktualizovaných")

main()
