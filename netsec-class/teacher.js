// 교수자 현황판: 단원·단계 열기, 팀별 진행, 도움 요청
const root = document.getElementById("app");
const TKEY = "ns-teacher-v1";
let conf = (() => { try { return JSON.parse(localStorage.getItem(TKEY) || "null"); } catch (e) { return null; } })() || { class_code: "", unit: "w1" };
let state = null, events = [];

function setupForm() {
  const f = el("form", { class: "card id-form" }, el("h2", {}, "수업 코드 입력"),
    el("p", { class: "muted" }, "학생들에게 알려 준 수업 코드를 적어요."),
    el("label", {}, "수업 코드", el("input", { class: "fld", name: "c", required: true, maxlength: 20, value: conf.class_code })), el("button", { class: "btn" }, "현황판 열기"));
  f.addEventListener("submit", (e) => { e.preventDefault(); conf.class_code = new FormData(f).get("c").trim().toUpperCase(); localStorage.setItem(TKEY, JSON.stringify(conf)); load(); });
  return f;
}

async function load() {
  document.getElementById("top").replaceChildren(topbar("teacher"));
  if (!conf.class_code) { root.replaceChildren(setupForm()); return; }
  try {
    state = await classState(conf.class_code);
    if (state && !conf._picked) conf.unit = state.unit;
    events = await sbGet("ns_events", { class_code: conf.class_code, unit: conf.unit }, "created_at.desc", 2000);
  } catch (e) { root.replaceChildren(el("p", { class: "status err" }, e.message)); return; }
  render();
}

async function setState(unit, open, st) {
  try { st.textContent = "바꾸는 중…"; await sbAdd("ns_class_state", { class_code: conf.class_code, unit, open_step: open }); conf.unit = unit; conf._picked = false; await load(); }
  catch (e) { st.textContent = e.message; st.className = "status err"; }
}

