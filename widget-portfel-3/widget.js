// Mój portfel: wartość portfela, zmiana dnia i wynik względem kosztu; fala wartości z 3 miesięcy, pod nią lista spółek.
const APP = "https://bankowy11-lgtm.github.io/moj-portfel/", DATA = APP + "data/", DAY = 86400000;
const M = Modifier, { Normal, Medium, SemiBold } = FontWeight, middle = Alignment.CenterVertically, gap = Arrangement.spacedBy;
const K = { ground: ColorProvider("#1B2A8F", "#0E1650"), ink: ColorProvider("#FFFFFF", "#FFFFFF"), soft: ColorProvider("#C9D2FF", "#B8C0F0"), track: ColorProvider("#3A4CB8", "#2A3888"),
  band: ColorProvider("#FF7A1A", "#FF7A1A"), onBand: ColorProvider("#2A0E00", "#2A0E00"), softOnBand: ColorProvider("#5A2400", "#5A2400"), dot: ColorProvider("#FFFFFF", "#FFFFFF"),
  upFill: ColorProvider("#C6F432", "#C6F432"), upInk: ColorProvider("#1A2600", "#1A2600"), downFill: ColorProvider("#FF8FAB", "#FF8FAB"), downInk: ColorProvider("#3A0013", "#3A0013"), sumFill: ColorProvider("#7FE0FF", "#7FE0FF"), sumInk: ColorProvider("#00283A", "#00283A") };
