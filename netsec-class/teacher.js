// 교수자 현황판: 수업 만들기·PIN 확인, 단원·단계 열기, 팀별 진행, 도움 요청, 발표 모드, CSV
const root = document.getElementById("app");
const TKEY = "ns-teacher-v2"; // PIN은 이 탭(sessionStorage)에만 둔다
let conf = (() => { try { return JSON.parse(sessionStorage.getItem(TKEY) || "null"); } catch (e) { return null; } })() || {};
let picked = false, state = null, events = [], loadErr = null, show = null;
const saveConf = () => sessionStorage.setItem(TKEY, JSON.stringify(conf));
const pinArgs = () => ({ p_code: conf.class_code, p_pin: conf.pin });

function loginView() {
  const st = el("p", { class: "status", role: "status" });
  const login = el("form", { class: "card id-form" }, el("h2", {}, "수업 현황판 들어가기"),
    el("label", {}, "수업 코드", el("input", { class: "fld", name: "c", required: true, maxlength: 20, autocomplete: "off" })),
    el("label", {}, "교수자 PIN", el("input", { class: "fld", name: "p", type: "password", required: true, minlength: 6, autocomplete: "current-password" })),
    el("button", { class: "btn" }, "들어가기"), st);
  login.addEventListener("submit", async (e) => {
    e.preventDefault(); const d = new FormData(login); const code = d.get("c").trim().toUpperCase(), pin = d.get("p");
    st.textContent = "확인 중…"; st.className = "status";
    try { await rpc("ns_teacher_events", { p_code: code, p_pin: pin, p_unit: "none" }); const info = await rpc("ns_class_info", { p_code: code });
      conf = { class_code: code, pin, name: info[0].name, unit: null }; saveConf(); load(); }
    catch (err) { st.textContent = err.message; st.className = "status err"; }
  });
  const st2 = el("p", { class: "status", role: "status" });
  const make = el("form", { class: "card id-form" }, el("h2", {}, "새 수업 만들기"),
    el("p", { class: "muted" }, "학생들이 입력할 수업 코드(영문 대문자·숫자 2~20자)와 반 이름, 교수자 PIN(6자 이상)을 정해요. PIN은 잊으면 되찾을 수 없으니 따로 적어 두세요."),
    el("label", {}, "수업 코드", el("input", { class: "fld", name: "c", required: true, maxlength: 20, pattern: "[A-Za-z0-9_-]{2,20}", autocomplete: "off", placeholder: "예: NS2027A" })),
    el("label", {}, "반 이름", el("input", { class: "fld", name: "n", required: true, maxlength: 40, placeholder: "예: 2027-1 네트워크 보안 A반" })),
    el("label", {}, "교수자 PIN", el("input", { class: "fld", name: "p", type: "password", required: true, minlength: 6, autocomplete: "new-password" })),
    el("label", {}, "PIN 한 번 더", el("input", { class: "fld", name: "p2", type: "password", required: true, minlength: 6, autocomplete: "new-password" })),
    el("button", { class: "btn ghost" }, "수업 만들기"), st2);
  make.addEventListener("submit", async (e) => {
    e.preventDefault(); const d = new FormData(make);
    if (d.get("p") !== d.get("p2")) { st2.textContent = "두 PIN이 달라요."; st2.className = "status err"; return; }
    const code = d.get("c").trim().toUpperCase();
    try { await rpc("ns_create_class", { p_code: code, p_name: d.get("n").trim(), p_pin: d.get("p") });
      conf = { class_code: code, pin: d.get("p"), name: d.get("n").trim(), unit: null }; saveConf(); load(); }
    catch (err) { st2.textContent = err.message; st2.className = "status err"; }
  });
  return el("div", { class: "row" }, el("div", { class: "grow", style: "flex-basis:360px" }, login), el("div", { class: "grow", style: "flex-basis:360px" }, make));
}

async function load() {
  document.getElementById("top").replaceChildren(topbar("teacher", true));
  if (!conf.class_code || !conf.pin) { root.replaceChildren(loginView()); return; }
  try {
    state = await classState(conf.class_code);
    if (!picked) conf.unit = (state && state.unit) || conf.unit || "w1";
    events = await rpc("ns_teacher_events", { ...pinArgs(), p_unit: conf.unit }) || [];
    loadErr = null;
  } catch (e) {
    if (/PIN/.test(e.message)) { conf = {}; sessionStorage.removeItem(TKEY); root.replaceChildren(banner("err", e.message + " 다시 들어가 주세요."), loginView()); return; }
    loadErr = e.message;
  }
  render();
}

