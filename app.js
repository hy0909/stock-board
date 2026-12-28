"use strict";
const DAY = 864e5;
const STALE = 100; // 월별 자료는 늦게 발표되므로 이 날수까지는 마지막 값을 보여 준다
const num = (v, n = 0) => v.toLocaleString("ko-KR", { minimumFractionDigits: n, maximumFractionDigits: n });
const usd = v => "$" + num(v, v < 100 ? 2 : 0);
const pct = v => num(v, 2) + "%";
const SERIES = [
  { id: "nasdaq", name: "나스닥", pane: "price", c: 1, on: 1, f: v => num(v) },
  { id: "kospi", name: "코스피", pane: "price", c: 2, on: 1, f: v => num(v) },
  { id: "btc", name: "비트코인", pane: "price", c: 3, on: 1, f: usd },
  { id: "gold", name: "금", pane: "price", c: 4, on: 1, f: usd },
  { id: "silver", name: "은", pane: "price", c: 5, on: 1, f: usd },
  { id: "eth", name: "이더리움", pane: "price", c: 6, f: usd },
  { id: "usdkrw", name: "원/달러 환율", pane: "price", c: 7, f: v => num(v) + "원" },
  { id: "wti", name: "국제 유가", pane: "price", c: 8, f: usd },
  { id: "fedfunds", name: "미국 기준금리", pane: "rate", c: 1, on: 1, f: pct },
  { id: "us10y", name: "미국 10년 국채 금리", short: "미국 10년 금리", pane: "rate", c: 2, on: 1, f: pct },
  { id: "krcall", name: "한국 콜금리", pane: "rate", c: 3, f: pct },
  { id: "cpi", name: "미국 물가 상승률", pane: "rate", c: 4, f: pct },
  { id: "unrate", name: "미국 실업률", pane: "rate", c: 5, f: pct },
  { id: "m2", name: "미국 통화량 증가율", short: "통화량 증가율", pane: "rate", c: 6, f: pct },
  { id: "curve", name: "장단기 금리 차", pane: "rate", c: 7, f: v => num(v, 2) + "%p" },
  { id: "vix", name: "변동성 지수(VIX)", short: "VIX", pane: "rate", c: 8, f: v => num(v, 1) },
];
const REGIONS = [["kr", "전국", 1], ["seoul", "서울", 1], ["gangnam", "강남 11개구", 1], ["gangbuk", "강북 14개구", 1], ["busan", "부산", 1], ["gyeonggi", "경기"], ["incheon", "인천"], ["daegu", "대구"]]
  .map(([id, name, on], i) => ({ id, name, on, region: true, pane: "price", c: i + 1, f: v => "지수 " + num(v, 1) }));
