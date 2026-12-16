// Mój portfel: wartość, zmiana dziś i zysk całkowity, wykres z zakresami, lista spółek z kursem i zmianą, najnowsze wiadomości.
const APP = "https://bankowy11-lgtm.github.io/moj-portfel/", DATA = APP + "data/", DAY = 86400000;
const M = Modifier, { Normal, Medium, SemiBold, Bold } = FontWeight, middle = Alignment.CenterVertically, gap = Arrangement.spacedBy;
const K = { ground: ColorProvider("#11151B", "#0B0E12"), box: ColorProvider("#1A2029", "#151A21"), ink: ColorProvider("#FFFFFF", "#FFFFFF"), soft: ColorProvider("#A3ACB9", "#9AA3B0"),
  up: ColorProvider("#5EF09A", "#5EF09A"), down: ColorProvider("#FF8A8A", "#FF8A8A"), upPill: ColorProvider("#1F4D33", "#1C4530"), downPill: ColorProvider("#5A2125", "#4E1D21"),
  track: ColorProvider("#262E3A", "#212833"), on: ColorProvider("#1F4D33", "#1C4530") };
const RANGES = [["7D", 7], ["1M", 30], ["3M", 91], ["1R", 365], ["MAX", 99999]];
// SYSTEM
const edge = ctx => (ctx.width < 150 || ctx.height < 130 ? 16 : 20);
const say = (text, size, weight, color, m = M, more) => Text(String(text), m, { fontSize: size, fontWeight: weight, color, letterSpacing: 0, maxLines: 1, overflow: TextOverflow.Ellipsis, ...(more?.maxLines > 1 && size < 20 ? { lineHeight: size * 1.3 } : {}), ...more });
const disc = (icon, says, onClick, fill, ink, m = M, size = 40, enabled = true) => FilledIconButton(m.size(size), { onClick, enabled, colors: IconButtonDefaults.filledIconButtonColors({ containerColor: fill, contentColor: ink }) }, Icon(icon, M.size(20), { bold: true, contentDescription: says }));
const fits = (room, pitch, ctx) => Math.max(1, Math.floor(room / (pitch * Math.min(ctx.fontScale, 1.2)) + (ctx.fontScale > 1 ? 0.15 : 0)));
// LICZBY
const zl = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 0 }), pc = new Intl.NumberFormat("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: 2 }), p1 = new Intl.NumberFormat("pl-PL", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const px = v => new Intl.NumberFormat("pl-PL", { minimumFractionDigits: 2, maximumFractionDigits: v < 1 ? 4 : 2 }).format(v);
const sg = (v, f) => { const t = f.format(Math.abs(v)); return (/[1-9]/.test(t) ? (v > 0 ? "+" : "−") : "") + t; };
const money = v => zl.format(v) + " zł";
const CUR = { PLN: "zł", USD: "$", EUR: "€", GBP: "£" };
const dir = (v, f = pc) => (v == null || !/[1-9]/.test(f.format(Math.abs(v))) ? 0 : v > 0 ? 1 : -1);
const tone = (v, f) => [K.down, K.soft, K.up][dir(v, f) + 1];

widget = {
  initialState: { at: 0, total: 0, pl: 0, plp: 0, day: null, dayp: null, hist: [], pos: [], failed: 0, quotes: [], upd: "", series: [], news: [], range: "3M" }, refreshMinutes: 60,
  leftOut: { small: ["refresh", "range"], tall: ["range"], wide: ["range"] },
  async load(ctx) {
    const get = async name => { const r = await fetch(DATA + name + ".json"); if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); };
    const [p, c, h, n] = await Promise.all([get("portfel"), get("ceny"), get("historia"), get("news").catch(() => ({ rows: [] }))]);
    const ceny = {}; for (const r of c.rows || []) ceny[r.ticker] = r;
    const fx = { PLN: 1 }; for (const k of ["USD", "EUR", "GBP"]) fx[k] = ceny[k + "PLN"]?.cena ?? 0;
    const by = {}; let total = 0, inv = 0, cost = 0, day = 0, any = false;
    for (const r of p.rows || []) {
      if (r.ticker === "CASH") { total += r.ilosc; continue; }
      const q = ceny[r.ticker], price = q?.cena ?? r.cena_srednia, v = r.ilosc * price * (fx[r.waluta] ?? 0), d = q?.zmiana_1d_pct ?? null, dv = d == null ? 0 : v - v / (1 + d / 100);
      total += v; inv += v; cost += r.koszt_pln; if (d != null) { day += dv; any = true; }
      const b = by[r.ticker] ??= { n: r.spolka, t: r.ticker, c: price, w: r.waluta, d, f: fx[r.waluta] ?? 0, v: 0 };
      b.v += v;
    }
    if (!(total > 0)) throw new Error("no data");
    const rows = (h.rows || []).filter(x => x.wartosc_pln > 0 && /^\d{4}-\d{2}-\d{2}$/.test(x.data)).sort((a, b) => (a.data < b.data ? -1 : 1)).slice(-400);
    const news = (n.rows || []).filter(x => x.tytul && /^https:\/\//.test(x.url || "")).slice(0, 6).map(x => ({ t: String(x.tytul).slice(0, 140), s: x.spolka || x.ticker || "", d: x.data || "", u: x.url }));
    Object.assign(ctx.state, { at: ctx.now, upd: c.aktualizacja || "", total: Math.round(total), pl: Math.round(inv - cost), plp: cost > 0 ? (inv / cost - 1) * 100 : 0,
      day: any ? Math.round(day) : null, dayp: any ? day / (total - day) * 100 : null,
      series: rows.map(x => [Date.parse(x.data + "T00:00:00Z") / DAY, Math.round(x.wartosc_pln)]), news,
      quotes: Object.values(by).sort((a, b) => b.v - a.v).slice(0, 60).map(b => ({ n: b.n, t: b.t, c: b.c, w: b.w, d: b.d, f: b.f })) });
  },
  actions: {
    async refresh(ctx) { try { await widget.load(ctx); ctx.state.failed = 0; } catch (e) { ctx.state.failed = (ctx.state.failed || 0) + 1; } },
    range(ctx, a) { if (RANGES.some(r => r[0] === a?.r)) ctx.state.range = a.r; },
  },
  render(ctx) {
    const s = ctx.state, E = edge(ctx), W = ctx.width, H = ctx.height, f = ctx.size, small = f === "small", fsc = ctx.fontScale, quotes = s.quotes || [], ok = s.total > 0 && quotes.length > 0;
    const inner = W - 2 * E, flat = ok && H < 160 && W >= 250, side = ok && f === "wide" && !flat && W >= 320, roomy = inner >= 280 * fsc;
    const when = s.upd ? new Date(s.upd) : null, ymd = d => new Intl.DateTimeFormat("en-CA", { timeZone: ctx.timeZone }).format(d);
    const time = !when || isNaN(when) ? "" : new Intl.DateTimeFormat("pl-PL", ymd(when) === ymd(new Date(ctx.now)) ? { hour: "2-digit", minute: "2-digit", timeZone: ctx.timeZone } : { day: "numeric", month: "short", timeZone: ctx.timeZone }).format(when);
    const refresh = disc("arrowClockwise", "Odśwież", action("refresh"), K.track, K.ink, M, 32);
    // nagłówek
    const header = w => { const big = w >= 200 * fsc;
      return Row(M.fillMaxWidth().heightIn({ min: 32 }), { verticalAlignment: middle, horizontalArrangement: gap(8) }, big ? Icon("chartLine", M.size(20), { tint: K.up }) : null,
        say(big ? "Mój portfel" : "Portfel", big ? 17 : 13, SemiBold, K.ink, M.weight(1)), big && time ? say(time, 13, Normal, K.soft) : null, small ? null : refresh); };
    // wartość, dziś, zysk całkowity
    const dayTxt = full => s.day == null ? "dziś –" : (full ? sg(s.day, zl) + " zł (" + sg(s.dayp, pc) + "%) · dziś" : "dziś " + sg(s.day, zl));
    const gainBox = compact => Column(M.background(K.box, RoundedCornerShape(16)).padding({ horizontal: 12, vertical: 6 }), { verticalArrangement: gap(2) },
      say("Zysk całkowity", 13, Normal, K.soft),
      compact ? Row({ verticalAlignment: Alignment.Bottom, horizontalArrangement: gap(6) }, say(sg(s.pl, zl) + " zł", 17, Bold, tone(s.pl, zl), M, { fontFeatureSettings: "tnum" }), say(sg(s.plp, p1) + "%", 13, Medium, tone(s.pl, zl)))
        : say(sg(s.pl, zl) + " zł", 17, Bold, tone(s.pl, zl), M, { fontFeatureSettings: "tnum" }), compact ? null : say(sg(s.plp, p1) + "%", 13, Medium, tone(s.pl, zl)));
    const hero = (w, size) => { const full = w >= 190 * fsc;
      return Column(M.fillMaxWidth().heightIn({ min: 48 }).clickable(openUrl(APP)), { verticalArrangement: gap(2) },
        say(money(s.total), size, Bold, K.ink, M, { fontFeatureSettings: "tnum" }), say(dayTxt(full), full ? 15 : 13, Medium, tone(s.day, zl)),
        say("wynik " + sg(s.pl, zl) + (full ? " zł (" + sg(s.plp, p1) + "%)" : ""), full ? 15 : 13, Medium, tone(s.pl, zl))); };
    const split = inner - 138 >= 200 * fsc;
    const top = (compact = false) => roomy && !split ? Column(M.fillMaxWidth(), { verticalArrangement: gap(6) },
        Box(M.fillMaxWidth().heightIn({ min: 40 }).clickable(openUrl(APP)), { contentAlignment: Alignment.CenterStart }, say(money(s.total), 34, Bold, K.ink, M, { fontFeatureSettings: "tnum" })),
        Row(M.fillMaxWidth(), { verticalAlignment: middle, horizontalArrangement: gap(12) },
          Column(M.weight(1), { verticalArrangement: gap(2) }, say(s.day == null ? "–" : sg(s.day, zl) + " zł (" + sg(s.dayp, pc) + "%)", 15, Medium, tone(s.day, zl)), say("dziś", 13, Normal, K.soft)), gainBox(true)))
      : roomy ? Row(M.fillMaxWidth(), { verticalAlignment: middle, horizontalArrangement: gap(12) },
        Column(M.weight(1).heightIn({ min: 48 }).clickable(openUrl(APP)), { verticalArrangement: gap(2) }, say(money(s.total), compact ? 28 : 34, Bold, K.ink, M, { fontFeatureSettings: "tnum" }), say(dayTxt(true), 15, Medium, tone(s.day, zl))), gainBox(compact))
      : hero(inner, inner >= 170 * fsc ? 28 : 20);
    // wykres z zakresami
    const days = (RANGES.find(r => r[0] === s.range) ?? RANGES[2])[1], series = s.series || [], last = series.at(-1)?.[0] ?? 0, vals = series.filter(x => x[0] >= last - days).map(x => x[1]);
    const move = vals.length > 1 ? (vals.at(-1) / vals[0] - 1) * 100 : null;
    const chips = () => Row(M.fillMaxWidth(), { horizontalArrangement: gap(6), verticalAlignment: middle }, RANGES.map(([r]) => { const on = r === s.range;
      return Box(M.weight(1).height(32).clip(CircleShape).background(on ? K.on : K.track).clickable(action("range", { r })).semantics({ contentDescription: (on ? "Wybrany zakres " : "Zakres ") + r }), { contentAlignment: Alignment.Center },
        say(r, 13, on ? Bold : Medium, on ? K.ink : K.soft)); }), say(move == null ? "" : sg(move, p1) + "%", 13, Medium, tone(move, p1), M.width(Math.ceil(54 * fsc)), { textAlign: TextAlign.End }));
    const chart = m => vals.length > 1 ? Chart(m.semantics({ contentDescription: "Wartość portfela, zakres " + s.range }), { type: "line", data: vals, color: dir(move, p1) < 0 ? K.down : K.up, lineWidth: 2.5, xAxis: false, yAxis: false, fill: { from: 0.35, to: 0 }, mark: { at: -1, dot: 8 } }) : Spacer(m);
    const chartHead = label => Row(M.fillMaxWidth(), { verticalAlignment: middle, horizontalArrangement: gap(8) }, say(label, 13, Normal, K.soft, M.weight(1)), move == null ? null : say(sg(move, p1) + "%", 13, Medium, tone(move, p1)));
    // wiersze spółek
    const pill = (q, size) => Box(M.background(dir(q.d) > 0 ? K.upPill : dir(q.d) < 0 ? K.downPill : K.track, RoundedCornerShape(8)).padding({ horizontal: 6, vertical: 2 }),
      say(q.d == null ? "–" : sg(q.d, pc) + "%", size, SemiBold, tone(q.d), M, { fontFeatureSettings: "tnum" }));
    const pricePl = q => q.c * q.f, chgPl = q => q.d == null ? null : pricePl(q) - pricePl(q) / (1 + q.d / 100);
    const avatar = q => Box(M.size(36).background(K.box, CircleShape), { contentAlignment: Alignment.Center }, say(q.t.slice(0, 2), 13, Bold, K.ink));
    const rowFull = k => q => Row(M.fillMaxWidth().fillParentMaxHeight(1 / k), { verticalAlignment: middle, horizontalArrangement: gap(10) }, inner >= 340 * fsc ? avatar(q) : null,
      Column(M.weight(1), { verticalArrangement: gap(2) }, say(q.n, 15, SemiBold, K.ink), say(q.t, 13, Normal, K.soft)),
      Column({ horizontalAlignment: Alignment.End, verticalArrangement: gap(2) }, say(px(q.c) + " " + CUR[q.w], 15, SemiBold, K.ink, M, { fontFeatureSettings: "tnum" }), q.w === "PLN" ? null : say("≈ " + pc.format(pricePl(q)) + " zł", 13, Normal, K.soft, M, { fontFeatureSettings: "tnum" })),
      Column(M.width(76).padding({ end: 2 }), { horizontalAlignment: Alignment.End, verticalArrangement: gap(2) }, pill(q, 13), chgPl(q) == null ? null : say(sg(chgPl(q), pc) + " zł", 13, Normal, tone(q.d), M, { fontFeatureSettings: "tnum" })));
    const rowMid = k => q => Row(M.fillMaxWidth().fillParentMaxHeight(1 / k), { verticalAlignment: middle, horizontalArrangement: gap(8) },
      Column(M.weight(1), { verticalArrangement: gap(2) }, say(q.n, 15, SemiBold, K.ink, M, { maxLines: 2 }), say(q.t, 13, Normal, K.soft)),
      Column(M.padding({ end: 2 }), { horizontalAlignment: Alignment.End, verticalArrangement: gap(2) }, say(px(q.c) + " " + CUR[q.w], 15, SemiBold, K.ink, M, { fontFeatureSettings: "tnum" }), pill(q, 13)));
    const rowNarrow = k => q => Column(M.fillMaxWidth().fillParentMaxHeight(1 / k), { verticalArrangement: gap(2, Alignment.CenterVertically) },
      say(q.n, 13, SemiBold, K.ink, M, { maxLines: 2 }),
      Row(M.fillMaxWidth(), { verticalAlignment: middle, horizontalArrangement: gap(6) }, say((q.c >= 100 ? zl.format(q.c) : px(q.c)) + " " + CUR[q.w], 13, Normal, K.soft, M.weight(1), { fontFeatureSettings: "tnum" }),
        say(q.d == null ? "–" : sg(q.d, p1) + "%", 13, Medium, tone(q.d, p1), M, { fontFeatureSettings: "tnum" })));
    const rowOne = k => q => Row(M.fillMaxWidth().fillParentMaxHeight(1 / k), { verticalAlignment: middle, horizontalArrangement: gap(10) },
      say(q.n, 15, SemiBold, K.ink, M.weight(1)), say(px(q.c) + " " + CUR[q.w], 15, Medium, K.ink, M, { fontFeatureSettings: "tnum" }), Box(M.width(Math.ceil(72 * fsc)), { contentAlignment: Alignment.CenterEnd }, pill(q, 13)));
    const list = (w, room, m = M.weight(1).fillMaxWidth(), force) => { const mode = force ?? (w >= 280 * fsc ? "full" : w >= 200 * fsc ? "mid" : "narrow"), pitch = mode === "one" ? 34 : mode === "narrow" ? 52 : mode === "full" ? 47 : 50, k = Math.min(quotes.length, fits(room, pitch, ctx));
      return LazyColumn(m, items(quotes, { key: q => q.t }, (mode === "one" ? rowOne : mode === "full" ? rowFull : mode === "mid" ? rowMid : rowNarrow)(k))); };
    // wiadomości (duży i wysoki widget)
    const newsRow = x => Column(M.fillMaxWidth().clickable(openUrl(x.u)), { verticalArrangement: gap(2) }, say(x.t, 15, Medium, K.ink, M, { maxLines: 2 }), say(x.s + (x.d ? " · " + x.d.slice(8, 10) + "." + x.d.slice(5, 7) : ""), 13, Normal, K.soft));
    const root = x => Surface({ color: K.ground, contentColor: K.ink }, x);
    if (!ok) return root(Column(M.fillMaxSize().padding(E), header(inner), Spacer(M.height(8)), say(ctx.loadError || s.failed ? "Brak danych" : "Pobieram dane", 20, Bold, K.ink, M, { maxLines: 2 })));
    if (flat) return root(Column(M.fillMaxSize().padding({ horizontal: E, vertical: 8 }),
      Row(M.fillMaxWidth(), { verticalAlignment: middle, horizontalArrangement: gap(8) }, Box(M.heightIn({ min: 32 }).clickable(openUrl(APP)), { contentAlignment: Alignment.CenterStart }, say(money(s.total), 17, Bold, K.ink, M, { fontFeatureSettings: "tnum" })),
        say(dayTxt(false), 13, Medium, tone(s.day, zl), M.weight(1)), refresh),
      list(inner, H - 16 - 32)));
    const pad = M.fillMaxSize().padding({ horizontal: E, top: E - 4, bottom: 8 });
    if (side && roomy) return root(Column(pad, { verticalArrangement: gap(6) }, header(inner), top(true),
      list(inner, H - (E - 4) - 8 - 38 - 6 - 54 - 6, M.weight(1).fillMaxWidth(), "one")));
    if (side) { const lw = Math.round((inner - 16) * 0.42), rw = inner - 16 - lw;
      return root(Column(pad, { verticalArrangement: gap(6) }, header(inner),
        Row(M.weight(1).fillMaxWidth(), { horizontalArrangement: gap(16) }, Column(M.width(lw).fillMaxHeight(), hero(lw, 28)), list(rw, H - (E - 4) - 8 - 38, M.weight(1).fillMaxHeight())))); }
    if (small || f === "wide") { const room = H - (E - 4) - 8 - 38 - 6 - (inner >= 170 * fsc ? 33 : 24) - 2 * 20 - 6;
      return root(Column(pad, { verticalArrangement: gap(6) }, header(inner), hero(inner, inner >= 170 * fsc ? 28 : 20), room >= 50 ? list(inner, room) : Spacer(M.weight(1)))); }
    // wysoki i duży
    const withNews = roomy && H >= 480 && (s.news || []).length > 0, chartH = roomy ? 40 : 44, newsH = withNews ? 100 : 0;
    const headH = 38 + 6 + (roomy ? (split ? 68 : 96) : 78) + 6 + (roomy ? 32 : 16) + 6 + chartH + 6;
    return root(Column(pad, { verticalArrangement: gap(6) }, header(inner), top(),
      roomy ? chips() : chartHead(s.range === "1R" ? "1 rok" : s.range === "MAX" ? "Całość" : s.range), chart(M.height(chartH).fillMaxWidth()),
      list(inner, H - (E - 4) - 8 - headH - newsH),
      withNews ? Column(M.fillMaxWidth().background(K.box, RoundedCornerShape(16)).padding({ horizontal: 12, vertical: 8 }), { verticalArrangement: gap(4) },
        Row({ verticalAlignment: middle, horizontalArrangement: gap(6) }, Icon("bullhorn", M.size(20), { tint: K.soft }), say("Najnowsza wiadomość", 13, Medium, K.soft)), newsRow(s.news[0])) : null));
  },
};