// SYSTEM
const edge = ctx => (ctx.width < 150 || ctx.height < 130 ? 16 : 20);
const say = (text, size, weight, color, m = M, more) => Text(String(text), m, { fontSize: size, fontWeight: weight, color, letterSpacing: 0, maxLines: 1, overflow: TextOverflow.Ellipsis, ...(more?.maxLines > 1 && size < 20 ? { lineHeight: size * 1.3 } : {}), ...more });
const label = (K, text, icon, m = M) => Row(m, { verticalAlignment: Alignment.CenterVertically, horizontalArrangement: Arrangement.spacedBy(6) }, icon ? Icon(icon, M.size(20), { tint: K.ink }) : null, say(text, 15, FontWeight.Normal, K.soft));
const heroSize = (value, room, most = 34) => [48, 34, 28].find(s => s <= most && [...String(value)].reduce((w, c) => w + (/[a-z .,:]/.test(c) ? 0.52 : c > '⹿' ? 1 : 0.6), 0) * s <= room * 0.92) ?? 20;
const hero = (K, value, room, m = M, most = 34) => say(value, heroSize(value, room, most), FontWeight.Bold, K.ink, m, { maxLines: 2 });
const disc = (icon, says, onClick, fill, ink, m = M, size = 40, enabled = true) => FilledIconButton(m.size(size), { onClick, enabled, colors: IconButtonDefaults.filledIconButtonColors({ containerColor: fill, contentColor: ink }) }, Icon(icon, M.size(20), { bold: true, contentDescription: says }));
const fits = (room, pitch, ctx) => Math.max(1, Math.floor(room / (pitch * Math.min(ctx.fontScale, 1.2)) + (ctx.fontScale > 1 ? 0.15 : 0)));
// LICZBY
const zl = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 0 }), pc = new Intl.NumberFormat("pl-PL", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const sg = (v, f) => (Math.round(v * 10) > 0 ? "+" : Math.round(v * 10) < 0 ? "−" : "") + f.format(Math.abs(v));
const money = v => zl.format(v) + " zł";

widget = {
  initialState: { at: 0, total: 0, pl: 0, plp: 0, day: null, dayp: null, hist: [], pos: [], failed: 0 }, refreshMinutes: 60,
  leftOut: { small: ["refresh"] },
  async load(ctx) {
    const get = async name => { const r = await fetch(DATA + name + ".json"); if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); };
    const [p, c, h] = await Promise.all([get("portfel"), get("ceny"), get("historia")]);
    const ceny = {}; for (const r of c.rows || []) ceny[r.ticker] = r;
    const fx = { PLN: 1 }; for (const k of ["USD", "EUR", "GBP"]) fx[k] = ceny[k + "PLN"]?.cena ?? 0;
    const by = {}; let total = 0, inv = 0, cost = 0, day = 0, any = false;
    for (const r of p.rows || []) {
      if (r.ticker === "CASH") { total += r.ilosc; continue; }
      const q = ceny[r.ticker], v = r.ilosc * (q?.cena ?? r.cena_srednia) * (fx[r.waluta] ?? 0), d = q?.zmiana_1d_pct, dv = d == null ? 0 : v - v / (1 + d / 100);
      total += v; inv += v; cost += r.koszt_pln; if (d != null) { day += dv; any = true; }
      const b = by[r.spolka] ??= { n: r.spolka, v: 0, k: 0, dv: 0, dk: false };
      b.v += v; b.k += r.koszt_pln; if (d != null) { b.dv += dv; b.dk = true; }
    }
    if (!(total > 0)) throw new Error("no data");
    const rows = (h.rows || []).filter(x => x.wartosc_pln > 0).sort((a, b) => (a.data < b.data ? -1 : 1));
    if (!any && rows.length > 1) { day = rows.at(-1).wartosc_pln - rows.at(-2).wartosc_pln; any = true; }
    const from = rows.length ? new Date(Date.parse(rows.at(-1).data + "T12:00:00Z") - 91 * DAY).toISOString().slice(0, 10) : "";
    Object.assign(ctx.state, { at: ctx.now, total: Math.round(total), pl: Math.round(inv - cost), plp: cost > 0 ? (inv / cost - 1) * 100 : 0,
      day: any ? Math.round(day) : null, dayp: any ? day / (total - day) * 100 : null,
      hist: rows.filter(x => x.data >= from).map(x => Math.round(x.wartosc_pln)),
      pos: Object.values(by).sort((a, b) => b.v - a.v).slice(0, 60).map(b => ({ n: b.n, v: Math.round(b.v), d: b.dk ? b.dv / (b.v - b.dv) * 100 : null })) });
  },
  actions: { async refresh(ctx) { try { await widget.load(ctx); ctx.state.failed = 0; } catch (e) { ctx.state.failed = (ctx.state.failed || 0) + 1; } } },
  render(ctx) {
    const s = ctx.state, E = edge(ctx), W = ctx.width, H = ctx.height, f = ctx.size, small = f === "small", ok = s.total > 0;
    const flat = ok && H < 160 && W >= 250, side = ok && f === "wide" && !flat && W >= 320, hours = Math.floor((ctx.now - s.at) / 3600000), stale = ok && hours >= 2;
    const name = stale ? hours + (W < 250 ? " godz." : " godz. temu") : W < 170 ? "Portfel" : "Mój portfel";
    const leftW = side || flat ? Math.round(W * 0.5) : W, headW = leftW - 2 * E, fs = small || headW < 150 ? 13 : 15, pct = !small && headW >= 190;
    const refresh = disc("arrowClockwise", "Odśwież", action("refresh"), K.track, K.ink, M, 36);
    const top = Row(M.fillMaxWidth(), { verticalAlignment: middle }, label(K, name, null, M.weight(1)), small ? null : refresh);
    const big = ok ? hero(K, money(s.total), headW, M, small ? 28 : 34) : say(ctx.loadError || s.failed ? "Brak danych" : "Pobieram dane", 20, FontWeight.Bold, K.ink, M, { maxLines: 2 });
    // fakty: słowo, a obok kolorowy znaczek z kwotą (limonka w górę, róż w dół, błękit dla wyniku)
    const tight = headW < 120;
    const chip = (text, fill, ink, size) => Box(M.weight(1, false).background(fill, RoundedCornerShape(8)).padding({ horizontal: tight ? 6 : 8, vertical: 3 }),
      say(text, size, SemiBold, ink, M, { fontFeatureSettings: "tnum", autoSize: TextAutoSize.StepBased({ minFontSize: 11, maxFontSize: size }) }));
    const fact = (word, v, p, isDay, size, withPct, wordInk) => { const down = v != null && v < 0;
      return Row(M.fillMaxWidth(), { verticalAlignment: middle, horizontalArrangement: gap(6) }, say(word, size, Normal, wordInk, M.weight(1)),
        chip(v == null ? "brak" : sg(v, zl) + (tight ? "" : " zł") + (withPct && p != null ? " (" + sg(p, pc) + "%)" : ""), down ? K.downFill : isDay ? K.upFill : K.sumFill, down ? K.downInk : isDay ? K.upInk : K.sumInk, size)); };
    const facts = (m, size = fs, withPct = pct, wordInk = K.soft) => ok ? Column(m, { verticalArrangement: gap(4) }, fact("Dziś", s.day, s.dayp, true, size, withPct, wordInk), fact("Wynik", s.pl, s.plp, false, size, withPct, wordInk)) : null;
    const head = m => Column(m.heightIn({ min: 48 }).clickable(openUrl(APP)), big, facts(M.padding({ top: 6 })));
    // fala: górna krawędź pomarańczowego pasa to wartość portfela z 3 miesięcy, biała kropka to dziś
    const wave = (w, h) => { const v = s.hist; if (v.length < 2) return Box(M.size(w, h).background(K.band));
      const lo = Math.min(...v), hi = Math.max(...v), r = hi - lo || 1, x = i => i * 200 / (v.length - 1), y = n => 3 + (1 - (n - lo) / r) * 34;
      let p = "M0 40"; v.forEach((n, i) => { p += " L" + x(i).toFixed(1) + " " + y(n).toFixed(1); }); p += " L200 40 Z";
      return Box(M.fillMaxWidth().height(h).clip(RectangleShape), Canvas(M.fillMaxSize().semantics({ contentDescription: "Wartość portfela, ostatnie 3 miesiące" }), { viewport: [200, 40], contentScale: ContentScale.FillBounds }, d => { d.drawPath({ path: Path(p), color: K.band }); })); };
    const band = (m, pad, ...kids) => Column(m.background(K.band).padding(pad), ...kids);
    const root = x => Surface({ color: K.ground, contentColor: K.ink }, x);
    // wiersze na pomarańczowym pasie
    const day = p => "dziś " + (p.d == null ? "–" : sg(p.d, pc) + "%");
    const narrow = k => p => Column(M.fillMaxWidth().fillParentMaxHeight(1 / k), { verticalArrangement: gap(4, Alignment.CenterVertically) },
      say(p.n, 13, SemiBold, K.onBand, M, { maxLines: small ? 1 : 2 }), say(money(p.v), 13, Normal, K.softOnBand, M, { fontFeatureSettings: "tnum" }));
    const broad = k => p => Column(M.fillMaxWidth().fillParentMaxHeight(1 / k), { verticalArrangement: gap(4, Alignment.CenterVertically) },
      Row(M.fillMaxWidth(), { horizontalArrangement: gap(8), verticalAlignment: middle }, say(p.n, 15, SemiBold, K.onBand, M.weight(1)), say(money(p.v), 15, SemiBold, K.onBand, M, { fontFeatureSettings: "tnum" })),
      say(day(p), 15, Normal, K.softOnBand));
    const one = k => p => Row(M.fillMaxWidth().fillParentMaxHeight(1 / k), { horizontalArrangement: gap(12), verticalAlignment: middle },
      say(p.n, 15, SemiBold, K.onBand, M.weight(1)), say(day(p), 15, Normal, K.softOnBand, M, { fontFeatureSettings: "tnum" }), say(money(p.v), 15, SemiBold, K.onBand, M, { fontFeatureSettings: "tnum" }));
    const list = (m, room, wideRows, inner) => { const flatRows = wideRows && inner >= 320 * ctx.fontScale, pitch = flatRows ? 38 : wideRows ? 52 : 54, k = Math.min(s.pos.length || 1, fits(room, pitch, ctx)); return LazyColumn(m, items(s.pos, { key: p => p.n }, (flatRows ? one : wideRows ? broad : narrow)(k))); };
    if (flat) return root(Row(M.fillMaxSize(),
      Column(M.width(leftW).fillMaxHeight().padding({ horizontal: E, vertical: H < 130 ? 8 : 12 }).clickable(openUrl(APP)), { verticalArrangement: Arrangement.Center }, label(K, name), hero(K, money(s.total), headW, M, 28)),
      band(M.weight(1).fillMaxHeight(), { horizontal: 12 }, { verticalArrangement: Arrangement.Center }, facts(M, 13, false, K.softOnBand))));
    if (side) { const rw = W - leftW, wh = Math.max(20, Math.min(40, H - E - 40 - 8 - 2 * 54));
      return root(Row(M.fillMaxSize(), Column(M.width(leftW).fillMaxHeight().padding(E), Row(M.fillMaxWidth().height(36), { verticalAlignment: middle }, label(K, name, null, M.weight(1))), head(M.padding({ top: 4 }))),
        Column(M.width(rw).fillMaxHeight(), Row(M.fillMaxWidth().padding({ top: E, end: E }), { horizontalArrangement: Arrangement.End }, refresh), Spacer(M.height(4)), wave(rw, wh),
          band(M.weight(1).fillMaxWidth(), { horizontal: 16, bottom: 8 }, list(M.fillMaxSize(), H - E - 40 - wh - 8, false, rw - 32))))); }
    const headH = E + (small ? 18 : 36) + Math.round((small ? 28 : 34) * 1.17) + 6 + 2 * Math.round(fs * 1.17 + 6) + 4 + 8, rest = H - headH;
    const headBox = Column(M.fillMaxWidth().padding({ horizontal: E, top: E, bottom: 8 }), top, head(M));
    if (small || !ok || f === "wide") { const wh = 16, withList = ok && rest - wh - 8 >= 40;
      return root(Column(M.fillMaxSize(), headBox, withList ? null : Spacer(M.weight(1)),
        withList ? wave(W, wh) : wave(W, Math.max(12, Math.min(40, rest - 16))),
        withList ? band(M.weight(1).fillMaxWidth(), { horizontal: E, bottom: 8 }, list(M.fillMaxSize(), rest - wh - 8, false, W - 2 * E)) : null)); }
    // tall i large: głowa, fala, lista spółek na pasie
    const wideRows = W >= 250, wh = f === "large" ? Math.max(48, Math.round(H * 0.14)) : 40;
    return root(Column(M.fillMaxSize(), headBox, wave(W, wh),
      band(M.weight(1).fillMaxWidth(), { horizontal: E, top: 10, bottom: 8 }, list(M.fillMaxSize(), rest - wh - 18, wideRows, W - 2 * E))));
  },
};