async function setState(unit, open, st) {
  try { st.textContent = "바꾸는 중…"; st.className = "status"; await rpc("ns_set_state", { ...pinArgs(), p_unit: unit, p_step: open }); conf.unit = unit; picked = false; await load(); }
  catch (e) { st.textContent = e.message; st.className = "status err"; }
}

async function exportCsv(btn) {
  btn.disabled = true; btn.textContent = "만드는 중…";
  try {
    const rows = await rpc("ns_teacher_events", { ...pinArgs(), p_unit: null }) || [];
    const sum = (e) => { const p = e.payload || {}; return p.text || p.line || (p.answers || []).join(" / ") || (p.detect ? `탐지:${p.detect} / 차단:${p.block} / 복구:${p.recover}` : "") || (p.done ? `${p.done.length}/${p.total}` : "") || (p.score != null ? `${p.score}/${p.total}` : "") || JSON.stringify(p); };
    const q = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = [["시각", "단원", "단계 구분", "단계", "팀", "별명", "종류", "내용"].map(q).join(",")]
      .concat(rows.slice().reverse().map((e) => [new Date(e.created_at).toLocaleString("ko-KR"), e.unit, e.phase, e.step, e.team, e.nickname, e.kind, sum(e)].map(q).join(",")));
    const blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = el("a", { href: URL.createObjectURL(blob), download: `${conf.class_code}-제출기록.csv` }); document.body.append(a); a.click(); a.remove();
    btn.textContent = `내려받았어요 (${rows.length}건)`;
  } catch (e) { btn.textContent = e.message; }
  setTimeout(() => { btn.disabled = false; btn.textContent = "제출 기록 CSV 내려받기"; }, 3000);
}

// 발표 모드: 학생 답을 익명으로 크게 띄우기
function presentView(kind) {
  const label = { intro: "01 도입 · 학생 생각", concept: "02 개념 구조화 · 조별 활동", ripe: "02 실제 인터넷 관찰(RIPEstat)", resp: "04 대응 흐름" }[kind];
  const seen = new Set(), items = [];
  for (const e of events) { if (e.kind !== kind) continue; const k = e.team + "|" + e.nickname; if (kind === "resp" ? seen.has(e.team) : seen.has(k)) continue; seen.add(kind === "resp" ? e.team : k); items.push(e); }
  const close = () => { show = null; render(); };
  const ov = el("div", { class: "present", role: "dialog", "aria-modal": "true", "aria-label": label, tabindex: "-1", onkeydown: (e) => { if (e.key === "Escape") close(); } },
    el("div", { class: "present-head" }, el("h2", {}, `${label} · ${items.length}건`), el("button", { class: "btn ghost", type: "button", onclick: close }, "닫기 (Esc)")),
    el("div", { class: "present-grid" }, items.length ? items.map((e) => el("div", { class: "pcard" },
      kind === "resp" ? [el("small", {}, e.team), el("p", {}, el("b", { class: "d-t" }, "탐지 "), e.payload.detect), el("p", {}, el("b", { class: "k-t" }, "차단 "), e.payload.block), el("p", {}, el("b", { class: "r-t" }, "복구 "), e.payload.recover)] : el("p", {}, e.payload.text))) : el("p", {}, "아직 제출이 없어요.")));
  setTimeout(() => ov.focus(), 0);
  return ov;
}

