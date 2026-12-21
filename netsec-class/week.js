// 주차 페이지: 수업 전 · 수업(5단계, 교수자가 연 단계까지) · 수업 후
const params = new URLSearchParams(location.search);
let me = getMe();
let unit = null, state = null, mine = [], phase = params.get("p") || null, step = null, openStep = 0;
const root = document.getElementById("app");
const idx = (id) => UNITS.findIndex((u) => u.id === id);
const latest = (kind, s) => mine.find((e) => e.kind === kind && (s == null || e.step === s));
const base = (ph, st, kind, payload) => ({ class_code: me.class_code, team: me.team, nickname: me.nickname, unit: unit.id, phase: ph, step: st, kind, payload });

async function save(ph, st, kind, payload, statusEl, okText) {
  try { if (statusEl) setStatus(statusEl, "저장 중…"); await sbAdd("ns_events", base(ph, st, kind, payload)); await loadMine(); if (statusEl) setStatus(statusEl, okText || "저장했어요.", "ok"); return true; }
  catch (e) { if (statusEl) setStatus(statusEl, e.message + " 잠시 뒤 다시 눌러 주세요.", "err"); return false; }
}
function setStatus(n, t, k) { n.textContent = t; n.className = "status " + (k || ""); }
async function loadMine() { mine = await sbGet("ns_events", { class_code: me.class_code, unit: unit.id, team: me.team, nickname: me.nickname }); }

const PREVIEW = params.get("preview") === "1";
function computeOpen() {
  if (PREVIEW) return 5; // 교수자 미리 보기
  if (!state) return 5; // 교수자가 단계 진행을 쓰지 않는 수업: 모두 열림(자율 진행)
  if (state.unit === unit.id) return state.open_step;
  return idx(unit.id) < idx(state.unit) ? 5 : 0;
}

async function start() {
  me = getMe();
  document.getElementById("top").replaceChildren(topbar("week"));
  if (!me) { root.replaceChildren(identityForm(start)); return; }
  try { state = await classState(me.class_code); } catch (e) { state = null; }
  unit = unitById(params.get("u")) || unitById(state && state.unit) || UNITS[0];
  document.title = `${unitLabel(unit)} · ${unit.title} · 네트워크 보안`;
  try { await loadMine(); } catch (e) { mine = []; }
  openStep = computeOpen();
  if (!phase) phase = openStep > 0 ? "class" : (unit.id === (state && state.unit) || !state ? "before" : "after");
  if (step == null) step = Math.max(1, Math.min(5, openStep || 1));
  render();
}

function render() {
  const lab = unit.lab;
  root.replaceChildren(
    el("div", { style: "display:flex;flex-direction:column;gap:8px" },
      el("a", { class: "crumb", href: "index.html" }, "← 15주 학습 지도"),
      el("span", { class: "mono kicker" }, unit.ch ? `${unitLabel(unit)} · 이론편 ${unit.ch}장 · 실습편 실습 ${unit.ch}` : `${unitLabel(unit)} · 실습편 0부`),
      el("h1", {}, unit.lesson),
      PREVIEW ? el("p", { class: "chip now", style: "align-self:flex-start" }, "교수자 미리 보기 · 모든 단계가 열려 있어요(학생 화면에는 연 단계까지만 보여요)") : null),
    phaseTabs(),
    phase === "before" ? beforeView() : phase === "after" ? afterView() : classView());
}

function phaseTabs() {
  const t = (key, small, label) => el("button", { type: "button", role: "tab", "aria-selected": String(phase === key), onclick: () => { phase = key; render(); } }, el("small", {}, small), el("span", {}, label));
  const cls = openStep > 0 && openStep < 5 && state && state.unit === unit.id ? "수업 · 150분 · 진행 중" : "수업 · 150분";
  return el("div", { class: "phases", role: "tablist", "aria-label": "이번 주 흐름" },
    t("before", "수업 전", "사전 질문 3개"), t("class", cls, "5단계 수업"), t("after", "수업 후", "과제와 제출"));
}

