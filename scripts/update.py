"""Daily update for the "Mój portfel" app.

Reads data/portfel.json and data/ceny.json, fetches prices (Yahoo Finance via
yfinance), FX rates (NBP API) and headlines (Google News RSS), then writes
data/ceny.json, data/historia.json and data/news.json.
"""
import datetime as dt
import email.utils
import json
import os
import pathlib
import re
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from zoneinfo import ZoneInfo

import pandas as pd
import yfinance as yf

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
TZ = ZoneInfo("Europe/Warsaw")
NOW = dt.datetime.now(TZ)
FX_CODES = ["USD", "EUR", "GBP"]
HISTORY_DAYS = 365

# Google News queries (Polish edition) per ticker
NEWS_QUERIES = {
    "ANT": "Anthropic akcje",
    "PEO": "Bank Pekao akcje",
    "ASML": "ASML akcje",
    "ASB": "Asbis",
    "AVGO": "Broadcom akcje",
    "DIA": "Diagnostyka spółka giełda",
    "DIG": "\"Digital Network\" spółka",
    "MU": "Micron akcje",
    "NVDA": "Nvidia akcje",
    "SNDK": "SanDisk akcje",
    "S2B": "Syn2bio",
    "SNT": "Synektik",
}


def load(name):
    return json.loads((DATA / f"{name}.json").read_text(encoding="utf-8"))


def save(name, obj):
    (DATA / f"{name}.json").write_text(json.dumps(obj, ensure_ascii=False, indent=1), encoding="utf-8")


