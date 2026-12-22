// 공통: Supabase(공개 키 + 보안 함수), 학습자 정보, 화면 조립 도우미
const SB_URL = "https://vonyoyqbuzfpopdynprw.supabase.co";
const SB_KEY = "sb_publishable_EYYgKj3tVk45ArPdj-5HcA_48p-UQ6F";
const SB_H = { apikey: SB_KEY, "Content-Type": "application/json" };
const STORE = "ns-identity-v1"; // 10장 수업 웹 프로그램과 같은 키
const ID_TTL = 4 * 60 * 60 * 1000; // 공용 PC 대비: 4시간 지나면 다시 입력
window.__nsStarted = true;

function errMsg(status, body) {
  const m = body && (body.message || body.hint);
  if (m && /PIN|수업 코드|도움 요청|6자/.test(m)) return m;
  if (status === 0) return "인터넷 연결을 확인해 주세요.";
  if (status === 401 || status === 403) return "저장 권한이 없어요. 수업 코드를 확인해 주세요.";
  if (status === 503 || status === 540) return "서버가 잠시 멈춰 있어요. 교수자에게 알려 주세요.";
  return "서버와 연결하지 못했어요 (" + status + ").";
}
async function req(path, opts) {
  let r;
  try { r = await fetch(`${SB_URL}/rest/v1/${path}`, opts); } catch (e) { throw new Error(errMsg(0)); }
  if (!r.ok) { let b = null; try { b = await r.json(); } catch (e) {} throw new Error(errMsg(r.status, b)); }
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}
const sbAdd = (table, row) => req(table, { method: "POST", headers: { ...SB_H, Prefer: "return=minimal" }, body: JSON.stringify(row) });
const rpc = (fn, args) => req(`rpc/${fn}`, { method: "POST", headers: SB_H, body: JSON.stringify(args) });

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

function getMe() {
  let v = null;
  try { v = JSON.parse(localStorage.getItem(STORE) || "null"); } catch (e) {}
  if (v && (!v.at || Date.now() - v.at > ID_TTL)) { localStorage.removeItem(STORE); return null; }
  return v;
}
function setMe(v) { localStorage.setItem(STORE, JSON.stringify({ ...v, at: Date.now() })); }
function touchMe() { const v = getMe(); if (v) setMe(v); }
function logout() { localStorage.removeItem(STORE); location.href = "index.html"; }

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

// 상단 막대 (교수자 현황판 링크는 학생 메뉴에 두지 않음)
function topbar(active, teacher) {
  const me = teacher ? null : getMe();
  const link = (href, text, key) => el("a", { href, class: active === key ? "on" : "" }, text);
  const nav = teacher ? [link("teacher.html", "수업 현황판", "teacher")] : [link("index.html", "학기 홈", "home"), link("week.html", "이번 주", "week")];
  return el("header", { class: "bar" }, el("div", { class: "bar-in" },
    el("a", { class: "brand", href: teacher ? "teacher.html" : "index.html" },
      el("span", { class: "logo", "aria-hidden": "true", html: '<svg width="28" height="28" viewBox="0 0 28 28"><rect x="1" y="1" width="26" height="26" rx="6" fill="none" stroke="' + (teacher ? "#E5A93C" : "#7DD3C8") + '" stroke-width="2"/><path d="M7 14h5l2-5 3 10 2-5h2" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>' }),
      el("b", {}, teacher ? "네트워크 보안 · 교수자" : "네트워크 보안"), el("span", { class: "mono ver" }, "NetSec Lab 2027.1")),
    el("nav", { "aria-label": "주 메뉴" }, nav),
    me ? el("span", { class: "who" }, `${me.class_name || me.class_code} · ${me.team} · ${me.nickname}`,
      el("button", { class: "linkbtn", type: "button", onclick: logout, title: "공용 PC에서는 수업이 끝나면 눌러 주세요" }, "나가기")) : null));
}

// 화면 위 안내 띠(오류·알림)
function banner(kind, text, actionText, action) {
  return el("div", { class: "banner " + kind, role: kind === "err" ? "alert" : "status" }, el("span", {}, text),
    actionText ? el("button", { class: "btn ghost", type: "button", onclick: action }, actionText) : null);
}

// 수업 코드·팀·별명 입력 (수업 코드는 교수자가 만든 것만 통과)
function identityForm(onDone) {
  const st = el("p", { class: "status", role: "status" });
  const f = el("form", { class: "card id-form" },
    el("h2", {}, "수업에 들어가기"),
    el("p", { class: "muted" }, "교수자가 알려 준 수업 코드와 팀, 별명을 적어요. 실명·학번은 적지 마세요."),
    el("label", {}, "수업 코드", el("input", { class: "fld", name: "class_code", required: true, maxlength: 20, placeholder: "예: NS2027", autocomplete: "off" })),
    el("label", {}, "팀", el("input", { class: "fld", name: "team", required: true, maxlength: 20, placeholder: "예: 3팀", autocomplete: "off" })),
    el("label", {}, "별명", el("input", { class: "fld", name: "nickname", required: true, maxlength: 20, placeholder: "예: 방화벽곰", autocomplete: "off" })),
    el("p", { class: "muted", style: "font-size:13px" }, "실습실 공용 PC라면 수업이 끝날 때 위쪽 '나가기'를 눌러 주세요. 4시간이 지나면 자동으로 나가져요."),
    el("button", { class: "btn" }, "들어가기"), st);
  f.addEventListener("submit", async (e) => {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(f));
    for (const k in d) d[k] = d[k].trim();
    d.class_code = d.class_code.toUpperCase();
    st.textContent = "수업 코드를 확인하는 중…"; st.className = "status";
    try {
      const info = await rpc("ns_class_info", { p_code: d.class_code });
      if (!info || !info.length) { st.textContent = "없는 수업 코드예요. 교수자에게 받은 코드를 다시 확인해 주세요."; st.className = "status err"; return; }
      setMe({ class_code: d.class_code, class_name: info[0].name, team: d.team, nickname: d.nickname });
      onDone();
    } catch (err) { st.textContent = err.message; st.className = "status err"; }
  });
  return f;
}

// 수업 상태: {ok:true, state|null} 또는 오류 발생 시 throw
async function classState(code) {
  const rows = await rpc("ns_state", { p_code: code });
  return rows && rows[0] ? rows[0] : null;
}
const myEvents = (me, unit) => rpc("ns_my_events", { p_code: me.class_code, p_team: me.team, p_nick: me.nickname, p_unit: unit });

// 임시 저장(입력 중인 글)
const draftKey = (me, unit, kind) => `ns-draft:${me.class_code}:${me.team}:${me.nickname}:${unit}:${kind}`;
function getDraft(me, unit, kind) { try { return JSON.parse(localStorage.getItem(draftKey(me, unit, kind)) || "null"); } catch (e) { return null; } }
function setDraft(me, unit, kind, v) { try { localStorage.setItem(draftKey(me, unit, kind), JSON.stringify({ v, at: Date.now() })); } catch (e) {} }
function clearDraft(me, unit, kind) { localStorage.removeItem(draftKey(me, unit, kind)); }