// ---------- 수업 전 ----------
function beforeView() {
  const prev = latest("pre");
  const ans = prev ? prev.payload.answers || [] : [];
  const st = el("p", { class: "status", role: "status" });
  const areas = unit.lab.questions.map((q, i) => el("label", {}, `${i + 1}. ${q}`, el("textarea", { class: "fld", name: "a" + i, maxlength: 600 }, ans[i] || "")));
  const form = el("form", { class: "card" }, el("h2", {}, "수업 전에 답해 오세요"),
    el("p", { class: "muted" }, unit.ch ? `실습편 실습 ${unit.ch}의 "이 실습에 필요한 개념" 질문입니다. 정답이 아니어도 괜찮아요. 막히면 이론편 ${unit.ch}장을 다시 봐요.` : "1주차에는 떠오르는 대로 적어요."),
    areas, el("button", { class: "btn" }, prev ? "답 다시 저장" : "답 저장"), st);
  form.addEventListener("submit", async (e) => { e.preventDefault(); const a = areas.map((l) => l.querySelector("textarea").value.trim()); if (a.every((x) => !x)) { setStatus(st, "한 개 이상 적어 주세요.", "err"); return; } await save("before", 0, "pre", { answers: a }, st, "답을 저장했어요. 수업에서 이야기해요."); });
  return el("div", { class: "row" }, el("div", { class: "grow" }, form),
    el("aside", { class: "side" },
      el("section", { class: "card" }, el("h2", {}, "이번 주 학습 목표"), el("ol", { style: "margin:0;padding-left:20px;display:flex;flex-direction:column;gap:6px;font-size:14px" }, unit.goals.map((g) => el("li", {}, g)))),
      el("section", { class: "card dark" }, el("h2", { style: "font-size:16px" }, "도입 사례"), el("p", { class: "muted" }, unit.hook))));
}

// ---------- 수업 ----------
function classView() {
  const tabs = el("nav", { class: "steps", "aria-label": "수업 단계" }, STEPS.map(([name, min], i) => {
    const n = i + 1, free = PREVIEW || !state;
    const cls = free ? "" : n < openStep ? "done" : n === openStep ? "now" : "lock";
    const tag = free ? "열림" : n < openStep ? "지난 단계" : n === openStep ? "지금" : "아직";
    return el("button", { type: "button", class: cls, "aria-current": n === step ? "step" : null, onclick: () => { step = n; render(); } }, el("small", {}, `0${n} · ${min}분 · ${tag}`), el("b", {}, name));
  }));
  const open = step <= openStep;
  const tasks = [
    "오늘의 사건을 읽고, 무엇이 문제였는지 생각을 적어 제출하세요.",
    `핵심 용어 5개를 익히고 활동을 제출하세요.`,
    unit.id === "c10" ? "수업 웹 프로그램에서 AI 에이전트 공격의 징후를 찾아 탐지 규칙을 만드세요." : `${unit.lab.title}: ${unit.lab.coreEnd === unit.lab.total ? "전체" : "1~" + unit.lab.coreEnd} 단계를 따라 하세요.`,
    "도입의 사고를 탐지·차단·복구 세 문장으로 막아 보세요.",
    "꼭 알 것 하나를 확인하고 과제를 받아 가세요.",
  ];
  const done = { 1: latest("intro"), 2: latest("concept"), 3: latest("lab"), 4: latest("resp"), 5: latest("quiz") }[step];
  const chip = !open ? el("span", { class: "chip lock" }, "아직 열리지 않았어요 · 교수자가 열면 보여요") : done ? el("span", { class: "chip done" }, "제출함") : (PREVIEW || !state) ? el("span", { class: "chip" }, "열림 · 자유롭게 진행") : step === openStep ? el("span", { class: "chip now" }, "진행 중") : el("span", { class: "chip" }, "지난 단계 · 지금 해도 돼요");
  const head = el("section", { class: "focus" }, el("div", { class: "num", "aria-hidden": "true" }, "0" + step),
    el("div", { class: "task" }, el("span", { class: "muted" }, `5단계 중 ${step}단계 · 예상 ${STEPS[step - 1][1]}분`), el("p", { class: "tt" }, tasks[step - 1]), el("div", {}, chip)));
  const body = open ? [stepBody1, stepBody2, stepBody3, stepBody4, stepBody5][step - 1]() : el("div", { class: "lockbox" }, "이 단계는 교수자가 열면 보여요. 지금은 열린 단계를 먼저 끝내요. (교수자는 현황판에서 단계를 열거나 '학생 화면 미리 보기'로 내용을 볼 수 있어요.)");
  const termsBox = el("details", { class: "card" }, el("summary", {}, "핵심 용어 5개 펼치기"), el("dl", { style: "margin:0;display:flex;flex-direction:column;gap:10px" }, unit.terms.map(([t, d]) => el("div", { class: "term" }, el("dt", {}, t), el("dd", {}, d)))));
  return el("div", { style: "display:flex;flex-direction:column;gap:24px" }, tabs, head,
    el("div", { class: "row" }, el("div", { class: "grow" }, body), el("aside", { class: "side" }, termsBox)));
}

