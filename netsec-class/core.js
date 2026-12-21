// 공통: Supabase(공개 키, RLS로 읽기·추가만 허용), 학습자 정보, 화면 조립 도우미
const SB_URL = "https://vonyoyqbuzfpopdynprw.supabase.co";
const SB_KEY = "sb_publishable_EYYgKj3tVk45ArPdj-5HcA_48p-UQ6F";
const SB_H = { apikey: SB_KEY, "Content-Type": "application/json" };
const STORE = "ns-identity-v1"; // 10장 수업 웹 프로그램과 같은 키를 써서 한 번만 입력

async function sbAdd(table, row) {
  const r = await fetch(`${SB_URL}/rest/v1/${table}`, { method: "POST", headers: { ...SB_H, Prefer: "return=minimal" }, body: JSON.stringify(row) });
  if (!r.ok) throw new Error("저장하지 못했어요 (" + r.status + ")");
}
async function sbGet(table, filters, order = "created_at.desc", limit = 1000) {
  const q = Object.entries(filters).map(([k, v]) => `${k}=eq.${encodeURIComponent(v)}`).join("&");
  const r = await fetch(`${SB_URL}/rest/v1/${table}?select=*&${q}&order=${order}&limit=${limit}`, { headers: SB_H });
  if (!r.ok) throw new Error("불러오지 못했어요 (" + r.status + ")");
  return r.json();
}

function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k === "class") e.className = v;
    else if (k === "html") e.innerHTML = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (v === true) e.setAttribute(k, "");
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) e.append(kid.nodeType ? kid : String(kid));
  return e;
}

function getMe() { try { return JSON.parse(localStorage.getItem(STORE) || "null"); } catch (e) { return null; } }
function setMe(v) { localStorage.setItem(STORE, JSON.stringify(v)); }

const ZONES = {
  base: { name: "출발 · 기초", cls: "z-base" },
  ext: { name: "경계와 프로토콜 · 외부망에서 DMZ로", cls: "z-ext" },
  dmz: { name: "접속과 인프라 · DMZ에서 내부망으로", cls: "z-dmz" },
  ai: { name: "학기 주제 · AI 에이전트 방어", cls: "z-ai" },
  field: { name: "현장 · 12~13주에 네 장 가운데 두 장", cls: "z-field" },
  soc: { name: "관제와 마무리", cls: "z-soc" },
};
const STEPS = [["도입", 10], ["개념 구조화", 30], ["핵심 실습", 55], ["사례 분석·대응", 35], ["정리", 20]];
const unitById = (id) => UNITS.find((u) => u.id === id);
const weekLabel = (u) => u.week ? `${u.week}주` : "12~13주 · 택 2";
const unitLabel = (u) => u.ch ? `${weekLabel(u)} · ${u.ch}장` : `${u.week}주 · 기초`;

// 상단 막대
function topbar(active) {
  const me = getMe();
  const link = (href, text, key) => el("a", { href, class: active === key ? "on" : "" }, text);
  return el("header", { class: "bar" }, el("div", { class: "bar-in" },
    el("a", { class: "brand", href: "index.html" },
      el("span", { class: "logo", "aria-hidden": "true", html: '<svg width="28" height="28" viewBox="0 0 28 28"><rect x="1" y="1" width="26" height="26" rx="6" fill="none" stroke="#7DD3C8" stroke-width="2"/><path d="M7 14h5l2-5 3 10 2-5h2" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>' }),
      el("b", {}, "네트워크 보안"), el("span", { class: "mono ver" }, "NetSec Lab 2027.1")),
    el("nav", { "aria-label": "주 메뉴" }, link("index.html", "학기 홈", "home"), link("week.html", "이번 주", "week"), link("teacher.html", "교수자 현황판", "teacher")),
    me ? el("span", { class: "who" }, `${me.class_code} · ${me.team} · ${me.nickname}`) : null));
}

// 수업 코드·팀·별명 입력(가상 별명만)
function identityForm(onDone) {
  const me = getMe() || {};
  const f = el("form", { class: "card id-form" },
    el("h2", {}, "수업에 들어가기"),
    el("p", { class: "muted" }, "교수자가 알려 준 수업 코드와 팀, 별명을 적어요. 실명·학번은 적지 마세요."),
    el("label", {}, "수업 코드", el("input", { class: "fld", name: "class_code", required: true, maxlength: 20, value: me.class_code || "", placeholder: "예: NS2027" })),
    el("label", {}, "팀", el("input", { class: "fld", name: "team", required: true, maxlength: 20, value: me.team || "", placeholder: "예: 3팀" })),
    el("label", {}, "별명", el("input", { class: "fld", name: "nickname", required: true, maxlength: 20, value: me.nickname || "", placeholder: "예: 방화벽곰" })),
    el("button", { class: "btn" }, "들어가기"));
  f.addEventListener("submit", (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(f));
    for (const k in d) d[k] = d[k].trim();
    if (d.class_code.length < 2) return;
    setMe({ class_code: d.class_code.toUpperCase(), team: d.team, nickname: d.nickname });
    onDone();
  });
  return f;
}

// 수업 상태: 지금 수업 중인 단원과 열린 단계(가장 최근 기록이 유효)
async function classState(code) {
  const rows = await sbGet("ns_class_state", { class_code: code }, "created_at.desc", 1);
  return rows[0] || null;
}
