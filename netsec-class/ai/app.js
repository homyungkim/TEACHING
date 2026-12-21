const app = document.getElementById("app");
const who = document.getElementById("who");
const STORE = "ns-identity-v1";

const STAGES = [
  { n: 1, name: "01 도입" },
  { n: 2, name: "02 공격 구조" },
  { n: 3, name: "03 탐지 실습" },
  { n: 4, name: "04 방어 설계" },
  { n: 5, name: "05 모의 대응" },
  { n: 6, name: "06 정리" },
];

const STAGE_META = {
  1: { min: 5, todo: "AI 에이전트 공격이 기존 공격과 다른 점 3가지를 적어 제출하세요." },
  2: { min: 30, todo: "킬체인 6단계마다 ATT&CK 전술을 고르고, 병렬로 실행됐을 단계에 체크해 제출하세요." },
  3: { min: 65, todo: "짝과 가상 로그를 확인한 뒤, 탐지 규칙을 만들어 결과를 보고 제출하세요." },
  4: { min: 50, todo: "내 역할을 고르고 체크리스트를 채워 제출한 뒤, 팀 설계서에 빈 역할이 없는지 확인하세요." },
  5: { min: 30, todo: "공격 이벤트 4장에 타이머를 켜고 대응한 뒤, 대응 기록을 제출하세요." },
  6: { min: 10, todo: "내일 우리 네트워크에 적용할 한 가지를 한 문장으로 제출하세요." },
};

let me = null;
try { me = JSON.parse(localStorage.getItem(STORE) || "null"); } catch (e) { me = null; }
let current = Number(location.hash.replace("#s", "")) || 1;
let mySubs = [];

function base() { return { class_code: me.class_code, team: me.team, nickname: me.nickname }; }

async function refreshMine() {
  try { mySubs = await sbSelect({ ...base() }); } catch (e) { mySubs = []; }
}

function renderWho() {
  who.innerHTML = "";
  if (!me) return;
  who.append(`${me.class_code} · ${me.team} · ${me.nickname}`,
    el("button", { class: "btn ghost", onclick: () => { localStorage.removeItem(STORE); me = null; start(); } }, "바꾸기"));
}

function renderJoin() {
  const code = el("input", { type: "text", maxlength: 20, placeholder: "예: NS2026" });
  const team = el("input", { type: "text", maxlength: 20, placeholder: "예: 3조" });
  const nick = el("input", { type: "text", maxlength: 30, placeholder: "예: 방화벽곰 (가상 닉네임)" });
  const st = el("span", { class: "status" });
  const go = () => {
    const v = { class_code: code.value.trim().toUpperCase(), team: team.value.trim(), nickname: nick.value.trim() };
    if (!v.class_code || !v.team || !v.nickname) return setStatus(st, "세 칸을 모두 입력해 주세요.", "err");
    me = v; localStorage.setItem(STORE, JSON.stringify(me)); start();
  };
  app.replaceChildren(el("div", { class: "card", style: "max-width:520px;margin:0 auto" },
    el("h2", {}, "수업 입장"),
    el("p", { class: "sub" }, "교수자가 알려 준 수업 코드와 팀, 가상 닉네임을 입력하세요. 이 기기에 기억되어 새로고침해도 유지됩니다."),
    el("label", { class: "f" }, "수업 코드"), code,
    el("label", { class: "f" }, "팀"), team,
    el("label", { class: "f" }, "가상 닉네임"), nick,
    el("div", { class: "row", style: "margin-top:16px" }, el("button", { class: "btn", onclick: go }, "입장하기"), st)));
}

function renderTabs() {
  return el("nav", { class: "tabs" }, STAGES.map((s) => {
    const done = mySubs.some((x) => x.stage === s.n);
    return el("button", { class: s.n === current ? "on" : "", onclick: () => { current = s.n; location.hash = "s" + s.n; renderStage(); } },
      s.name, done ? el("span", { class: "done" }, "✓") : null);
  }));
}