function textStep(kind, st, label, placeholder, okText) {
  const prev = latest(kind);
  const s = el("p", { class: "status", role: "status" });
  const ta = el("textarea", { class: "fld", maxlength: 800, placeholder }, prev ? prev.payload.text : "");
  const f = el("form", { class: "card" }, el("label", {}, label, ta), el("button", { class: "btn" }, prev ? "다시 제출" : "제출"), s);
  f.addEventListener("submit", async (e) => { e.preventDefault(); if (!ta.value.trim()) { setStatus(s, "한 문장 이상 적어 주세요.", "err"); return; } await save("class", st, kind, { text: ta.value.trim() }, s, okText); });
  return f;
}

function stepBody1() {
  return el("div", { style: "display:flex;flex-direction:column;gap:20px" },
    el("section", { class: "card dark" }, el("span", { class: "mono", style: "font-size:12px;color:#F6B99B" }, "오늘의 사건"), el("h2", { style: "font-size:22px;line-height:1.4" }, unit.hook)),
    textStep("intro", 1, unit.hookQ, "한두 문장으로 추측해 보세요", "제출했어요. 모두의 답을 모아 함께 봐요."));
}
function stepBody2() {
  return el("div", { style: "display:flex;flex-direction:column;gap:20px" },
    el("section", { class: "card" }, el("h2", {}, "네트워크 기초 다리"), el("p", { class: "muted", style: "color:var(--mut2)" }, unit.bridge)),
    textStep("concept", 2, `활동 · ${unit.concept}`, "조별로 정리한 내용을 적어요", "제출했어요."));
}
function stepBody3() {
  const lab = unit.lab;
  if (unit.id === "c10") {
    return el("section", { class: "card" }, el("h2", {}, "수업 웹 프로그램으로 진행해요"),
      el("p", { class: "muted", style: "color:var(--mut2)" }, "이 주는 AI 에이전트 공격 방어 수업 웹 프로그램을 씁니다. 03 핵심 실습은 웹 프로그램의 03 탐지 실습, 04는 04 방어 설계와 05 모의 대응, 05는 06 정리에 해당해요."),
      el("a", { class: "btn", href: "ai/index.html#s3" }, "수업 웹 프로그램 03 탐지 실습 열기"),
      el("p", { class: "muted" }, "실습편 실습 10(플로우 데이터로 탐지 모델 학습)은 수업 후 과제예요."));
  }
  const prev = latest("lab");
  const doneSet = new Set(prev ? prev.payload.done : []);
  const s = el("p", { class: "status", role: "status" });
  const cmd = unit.id === "w1" ? "netsec doctor" : [1, 9, 10, 15].includes(lab.n) ? "netsec start" : `netsec lab ch${String(lab.n).padStart(2, "0")}`;
  const boxes = lab.classItems.map((it) => {
    const cb = el("input", { type: "checkbox", value: it.from, checked: doneSet.has(it.from) });
    cb.addEventListener("change", async () => { const d = [...root.querySelectorAll(".checks input:checked")].map((x) => Number(x.value)); await save("class", 3, "lab", { done: d, total: lab.classItems.length }, s, `${d.length} / ${lab.classItems.length} 저장했어요.`); });
    return el("li", {}, el("label", {}, cb, el("span", { class: "sn" }, it.from === it.to ? `${it.from}단계` : `${it.from}~${it.to}단계`), el("span", {}, it.text)));
  });
  const help = el("input", { class: "fld", maxlength: 200, placeholder: "어느 단계에서 무엇이 막혔나요? (예: 5단계 MAC이 안 바뀜)" });
  const hs = el("p", { class: "status", role: "status" });
  const hf = el("form", { style: "display:flex;flex-direction:column;gap:8px" }, el("label", {}, "막혔어요 · 도움 요청", help), el("button", { class: "btn ghost" }, "교수자에게 알리기"), hs);
  hf.addEventListener("submit", async (e) => { e.preventDefault(); if (!help.value.trim()) return; await save("class", 3, "help", { text: help.value.trim() }, hs, "교수자 현황판에 알렸어요."); help.value = ""; });
  return el("section", { class: "card" },
    el("div", { style: "display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;align-items:baseline" }, el("h2", {}, lab.title), el("span", { class: "mono muted", style: "font-size:13px" }, `${lab.tools} · 실습편 약 ${lab.mins}분`)),
    el("div", { class: "cmd mono" }, el("span", { class: "p" }, "student@netsec-lab"), ":", el("span", { class: "d" }, "~/netsec-lab"), "$ " + cmd),
    el("p", { class: "muted" }, unit.id === "w1" ? "실습실 PC는 조교가 설치해 두었어요. 실습편 0부를 따라 점검해요." : `실습편 '따라 하기'의 명령·화면·확인할 것을 따라가고, 마친 단계에 표시해요. 나머지 단계는 수업 후 과제예요.`),
    el("ul", { class: "checks" }, boxes), s, hf);
}
function stepBody4() {
  const prev = latest("resp");
  const p = prev ? prev.payload : {};
  const s = el("p", { class: "status", role: "status" });
  const f = (n, cls, label, ph) => el("label", {}, el("span", { class: cls }, label), el("input", { class: "fld", name: n, maxlength: 300, placeholder: ph, value: p[n] || "" }));
  const form = el("form", { class: "card" }, el("p", { class: "muted", style: "color:var(--mut2)" }, `도입 사건: ${unit.hook}. 조별로 빈칸 문장 틀을 채워요.`),
    f("detect", "d-t", "탐지 · ___를 보면 알 수 있다", "무엇을 보면 알아챌 수 있을까?"), f("block", "k-t", "차단 · ___를 막는다", "무엇을 막으면 될까?"), f("recover", "r-t", "복구 · ___를 바꾼다", "무엇을 되돌리고 바꿀까?"),
    el("button", { class: "btn" }, `${me.team} 대응 흐름 제출`), s);
  form.addEventListener("submit", async (e) => { e.preventDefault(); const d = Object.fromEntries(new FormData(form)); if (!d.detect.trim() || !d.block.trim() || !d.recover.trim()) { setStatus(s, "세 칸을 모두 채워 주세요.", "err"); return; } if (await save("class", 4, "resp", d, s, "제출했어요. 아래 쉬운 답과 비교해 보세요.")) render(); });
  const out = unit.id === "c10" ? [el("section", { class: "card" }, el("p", { class: "muted", style: "color:var(--mut2)" }, "이 주의 대응 설계는 수업 웹 프로그램의 04 방어 설계와 05 모의 대응으로 해요. 마친 뒤 아래 세 문장으로 정리해요."), el("a", { class: "btn ghost", href: "ai/index.html#s4" }, "수업 웹 프로그램 04 열기")), form] : [form];
  if (prev) out.push(el("section", { class: "card", style: "background:var(--amb-t);border-color:#F0D9A8" }, el("h2", { style: "font-size:16px" }, "비교해 보기 · 쉬운 답"),
    el("p", { style: "margin:0" }, el("b", { class: "d-t" }, "탐지 "), unit.easy[0]), el("p", { style: "margin:0" }, el("b", { class: "k-t" }, "차단 "), unit.easy[1]), el("p", { style: "margin:0" }, el("b", { class: "r-t" }, "복구 "), unit.easy[2])));
  return el("div", { style: "display:flex;flex-direction:column;gap:20px" }, out);
}
function stepBody5() {
  const t = unit.terms, pick = unit.ch % 5 || 0, ans = t[pick][0];
  const opts = [t[pick][0], t[(pick + 1) % 5][0], t[(pick + 3) % 5][0]].sort();
  const prev = latest("quiz");
  const s = el("p", { class: "status", role: "status" });
  const fs = el("fieldset", { style: "border:0;margin:0;padding:0;display:flex;flex-direction:column;gap:8px" }, el("legend", { style: "font-weight:600;margin-bottom:8px" }, `용어 퀴즈 · "${t[pick][1]}"에 맞는 용어는?`),
    opts.map((o) => el("label", { style: "flex-direction:row;align-items:center;gap:10px;font-weight:400;min-height:44px" }, el("input", { type: "radio", name: "q", value: o, checked: prev && prev.payload.choice === o, style: "width:20px;height:20px" }), o)));
  const form = el("form", { class: "card" }, fs, el("button", { class: "btn" }, "답 확인"), s);
  form.addEventListener("submit", async (e) => { e.preventDefault(); const c = (new FormData(form)).get("q"); if (!c) { setStatus(s, "하나를 골라 주세요.", "err"); return; } const ok = c === ans; await save("class", 5, "quiz", { choice: c, correct: ok }, s, ok ? "맞아요!" : `아쉬워요. 정답은 ${ans}예요.`); });
  return el("div", { style: "display:flex;flex-direction:column;gap:20px" },
    el("section", { class: "card", style: "background:var(--amb-t);border-color:#F0D9A8" }, el("h2", { style: "font-size:15px;color:var(--amb-d)" }, "꼭 알 것 하나"), el("p", { style: "margin:0;font-size:21px;font-weight:700;line-height:1.5" }, unit.one)),
    form, el("button", { class: "btn ghost", type: "button", onclick: () => { phase = "after"; render(); scrollTo(0, 0); } }, "수업 후 과제 보기"));
}

