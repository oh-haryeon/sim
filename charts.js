// Charts for the wafer dashboard: histogram, scatter, bar, line.
// Reads window.DASH (set in index.html). Every chart follows the page's 집계 범위 slice and has a table twin.
(function () {
  const D = window.DASH;
  if (!D) return;
  const { ids, data, state, inRange, REASONS, ZONES, REASON_LABEL } = D;
  const LIMITS = window.LIMITS || {};
  const NS = "http://www.w3.org/2000/svg";
  const $ = id => document.getElementById(id);

  const COLS = [
    { k: "rc_ohm", l: "접촉저항", u: "Ω" },
    { k: "ioff_na", l: "누설전류", u: "nA" },
    { k: "vth_v", l: "문턱전압", u: "V" },
    { k: "idsat_ma", l: "포화전류", u: "mA" },
    { k: "ox_thk_nm", l: "산화막 두께", u: "nm" },
    { k: "particle_cnt", l: "먼지 개수", u: "개" },
    { k: "radius_mm", l: "중심에서 거리", u: "mm" },
  ];
  const COL = Object.fromEntries(COLS.map(c => [c.k, c]));
  const colName = k => `${COL[k].l} (${COL[k].u})`;
  const wcolor = i => `var(--s${i + 1})`;

  const cs = {
    type: "hist",
    hist: { col: "vth_v", bins: 20 },
    scatter: { x: "rc_ohm", y: "ioff_na", only: "all" },
    bar: { cat: "reason", measure: "count" },
    line: { x: "radius", y: "rate", reason: "" },
  };

  // open a given chart directly, e.g. index.html#line
  const fromHash = location.hash.slice(1);
  if (["hist", "scatter", "bar", "line"].includes(fromHash)) cs.type = fromHash;

  // ---------- helpers
  function mk(tag, attrs, parent, text) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  function hh(tag, attrs, parent, text) {
    const e = document.createElement(tag);
    for (const k in attrs || {}) e.setAttribute(k, attrs[k]);
    if (text != null) e.textContent = text;
    if (parent) parent.appendChild(e);
    return e;
  }
  const fmt = v => (Number.isInteger(v) ? String(v) : String(+Number(v).toPrecision(4)));
  function niceStep(range, n) {
    const raw = range / n, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
    return (f < 1.5 ? 1 : f < 3 ? 2 : f < 7 ? 5 : 10) * p;
  }
  function ticks(a, b, n) {
    const s = niceStep(b - a || 1, n), t = [];
    for (let v = Math.ceil(a / s - 1e-9) * s; v <= b + s * 1e-9; v += s) t.push(+v.toPrecision(12));
    return t;
  }
  function niceMax(b, n) {
    const s = niceStep(b || 1, n);
    return Math.ceil(b / s - 1e-9) * s;
  }
  const rowsOf = id => data[id].filter(inRange);
  const pct = (a, b) => (b ? (a / b) * 100 : 0);

  // ---------- tooltip (labels are data: textContent only)
  const tip = $("tip");
  function showTip(x, y, title, rows) {
    tip.replaceChildren();
    hh("div", { class: "t" }, tip, title);
    rows.forEach(r => {
      const row = hh("div", { class: "r" }, tip);
      if (r.color) hh("span", { class: "k", style: `border-color:${r.color}` }, row);
      hh("b", {}, row, r.value);
      hh("span", { class: "l" }, row, r.label);
    });
    tip.hidden = false;
    const w = tip.offsetWidth, h = tip.offsetHeight;
    let left = x + 14, top = y + 14;
    if (left + w > window.innerWidth - 8) left = x - w - 14;
    if (top + h > window.innerHeight - 8) top = y - h - 14;
    tip.style.left = Math.max(8, left) + "px";
    tip.style.top = Math.max(8, top) + "px";
  }
  const hideTip = () => { tip.hidden = true; };
  function tipAtEl(el, title, rows) {
    const r = el.getBoundingClientRect();
    showTip(r.left + r.width / 2, r.top + r.height / 2, title, rows);
  }

  // ---------- frame
  const VW = 720, VH = 340, M = { l: 56, r: 64, t: 24, b: 48 };
  const PW = VW - M.l - M.r, PH = VH - M.t - M.b;

  function newSVG(label) {
    const svg = mk("svg", { viewBox: `0 0 ${VW} ${VH}`, role: "img", "aria-label": label });
    return svg;
  }
  function yGrid(svg, tks, ys, unit) {
    tks.forEach(v => {
      const y = ys(v);
      mk("line", { x1: M.l, x2: VW - M.r, y1: y, y2: y, stroke: v === 0 ? "var(--axis)" : "var(--line)", "stroke-width": 1 }, svg);
      mk("text", { x: M.l - 8, y: y + 4, "text-anchor": "end", "font-size": 11, fill: "var(--muted)" }, svg, fmt(v));
    });
    if (unit) mk("text", { x: 4, y: 12, "text-anchor": "start", "font-size": 11, fill: "var(--muted)" }, svg, unit);
  }
  function xTicks(svg, tks, xs, title) {
    tks.forEach(v => {
      mk("text", { x: xs(v), y: VH - M.b + 18, "text-anchor": "middle", "font-size": 11, fill: "var(--muted)" }, svg, fmt(v));
    });
    if (title) mk("text", { x: M.l + PW / 2, y: VH - 6, "text-anchor": "middle", "font-size": 11, fill: "var(--muted)" }, svg, title);
  }
  function roundedTop(x, y, w, h) {
    const r = Math.min(4, w / 2, h);
    return `M${x},${y + h} L${x},${y + r} Q${x},${y} ${x + r},${y} L${x + w - r},${y} Q${x + w},${y} ${x + w},${y + r} L${x + w},${y + h} Z`;
  }
  function empty(box, msg) {
    hh("p", { class: "note" }, box, msg || "집계 범위 안에 다이가 없습니다. 범위를 넓혀 주세요.");
    return { head: [], rows: [] };
  }
  function legend(box, kind) {
    if (ids.length < 2) return;
    const lg = hh("div", { class: "clegend" }, box);
    ids.forEach((id, i) => {
      const s = hh("span", {}, lg);
      hh("i", { class: kind === "sq" ? "sq" : "", style: kind === "sq" ? `background:${wcolor(i)}` : `border-color:${wcolor(i)}` }, s);
      s.appendChild(document.createTextNode(id));
    });
  }
  function svgPoint(svg, ev) {
    const r = svg.getBoundingClientRect(), k = VW / r.width;
    return { x: (ev.clientX - r.left) * k, y: (ev.clientY - r.top) * k, k };
  }

  // ---------- histogram
  function drawHist(box) {
    const { col, bins } = cs.hist, meta = COL[col], lim = LIMITS[col] || {};
    const vals = ids.map(id => rowsOf(id).map(d => d[col]));
    const all = vals.flat();
    if (!all.length) return empty(box);
    const intCol = col === "particle_cnt";
    let lo = Math.min(...all, lim.lo ?? Infinity), hi = Math.max(...all, lim.hi ?? -Infinity), nb = bins;
    if (intCol) { lo = Math.min(0, lo) - 0.5; hi = hi + 0.5; nb = Math.round(hi - lo); }
    if (hi === lo) { lo -= 0.5; hi += 0.5; }
    const step = (hi - lo) / nb;
    const counts = ids.map(() => Array(nb).fill(0));
    vals.forEach((vs, i) => vs.forEach(v => { counts[i][Math.min(nb - 1, Math.floor((v - lo) / step))]++; }));
    const ymax = niceMax(Math.max(...counts.flat(), 1), 5);
    const xs = v => M.l + ((v - lo) / (hi - lo)) * PW, ys = v => M.t + PH - (v / ymax) * PH;

    hh("p", { class: "cap" }, box, `${meta.l} 분포 (${nb}구간)`);
    const svg = newSVG(`${meta.l} 히스토그램`);
    yGrid(svg, ticks(0, ymax, 5), ys, "다이 수");
    xTicks(svg, intCol ? ticks(0, hi, 8).filter(Number.isInteger) : ticks(lo, hi, 8), xs, colName(col));
    const wash = mk("rect", { y: M.t, height: PH, fill: "var(--accent)", opacity: 0.08, visibility: "hidden" }, svg);

    const gw = PW / nb, ns = ids.length;
    const bw = Math.min(24, (gw - 4) / ns - 2);
    const total = ns * bw + (ns - 1) * 2;
    const label = b => (intCol ? `${Math.round(lo + b * step + 0.5)}개` : `${fmt(lo + b * step)} ~ ${fmt(lo + (b + 1) * step)} ${meta.u}`);
    for (let b = 0; b < nb; b++) {
      const gx = M.l + b * gw + (gw - total) / 2;
      ids.forEach((id, i) => {
        const c = counts[i][b];
        if (c > 0) mk("path", { d: roundedTop(gx + i * (bw + 2), ys(c), bw, ys(0) - ys(c)), fill: wcolor(i) }, svg);
      });
    }
    // limit lines (pass conditions), solid hairlines
    [["lo", "하한"], ["hi", "상한"]].forEach(([k, name]) => {
      if (lim[k] == null) return;
      const x = xs(lim[k]);
      mk("line", { x1: x, x2: x, y1: M.t, y2: M.t + PH, stroke: "var(--muted)", "stroke-width": 1 }, svg);
      // label inside the plot, beside the line (lower limit to its right, upper limit to its left)
      mk("text", { x: k === "lo" ? x + 5 : x - 5, y: M.t + 13, "text-anchor": k === "lo" ? "start" : "end", "font-size": 11, fill: "var(--muted)" }, svg, `${name} ${lim[k]}`);
    });
    // hit targets: one per bin, over the full plot height
    for (let b = 0; b < nb; b++) {
      const hit = mk("rect", { class: "hit", x: M.l + b * gw, y: M.t, width: gw, height: PH, fill: "transparent", tabindex: 0, "aria-label": label(b) }, svg);
      const show = ev => {
        wash.setAttribute("x", M.l + b * gw); wash.setAttribute("width", gw); wash.setAttribute("visibility", "visible");
        const rows = ids.map((id, i) => ({ color: wcolor(i), value: String(counts[i][b]), label: `${id} 다이` }));
        if (ev.type === "focus") tipAtEl(hit, label(b), rows); else showTip(ev.clientX, ev.clientY, label(b), rows);
      };
      const hide = () => { wash.setAttribute("visibility", "hidden"); hideTip(); };
      hit.addEventListener("pointermove", show); hit.addEventListener("focus", show);
      hit.addEventListener("pointerleave", hide); hit.addEventListener("blur", hide);
    }
    box.appendChild(svg);
    legend(box, "sq");
    if (lim.lo != null || lim.hi != null) hh("p", { class: "note" }, box, "세로선은 합격기준표의 합격 조건입니다.");
    return {
      head: [meta.l + " 구간", ...ids.map(id => id + " 다이 수")],
      rows: Array.from({ length: nb }, (_, b) => [label(b), ...ids.map((id, i) => counts[i][b])]),
    };
  }

  // ---------- scatter
  function corr(pts) {
    const n = pts.length; if (n < 3) return null;
    const mx = pts.reduce((s, p) => s + p.x, 0) / n, my = pts.reduce((s, p) => s + p.y, 0) / n;
    let sxy = 0, sxx = 0, syy = 0;
    pts.forEach(p => { sxy += (p.x - mx) * (p.y - my); sxx += (p.x - mx) ** 2; syy += (p.y - my) ** 2; });
    return sxx && syy ? sxy / Math.sqrt(sxx * syy) : null;
  }
  function drawScatter(box) {
    const { x: cx, y: cy, only } = cs.scatter, mx = COL[cx], my = COL[cy];
    const use = ids.slice(0, 3); // the validated palette holds for 3 series in all-pairs charts
    const series = use.map(id => rowsOf(id).filter(d => only === "all" || d.pass_fail === "FAIL").map(d => ({ x: d[cx], y: d[cy], d, id })));
    const pts = series.flat();
    if (!pts.length) return empty(box, "표시할 다이가 없습니다.");
    const dom = (k, vs) => {
      const lim = LIMITS[k] || {};
      let a = Math.min(...vs, lim.lo ?? Infinity), b = Math.max(...vs, lim.hi ?? -Infinity);
      if (a === b) { a -= 0.5; b += 0.5; }
      const pad = (b - a) * 0.04; return [a - pad, b + pad];
    };
    const [x0, x1] = dom(cx, pts.map(p => p.x)), [y0, y1] = dom(cy, pts.map(p => p.y));
    const xs = v => M.l + ((v - x0) / (x1 - x0)) * PW, ys = v => M.t + PH - ((v - y0) / (y1 - y0)) * PH;

    hh("p", { class: "cap" }, box, `${mx.l} × ${my.l}`);
    const svg = newSVG(`${mx.l}과 ${my.l} 산점도`);
    const yt = ticks(y0, y1, 5), xt = ticks(x0, x1, 8);
    yGrid(svg, yt, ys, my.u + " · " + my.l);
    xTicks(svg, xt, xs, colName(cx));
    // pass limits as solid hairlines
    [[cx, xs, true], [cy, ys, false]].forEach(([k, sc, isX]) => {
      const lim = LIMITS[k] || {};
      ["lo", "hi"].forEach(s => {
        if (lim[s] == null) return;
        const p = sc(lim[s]);
        mk("line", isX ? { x1: p, x2: p, y1: M.t, y2: M.t + PH, stroke: "var(--muted)", "stroke-width": 1 } : { x1: M.l, x2: VW - M.r, y1: p, y2: p, stroke: "var(--muted)", "stroke-width": 1 }, svg);
      });
    });
    const layer = mk("g", {}, svg);
    const drawn = [];
    series.forEach((ps, i) => {
      // pass first, failures on top
      [...ps].sort((a, b) => (a.d.pass_fail === "FAIL") - (b.d.pass_fail === "FAIL")).forEach(p => {
        const fail = p.d.pass_fail === "FAIL";
        const px = xs(p.x), py = ys(p.y);
        mk("circle", { cx: px, cy: py, r: fail ? 5 : 4, fill: wcolor(i), opacity: only === "all" && !fail ? 0.5 : 1, stroke: "var(--panel)", "stroke-width": 2 }, layer);
        drawn.push({ px, py, p, i });
      });
    });
    const ring = mk("circle", { r: 9, fill: "none", stroke: "var(--ink)", "stroke-width": 1.5, visibility: "hidden" }, svg);
    const catcher = mk("rect", { x: M.l, y: M.t, width: PW, height: PH, fill: "transparent" }, svg);
    catcher.addEventListener("pointermove", ev => {
      const q = svgPoint(svg, ev);
      let best = null, bd = Infinity;
      drawn.forEach(o => { const dd = (o.px - q.x) ** 2 + (o.py - q.y) ** 2; if (dd < bd) { bd = dd; best = o; } });
      if (!best || Math.sqrt(bd) > 24) { ring.setAttribute("visibility", "hidden"); hideTip(); return; }
      ring.setAttribute("cx", best.px); ring.setAttribute("cy", best.py); ring.setAttribute("visibility", "visible");
      const d = best.p.d, fail = d.pass_fail === "FAIL";
      showTip(ev.clientX, ev.clientY, `${best.p.id} 다이 (${d.die_x}, ${d.die_y})`, [
        { color: wcolor(best.i), value: `${fmt(best.p.x)} ${mx.u}`, label: mx.l },
        { color: wcolor(best.i), value: `${fmt(best.p.y)} ${my.u}`, label: my.l },
        { value: fail ? "불량" : "합격", label: fail ? REASON_LABEL[d.fail_type] || d.fail_type : "" },
      ]);
    });
    catcher.addEventListener("pointerleave", () => { ring.setAttribute("visibility", "hidden"); hideTip(); });
    box.appendChild(svg);
    legend(box);
    hh("p", { class: "note" }, box, (only === "all" ? "큰 진한 점은 불량, 옅은 점은 합격입니다. " : "") + "세로·가로선은 합격기준표의 합격 조건입니다." + (ids.length > 3 ? " 산점도는 웨이퍼 3장까지만 그립니다." : ""));
    return {
      head: ["웨이퍼", "표시한 다이 수", `${mx.l} 평균 (${mx.u})`, `${my.l} 평균 (${my.u})`, "상관계수"],
      rows: series.map((ps, i) => {
        const n = ps.length, r = corr(ps);
        return [use[i], n, n ? fmt(ps.reduce((s, p) => s + p.x, 0) / n) : "-", n ? fmt(ps.reduce((s, p) => s + p.y, 0) / n) : "-", r == null ? "-" : r.toFixed(2)];
      }),
    };
  }

  // ---------- bar
  function drawBar(box) {
    const { cat, measure } = cs.bar;
    const cats = cat === "reason" ? REASONS.map(r => ({ k: r.key, l: r.label })) : ZONES.map(z => ({ k: z, l: z }));
    const stat = ids.map(id => {
      const rs = rowsOf(id), n = rs.length;
      return cats.map(c => {
        const inCat = cat === "reason" ? rs : rs.filter(d => d.zone === c.k);
        const f = inCat.filter(d => d.pass_fail === "FAIL" && (cat === "reason" ? d.fail_type === c.k : true)).length;
        const base = cat === "reason" ? n : inCat.length;
        return { f, base, v: measure === "count" ? f : pct(f, base) };
      });
    });
    if (!stat.flat().some(s => s.base)) return empty(box);
    const ymax = niceMax(Math.max(...stat.flat().map(s => s.v), measure === "count" ? 1 : 1), 5);
    const ys = v => M.t + PH - (v / ymax) * PH;
    const mname = measure === "count" ? "불량 개수" : cat === "reason" ? "불량률 (전체 다이 중 %)" : "불량률 (zone 다이 중 %)";
    hh("p", { class: "cap" }, box, `${cat === "reason" ? "불량 사유별" : "zone별"} ${mname}`);
    const svg = newSVG(`${cat === "reason" ? "불량 사유별" : "zone별"} ${mname} 막대그래프`);
    yGrid(svg, ticks(0, ymax, 5), ys, measure === "count" ? "개" : "%");
    const gw = PW / cats.length, ns = ids.length, bw = Math.min(24, (gw - 16) / ns - 2), total = ns * bw + (ns - 1) * 2;
    const wash = mk("rect", { y: M.t, height: PH, fill: "var(--accent)", opacity: 0.08, visibility: "hidden" }, svg);
    cats.forEach((c, j) => {
      const gx = M.l + j * gw + (gw - total) / 2;
      ids.forEach((id, i) => {
        const s = stat[i][j], h = ys(0) - ys(s.v);
        if (h > 0) mk("path", { d: roundedTop(gx + i * (bw + 2), ys(s.v), bw, h), fill: wcolor(i) }, svg);
        // value on the cap, only when it fits next to its neighbours
        if (s.v > 0 && gw / ns > 34) mk("text", { x: gx + i * (bw + 2) + bw / 2, y: ys(s.v) - 5, "text-anchor": "middle", "font-size": 11, fill: "var(--ink)" }, svg, measure === "count" ? String(s.f) : s.v.toFixed(1));
      });
      mk("text", { x: M.l + j * gw + gw / 2, y: VH - M.b + 18, "text-anchor": "middle", "font-size": 11, fill: "var(--muted)" }, svg, c.l);
      const hit = mk("rect", { class: "hit", x: M.l + j * gw, y: M.t, width: gw, height: PH, fill: "transparent", tabindex: 0, "aria-label": c.l }, svg);
      const show = ev => {
        wash.setAttribute("x", M.l + j * gw); wash.setAttribute("width", gw); wash.setAttribute("visibility", "visible");
        const rows = ids.map((id, i) => ({ color: wcolor(i), value: measure === "count" ? `${stat[i][j].f}개` : `${stat[i][j].v.toFixed(1)}%`, label: `${id} · ${stat[i][j].f} / ${stat[i][j].base}` }));
        if (ev.type === "focus") tipAtEl(hit, c.l, rows); else showTip(ev.clientX, ev.clientY, c.l, rows);
      };
      const hide = () => { wash.setAttribute("visibility", "hidden"); hideTip(); };
      hit.addEventListener("pointermove", show); hit.addEventListener("focus", show);
      hit.addEventListener("pointerleave", hide); hit.addEventListener("blur", hide);
    });
    box.appendChild(svg);
    legend(box, "sq");
    return {
      head: [cat === "reason" ? "불량 사유" : "zone", ...ids.flatMap(id => [`${id} 불량`, `${id} 기준 다이`, `${id} %`])],
      rows: cats.map((c, j) => [c.l, ...ids.flatMap((id, i) => [stat[i][j].f, stat[i][j].base, pct(stat[i][j].f, stat[i][j].base).toFixed(1)])]),
    };
  }

  // ---------- line
  function drawLine(box) {
    const { x: lx, y: ly, reason } = cs.line;
    const BIN = 10;
    const keyOf = d => (lx === "radius" ? Math.min(Math.floor(d.radius_mm / BIN), Math.floor(D.maxR / BIN)) : lx === "die_x" ? d.die_x : d.die_y);
    const xval = k => (lx === "radius" ? k * BIN + BIN / 2 : k);
    const per = ids.map(id => {
      const m = new Map();
      rowsOf(id).forEach(d => {
        const k = keyOf(d), e = m.get(k) || { n: 0, f: 0 };
        e.n++;
        if (d.pass_fail === "FAIL" && (!reason || d.fail_type === reason)) e.f++;
        m.set(k, e);
      });
      return m;
    });
    const keys = [...new Set(per.flatMap(m => [...m.keys()]))].sort((a, b) => a - b);
    if (!keys.length) return empty(box);
    const val = e => (ly === "rate" ? pct(e.f, e.n) : e.f);
    const ymax = niceMax(Math.max(...per.flatMap(m => [...m.values()].map(val)), 1), 5);
    const xmin = xval(keys[0]), xmax = xval(keys[keys.length - 1]);
    const lo = lx === "radius" ? 0 : xmin, hi = lx === "radius" ? (Math.floor(D.maxR / BIN) + 1) * BIN : Math.max(xmax, xmin + 1);
    const xs = v => M.l + ((v - lo) / (hi - lo)) * PW, ys = v => M.t + PH - (v / ymax) * PH;
    const xname = lx === "radius" ? `중심에서 거리 (${BIN}mm 구간)` : lx === "die_x" ? "die_x (가로 칸)" : "die_y (세로 칸)";
    const rname = reason ? REASON_LABEL[reason] : "전체 불량";
    const yname = ly === "rate" ? `불량률 (%)` : "불량 개수";
    hh("p", { class: "cap" }, box, `${xname}별 ${rname} ${ly === "rate" ? "불량률" : "개수"}`);
    const svg = newSVG(`${xname}별 ${yname} 꺾은선그래프`);
    yGrid(svg, ticks(0, ymax, 5), ys, ly === "rate" ? "%" : "개");
    xTicks(svg, lx === "radius" ? ticks(0, hi, 7) : ticks(lo, hi, 8).filter(Number.isInteger), xs, xname);

    const cross = mk("line", { y1: M.t, y2: M.t + PH, stroke: "var(--muted)", "stroke-width": 1, visibility: "hidden" }, svg);
    const ends = [];
    ids.forEach((id, i) => {
      const pts = keys.map(k => ({ k, e: per[i].get(k) })).filter(p => p.e);
      // break the line where a series has no dies in a bin
      let path = "", prev = null;
      keys.forEach(k => {
        const e = per[i].get(k);
        if (!e) { prev = null; return; }
        path += (prev === null ? "M" : "L") + xs(xval(k)) + "," + ys(val(e)); prev = k;
      });
      mk("path", { d: path, fill: "none", stroke: wcolor(i), "stroke-width": 2, "stroke-linejoin": "round", "stroke-linecap": "round" }, svg);
      pts.forEach(p => mk("circle", { cx: xs(xval(p.k)), cy: ys(val(p.e)), r: 4, fill: wcolor(i), stroke: "var(--panel)", "stroke-width": 2 }, svg));
      const last = pts[pts.length - 1];
      if (last) ends.push({ i, id, x: xs(xval(last.k)), y: ys(val(last.e)) });
    });
    // direct end labels, only when they do not collide
    ends.sort((a, b) => a.y - b.y);
    if (ends.length <= 4 && ends.every((e, j) => j === 0 || e.y - ends[j - 1].y >= 14)) {
      ends.forEach(e => mk("text", { x: e.x + 9, y: e.y + 4, "font-size": 11, fill: "var(--ink)" }, svg, e.id));
    }
    const dots = ids.map((id, i) => mk("circle", { r: 6, fill: "none", stroke: "var(--ink)", "stroke-width": 1.5, visibility: "hidden" }, svg));
    const catcher = mk("rect", { x: M.l, y: M.t, width: PW, height: PH, fill: "transparent" }, svg);
    catcher.addEventListener("pointermove", ev => {
      const q = svgPoint(svg, ev), v = lo + ((q.x - M.l) / PW) * (hi - lo);
      let k = keys[0], bd = Infinity;
      keys.forEach(kk => { const dd = Math.abs(xval(kk) - v); if (dd < bd) { bd = dd; k = kk; } });
      const px = xs(xval(k));
      cross.setAttribute("x1", px); cross.setAttribute("x2", px); cross.setAttribute("visibility", "visible");
      const rows = ids.map((id, i) => {
        const e = per[i].get(k);
        if (e) { dots[i].setAttribute("cx", px); dots[i].setAttribute("cy", ys(val(e))); dots[i].setAttribute("visibility", "visible"); } else dots[i].setAttribute("visibility", "hidden");
        return { color: wcolor(i), value: e ? (ly === "rate" ? `${pct(e.f, e.n).toFixed(1)}%` : `${e.f}개`) : "-", label: e ? `${id} · ${e.f} / ${e.n}` : `${id} · 다이 없음` };
      });
      const t = lx === "radius" ? `${k * BIN} ~ ${k * BIN + BIN} mm` : `${lx} = ${k}`;
      showTip(ev.clientX, ev.clientY, t, rows);
    });
    catcher.addEventListener("pointerleave", () => { cross.setAttribute("visibility", "hidden"); dots.forEach(d => d.setAttribute("visibility", "hidden")); hideTip(); });
    box.appendChild(svg);
    legend(box);
    hh("p", { class: "note" }, box, "불량률 = 해당 구간에서 불량인 다이 ÷ 그 구간의 다이 수입니다. 구간의 다이가 적으면 비율이 크게 흔들립니다(마우스를 올리면 개수가 보입니다).");
    return {
      head: [lx === "radius" ? "거리 구간 (mm)" : lx, ...ids.flatMap(id => [`${id} 불량`, `${id} 다이`, `${id} %`])],
      rows: keys.map(k => [lx === "radius" ? `${k * BIN} ~ ${k * BIN + BIN}` : k, ...ids.flatMap((id, i) => {
        const e = per[i].get(k); return e ? [e.f, e.n, pct(e.f, e.n).toFixed(1)] : ["-", 0, "-"];
      })]),
    };
  }

  // ---------- controls
  function field(parent, label, el) {
    const w = hh("div", {}, parent);
    hh("label", {}, w, label);
    w.appendChild(el);
    return w;
  }
  function select(opts, value, onchange) {
    const s = hh("select");
    opts.forEach(([v, l]) => { const o = hh("option", { value: v }, s, l); if (v === value) o.selected = true; });
    s.addEventListener("change", () => onchange(s.value));
    return s;
  }
  const colOpts = COLS.map(c => [c.k, `${c.l} (${c.u})`]);
  function buildControls() {
    const ctl = $("ctl");
    ctl.replaceChildren();
    const seg = hh("div", { class: "seg", role: "group", "aria-label": "그래프 종류" });
    [["hist", "히스토그램"], ["scatter", "산점도"], ["bar", "막대"], ["line", "꺾은선"]].forEach(([k, l]) => {
      const b = hh("button", { "aria-pressed": String(cs.type === k) }, seg, l);
      b.addEventListener("click", () => { cs.type = k; buildControls(); draw(); });
    });
    field(ctl, "그래프 종류", seg);
    const t = cs.type;
    if (t === "hist") {
      field(ctl, "측정 열", select(colOpts, cs.hist.col, v => { cs.hist.col = v; buildControls(); draw(); }));
      if (cs.hist.col !== "particle_cnt") {
        const r = hh("input", { type: "range", min: 5, max: 40, step: 1, value: cs.hist.bins });
        const lab = field(ctl, `구간 수 ${cs.hist.bins}`, r);
        r.addEventListener("input", () => { cs.hist.bins = +r.value; lab.querySelector("label").textContent = `구간 수 ${r.value}`; draw(); });
      }
    } else if (t === "scatter") {
      field(ctl, "가로축", select(colOpts, cs.scatter.x, v => { cs.scatter.x = v; draw(); }));
      field(ctl, "세로축", select(colOpts, cs.scatter.y, v => { cs.scatter.y = v; draw(); }));
      field(ctl, "표시", select([["all", "전체 다이"], ["fail", "불량만"]], cs.scatter.only, v => { cs.scatter.only = v; draw(); }));
    } else if (t === "bar") {
      field(ctl, "묶는 기준", select([["reason", "불량 사유"], ["zone", "zone"]], cs.bar.cat, v => { cs.bar.cat = v; draw(); }));
      field(ctl, "값", select([["count", "불량 개수"], ["rate", "불량률 (%)"]], cs.bar.measure, v => { cs.bar.measure = v; draw(); }));
    } else {
      field(ctl, "가로축", select([["radius", "중심에서 거리"], ["die_x", "die_x (가로 칸)"], ["die_y", "die_y (세로 칸)"]], cs.line.x, v => { cs.line.x = v; draw(); }));
      field(ctl, "값", select([["rate", "불량률 (%)"], ["count", "불량 개수"]], cs.line.y, v => { cs.line.y = v; draw(); }));
      field(ctl, "불량 사유", select([["", "전체"], ...REASONS.map(r => [r.key, r.label])], cs.line.reason, v => { cs.line.reason = v; draw(); }));
    }
  }

  function draw() {
    hideTip();
    const box = $("chartbox");
    box.replaceChildren();
    const fn = { hist: drawHist, scatter: drawScatter, bar: drawBar, line: drawLine }[cs.type];
    const tbl = fn(box);
    const host = $("charttable");
    host.replaceChildren();
    if (tbl && tbl.head.length) {
      const t = hh("table", {}, host);
      const tr = hh("tr", {}, hh("thead", {}, t));
      tbl.head.forEach(h => hh("th", {}, tr, h));
      const tb = hh("tbody", {}, t);
      tbl.rows.forEach(r => { const row = hh("tr", {}, tb); r.forEach(c => hh("td", {}, row, String(c))); });
    }
  }

  window.drawCharts = draw;
  buildControls();
  draw();
})();