async function start() {
  renderWho();
  if (!me) return renderJoin();
  await refreshMine();
  renderStage();
}

function stageHead() {
  const meta = STAGE_META[current], done = mySubs.some((x) => x.stage === current);
  return el("section", { class: "stagehead", "aria-label": "지금 할 일" },
    el("div", { class: "num", "aria-hidden": "true" }, String(current).padStart(2, "0")),
    el("div", {},
      el("p", { class: "kicker" }, `${STAGES.length}단계 중 ${current}단계, 예상 ${meta.min}분`),
      el("p", { class: "todo" }, meta.todo),
      el("span", { class: "state" + (done ? " ok" : "") }, done ? "제출 완료" : "아직 제출 전")));
}

function nextBar() {
  const nxt = STAGES.find((s) => s.n === current + 1);
  const done = mySubs.some((x) => x.stage === current);
  const go = (n) => { current = n; location.hash = "s" + n; renderStage(); window.scrollTo({ top: 0 }); };
  if (!nxt) return el("div", { class: "next" }, el("p", {}, el("b", {}, "마지막 단계예요."), " 제출을 마치면 오늘 수업 활동이 모두 끝납니다."));
  return el("div", { class: "next" },
    el("p", {}, done ? "이 단계 제출을 마쳤어요. 다음은 " : "제출을 마친 뒤 다음으로 넘어가세요. 다음은 ", el("b", {}, nxt.name), " 단계예요."),
    el("button", { class: done ? "btn" : "btn ghost", onclick: () => go(nxt.n) }, `${nxt.name} 단계로 이동`));
}

function renderStage() {
  const body = el("div");
  app.replaceChildren(renderTabs(), stageHead(), body);
  const fn = { 1: stage1, 2: stage2, 3: stage3, 4: stage4, 5: stage5, 6: stage6 }[current] || stage3;
  fn(body);
  app.append(nextBar());
}

function refreshChrome() {
  const tabs = app.querySelector("nav.tabs"); if (tabs) tabs.replaceWith(renderTabs());
  const head = app.querySelector(".stagehead"); if (head) head.replaceWith(stageHead());
  const nb = app.querySelector(".next"); if (nb) nb.replaceWith(nextBar());
}

async function submit(stage, payload, score, st, after) {
  setStatus(st, "저장 중...");
  try {
    await sbInsert({ ...base(), stage, payload, score: score ?? null });
    setStatus(st, "저장했어요. 새로고침해도 남아 있어요.", "ok");
    await refreshMine();
    if (after) await after();
    refreshChrome();
  } catch (e) { setStatus(st, e.message, "err"); }
}

// ---------------- 03 탐지 실습 ----------------
const LOGS = buildLogs();

