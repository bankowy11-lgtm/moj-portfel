// Mój portfel: wartość, dziś i wynik, a obok lub pod nimi lista spółek z kursem i dzisiejszą zmianą (zielona w górę, czerwona w dół).
const APP = "https://bankowy11-lgtm.github.io/moj-portfel/", DATA = APP + "data/", DAY = 86400000;
const M = Modifier, { Normal, Medium, SemiBold, Bold } = FontWeight, middle = Alignment.CenterVertically, gap = Arrangement.spacedBy;
const K = { ground: ColorProvider("#26272B", "#18191C"), ink: ColorProvider("#FFFFFF", "#FFFFFF"), soft: ColorProvider("#B5B8BF", "#A9ADB5"), tile: ColorProvider("#3A3C42", "#2C2E33"),
  up: ColorProvider("#4ADE80", "#4ADE80"), down: ColorProvider("#FF7A7A", "#FF7A7A"), track: ColorProvider("#3A3C42", "#2C2E33") };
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
const tone = (v, f = pc) => (v == null || !/[1-9]/.test(f.format(Math.abs(v))) ? K.soft : v > 0 ? K.up : K.down);

widget = {
  initialState: { at: 0, total: 0, pl: 0, plp: 0, day: null, dayp: null, hist: [], pos: [], failed: 0, quotes: [], upd: "" }, refreshMinutes: 60,
  leftOut: { small: ["refresh"] },
  async load(ctx) {
    const get = async name => { const r = await fetch(DATA + name + ".json"); if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); };
    const [p, c] = await Promise.all([get("portfel"), get("ceny")]);
    const ceny = {}; for (const r of c.rows || []) ceny[r.ticker] = r;
    const fx = { PLN: 1 }; for (const k of ["USD", "EUR", "GBP"]) fx[k] = ceny[k + "PLN"]?.cena ?? 0;
    const by = {}; let total = 0, inv = 0, cost = 0, day = 0, any = false;
    for (const r of p.rows || []) {
      if (r.ticker === "CASH") { total += r.ilosc; continue; }
      const q = ceny[r.ticker], price = q?.cena ?? r.cena_srednia, v = r.ilosc * price * (fx[r.waluta] ?? 0), d = q?.zmiana_1d_pct ?? null, dv = d == null ? 0 : v - v / (1 + d / 100);
      total += v; inv += v; cost += r.koszt_pln; if (d != null) { day += dv; any = true; }
      const b = by[r.ticker] ??= { n: r.spolka, t: r.ticker, c: price, w: r.waluta, d, v: 0 };
      b.v += v;
    }
    if (!(total > 0)) throw new Error("no data");
    Object.assign(ctx.state, { at: ctx.now, upd: c.aktualizacja || "", total: Math.round(total), pl: Math.round(inv - cost), plp: cost > 0 ? (inv / cost - 1) * 100 : 0,
      day: any ? Math.round(day) : null, dayp: any ? day / (total - day) * 100 : null,
      quotes: Object.values(by).sort((a, b) => b.v - a.v).slice(0, 60).map(b => ({ n: b.n, t: b.t, c: b.c, w: b.w, d: b.d })) });
  },
  actions: { async refresh(ctx) { try { await widget.load(ctx); ctx.state.failed = 0; } catch (e) { ctx.state.failed = (ctx.state.failed || 0) + 1; } } },
  render(ctx) {
    const s = ctx.state, E = edge(ctx), W = ctx.width, H = ctx.height, f = ctx.size, small = f === "small", ok = s.total > 0 && (s.quotes || []).length > 0, fsc = ctx.fontScale;
    const flat = ok && H < 160 && W >= 250, side = ok && f === "wide" && !flat && W >= 320;
    const modeOf = w => (w >= 300 * fsc ? "full" : w >= 200 * fsc ? "mid" : "narrow");
    const when = s.upd ? new Date(s.upd) : null, ymd = d => new Intl.DateTimeFormat("en-CA", { timeZone: ctx.timeZone }).format(d);
    const time = !when || isNaN(when) ? "" : new Intl.DateTimeFormat("pl-PL", ymd(when) === ymd(new Date(ctx.now)) ? { hour: "2-digit", minute: "2-digit", timeZone: ctx.timeZone } : { day: "numeric", month: "short", timeZone: ctx.timeZone }).format(when);
    const refresh = disc("arrowClockwise", "Odśwież", action("refresh"), K.track, K.ink, M, 32);
    // nagłówek: tytuł, godzina kursów, odświeżanie
    const title = w => { const roomy = w >= 200 * fsc;
      return Row(M.fillMaxWidth().heightIn({ min: 32 }), { verticalAlignment: middle, horizontalArrangement: gap(6) },
        say(roomy ? "Mój portfel" : "Portfel", roomy ? 17 : 13, SemiBold, K.ink, M.weight(1)), roomy && time ? say(time, 15, Normal, K.soft) : null, small ? null : refresh); };
    // podsumowanie: wartość, dziś i wynik
    const dayTxt = wide => s.day == null ? "dziś –" : "dziś " + sg(s.day, zl) + (wide ? " zł (" + sg(s.dayp, p1) + "%)" : "");
    const resTxt = wide => "wynik " + sg(s.pl, zl) + (wide ? " zł (" + sg(s.plp, p1) + "%)" : "");
    const summary = (w, showTime = true) => { const wide = w >= 190 * fsc, fz = w >= 300 * fsc ? 15 : 13;
      return ok ? Column(M.fillMaxWidth().heightIn({ min: 48 }).clickable(openUrl(APP)), { verticalArrangement: gap(2) },
        say(money(s.total), 20, Bold, K.ink, M, { fontFeatureSettings: "tnum" }), say(dayTxt(wide), fz, Medium, tone(s.day)), say(resTxt(wide), fz, Medium, tone(s.pl)), showTime && !small && w < 200 * fsc && time ? say("kursy " + time, 13, Normal, K.soft) : null)
        : say(ctx.loadError || s.failed ? "Brak danych" : "Pobieram dane", 20, Bold, K.ink, M, { maxLines: 2 }); };
    // wiersze spółek
    const chg = q => q.d == null ? "–" : sg(q.c - q.c / (1 + q.d / 100), pc) + " (" + sg(q.d, pc) + "%)";
    const pct = q => q.d == null ? "–" : sg(q.d, pc) + "%";
    const price = q => px(q.c) + " " + CUR[q.w];
    const avatar = q => Box(M.size(36).background(K.tile, CircleShape), { contentAlignment: Alignment.Center }, say(q.n.slice(0, 1).toUpperCase(), 17, Bold, K.ink));
    const rowFull = k => q => Row(M.fillMaxWidth().fillParentMaxHeight(1 / k), { verticalAlignment: middle, horizontalArrangement: gap(10) }, avatar(q),
      Column(M.weight(1), { verticalArrangement: gap(2) }, say(q.n, 17, SemiBold, K.ink), say(q.t, 13, Normal, K.soft)),
      Column(M.padding({ end: 3 }), { horizontalAlignment: Alignment.End, verticalArrangement: gap(2) }, say(price(q), 17, SemiBold, K.ink, M, { fontFeatureSettings: "tnum" }), say(chg(q), 13, Medium, tone(q.d), M, { fontFeatureSettings: "tnum" })));
    const rowMid = k => q => Row(M.fillMaxWidth().fillParentMaxHeight(1 / k), { verticalAlignment: middle, horizontalArrangement: gap(8) },
      Column(M.weight(1), { verticalArrangement: gap(2) }, say(q.n, 15, SemiBold, K.ink, M, { maxLines: 2 }), say(q.t, 13, Normal, K.soft)),
      Column(M.padding({ end: 3 }), { horizontalAlignment: Alignment.End, verticalArrangement: gap(2) }, say(price(q), 15, SemiBold, K.ink, M, { fontFeatureSettings: "tnum" }), say(pct(q), 13, Medium, tone(q.d), M, { fontFeatureSettings: "tnum" })));
    const rowNarrow = k => q => Column(M.fillMaxWidth().fillParentMaxHeight(1 / k), { verticalArrangement: gap(2, Alignment.CenterVertically) },
      say(q.n, 13, SemiBold, K.ink, M, { maxLines: 2 }),
      Row(M.fillMaxWidth(), { verticalAlignment: middle, horizontalArrangement: gap(6) }, say((q.c >= 100 ? zl.format(q.c) : px(q.c)) + " " + CUR[q.w], 13, Normal, K.soft, M.weight(1), { fontFeatureSettings: "tnum" }), say(sg(q.d ?? 0, p1) === "0,0" && q.d == null ? "–" : q.d == null ? "–" : sg(q.d, p1) + "%", 13, Medium, tone(q.d, p1), M, { fontFeatureSettings: "tnum" })));
    const list = (w, room, m = M.weight(1).fillMaxWidth()) => { const mode = modeOf(w), pitch = mode === "narrow" ? 52 : 50, k = Math.min(s.quotes.length, fits(room, pitch, ctx));
      return LazyColumn(m, items(s.quotes, { key: q => q.t }, (mode === "full" ? rowFull : mode === "mid" ? rowMid : rowNarrow)(k))); };
    const root = x => Surface({ color: K.ground, contentColor: K.ink }, x);
    if (flat) return root(Column(M.fillMaxSize().padding({ horizontal: E, vertical: 8 }),
      Row(M.fillMaxWidth(), { verticalAlignment: middle, horizontalArrangement: gap(8) }, Box(M.heightIn({ min: 32 }).clickable(openUrl(APP)), { contentAlignment: Alignment.CenterStart }, say(money(s.total), 17, Bold, K.ink, M, { fontFeatureSettings: "tnum" })),
        say(dayTxt(false), 13, Medium, tone(s.day), M.weight(1)), refresh),
      list(W - 2 * E, H - 16 - 32)));
    if (side) { const lw = Math.round((W - 2 * E - 16) * 0.42), rw = W - 2 * E - 16 - lw;
      return root(Column(M.fillMaxSize().padding({ horizontal: E, top: E - 4, bottom: 6 }), { verticalArrangement: gap(6) }, title(W - 2 * E),
        Row(M.weight(1).fillMaxWidth(), { horizontalArrangement: gap(16) }, Column(M.width(lw).fillMaxHeight(), summary(lw, false)),
          list(rw, H - (E - 4) - 6 - 38, M.weight(1).fillMaxHeight())))); }
    const w = W - 2 * E, headH = 32 + 6 + 24 + 2 * 18 + (!small && w < 200 * fsc ? 18 : 0) + 6;
    return root(Column(M.fillMaxSize().padding({ horizontal: E, top: E - 4, bottom: 6 }), { verticalArrangement: gap(6) }, title(w), summary(w),
      ok ? list(w, H - (E - 4) - 6 - headH) : Spacer(M.weight(1))));
  },
};
