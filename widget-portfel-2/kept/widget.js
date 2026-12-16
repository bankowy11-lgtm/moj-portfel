// Mój portfel: wartość portfela, zmiana dnia i wynik względem kosztu, z krzywą wartości i listą spółek.
const APP = "https://bankowy11-lgtm.github.io/moj-portfel/", DATA = APP + "data/", DAY = 86400000;
const M = Modifier, { Normal, Medium, SemiBold } = FontWeight, middle = Alignment.CenterVertically, gap = Arrangement.spacedBy;
const K = { ground: ColorProvider("#FF9A3C", "#6B1F0C"), ink: ColorProvider("#2A0E00", "#FFFFFF"), soft: ColorProvider("#5E2600", "#FFD2BD"), muted: ColorProvider("#5E2600", "#F2B49A"), box: ColorProvider("#FFB86E", "#55180A"), line: ColorProvider("#B35A1A", "#B0583A"), accent: ColorProvider("#1E3FAE", "#8DB4FF"), onAccent: ColorProvider("#FFFFFF", "#0E1F57"), track: ColorProvider("#FFC58A", "#93361A") };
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
    const flat = ok && H < 160 && W >= 250, side = ok && f === "wide" && !flat, hours = Math.floor((ctx.now - s.at) / 3600000), stale = ok && hours >= 2;
    const name = stale ? hours + (W < 250 ? " godz." : " godz. temu") : W < 170 ? "Portfel" : "Mój portfel";
    const headW = side ? Math.round((W - 2 * E - 16) / 2) : W - 2 * E, fs = small || headW < 150 ? 13 : 15, pct = !small && headW >= 190;
    const refresh = disc("arrowClockwise", "Odśwież", action("refresh"), K.track, K.ink, M, 36);
    const top = Row(M.fillMaxWidth(), { verticalAlignment: middle }, label(K, name, null, M.weight(1)), small ? null : refresh);
    const big = ok ? hero(K, money(s.total), headW, M, small ? 28 : 34) : say(ctx.loadError || s.failed ? "Brak danych" : "Pobieram dane", 20, FontWeight.Bold, K.ink, M, { maxLines: 2 });
    const fact = (word, v, p, size = fs, withPct = pct) => Row(M.fillMaxWidth(), { verticalAlignment: middle, horizontalArrangement: gap(6) }, say(word, size, Normal, K.soft),
      say(v == null ? "brak" : sg(v, zl) + " zł" + (withPct && p != null ? " (" + sg(p, pc) + "%)" : ""), size, Medium, K.ink, M.weight(1), { textAlign: TextAlign.End, fontFeatureSettings: "tnum" }));
    const facts = (m, size, withPct) => ok ? Column(m, { verticalArrangement: gap(4) }, fact("Dziś", s.day, s.dayp, size, withPct), fact("Wynik", s.pl, s.plp, size, withPct)) : null;
    const curve = m => s.hist.length > 1 ? Chart(m.semantics({ contentDescription: "Wartość portfela, ostatnie 3 miesiące" }), { type: "line", data: s.hist, color: K.accent, lineWidth: 2.5, xAxis: false, yAxis: false, fill: { from: 0.35, to: 0 }, mark: { at: -1, dot: 10 } }) : Spacer(m);
    const head = m => Column(m.heightIn({ min: 48 }).clickable(openUrl(APP)), big, facts(M.padding({ top: 6 })));
    const root = x => Surface({ color: K.ground, contentColor: K.ink }, x);
    // wiersze: wąskie (nazwa, pod nią wartość), szerokie (nazwa i wartość, pod nimi zmiana dnia)
    const day = p => "dziś " + (p.d == null ? "–" : sg(p.d, pc) + "%");
    const narrow = k => p => Column(M.fillMaxWidth().fillParentMaxHeight(1 / k), { verticalArrangement: gap(4, Alignment.CenterVertically) },
      say(p.n, 13, SemiBold, K.ink, M, { maxLines: 2 }), say(money(p.v), 13, Normal, K.soft, M, { fontFeatureSettings: "tnum" }));
    const broad = k => p => Column(M.fillMaxWidth().fillParentMaxHeight(1 / k), { verticalArrangement: gap(4, Alignment.CenterVertically) },
      Row(M.fillMaxWidth(), { horizontalArrangement: gap(8), verticalAlignment: middle }, say(p.n, 15, SemiBold, K.ink, M.weight(1)), say(money(p.v), 15, SemiBold, K.ink, M, { fontFeatureSettings: "tnum" })),
      say(day(p), 15, Normal, K.soft));
    const one = k => p => Row(M.fillMaxWidth().fillParentMaxHeight(1 / k), { horizontalArrangement: gap(12), verticalAlignment: middle },
      say(p.n, 15, SemiBold, K.ink, M.weight(1)), say(day(p), 15, Normal, K.soft, M, { fontFeatureSettings: "tnum" }), say(money(p.v), 15, SemiBold, K.ink, M, { fontFeatureSettings: "tnum" }));
    const list = (m, room, wideRows) => { const flatRows = wideRows && W - 2 * E >= 320 * ctx.fontScale, pitch = flatRows ? 38 : wideRows ? 52 : 54, k = Math.min(s.pos.length || 1, fits(room, pitch, ctx)); return LazyColumn(m, items(s.pos, { key: p => p.n }, (flatRows ? one : wideRows ? broad : narrow)(k))); };
    if (flat) return root(Row(M.fillMaxSize().padding({ horizontal: E, vertical: H < 130 ? 8 : 12 }), { horizontalArrangement: gap(12), verticalAlignment: middle },
      Column(M.weight(1).clickable(openUrl(APP)), label(K, name), hero(K, money(s.total), 100, M, 28)),
      Column(M.width(Math.ceil(112 * ctx.fontScale)), facts(M, 13, false))));
    if (side) return root(Column(M.fillMaxSize().padding(E), top, Row(M.weight(1).fillMaxWidth().padding({ top: 4 }), { horizontalArrangement: gap(16) },
      Column(M.width(headW).fillMaxHeight(), head(M), H >= 190 ? curve(M.weight(1).fillMaxWidth().padding({ top: 8 })) : null),
      list(M.weight(1).fillMaxHeight(), H - 2 * E - 40, false))));
    const headH = 36 + 41 + 6 + 4 + 2 * (fs + 4);
    if (small || !ok) return root(Column(M.fillMaxSize().padding({ horizontal: E, top: E, bottom: 8 }), top, head(M),
      ok && H - E - 8 - headH + 18 >= 62 ? list(M.weight(1).fillMaxWidth().padding({ top: 8 }), H - E - 8 - headH + 18 - 8, false) : Spacer(M.weight(1))));
    // tall i large: głowa, krzywa, lista spółek
    const wideRows = W >= 250, curveH = f === "large" ? Math.max(48, Math.round(H * 0.12)) : 48;
    return root(Column(M.fillMaxSize().padding({ horizontal: E, top: E, bottom: 8 }), top, head(M),
      curve(M.height(curveH + 20).fillMaxWidth().padding({ vertical: 10 })),
      list(M.weight(1).fillMaxWidth(), H - E - 8 - headH - curveH - 20, wideRows)));
  },
};