const byId = id => SERIES.find(s => s.id === id);
const TABS = {
  stock: { series: SERIES, title: "주가와 지표 비교", price: "가격" },
  apt: { series: [...REGIONS, { ...byId("krcall"), on: 1, c: 1 }, { ...byId("fedfunds"), on: 0, c: 2 }, { ...byId("us10y"), on: 0, c: 3 }], title: "한국 아파트 가격과 금리 비교", price: "아파트 (평균 가격)" },
};
const eok = v => num(v / 1e4, 1) + "억 원";
// 추측에 쓰는 지표. lag: 다음 달에야 알 수 있는 값이라 한 달 늦춰 비교. chg: 1년 전과 견준 변화로 비교, 없으면 값 자체로 비교
const CLUES = [
  { id: "fedfunds", lag: 1, chg: "p", why: "금리를 올리면 돈을 빌리는 비용이 늘어 주가에 부담이 됩니다." },
  { id: "us10y", why: "국채 이자가 높으면 주식 대신 채권을 사려는 돈이 늘어납니다." },
  { id: "curve", why: "10년 금리에서 2년 금리를 뺀 값입니다. 0보다 낮으면 경기 침체 신호로 봅니다." },
  { id: "cpi", lag: 1, why: "물가가 빨리 오르면 금리를 올릴 가능성이 커집니다." },
  { id: "unrate", lag: 1, chg: "p", why: "실업률이 빠르게 오르면 경기가 나빠지고 있다는 뜻입니다." },
  { id: "m2", lag: 1, why: "시중에 풀린 돈이 늘면 주식으로 들어오는 돈도 늘기 쉽습니다." },
  { id: "vix", why: "투자자가 예상하는 주가 출렁임입니다. 20을 넘으면 불안이 큰 편입니다." },
  { id: "usdkrw", chg: "%", why: "원화 가치가 떨어지면 외국인이 한국 주식을 팔기 쉽습니다." },
  { id: "wti", chg: "%", why: "유가가 오르면 기업 비용과 물가가 함께 오릅니다." },
  { id: "gold", chg: "%", why: "불안할 때 금을 찾는 사람이 늘어납니다." },
];
// 나스닥 종가의 고점과 저점. 20% 넘게 떨어진 때 가운데 널리 알려진 것만 담았다
const CRASHES = [
  ["1973-01-11", "1974-10-03", "오일 쇼크", -59.9],
  ["1987-08-27", "1987-10-28", "블랙 먼데이", -36.0],
  ["1989-10-09", "1990-10-16", "걸프전과 경기 침체", -33.0],
  ["1998-07-20", "1998-10-08", "러시아 채무 불이행", -29.5],
  ["2000-03-10", "2002-10-09", "닷컴 거품 붕괴", -77.9],
  ["2007-10-31", "2009-03-09", "세계 금융 위기", -55.6],
  ["2018-08-29", "2018-12-24", "금리 인상과 무역 갈등", -23.6],
  ["2020-02-19", "2020-03-23", "코로나19", -30.1],
  ["2021-11-19", "2022-12-28", "물가 급등과 금리 인상", -36.4],
  ["2024-12-16", "2025-04-08", "미국 관세 충격", -24.3],
].map(([a, b, name, drop], i) => ({ n: i + 1, a: Date.parse(a) / 864e5, b: Date.parse(b) / 864e5, name, drop }));
// 미국 대통령 취임일. 공화당은 보수, 민주당은 진보로 적는다
const PRESIDENTS = [
  ["1969-01-20", "닉슨", "보수"], ["1974-08-09", "포드", "보수"], ["1977-01-20", "카터", "진보"], ["1981-01-20", "레이건", "보수"],
  ["1989-01-20", "부시", "보수", "아버지 부시"], ["1993-01-20", "클린턴", "진보"], ["2001-01-20", "부시", "보수", "아들 부시"], ["2009-01-20", "오바마", "진보"],
  ["2017-01-20", "트럼프", "보수"], ["2021-01-20", "바이든", "진보"], ["2025-01-20", "트럼프", "보수"],
].map(([a, name, camp, full], i, all) => term(a, all[i + 1] && all[i + 1][0], name, camp, full));
// 한국 대통령 취임일과 퇴임일. 비는 기간은 권한대행이 맡은 때다
const KR_PRESIDENTS = [
  ["1963-12-17", "1979-10-26", "박정희", "보수"], ["1979-12-06", "1980-08-16", "최규하", "무소속"], ["1980-09-01", "1988-02-25", "전두환", "보수"],
  ["1988-02-25", "1993-02-25", "노태우", "보수"], ["1993-02-25", "1998-02-25", "김영삼", "보수"], ["1998-02-25", "2003-02-25", "김대중", "진보"],
  ["2003-02-25", "2008-02-25", "노무현", "진보"], ["2008-02-25", "2013-02-25", "이명박", "보수"], ["2013-02-25", "2017-03-10", "박근혜", "보수"],
  ["2017-05-10", "2022-05-10", "문재인", "진보"], ["2022-05-10", "2025-04-04", "윤석열", "보수"], ["2025-06-04", null, "이재명", "진보"],
].map(x => term(...x));
function term(a, b, name, camp, full) {
  return { a: Date.parse(a) / 864e5, b: b ? Date.parse(b) / 864e5 : Infinity, name, camp, full: `${full || name}(${camp})`, cls: { 보수: "right", 진보: "left" }[camp] || "none" };
}
const RANGES = [["1년", 1], ["3년", 3], ["5년", 5], ["10년", 10], ["20년", 20], ["전체", 0]];
const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const svg = (tag, attrs = {}, text) => { const n = document.createElementNS("http://www.w3.org/2000/svg", tag); for (const k in attrs) n.setAttribute(k, attrs[k]); if (text != null) n.textContent = text; return n; };
const iso = d => new Date(d * DAY).toISOString().slice(0, 10);
const day = s => Math.round(Date.parse(s) / DAY);
const dot = d => iso(d).replace(/-/g, ".");
const color = s => `var(--c${s.c})`;
const signed = (v, n = 1) => (v > 0 ? "+" : "") + num(v, n);
let data, first, last, tab = "stock";
const fresh = t => ({ from: 0, to: 0, range: 0, log: true, crash: t === "stock", pres: t === "stock", kpres: false, deal: "sale", on: new Set(TABS[t].series.filter(s => s.on).map(s => s.id)), ready: false });
const states = { stock: fresh("stock"), apt: fresh("apt") };
let state = states.stock;
const ask = { target: "nasdaq", horizon: 12 };
/** 항목의 자료. 아파트는 매매와 전세 가운데 고른 쪽 */
const get = s => data[s.region ? `${state.deal}-${s.id}` : s.id];
/** 아파트 평균 가격(만 원). 자료가 없는 때는 빈 글자 */
function avgAt(s, d) { if (!s.region) return ""; const a = data[`${state.deal}Avg-${s.id}`], i = at(a.d, d); return i >= 0 && d - a.d[i] <= STALE ? eok(a.v[i]) : ""; }

