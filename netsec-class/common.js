// Supabase 공개(publishable) 키 — 브라우저에 노출되어도 되는 키. 접근은 RLS(읽기·추가만)로 제한됩니다.
const SB_URL = "https://vonyoyqbuzfpopdynprw.supabase.co";
const SB_KEY = "sb_publishable_EYYgKj3tVk45ArPdj-5HcA_48p-UQ6F";
const SB_API = SB_URL + "/rest/v1/ns_submissions";
const SB_HEADERS = { apikey: SB_KEY, "Content-Type": "application/json" };

async function sbInsert(row) {
  const res = await fetch(SB_API, { method: "POST", headers: { ...SB_HEADERS, Prefer: "return=minimal" }, body: JSON.stringify(row) });
  if (!res.ok) throw new Error("저장 실패 (" + res.status + ")");
}

async function sbSelect(filters, order = "created_at.desc", limit = 500) {
  const q = Object.entries(filters).map(([k, v]) => `${k}=eq.${encodeURIComponent(v)}`).join("&");
  const res = await fetch(`${SB_API}?select=*&${q}&order=${order}&limit=${limit}`, { headers: SB_HEADERS });
  if (!res.ok) throw new Error("불러오기 실패 (" + res.status + ")");
  return res.json();
}

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, "");
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) e.append(kid.nodeType ? kid : String(kid));
  return e;
}

function timeAgo(iso) {
  const s = Math.floor((Date.now() - new Date(iso)) / 1000);
  if (s < 60) return "방금 전";
  if (s < 3600) return Math.floor(s / 60) + "분 전";
  if (s < 86400) return Math.floor(s / 3600) + "시간 전";
  return new Date(iso).toLocaleString("ko-KR");
}

function setStatus(node, text, kind) { node.textContent = text; node.className = "status " + (kind || ""); }

// ---------- 03 탐지 실습: 가상 로그 ----------
// 모든 값은 수업용 가상 자료입니다. IP는 문서용 예약 대역(192.0.2.0/24, 198.51.100.0/24, 203.0.113.0/24)만 사용합니다.
function makeRng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

const FIELDS = {
  avg_interval_ms: { label: "평균 요청 간격(ms)", hint: "작을수록 기계 속도" },
  concurrent_sessions: { label: "동시 세션 수", hint: "클수록 병렬 실행" },
  endpoints_per_min: { label: "분당 탐색 엔드포인트 수", hint: "클수록 자동 정찰" },
  error_rate_pct: { label: "오류 응답 비율(%)", hint: "클수록 무작위 탐색" },
};

function buildLogs() {
  const r = makeRng(20261221);
  const between = (a, b) => Math.round(a + r() * (b - a));
  const humanUA = ["Chrome/131 (Windows)", "Safari/18 (macOS)", "Edge/131 (Windows)", "Firefox/133 (Linux)", "Chrome/131 (Android)"];
  const agentUA = ["python-httpx/0.27", "Go-http-client/2.0", "Chrome/131 (Windows)", "aiohttp/3.10"];
  const logs = [];
  for (let i = 0; i < 26; i++) logs.push({
    src_ip: `198.51.100.${between(10, 250)}`, user_agent: humanUA[i % humanUA.length],
    avg_interval_ms: between(900, 7000), concurrent_sessions: between(1, 2), endpoints_per_min: between(1, 7),
    error_rate_pct: between(0, 7), label: "normal", note: "사람 사용자", phase: "" });
  logs.push({ src_ip: "192.0.2.10", user_agent: "kube-probe/1.31", avg_interval_ms: 200, concurrent_sessions: 1, endpoints_per_min: 1, error_rate_pct: 0, label: "normal", note: "정상 자동화(헬스체크)", phase: "" });
  logs.push({ src_ip: "192.0.2.11", user_agent: "backup-sync/2.4", avg_interval_ms: 320, concurrent_sessions: 3, endpoints_per_min: 3, error_rate_pct: 1, label: "normal", note: "정상 자동화(백업 동기화)", phase: "" });
  for (let i = 0; i < 9; i++) logs.push({
    src_ip: `203.0.113.${between(10, 250)}`, user_agent: agentUA[i % agentUA.length],
    avg_interval_ms: between(35, 380), concurrent_sessions: between(5, 16), endpoints_per_min: between(18, 60),
    error_rate_pct: between(12, 45), label: "attack", note: "AI 에이전트(서브에이전트)", phase: "정찰" });
  logs.push({ src_ip: "203.0.113.77", user_agent: "Chrome/131 (Windows)", avg_interval_ms: 1400, concurrent_sessions: 9, endpoints_per_min: 22, error_rate_pct: 18, label: "attack", note: "AI 에이전트(느리게 위장)", phase: "정찰 + 방어 회피" });
  logs.push({ src_ip: "203.0.113.78", user_agent: "Chrome/131 (macOS)", avg_interval_ms: 650, concurrent_sessions: 2, endpoints_per_min: 35, error_rate_pct: 26, label: "attack", note: "AI 에이전트(세션 수 위장)", phase: "정찰 + 방어 회피" });
  logs.push({ src_ip: "203.0.113.79", user_agent: "python-httpx/0.27", avg_interval_ms: 90, concurrent_sessions: 12, endpoints_per_min: 6, error_rate_pct: 4, label: "attack", note: "AI 에이전트(정찰 후 유출 단계)", phase: "측면 이동·유출" });
  // 섞기
  for (let i = logs.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [logs[i], logs[j]] = [logs[j], logs[i]]; }
  logs.forEach((l, i) => (l.session = "S" + String(i + 1).padStart(2, "0")));
  return logs;
}

function evalCond(row, c) {
  if (!c || !c.field || c.value === "" || c.value == null || isNaN(c.value)) return null;
  const v = row[c.field], t = Number(c.value);
  return c.op === "<" ? v < t : c.op === "<=" ? v <= t : c.op === ">" ? v > t : v >= t;
}

function scoreRule(logs, rule) {
  let tp = 0, fp = 0, fn = 0, tn = 0;
  const flags = logs.map((row) => {
    const a = evalCond(row, rule.c1), b = rule.useC2 ? evalCond(row, rule.c2) : null;
    let hit = a;
    if (a === null) hit = false;
    else if (b !== null) hit = rule.join === "OR" ? a || b : a && b;
    const atk = row.label === "attack";
    if (hit && atk) tp++; else if (hit && !atk) fp++; else if (!hit && atk) fn++; else tn++;
    return hit;
  });
  const precision = tp + fp ? tp / (tp + fp) : 0, recall = tp + fn ? tp / (tp + fn) : 0;
  const f1 = precision + recall ? (2 * precision * recall) / (precision + recall) : 0;
  return { flags, tp, fp, fn, tn, precision, recall, f1 };
}

function ruleToSigma(rule, title) {
  const cond = (c, name) => {
    const op = { "<": "lt", "<=": "lte", ">": "gt", ">=": "gte" }[c.op];
    return `  ${name}:\n    ${c.field}|${op}: ${c.value}`;
  };
  let sel = cond(rule.c1, "sel_1"), condition = "sel_1";
  if (rule.useC2 && rule.c2.field && rule.c2.value !== "") { sel += "\n" + cond(rule.c2, "sel_2"); condition = rule.join === "OR" ? "sel_1 or sel_2" : "sel_1 and sel_2"; }
  return `title: ${title || "AI 에이전트 기계 속도 징후"}\nstatus: experimental\nlogsource:\n  category: webserver   # 수업용 가상 로그\ndetection:\n${sel}\n  condition: ${condition}\nlevel: high`;
}