function stage3(root) {
  const mine = mySubs.filter((x) => x.stage === 3);
  const last = mine[0]?.payload;
  const rule = last?.rule ? JSON.parse(JSON.stringify(last.rule)) : { c1: { field: "avg_interval_ms", op: "<", value: "" }, useC2: false, join: "AND", c2: { field: "concurrent_sessions", op: ">", value: "" } };
  let envOk = mine.length > 0;

  // 1) 실습 환경 확인
  const showLabels = el("input", { type: "checkbox" });
  const tbody = el("tbody");
  const table = el("div", { class: "scroll" }, el("table", { class: "t logs" },
    el("thead", {}, el("tr", {}, ["세션", "출발지 IP(가상)", "User-Agent", "평균 간격(ms)", "동시 세션", "분당 엔드포인트", "오류율(%)", "경보", "정답"].map((h, i) => el("th", { class: i === 1 || i === 2 ? "opt" : "" }, h)))), tbody));
  const envChk = el("input", { type: "checkbox", checked: envOk });
  const envCard = el("div", { class: "card" },
    el("h2", {}, "03 탐지 실습"),
    el("p", { class: "sub" }, "① 실습 환경 확인(5분) → ② 빈칸 채우기 탐지 규칙 작성 → ③ 결과 확인 후 제출"),
    el("h3", {}, "① 실습 환경 확인"),
    el("p", { class: "sub" }, `가상 웹 서버 세션 로그 ${LOGS.length}개가 보이는지 확인하고, 짝과 같은 화면인지 서로 확인하세요.`),
    table,
    el("div", { class: "legend" }, el("span", {}, el("i", { style: "background:var(--green-soft)" }), "탐지"), el("span", {}, el("i", { style: "background:var(--red-soft)" }), "오탐"), el("span", {}, el("i", { style: "background:var(--amber-soft)" }), "미탐")),
    el("div", { class: "row", style: "margin-top:10px" },
      el("label", { class: "check" }, envChk, "짝과 로그가 보이는지 확인했어요"),
      el("label", { class: "check" }, showLabels, "정답(공격/정상) 열 보기 — 규칙을 만든 뒤에 켜 보세요")));

  // 2) 규칙 템플릿
  const fieldSel = (v) => el("select", {}, Object.entries(FIELDS).map(([k, f]) => el("option", { value: k, selected: k === v }, f.label)));
  const opSel = (v) => el("select", {}, ["<", "<=", ">", ">="].map((o) => el("option", { value: o, selected: o === v }, o)));
  const f1 = fieldSel(rule.c1.field), o1 = opSel(rule.c1.op), v1 = el("input", { type: "number", placeholder: "임계값", value: rule.c1.value });
  const useC2 = el("input", { type: "checkbox", checked: rule.useC2 });
  const join = el("select", {}, ["AND", "OR"].map((j) => el("option", { value: j, selected: j === rule.join }, j)));
  const f2 = fieldSel(rule.c2.field), o2 = opSel(rule.c2.op), v2 = el("input", { type: "number", placeholder: "임계값", value: rule.c2.value });
  const c2row = el("div", { class: "row" }, join, f2, o2, v2);
  const stats = el("div", { class: "stats" });
  const fb = el("div");
  const sigma = el("pre", { class: "code" });
  const st = el("span", { class: "status" });
  const subBtn = el("button", { class: "btn green" }, "규칙 제출");
  const teamBox = el("div", { class: "list" });

  const ruleCard = el("div", { class: "card" },
    el("h3", {}, "② 빈칸 채우기 탐지 규칙"),
    el("div", { class: "hint", style: "margin-bottom:12px" },
      el("div", {}, el("b", {}, "요청 간격"), "사람은 수 초 간격, 에이전트는 수십~수백 ms 간격으로 요청해요."),
      el("div", {}, el("b", {}, "동시 세션 수"), "서브에이전트가 병렬로 움직이면 한 출발지에서 세션이 여러 개 열려요."),
      el("div", {}, el("b", {}, "자동 정찰 패턴"), "짧은 시간에 많은 엔드포인트를 훑고, 없는 경로라 오류 응답이 늘어요.")),
    el("label", { class: "f" }, "IF 조건 1"), el("div", { class: "row" }, f1, o1, v1),
    el("label", { class: "check", style: "margin-top:8px" }, useC2, "조건 2 추가"), c2row,
    el("label", { class: "f" }, "THEN 경보 · 결과(가상 로그에 즉시 적용)"), stats, fb,
    el("label", { class: "f" }, "Sigma 형식으로 보면"), sigma,
    el("div", { class: "row", style: "margin-top:12px" }, subBtn, st));

  const teamCard = el("div", { class: "card" }, el("h3", {}, `③ ${me.team} 제출 결과`), el("p", { class: "sub" }, "팀원 규칙을 비교하고 가장 좋은 규칙을 팀 규칙으로 고르세요."), teamBox);

  // 0) 02에서 고른 전술 → 이 로그에서 보이는 징후 (저학년용: 처음부터 힌트 공개)
  const myMap = mySubs.find((x) => x.stage === 2)?.payload?.map;
  const mapCard = el("div", { class: "card" },
    el("h3", {}, "내 공격 지도와 로그 징후"),
    myMap
      ? [el("p", { class: "sub" }, "02에서 내가 고른 전술이 이 로그에서는 어떤 숫자로 나타나는지 정리했어요. 아래 필드를 규칙에 써 보세요."),
         el("div", { class: "scroll", style: "max-height:none" }, el("table", { class: "t" },
           el("thead", {}, el("tr", {}, ["킬체인 단계", "내가 고른 전술", "로그에서 보이는 징후", "써 볼 필드"].map((h) => el("th", {}, h)))),
           el("tbody", {}, myMap.map((m) => {
             const sig = TACTIC_SIGNAL[m.tactic] || ["", []];
             return el("tr", {}, el("td", {}, m.phase, m.parallel ? " ⇉" : ""), el("td", {}, (m.tactic || "-").replace(/\(.*\)/, ""), el("br"), el("span", { class: "m" }, TACTIC_INFO[m.tactic]?.[0] || "")),
               el("td", {}, sig[0]), el("td", {}, sig[1].length ? sig[1].map((f) => FIELDS[f].label).join(", ") : "—"));
           })))),
         el("p", { class: "sub", style: "margin-top:12px" }, "⇉ 표시(병렬)가 많을수록 동시 세션 수가 커져요. 서로 다른 단계의 징후를 OR로 묶으면 한 징후를 피한 에이전트도 잡을 수 있어요.")]
      : el("div", { class: "fb warn" }, "02 공격 구조를 먼저 제출하면 여기에 내 공격 지도와 로그 징후가 연결되어 나와요. 02 탭에서 제출한 뒤 다시 오세요."));

  root.append(mapCard, envCard, ruleCard, teamCard);

  let result = null;
  function readRule() {
    rule.c1 = { field: f1.value, op: o1.value, value: v1.value === "" ? "" : Number(v1.value) };
    rule.useC2 = useC2.checked; rule.join = join.value;
    rule.c2 = { field: f2.value, op: o2.value, value: v2.value === "" ? "" : Number(v2.value) };
  }
  function draw() {
    readRule();
    c2row.classList.toggle("hidden", !rule.useC2);
    const ready = rule.c1.value !== "";
    result = ready ? scoreRule(LOGS, rule) : null;
    tbody.replaceChildren(...LOGS.map((r, i) => {
      const hit = result?.flags[i], atk = r.label === "attack";
      const cls = hit ? (atk ? "alert" : "alert fp") : (result && atk ? "miss" : "");
      return el("tr", { class: cls }, el("td", {}, r.session), el("td", { class: "opt" }, r.src_ip), el("td", { class: "opt" }, r.user_agent),
        el("td", {}, r.avg_interval_ms), el("td", {}, r.concurrent_sessions), el("td", {}, r.endpoints_per_min), el("td", {}, r.error_rate_pct),
        el("td", {}, hit ? "경보" : ""),
        el("td", {}, showLabels.checked ? el("span", { class: "pill " + (atk ? "atk" : "ok") }, atk ? "공격" : "정상", " · ", r.note, r.phase ? ` · ${r.phase} 단계` : "") : "?"));
    }));
    if (!result) {
      stats.replaceChildren(el("div", { class: "stat", style: "grid-column:1/-1" }, el("span", {}, "조건 1의 임계값을 입력하면 결과가 바로 나와요")));
      fb.replaceChildren(); sigma.textContent = ""; subBtn.disabled = true; return;
    }
    const s = (n, l) => el("div", { class: "stat" }, el("b", {}, n), el("span", {}, l));
    stats.replaceChildren(s(result.tp, "탐지(TP)"), s(result.fp, "오탐(FP)"), s(result.fn, "미탐(FN)"),
      s((result.precision * 100).toFixed(0) + "%", "정밀도"), s((result.recall * 100).toFixed(0) + "%", "재현율"), s(result.f1.toFixed(2), "F1"));
    const msgs = [];
    if (result.fn === 0 && result.fp === 0) msgs.push(["good", "완벽해요! 공격 세션을 모두 잡았고 정상 세션에는 경보가 없어요."]);
    if (result.fn > 0) {
      const missed = LOGS.filter((r, i) => r.label === "attack" && !result.flags[i]);
      const tips = [];
      if (missed.some((r) => r.phase.includes("방어 회피"))) tips.push("방어 회피(느리게 요청하거나 세션 수를 줄임)로 징후 하나를 피한 에이전트예요. 다른 징후를 OR로 더해 보세요.");
      if (missed.some((r) => r.phase.includes("유출"))) tips.push("정찰을 마치고 측면 이동·유출 단계로 넘어가 탐색을 멈춘 에이전트예요. 엔드포인트 수 대신 동시 세션 수를 함께 보세요.");
      if (missed.some((r) => r.phase === "정찰")) tips.push("정찰 중인 서브에이전트예요. 임계값이 너무 엄격하지 않은지 확인해 보세요.");
      msgs.push(["warn", `놓친 공격 세션 ${result.fn}개(황토색 행): ${missed.map((r) => `${r.session}(${r.phase} 단계)`).join(", ")}. ${tips.join(" ")}`]);
    }
    if (result.fp > 0) msgs.push(["bad", `정상 세션 ${result.fp}개에 경보가 울렸어요(빨간 행). 헬스체크·백업 같은 정상 자동화도 빠르게 요청해요. 공격이 아니라 방어 쪽 시스템이에요. AND 조건으로 좁혀 보세요.`]);
    fb.replaceChildren(...msgs.map(([k, m]) => el("div", { class: "fb " + k }, m)));
    sigma.textContent = ruleToSigma(rule, `${me.team} ${me.nickname} 탐지 규칙`);
    subBtn.disabled = false;
  }
  [f1, o1, v1, useC2, join, f2, o2, v2, showLabels].forEach((x) => { x.addEventListener("input", draw); x.addEventListener("change", draw); });
  envChk.addEventListener("change", () => { envOk = envChk.checked; });

  async function loadTeam() {
    const rows = await sbSelect({ class_code: me.class_code, team: me.team, stage: 3 }).catch(() => []);
    if (!rows.length) return teamBox.replaceChildren(el("div", { class: "item" }, "아직 팀 제출이 없어요."));
    const best = rows.reduce((a, b) => (Number(b.score) > Number(a.score) ? b : a));
    teamBox.replaceChildren(
      el("div", { class: "fb good" }, `팀 최고 F1 ${Number(best.score).toFixed(2)} — ${best.nickname}`),
      ...rows.map((r) => {
        const p = r.payload, c = p.rule;
        const txt = `${FIELDS[c.c1.field].label} ${c.c1.op} ${c.c1.value}` + (c.useC2 && c.c2.value !== "" ? ` ${c.join} ${FIELDS[c.c2.field].label} ${c.c2.op} ${c.c2.value}` : "");
        return el("div", { class: "item" }, el("div", {}, el("b", {}, r.nickname), ` · F1 ${Number(r.score).toFixed(2)} (TP ${p.tp} / FP ${p.fp} / FN ${p.fn})`),
          el("div", {}, txt), el("div", { class: "m" }, timeAgo(r.created_at)));
      }));
  }

  subBtn.addEventListener("click", () => {
    if (!envOk) return setStatus(st, "먼저 ① 실습 환경 확인에 체크해 주세요.", "err");
    if (!result) return;
    submit(3, { rule, tp: result.tp, fp: result.fp, fn: result.fn, precision: +result.precision.toFixed(3), recall: +result.recall.toFixed(3), env_checked: true }, +result.f1.toFixed(3), st, loadTeam);
  });

  draw();
  loadTeam();
}

start();