/** d 이하인 마지막 위치 (없으면 -1) */
function at(arr, d) { let lo = 0, hi = arr.length; while (lo < hi) { const m = (lo + hi) >> 1; arr[m] <= d ? lo = m + 1 : hi = m; } return lo - 1; }
function shiftYears(d, n) { const t = new Date(d * DAY); t.setUTCFullYear(t.getUTCFullYear() - n); return Math.round(t / DAY); }

function segment(box, options, get, set) {
  box.replaceChildren(...options.map(([label, v]) => {
    const b = el("button", { type: "button", textContent: label });
    b.dataset.v = v;
    b.onclick = () => { set(v); sync(); };
    return b;
  }));
  const sync = () => box.querySelectorAll("button").forEach(b => b.setAttribute("aria-pressed", b.dataset.v === String(get())));
  sync();
  return sync;
}

function setRange(years) {
  state.range = years; state.to = last;
  state.from = years ? shiftYears(last, years) : first;
  state.log = !years || years >= 10;
  syncInputs(); draw();
}
function syncInputs() {
  $("from").value = iso(state.from); $("to").value = iso(state.to); $("log").checked = state.log;
  for (const k of ["crash", "pres", "kpres"]) { $(k).checked = state[k]; $(k + "-box").hidden = !state[k]; }
}

function lists() {
  for (const pane of ["price", "rate"]) $("list-" + pane).replaceChildren(...TABS[tab].series.filter(s => s.pane === pane).map(s => {
    const { d, v } = get(s), box = el("input", { type: "checkbox", checked: state.on.has(s.id) });
    box.onchange = () => { box.checked ? state.on.add(s.id) : state.on.delete(s.id); draw(); };
    const key = el("span", { className: "key" }); key.style.background = color(s);
    return el("label", { className: "item", title: dot(d.at(-1)) + " 기준" }, box, key, el("span", { textContent: s.name }), el("span", { className: "val", textContent: avgAt(s, d.at(-1)) || s.f(v.at(-1)) }));
  }));
}

/** 목록에서 고른 시기만 크게 보기 */
function zoom(a, b) {
  state.from = Math.max(first, a); state.to = Math.min(last, b);
  state.range = null; state.log = false; syncInputs(); syncRange(); draw();
  $("chart").scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}
function presidents(id, list) {
  $(id).replaceChildren(...list.map(p => {
    const b = el("button", { type: "button" }, el("i", { className: p.cls }), el("span", {}, el("b", { textContent: p.full }), el("small", { textContent: dot(p.a) + " 취임" })));
    b.onclick = () => zoom(p.a, p.b);
    const li = el("li", {}, b); li.dataset.end = p.b;
    return li;
  }));
}
function crashes() {
  $("crashes").replaceChildren(...CRASHES.map(c => {
    const y0 = iso(c.a).slice(0, 4), y1 = iso(c.b).slice(0, 4);
    const b = el("button", { type: "button", title: `${dot(c.a)} – ${dot(c.b)}` }, el("i", { textContent: c.n }), el("span", {}, el("b", { textContent: c.name }), el("small", { textContent: (y0 === y1 ? y0 : `${y0}–${y1}`) + ` · ${signed(c.drop)}%` })));
    b.onclick = () => zoom(c.a - 180, c.b + 365);
    return el("li", {}, b);
  }));
}

/** 기간 안의 점과 기준값 */
function slice(s) {
  const { d, v } = get(s), a = at(d, state.from - 1) + 1, b = at(d, state.to) + 1;
  return { s, d: d.slice(a, b), v: v.slice(a, b), base: v[a] };
}