function render() {
  const u = unitById(conf.unit) || UNITS[0];
  const live = state && state.unit === u.id;
  const open = live ? state.open_step : 0;
  const st = el("p", { class: "status", role: "status" });
  const sel = el("select", { class: "fld", style: "min-height:44px" }, UNITS.map((x) => el("option", { value: x.id, selected: x.id === u.id }, `${unitLabel(x)} · ${x.title}`)));
  sel.addEventListener("change", () => { conf.unit = sel.value; picked = true; saveConf(); load(); });

  const last = {};
  for (const e of events) { const k = `${e.team}|${e.nickname}|${e.kind}`; if (!last[k]) last[k] = e; }
  const teams = [...new Set(events.map((e) => e.team))].sort((a, b) => a.localeCompare(b, "ko", { numeric: true }));
  const members = (t) => [...new Set(events.filter((e) => e.team === t && e.kind !== "help_done").map((e) => e.nickname))];
  const count = (t, kind) => members(t).filter((n) => last[`${t}|${n}|${kind}`]).length;
  const best = (t, kind) => Math.max(0, ...members(t).map((n) => ((last[`${t}|${n}|${kind}`] || {}).payload || { done: [] }).done.length));
  const doneRefs = new Set(events.filter((e) => e.kind === "help_done").map((e) => e.payload.ref));
  const openHelp = events.filter((e) => e.kind === "help" && !doneRefs.has(e.id));
  const respOf = (t) => members(t).map((n) => last[`${t}|${n}|resp`]).filter(Boolean)[0];
  const total = u.lab.classItems.length || 1;
  const allNames = [...new Set(events.filter((e) => e.kind !== "help_done").map((e) => e.team + "|" + e.nickname))];
  const preN = allNames.filter((k) => last[k + "|pre"]).length;

  const kpis = el("section", { class: "kpis", "aria-label": "요약" },
    el("div", { class: "card kpi" }, el("span", {}, "사전 질문 답한 학생"), el("b", {}, `${preN} / ${allNames.length}명`)),
    el("div", { class: "card kpi" }, el("span", {}, "실습 수업 단계 마친 팀"), el("b", {}, `${teams.filter((t) => best(t, "lab") >= total).length} / ${teams.length}팀`)),
    el("div", { class: "card kpi" }, el("span", {}, "대응 흐름 제출 팀"), el("b", {}, `${teams.filter((t) => respOf(t)).length} / ${teams.length}팀`)),
    el("div", { class: "card kpi", style: openHelp.length ? "background:var(--org-t);border-color:#F3C1A6" : "" }, el("span", {}, "기다리는 도움 요청"), el("b", { class: openHelp.length ? "warn-t" : "" }, `${openHelp.length}건`)));

  const table = el("table", { class: "t" },
    el("thead", {}, el("tr", {}, ["팀", "사전 질문", "01 도입", "02 개념", "03 실습", "04 대응 흐름", "05 퀴즈", "수업 후 확인"].map((h, i) => el("th", { scope: "col", style: i === 0 ? "width:9%" : null }, h)))),
    el("tbody", {}, teams.length ? teams.map((t) => {
      const m = members(t).length, labN = best(t, "lab"), h = openHelp.some((x) => x.team === t);
      const checks = members(t).map((n) => last[`${t}|${n}|check`]).filter(Boolean);
      const quizOk = members(t).filter((n) => ((last[`${t}|${n}|quiz`] || {}).payload || {}).correct).length;
      return el("tr", { style: h ? "background:var(--amb-t)" : null },
        el("th", { scope: "row" }, t, h ? el("div", { class: "warn-t", style: "font-size:12px" }, "도움 요청") : null),
        el("td", {}, `${count(t, "pre")} / ${m}명`), el("td", {}, `${count(t, "intro")} / ${m}`), el("td", {}, `${count(t, "concept")} / ${m}`),
        el("td", { class: labN >= total ? "ok-t" : labN ? "now-t" : "" }, u.id === "c10" ? "웹 프로그램" : `${labN} / ${total}`),
        el("td", { class: respOf(t) ? "ok-t" : "" }, respOf(t) ? "제출" : "—"),
        el("td", {}, `${quizOk} / ${m} 만점`),
        el("td", { class: checks.length ? (checks.every((c) => c.payload.pass) ? "ok-t" : "warn-t") : "" }, checks.length ? `${checks.length}명 · 실패 0 ${checks.filter((c) => c.payload.pass).length}명` : "—"));
    }) : el("tr", {}, el("td", { colspan: 8 }, "아직 이 단원에 제출한 학생이 없어요."))));

  const helpBox = el("section", { class: "card" }, el("h2", { style: "font-size:17px" }, `도움 요청 · ${openHelp.length}건`),
    openHelp.length ? openHelp.slice(0, 12).map((h) => {
      const s2 = el("span", { class: "status", role: "status" });
      return el("div", { style: "display:flex;flex-wrap:wrap;align-items:center;gap:8px;border-top:1px solid #E6EBEF;padding-top:8px;font-size:14px" },
        el("span", { style: "flex:1 1 160px" }, el("b", {}, `${h.team} · ${h.nickname}`), el("br"), h.payload.text),
        el("button", { class: "btn ghost", type: "button", style: "padding:8px 12px;min-height:40px", onclick: async () => { try { await rpc("ns_help_done", { ...pinArgs(), p_event_id: h.id }); load(); } catch (e) { s2.textContent = e.message; s2.className = "status err"; } } }, "확인함"), s2);
    }) : el("p", { class: "muted" }, "기다리는 요청이 없어요."));

  const ctl = el("section", { class: "card" }, el("h2", { style: "font-size:17px" }, "단계 진행"),
    el("p", { class: "muted" }, live ? `학생 주차 페이지에 열린 단계: ${open ? "0" + open + " " + STEPS[open - 1][0] : "수업 전"}` : "이 단원은 지금 수업 중이 아니에요. '이번 주로 지정'을 누르면 학생 화면의 이번 주가 돼요."),
    el("div", { class: "stepctl" }, STEPS.map(([n], i) => el("button", { type: "button", class: live && open === i + 1 ? "on" : "", "aria-pressed": String(live && open === i + 1), onclick: () => setState(u.id, i + 1, st) }, `0${i + 1}`))),
    el("div", { style: "display:flex;flex-wrap:wrap;gap:8px" },
      live && open < 5 ? el("button", { class: "btn", type: "button", onclick: () => setState(u.id, open + 1, st) }, `0${open + 1} ${STEPS[open][0]}(으)로 넘기기`) : null,
      el("button", { class: "btn ghost", type: "button", onclick: () => setState(u.id, 0, st) }, live ? "수업 전 상태로" : "이번 주로 지정"),
      el("a", { class: "btn ghost", href: `week.html?u=${u.id}&p=class&preview=1`, target: "_blank", rel: "noopener" }, "학생 화면 미리 보기")), st);

  const presentBox = el("section", { class: "card" }, el("h2", { style: "font-size:17px" }, "발표 모드"),
    el("p", { class: "muted" }, "학생 답을 이름 없이 큰 화면에 띄워요."),
    el("div", { style: "display:flex;flex-wrap:wrap;gap:8px" }, [["intro", "01 생각"], ["concept", "02 활동"], ...(["c2", "c9"].includes(u.id) ? [["ripe", "02 인터넷 관찰"]] : []), ["resp", "04 대응 흐름"]].map(([k, t]) => el("button", { class: "btn ghost", type: "button", onclick: () => { show = k; render(); } }, t))));
  const csvBtn = el("button", { class: "btn ghost", type: "button" }, "제출 기록 CSV 내려받기");
  csvBtn.addEventListener("click", () => exportCsv(csvBtn));

  root.replaceChildren(
    ...(loadErr ? [banner("err", loadErr + " 화면의 숫자가 최신이 아닐 수 있어요.", "다시 시도", () => load())] : []),
    el("div", { style: "display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;gap:12px" },
      el("div", { style: "display:flex;flex-direction:column;gap:6px" }, el("span", { class: "mono muted", style: "font-size:13px" }, `${conf.name || ""} · 수업 코드 ${conf.class_code}${live ? " · 지금 수업 중" : ""}`), el("h1", {}, "수업 현황판")),
      el("label", { style: "min-width:min(360px,100%)" }, "단원", sel)),
    kpis,
    el("div", { class: "row" },
      el("div", { class: "grow" }, el("section", { class: "card" }, el("h2", {}, "팀별 진행"), el("div", { class: "scroll" }, table)), helpBox),
      el("aside", { class: "side" }, ctl, presentBox,
        el("section", { class: "card" }, el("h2", { style: "font-size:17px" }, "기록"), csvBtn, el("p", { class: "muted", style: "font-size:13px" }, "모든 단원의 제출을 시간순으로 내려받아요(엑셀에서 열림).")),
        el("button", { class: "btn ghost", type: "button", onclick: () => { conf = {}; sessionStorage.removeItem(TKEY); load(); } }, "현황판 나가기"))),
    ...(show ? [presentView(show)] : []));
}
load();
setInterval(() => { if (conf.class_code && conf.pin && !show && !document.activeElement?.matches?.("select,input")) load(); }, 15000);