// ---------- 수업 후 ----------
function afterView() {
  const lab = unit.lab, code = unit.ch ? `netsec check ch${String(unit.ch).padStart(2, "0")}` : "netsec doctor · netsec check";
  const prev = latest("hw");
  const doneSet = new Set(prev ? prev.payload.done : []);
  const s = el("p", { class: "status", role: "status" });
  const items = unit.id === "c10" ? [{ from: 1, to: 9, text: "실습편 실습 10 전체: 트래픽·플로우 생성 → 지도 학습·Isolation Forest → kNN과 혼동 행렬 → 판단 근거 → 탐지를 피하는 공격 D → 확인 스크립트" }] : lab.hwItems;
  const boxes = items.map((it) => {
    const cb = el("input", { type: "checkbox", value: it.from, checked: doneSet.has(it.from) });
    cb.addEventListener("change", async () => { const d = [...root.querySelectorAll(".hw input:checked")].map((x) => Number(x.value)); await save("after", 0, "hw", { done: d, total: items.length }, s, `${d.length} / ${items.length} 저장했어요.`); });
    return el("li", {}, el("label", {}, cb, el("span", { class: "sn" }, unit.id === "w1" ? "과제" : it.from === it.to ? `${it.from}단계` : `${it.from}~${it.to}단계`), el("span", {}, it.text)));
  });
  const chk = latest("check");
  const cs = el("p", { class: "status", role: "status" });
  const line = el("input", { class: "fld", maxlength: 120, placeholder: "예: 통과 10 / 실패 0", value: chk ? chk.payload.line : "" });
  const cf = el("form", { class: "card" },
    el("div", { style: "display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;align-items:baseline" }, el("h2", {}, "확인 스크립트 결과 제출"), el("span", { class: "mono muted", style: "font-size:14px" }, code)),
    el("label", {}, "결과 마지막 줄을 그대로 옮겨 적어요", line),
    el("p", { class: "muted" }, '[실패] 줄이 있으면 실습편 "자주 생기는 문제"를 먼저 봐요. 화면 캡처는 교수자가 정한 곳(LMS 등)에 함께 올려요.'),
    el("button", { class: "btn" }, "결과 제출"), cs);
  cf.addEventListener("submit", async (e) => {
    e.preventDefault(); const v = line.value.trim(); const m = v.match(/통과\s*(\d+)\s*\/\s*실패\s*(\d+)/);
    if (!m && !/문제\s*0/.test(v)) { setStatus(cs, '"통과 N / 실패 M" 모양으로 적어 주세요.', "err"); return; }
    const pass = m ? Number(m[2]) === 0 : true;
    await save("after", 0, "check", { line: v, pass }, cs, pass ? "제출했어요. 실패 0, 잘했어요." : "제출했어요. 실패 항목을 고친 뒤 다시 제출해요.");
  });
  return el("div", { class: "row" },
    el("div", { class: "grow" },
      el("section", { class: "card" }, el("h2", {}, unit.id === "w1" ? "개인 노트북 과제" : `개인 노트북 과제 · ${lab.title}`),
        el("p", { class: "muted" }, unit.id === "w1" ? "조교가 나눠 준 오프라인 묶음으로 설치해요." : "개인 노트북의 NetSec Lab에서 실습편을 이어서 해요."),
        el("ul", { class: "checks hw" }, boxes), s),
      cf),
    el("aside", { class: "side" },
      el("section", { class: "card" }, el("h2", { style: "font-size:16px" }, "연습문제"), el("p", { class: "muted" }, unit.ch ? `이론편 ${unit.ch}장 정리와 연습문제의 응용 문제 5개를 풀어요.` : "용어 5개를 택배 비유로 다시 설명해 봐요.")),
      unit.ch ? el("section", { class: "card", style: "background:#F4F6F8" }, el("h2", { style: "font-size:16px" }, "더 해 보고 싶다면 · ★ 확장 과제"), el("p", { class: "muted" }, `실습편 실습 ${unit.ch} 끝의 확장 과제. 풀이는 실습편 부록 A에 있어요.`)) : null));
}

start();
setInterval(async () => { // 교수자가 단계를 넘기면 자동 반영
  if (!me || !unit) return;
  try { const s = await classState(me.class_code); const before = openStep; state = s; openStep = computeOpen();
    if (openStep !== before && phase === "class") { if (step === before) step = Math.max(1, openStep); const a = document.activeElement; if (!a || !["TEXTAREA", "INPUT"].includes(a.tagName)) render(); } } catch (e) {}
}, 10000);