function linTicks(lo, hi, n) {
  const raw = (hi - lo || 1) / n, p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].find(k => k * p >= raw) * p, out = [];
  for (let t = Math.ceil(lo / step - 1e-9) * step; t <= hi + step * 1e-9; t += step) out.push(+t.toFixed(10));
  return out;
}
function logTicks(lo, hi) {
  const out = [], a = Math.floor(Math.log10(lo)), b = Math.ceil(Math.log10(hi)), span = Math.log10(hi / lo);
  const every = Math.ceil(span / 7), ks = span < 1.2 ? [1, 1.5, 2, 3, 5, 7] : span < 3 ? [1, 2, 5] : [1];
  for (let e = a; e <= b; e++) if (e % every === 0) for (const k of ks) { const t = k * 10 ** e; if (t >= lo * .999 && t <= hi * 1.001) out.push(t); }
  return out.length > 1 ? out : linTicks(lo, hi, 4);
}
const times = r => (r >= 1e4 ? num(r / 1e4, r < 1e5 && r % 1e4 ? 1 : 0) + "만" : num(r, r < 10 && r % 1 ? (r < 1 ? 2 : 1) : 0)) + "배";
function timeTicks(a, b, w) {
  const A = new Date(a * DAY), y0 = A.getUTCFullYear(), max = Math.max(3, Math.floor(w / 70)), years = (b - a) / 365.25, out = [];
  if (years > 2.5) {
    const step = [1, 2, 5, 10, 20].find(k => years / k <= max) || 20;
    for (let y = Math.ceil(y0 / step) * step; ; y += step) { const d = Date.UTC(y, 0, 1) / DAY; if (d > b) break; if (d >= a) out.push([d, String(y)]); }
  } else {
    const step = [1, 2, 3, 6].find(k => years * 12 / k <= max) || 6;
    for (let i = Math.ceil(A.getUTCMonth() / step) * step; ; i += step) { const d = Date.UTC(y0, i, 1) / DAY; if (d > b) break; if (d >= a) { const t = new Date(d * DAY); out.push([d, `${t.getUTCFullYear()}.${t.getUTCMonth() + 1}`]); } }
    if (out.length < 2 && b - a > 1) return [[a, dot(a)], [b, dot(b)]];
  }
  return out;
}