function render() {
  const u = unitById(conf.unit);
  const live = state && state.unit === u.id;
  const open = live ? state.open_step : 0;
  const st = el("p", { class: "status", role: "status" });
  const sel = el("select", { class: "fld", style: "min-height:44px" }, UNITS.map((x) => el("option", { value: x.id, selected: x.id === u.id }, `${unitLabel(x)} · ${x.title}`)));
  sel.addEventListener("change", () => { conf.unit = sel.value; conf._picked = true; localStorage.setItem(TKEY, JSON.stringify({ class_code: conf.class_code, unit: conf.unit })); load(); });

  // 팀·학생별 최신 기록
  const last = {};
  for (const e of events) { const k = `${e.team}|${e.nickname}|${e.kind}`; if (!last[k]) last[k] = e; }
  const teams = [...new Set(events.map((e) => e.team))].sort((a, b) => a.localeCompare(b, "ko", { numeric: true }));
  const members = (t) => [...new Set(events.filter((e) => e.team === t).map((e) => e.nickname))];
  const count = (t, kind) => members(t).filter((n) => last[`${t}|${n}|${kind}`]).length;
  const best = (t, kind) => Math.max(0, ...members(t).map((n) => (last[`${t}|${n}|${kind}`] || { payload: { done: [] } }).payload.done.length));
  const help = events.filter((e) => e.kind === "help");
  const lastHelp = (t) => help.find((h) => h.team === t);
  const respOf = (t) => members(t).map((n) => last[`${t}|${n}|resp`]).filter(Boolean)[0];
  const total = u.lab.classItems.length || 1;
  const allNames = [...new Set(events.map((e) => e.team + "|" + e.nickname))];
  const preN = allNames.filter((k) => last[k + "|pre"]).length;

  const kpis = el("section", { class: "kpis", "aria-label": "요약" },
    el("div", { class: "card kpi" }, el("span", {}, "사전 질문 답한 학생"), el("b", {}, `${preN} / ${allNames.length}명`)),
    el("div", { class: "card kpi" }, el("span", {}, "실습 수업 단계 마친 팀"), el("b", {}, `${teams.filter((t) => best(t, "lab") >= total).length} / ${teams.length}팀`)),
    el("div", { class: "card kpi" }, el("span", {}, "대응 흐름 제출 팀"), el("b", {}, `${teams.filter((t) => respOf(t)).length} / ${teams.length}팀`)),
    el("div", { class: "card kpi", style: help.length ? "background:var(--org-t);border-color:#F3C1A6" : "" }, el("span", {}, "도움 요청"), el("b", { class: help.length ? "warn-t" : "" }, `${new Set(help.map((h) => h.team)).size}팀`)));

  const table = el("table", { class: "t" },
    el("thead", {}, el("tr", {}, ["팀", "사전 질문", "01 도입", "02 개념", "03 실습", "04 대응 흐름", "05 퀴즈", "수업 후 확인", "도움 요청"].map((h, i) => el("th", { scope: "col", style: i === 0 ? "width:8%" : null }, h)))),
    el("tbody", {}, teams.length ? teams.map((t) => {
      const m = members(t).length, labN = best(t, "lab"), h = lastHelp(t);
      const checks = members(t).map((n) => last[`${t}|${n}|check`]).filter(Boolean);
      return el("tr", { style: h ? "background:var(--amb-t)" : null },
        el("th", { scope: "row" }, t),
        el("td", {}, `${count(t, "pre")} / ${m}명`), el("td", {}, `${count(t, "intro")} / ${m}`), el("td", {}, `${count(t, "concept")} / ${m}`),
        el("td", { class: labN >= total ? "ok-t" : labN ? "now-t" : "" }, u.id === "c10" ? "웹 프로그램" : `${labN} / ${total}`),
        el("td", { class: respOf(t) ? "ok-t" : "" }, respOf(t) ? "제출" : "—"),
        el("td", {}, `${members(t).filter((n) => (last[`${t}|${n}|quiz`] || {}).payload?.correct).length} / ${m} 정답`),
        el("td", { class: checks.length ? (checks.every((c) => c.payload.pass) ? "ok-t" : "warn-t") : "" }, checks.length ? `${checks.length}명 · ${checks.filter((c) => c.payload.pass).length}명 실패 0` : "—"),
        el("td", { class: h ? "warn-t" : "" }, h ? h.payload.text : ""));
    }) : el("tr", {}, el("td", { colspan: 9 }, "아직 이 단원에 제출한 학생이 없어요."))));

  const ctl = el("section", { class: "card" }, el("h2", { style: "font-size:17px" }, "단계 진행"),
    el("p", { class: "muted" }, live ? `학생 주차 페이지에 열린 단계: ${open ? "0" + open + " " + STEPS[open - 1][0] : "수업 전"}` : "이 단원은 지금 수업 중이 아니에요. 아래 버튼을 누르면 이 단원이 '이번 주'가 돼요."),
    el("div", { class: "stepctl" }, STEPS.map(([n], i) => el("button", { type: "button", class: live && open === i + 1 ? "on" : "", onclick: () => setState(u.id, i + 1, st) }, `0${i + 1}`))),
    el("div", { style: "display:flex;flex-wrap:wrap;gap:8px" },
      live && open < 5 ? el("button", { class: "btn", type: "button", onclick: () => setState(u.id, open + 1, st) }, `0${open + 1} ${STEPS[open][0]}(으)로 넘기기`) : null,
      el("button", { class: "btn ghost", type: "button", onclick: () => setState(u.id, 0, st) }, live ? "수업 전 상태로" : "이번 주로 지정"),
      el("a", { class: "btn ghost", href: `week.html?u=${u.id}&p=class&preview=1`, target: "_blank", rel: "noopener" }, "학생 화면 미리 보기")), st);

  const resps = teams.map((t) => [t, respOf(t)]).filter(([, r]) => r);
  const respBox = el("section", { class: "card" }, el("h2", { style: "font-size:17px" }, "팀별 대응 흐름"),
    resps.length ? resps.map(([t, r]) => el("div", { style: "font-size:14px;border-top:1px solid #E6EBEF;padding-top:8px" }, el("b", {}, t), el("div", {}, el("span", { class: "d-t" }, "탐지 "), r.payload.detect), el("div", {}, el("span", { class: "k-t" }, "차단 "), r.payload.block), el("div", {}, el("span", { class: "r-t" }, "복구 "), r.payload.recover))) : el("p", { class: "muted" }, "아직 없어요."));

  root.replaceChildren(
    el("div", { style: "display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:12px" },
      el("div", { style: "display:flex;flex-direction:column;gap:6px" }, el("span", { class: "mono muted", style: "font-size:13px" }, `수업 코드 ${conf.class_code}${live ? " · 지금 수업 중" : ""}`), el("h1", {}, "수업 현황판")),
      el("label", { style: "min-width:min(360px,100%)" }, "단원", sel)),
    kpis,
    el("div", { class: "row" },
      el("section", { class: "card grow" }, el("h2", {}, "팀별 진행"), el("div", { class: "scroll" }, table)),
      el("aside", { class: "side" }, ctl, respBox,
        el("section", { class: "card dark" }, el("h2", { style: "font-size:16px" }, "자주 막히는 곳"), el("p", { class: "muted" }, `실습편 실습 ${u.ch || "0부"} 끝의 "자주 생기는 문제"를 같이 펴 두세요.`)),
        el("button", { class: "btn ghost", type: "button", onclick: () => { conf.class_code = ""; localStorage.removeItem(TKEY); load(); } }, "수업 코드 바꾸기"))));
}
load();
setInterval(() => { if (conf.class_code && !document.activeElement?.matches?.("select,input")) load(); }, 15000);