def get_json(url):
    req = urllib.request.Request(url, headers={"Accept": "application/json", "User-Agent": "moj-portfel/1.0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read().decode("utf-8"))


# ---------------------------------------------------------------- FX (NBP)
def fx_history():
    """Daily NBP mid rates for the last HISTORY_DAYS days: {code: pd.Series}."""
    out = {}
    end = NOW.date()
    for code in FX_CODES:
        pts = {}
        start = end - dt.timedelta(days=HISTORY_DAYS + 10)
        while start <= end:
            stop = min(start + dt.timedelta(days=90), end)
            url = f"https://api.nbp.pl/api/exchangerates/rates/A/{code}/{start}/{stop}/?format=json"
            try:
                for r in get_json(url)["rates"]:
                    pts[pd.Timestamp(r["effectiveDate"])] = float(r["mid"])
            except Exception as e:  # noqa: BLE001
                print("NBP", code, start, stop, e)
            start = stop + dt.timedelta(days=1)
        out[code] = pd.Series(pts).sort_index()
    return out


# ---------------------------------------------------------------- prices
def price_history(symbols):
    if not symbols:
        return {}
    df = yf.download(symbols, period=f"{HISTORY_DAYS + 30}d", interval="1d", auto_adjust=False,
                     group_by="ticker", progress=False, threads=True)
    out = {}
    for s in symbols:
        try:
            close = (df[s]["Close"] if len(symbols) > 1 else df["Close"]).dropna()
            if isinstance(close, pd.DataFrame):
                close = close.iloc[:, 0]
            if s.endswith(".L"):  # London quotes in pence
                close = close / 100.0
            close.index = pd.to_datetime(close.index).tz_localize(None).normalize()
            if len(close):
                out[s] = close
        except Exception as e:  # noqa: BLE001
            print("price", s, e)
    return out


def update_prices(ceny, hist, fx):
    rows = ceny["rows"]
    for r in rows:
        t = r["ticker"]
        if t == "CASH":
            continue
        if t.endswith("PLN") and t[:3] in FX_CODES:
            s = fx.get(t[:3])
            if s is not None and len(s):
                r["cena"] = round(float(s.iloc[-1]), 4)
                r["zmiana_1d_pct"] = round((s.iloc[-1] / s.iloc[-2] - 1) * 100, 2) if len(s) > 1 else None
                r["uwagi"] = "kurs średni NBP z " + s.index[-1].strftime("%d.%m")
            continue
        sym = r.get("yahoo") or ""
        s = hist.get(sym)
        base_note = re.sub(r"\s*·?\s*kurs nieaktualny", "", r.get("uwagi") or "").strip(" ·")
        if s is None or not len(s):
            r["zmiana_1d_pct"] = None
            if sym:
                r["uwagi"] = (base_note + " · kurs nieaktualny").strip(" ·")
            continue
        r["cena"] = round(float(s.iloc[-1]), 4)
        r["zmiana_1d_pct"] = round((s.iloc[-1] / s.iloc[-2] - 1) * 100, 2) if len(s) > 1 else None
        r["data_kursu"] = s.index[-1].strftime("%Y-%m-%d")
        r["uwagi"] = base_note
    ceny["aktualizacja"] = NOW.isoformat(timespec="minutes")
    return ceny


# ---------------------------------------------------------------- history
def build_history(portfel, ceny, hist, fx):
    """Value of the CURRENT holdings on each trading day of the last year."""
    P = {r["ticker"]: r for r in ceny["rows"]}
    end = pd.Timestamp(NOW.date())
    days = pd.bdate_range(end - pd.Timedelta(days=HISTORY_DAYS), end)
    fxd = {c: s.reindex(days.union(s.index)).ffill().bfill().reindex(days) for c, s in fx.items() if len(s)}
    cash = sum(h["ilosc"] for h in portfel["rows"] if h["ticker"] == "CASH")
    cost = round(sum(h["koszt_pln"] for h in portfel["rows"]), 2)
    total = pd.Series(cash, index=days, dtype=float)
    for h in portfel["rows"]:
        t = h["ticker"]
        if t == "CASH":
            continue
        p = P.get(t)
        if not p:
            continue
        s = hist.get(p.get("yahoo") or "")
        if s is not None and len(s):
            px = s.reindex(days.union(s.index)).ffill().reindex(days)
            px = px.fillna(float(s.iloc[0]))
        else:
            px = pd.Series(float(p["cena"]), index=days)
        rate = 1.0 if p["waluta"] == "PLN" else fxd.get(p["waluta"], pd.Series(float(P[p["waluta"] + "PLN"]["cena"]), index=days))
        total = total + h["ilosc"] * px * rate
    rows = [{"data": d.strftime("%Y-%m-%d"), "wartosc_pln": round(float(v), 2), "koszt_pln": cost}
            for d, v in total.items() if pd.notna(v)]
    return {"opis": "Wartość obecnego składu portfela w kolejnych dniach (symulacja wstecz).", "rows": rows}


# ---------------------------------------------------------------- news
def google_news(query):
    url = "https://news.google.com/rss/search?" + urllib.parse.urlencode(
        {"q": query + " when:7d", "hl": "pl", "gl": "PL", "ceid": "PL:pl"})
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 moj-portfel"})
    with urllib.request.urlopen(req, timeout=30) as r:
        root = ET.fromstring(r.read())
    items = []
    for it in root.iter("item"):
        title = (it.findtext("title") or "").strip()
        src = (it.findtext("source") or "").strip()
        if src and title.endswith(" - " + src):
            title = title[: -len(src) - 3]
        try:
            d = email.utils.parsedate_to_datetime(it.findtext("pubDate")).astimezone(TZ).strftime("%Y-%m-%d")
        except Exception:  # noqa: BLE001
            d = NOW.strftime("%Y-%m-%d")
        items.append({"data": d, "tytul": title, "zrodlo": src, "url": (it.findtext("link") or "").strip()})
    return items


def update_news(portfel):
    old = load("news").get("rows", [])
    names = {h["ticker"]: h["spolka"] for h in portfel["rows"]}
    seen = {re.sub(r"\W+", " ", r["tytul"].lower()).strip() for r in old}
    new = []
    for t, q in NEWS_QUERIES.items():
        if t not in names:
            continue
        try:
            got = google_news(q)
        except Exception as e:  # noqa: BLE001
            print("news", t, e)
            continue
        for it in got[:4]:
            key = re.sub(r"\W+", " ", it["tytul"].lower()).strip()
            if key in seen or not it["url"].startswith("https://"):
                continue
            seen.add(key)
            new.append({"data": it["data"], "ticker": t, "spolka": names[t], "tytul": it["tytul"],
                        "streszczenie": "", "zrodlo": it["zrodlo"], "url": it["url"], "wydzwiek": "neutralna"})
    rows = sorted(old + new, key=lambda r: r["data"], reverse=True)[:90]
    print(f"news: +{len(new)}")
    return {"rows": rows}


def main():
    portfel, ceny = load("portfel"), load("ceny")
    fx = fx_history()
    symbols = sorted({r["yahoo"] for r in ceny["rows"] if r.get("yahoo")})
    hist = price_history(symbols)
    print("prices:", {k: len(v) for k, v in hist.items()})
    ceny = update_prices(ceny, hist, fx)
    save("ceny", ceny)
    save("historia", build_history(portfel, ceny, hist, fx))
    if os.environ.get("SKIP_NEWS") != "1":  # godzinowe przebiegi w trakcie sesji: tylko kursy
        save("news", update_news(portfel))


if __name__ == "__main__":
    main()