let hover = null, syncRange, syncDeal;
function draw() {
  const host = $("chart"), W = Math.max(280, host.clientWidth), small = W < 640;
  $("tip").hidden = true;
  const all = TABS[tab].series.filter(s => state.on.has(s.id)).map(slice).filter(x => x.d.length > 1);
  const price = all.filter(x => x.s.pane === "price"), rate = all.filter(x => x.s.pane === "rate");
  table(all);
  if (!all.length) { hover = null; $("base").textContent = ""; host.replaceChildren(el("p", { className: "empty", textContent: state.on.size ? "이 기간에는 표시할 자료가 없습니다. 기간을 넓혀 주세요." : "표시할 항목을 목록에서 골라 주세요." })); return; }
  const L = 52, R = small ? 10 : 112;
  // 번호가 겹치면 윗줄로 올린다
  const marks = !state.crash ? [] : CRASHES.filter(c => c.b >= state.from && c.a <= state.to).map(c => {
    const px = d => L + (Math.max(state.from, Math.min(state.to, d)) - state.from) / (state.to - state.from) * (W - L - R);
    const w = Math.max(3, px(c.b) - px(c.a)), mid = (px(c.a) + px(c.b)) / 2;
    return { c, x: mid - w / 2, w, mid };
  });
  const lanes = [];
  for (const m of marks) { let k = lanes.findIndex(x => m.mid - x >= 18); if (k < 0) k = lanes.length; lanes[k] = m.mid; m.lane = k; }
  const TOP = 30 + lanes.length * 18, GAP = 46, BOT = 26;
  const hp = price.length ? (rate.length ? (small ? 250 : 340) : (small ? 340 : 500)) : 0;
  const hr = rate.length ? (price.length ? (small ? 140 : 180) : (small ? 340 : 500)) : 0;
  const END = TOP + hp + (hp && hr ? GAP : 0) + hr, rowsOf = [["pres", "미국", PRESIDENTS], ["kpres", "한국", KR_PRESIDENTS]].filter(r => state[r[0]])
    .map(([key, country, list]) => ({ key, country, terms: list.filter(p => p.b > state.from && p.a < state.to) })), H = END + BOT + (rowsOf.length ? 6 + rowsOf.length * 38 : 0);
  const X = d => L + (d - state.from) / (state.to - state.from) * (W - L - R);
  const root = svg("svg", { viewBox: `0 0 ${W} ${H}`, height: H, tabindex: 0, role: "img", "aria-label": "주가와 지표 선그래프. 좌우 화살표 키로 날짜별 값을 볼 수 있습니다. 같은 값은 표로 보기에도 있습니다." });
  const ticks = timeTicks(state.from, state.to, W - L - R);
  const pane = (list, top, h, title, isPrice) => {
    const val = (x, i) => isPrice ? x.v[i] / x.base : x.v[i];
    let lo = Infinity, hi = -Infinity;
    for (const x of list) for (let i = 0; i < x.v.length; i++) { const y = val(x, i); if (isPrice && state.log && y <= 0) continue; if (y < lo) lo = y; if (y > hi) hi = y; }
    const log = isPrice && state.log;
    if (!isPrice) lo = Math.min(lo, 0);
    if (log) { const k = (hi / lo) ** .03 || 1.01; lo /= k; hi *= k; } else { const k = (hi - lo) * .04 || 1; hi += k; if (isPrice || lo < 0) lo -= k; }
    const Y = y => log ? top + h - Math.log(y / lo) / Math.log(hi / lo) * h : top + h - (y - lo) / (hi - lo) * h;
    root.append(svg("text", { x: 0, y: top === TOP ? 18 : top - 12, class: "pane" }, title));
    for (const m of marks) root.append(svg("rect", { x: m.x, y: top, width: m.w, height: h, class: "crash" }));
    for (const [d] of ticks) root.append(svg("line", { x1: X(d), x2: X(d), y1: top, y2: top + h, stroke: "var(--grid)" }));
    for (const r of rowsOf) for (const p of r.terms) if (p.a > state.from) root.append(svg("line", { x1: X(p.a), x2: X(p.a), y1: top, y2: top + h, class: "term " + r.key }));
    const asPct = isPrice && hi < 4;
    for (const t of log ? logTicks(lo, hi) : linTicks(lo, hi, h > 200 ? 6 : 4)) {
      const strong = isPrice ? t === 1 : t === 0;
      root.append(svg("line", { x1: L, x2: W - R, y1: Y(t), y2: Y(t), stroke: strong ? "var(--sub)" : "var(--grid)", "stroke-opacity": strong ? .6 : 1 }),
        svg("text", { x: L - 8, y: Y(t) + 4, "text-anchor": "end" }, isPrice ? (asPct ? signed((t - 1) * 100, 0) + "%" : times(t)) : num(t)));
    }
    const ends = [];
    for (const x of list) {
      let p = "", pen = "M";
      for (let i = 0; i < x.d.length; i++) { const y = val(x, i); if (log && y <= 0) { pen = "M"; continue; } p += pen + X(x.d[i]).toFixed(1) + " " + Y(y).toFixed(1); pen = "L"; }
      root.append(svg("path", { d: p, fill: "none", stroke: color(x.s), "stroke-width": small ? 1.5 : 2, "stroke-linejoin": "round", "data-id": x.s.id }));
      const y = Y(val(x, x.v.length - 1)); ends.push({ x, y0: y, y });
    }
    if (!small) {
      ends.sort((a, b) => a.y - b.y);
      for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 16);
      let max = top + h;
      for (let i = ends.length - 1; i >= 0; i--) { ends[i].y = Math.min(ends[i].y, max); max = ends[i].y - 16; }
      for (const e of ends) root.append(svg("path", { d: `M${X(e.x.d.at(-1))} ${e.y0}H${W - R}`, fill: "none", stroke: color(e.x.s), "stroke-width": 1, "stroke-dasharray": "2 3" }), svg("path", { d: `M${W - R + 2} ${e.y0}L${W - R + 12} ${e.y}h6`, fill: "none", stroke: color(e.x.s), "stroke-width": 1.5 }), svg("text", { x: W - R + 22, y: e.y + 4, class: "name" }, e.x.s.short || e.x.s.name));
    }
    return list.map(x => ({ ...x, y: i => Y(val(x, i)), rel: isPrice ? i => (x.v[i] / x.base - 1) * 100 : null }));
  };
  const rows = [];
  if (hp) rows.push(...pane(price, TOP, hp, (state.deal === "rent" ? "전세 가격지수" : tab === "apt" ? "매매 가격지수" : "가격") + " (기간 시작 대비)", true));
  if (hr) rows.push(...pane(rate, TOP + hp + (hp ? GAP : 0), hr, rate.some(x => x.s.id === "vix") ? "금리와 경제 지표 (%, VIX는 지수)" : "금리와 경제 지표 (%)", false));
  ticks.forEach(([d, t]) => root.append(svg("text", { x: Math.min(X(d), W - 18), y: END + 20, "text-anchor": "middle" }, t)));
  rowsOf.forEach(({ country, terms }, n) => {
  const y = END + 32 + n * 38;
  root.append(svg("text", { x: L - 8, y: y + 13, "text-anchor": "end" }, country), svg("text", { x: L - 8, y: y + 27, "text-anchor": "end" }, "대통령"));
  terms.forEach((p, i) => {
    const x0 = X(Math.max(p.a, state.from)), x1 = X(Math.min(p.b, state.to)), w = x1 - x0;
    root.append(svg("rect", { x: x0 + .5, y, width: Math.max(1, w - 1), height: 32, class: p.cls }));
    // 칸이 좁으면 두 줄로, 더 좁으면 비워 두고 목록과 말풍선에서 보여 준다. 맨 끝 칸은 오른쪽 여백에 적는다
    const one = p.name.length * 11 + 34, two = Math.max(p.name.length * 11, 28), out = !small && i === terms.length - 1 && w < one;
    if (out) root.append(svg("text", { x: x1 + 6, y: y + 20, class: "name" }, `${p.name}(${p.camp})`));
    else if (w >= one) root.append(svg("text", { x: x0 + w / 2, y: y + 20, "text-anchor": "middle", class: "name" }, `${p.name}(${p.camp})`));
    else if (w >= two) root.append(svg("text", { x: x0 + w / 2, y: y + 14, "text-anchor": "middle", class: "name tight" }, p.name), svg("text", { x: x0 + w / 2, y: y + 26, "text-anchor": "middle", class: "name camp" }, `(${p.camp})`));
  });
  });
  for (const m of marks) {
    const y = TOP - 10 - m.lane * 18, g = svg("g", { class: "badge" });
    if (m.lane) g.append(svg("line", { x1: m.mid, x2: m.mid, y1: y, y2: TOP }));
    g.append(svg("circle", { cx: m.mid, cy: y, r: 8 }), svg("text", { x: m.mid, y: y + 4, "text-anchor": "middle" }, m.c.n));
    root.append(g);
  }
  const cross = svg("g", { visibility: "hidden" }), line = svg("line", { y1: TOP, y2: END, stroke: "var(--sub)" });
  const dots = rows.map(r => svg("circle", { r: 4, fill: color(r.s), stroke: "var(--surface)", "stroke-width": 2 }));
  cross.append(line, ...dots); root.append(cross);
  const days = [...new Set(all.flatMap(x => x.d))].sort((a, b) => a - b);
  hover = { X, W, L, R, rows, days, cross, line, dots, i: null };
  root.onpointermove = root.onpointerdown = e => { const r = root.getBoundingClientRect(); const d = state.from + ((e.clientX - r.left) * W / r.width - L) / (W - L - R) * (state.to - state.from); show(nearest(days, d)); };
  root.onpointerleave = hide; root.onblur = hide;
  root.onkeydown = e => {
    const k = { ArrowLeft: -1, ArrowRight: 1, PageUp: -52, PageDown: 52 }[e.key];
    if (k) { e.preventDefault(); show(Math.max(0, Math.min(days.length - 1, (hover.i ?? days.length) + k))); }
    if (e.key === "Escape") hide();
  };
  host.replaceChildren(root);
  const late = price.filter(x => x.d[0] - state.from > 45);
  $("base").textContent = price.length ? `가격은 ${dot(state.from)}의 값을 1배(0%)로 놓고 비교합니다.` + (late.length ? ` 이때 자료가 없던 항목은 처음 나온 날이 기준입니다: ${late.map(x => `${x.s.name} ${dot(x.d[0])}`).join(", ")}.` : "") : "";
}
function nearest(days, d) { const i = at(days, d); return i < 0 ? 0 : i + 1 < days.length && days[i + 1] - d < d - days[i] ? i + 1 : i; }
function hide() { if (hover) { hover.cross.setAttribute("visibility", "hidden"); hover.i = null; } $("tip").hidden = true; }
function show(i) {
  const h = hover, d = h.days[i], tip = $("tip"), x = h.X(d); h.i = i;
  h.cross.setAttribute("visibility", "visible"); h.line.setAttribute("x1", x); h.line.setAttribute("x2", x);
  tip.replaceChildren(el("b", { textContent: dot(d) }));
  h.rows.forEach((r, n) => {
    const j = at(r.d, d), ok = j >= 0 && d - r.d[j] <= STALE;
    h.dots[n].setAttribute("visibility", ok ? "inherit" : "hidden");
    if (!ok) return;
    h.dots[n].setAttribute("cx", h.X(r.d[j])); h.dots[n].setAttribute("cy", r.y(j));
    const key = el("span", { className: "key" }); key.style.background = color(r.s);
    const g = r.rel && r.rel(j);
    tip.append(el("div", {}, key, el("strong", { textContent: r.s.f(r.v[j]) }), el("span", { textContent: r.s.name + (r.rel ? g >= 900 ? ` (${times(g / 100 + 1)})` : ` (${signed(g)}%)` : "") + (r.s.region && avgAt(r.s, d) ? ` · 평균 ${avgAt(r.s, d)}` : "") })));
  });
  const c = state.crash && CRASHES.find(c => d >= c.a && d <= c.b);
  if (c) tip.append(el("p", { textContent: `${c.n}. ${c.name}` }));
  for (const [k, country, list] of [["pres", "미국", PRESIDENTS], ["kpres", "한국", KR_PRESIDENTS]]) {
    const p = state[k] && list.find(p => d >= p.a && d < p.b);
    if (p) tip.append(el("p", { textContent: `${country} 대통령: ${p.full}` }));
  }
  tip.hidden = false;
  const w = tip.offsetWidth, max = h.W - w, left = x + 14 + w <= h.W ? x + 14 : x - 14 - w;
  tip.style.transform = `translate(${Math.max(0, Math.min(max, left))}px,34px)`;
}

function table(all) {
  const t = $("table"); if (!all.length) { t.replaceChildren(); return; }
  const y0 = new Date(state.from * DAY).getUTCFullYear(), y1 = new Date(state.to * DAY).getUTCFullYear(), rows = [];
  for (let y = y1; y >= y0; y--) {
    const end = Math.min(Date.UTC(y, 11, 31) / DAY, state.to);
    rows.push(el("tr", {}, el("th", { scope: "row", textContent: y === y1 ? dot(end) : `${y}년 말` }), ...all.map(x => { const j = at(x.d, end); return el("td", { textContent: j >= 0 && end - x.d[j] <= STALE ? x.s.f(x.v[j]) : "–" }); })));
  }
  t.replaceChildren(el("thead", {}, el("tr", {}, el("th", { textContent: "시점" }), ...all.map(x => el("th", { scope: "col", textContent: x.s.name })))), el("tbody", {}, ...rows));
}

/* ---------- 추측 ---------- */
const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
/** 달 번호(1970년 1월 = 0)마다 마지막 값 */
function monthly(id) {
  const { d, v } = data[id], m = new Map();
  d.forEach((x, i) => { const t = new Date(x * DAY); m.set((t.getUTCFullYear() - 1970) * 12 + t.getUTCMonth(), v[i]); });
  return m;
}
function study(clue, stock, h, nowMonth) {
  const raw = monthly(clue.id), m = new Map();
  for (const [k, v] of raw) {
    if (!clue.chg) m.set(k, v);
    else if (raw.has(k - 12)) m.set(k, clue.chg === "%" ? (v / raw.get(k - 12) - 1) * 100 : v - raw.get(k - 12));
  }
  const lastKey = Math.max(...m.keys()), now = m.get(lastKey), past = [];
  // 이번 달은 아직 끝나지 않았으므로 결과로 쓰지 않는다
  for (const [seen, v] of m) { const k = seen + (clue.lag || 0); if (k + h < nowMonth && stock.has(k) && stock.has(k + h)) past.push({ gap: Math.abs(v - now), r: (stock.get(k + h) / stock.get(k) - 1) * 100 }); }
  past.sort((a, b) => a.gap - b.gap);
  const near = past.slice(0, Math.max(12, Math.round(past.length * .2))).map(p => p.r), usual = median(past.map(p => p.r));
  return { now, value: raw.get(lastKey), n: near.length, mid: median(near), up: near.filter(r => r > 0).length / near.length * 100, usual, diff: median(near) - usual };
}
function guess() {
  const stock = monthly(ask.target), h = ask.horizon, nowMonth = Math.max(...stock.keys());
  const name = SERIES.find(s => s.id === ask.target).name, after = h === 12 ? "1년" : h + "개월";
  let better = 0, worse = 0;
  const head = ["지표", "지금", "비슷했던 달", `${after} 뒤 주가`, "오른 비율", "평소", "평소와 차이"];
  const rows = CLUES.map(c => {
    const s = SERIES.find(x => x.id === c.id), r = study(c, stock, h, nowMonth);
    if (r.diff >= 1) better++; else if (r.diff <= -1) worse++;
    const now = s.f(r.value) + (c.chg ? ` (1년 새 ${signed(r.now, c.chg === "%" ? 1 : 2)}${c.chg === "%" ? "%" : "%p"})` : "");
    const word = r.diff >= 1 ? "▲ " : r.diff <= -1 ? "▼ " : "";
    const cells = [now, r.n + "개", signed(r.mid) + "%", num(r.up) + "%", signed(r.usual) + "%", word + signed(r.diff) + "%p"];
    return el("tr", {}, el("th", { scope: "row" }, s.name, el("small", { textContent: c.why })), ...cells.map((t, i) => { const td = el("td", { textContent: t }); td.dataset.h = head[i + 1]; return td; }));
  });
  const same = CLUES.length - better - worse;
  $("verdict").textContent = `지표 ${CLUES.length}개 가운데 ${after} 뒤 ${name}이 평소보다 더 올랐던 쪽은 ${better}개, 덜 올랐던 쪽은 ${worse}개` + (same ? `, 비슷했던 쪽은 ${same}개입니다.` : "입니다.");
  if (ask.target === "kospi") $("verdict").textContent = $("verdict").textContent.replace("코스피이", "코스피가");
  $("guess").replaceChildren(el("thead", {}, el("tr", {}, ...head.map(t => el("th", { scope: "col", textContent: t })))), el("tbody", {}, ...rows));
}

const load = async f => { const r = await fetch(f, { cache: "no-cache" }); if (!r.ok) throw new Error(f + " " + r.status); return r.json(); };
/** 주소 끝이 #apt면 아파트 탭 */
function openTab() {
  tab = location.hash === "#apt" ? "apt" : "stock"; state = states[tab];
  document.querySelectorAll("nav a").forEach(a => a.hash === "#" + tab ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"));
  document.querySelectorAll("[data-tab]").forEach(n => { n.hidden = n.dataset.tab !== tab; });
  $("h-chart").textContent = TABS[tab].title; $("legend-price").textContent = TABS[tab].price;
  const ds = TABS[tab].series.filter(s => tab === "stock" || s.region).map(s => get(s).d);
  first = tab === "stock" ? data.nasdaq.d[0] : Math.min(...ds.map(d => d[0])); last = Math.max(...ds.map(d => d.at(-1)));
  for (const id of ["from", "to"]) { $(id).min = iso(first); $(id).max = iso(last); }
  // 이 탭의 기간보다 앞서 끝난 임기는 목록에서 뺀다
  document.querySelectorAll("#kpresidents li").forEach(li => { li.hidden = +li.dataset.end <= first; });
  lists();
  if (state.ready) { syncInputs(); syncRange(); syncDeal(); draw(); } else { state.ready = true; setRange(0); syncRange(); syncDeal(); }
}
async function start() {
  const [j, apt] = await Promise.all([load("data/market.json"), load("data/apt.json")]); data = { ...j.series, ...apt.series };
  const t = new Date(j.updated);
  $("updated").textContent = `${t.toLocaleString("ko-KR", { timeZone: "Asia/Seoul", year: "numeric", month: "long", day: "numeric", hour: "numeric", minute: "2-digit" })} 갱신` + (j.failed.length ? ` · 이번에 새로 받지 못한 항목: ${j.failed.map(id => SERIES.find(s => s.id === id).name).join(", ")}` : "") + (apt.failed.length ? " · 아파트 자료 일부는 지난 값입니다" : "");
  crashes(); presidents("presidents", PRESIDENTS); presidents("kpresidents", KR_PRESIDENTS);
  syncDeal = segment($("deal"), [["매매", "sale"], ["전세", "rent"]], () => state.deal, v => { state.deal = v; lists(); draw(); });
  syncRange = segment($("ranges"), RANGES, () => state.range, setRange);
  for (const id of ["from", "to"]) {
    $(id).onchange = () => {
      const a = day($("from").value), b = day($("to").value);
      if (!(a >= first && b <= last && b - a >= 7)) return; // 입력 중일 수 있으므로 칸을 벗어날 때 되돌린다
      state.from = a; state.to = b; state.range = null; syncRange(); draw();
    };
    $(id).onblur = syncInputs;
  }
  $("log").onchange = () => { state.log = $("log").checked; draw(); };
  for (const k of ["crash", "pres", "kpres"]) $(k).onchange = () => { state[k] = $(k).checked; syncInputs(); draw(); };
  segment($("target"), [["나스닥", "nasdaq"], ["코스피", "kospi"]], () => ask.target, v => { ask.target = v; guess(); });
  segment($("horizon"), [["3개월 뒤", 3], ["6개월 뒤", 6], ["1년 뒤", 12]], () => ask.horizon, v => { ask.horizon = v; guess(); });
  guess(); openTab(); addEventListener("hashchange", openTab);
  let w = 0;
  new ResizeObserver(() => { const n = $("chart").clientWidth; if (n !== w) { w = n; draw(); } }).observe($("chart"));
}
start().catch(e => { console.error(e); $("updated").textContent = "자료를 불러오지 못했습니다. 잠시 뒤 새로고침해 주세요."; });
