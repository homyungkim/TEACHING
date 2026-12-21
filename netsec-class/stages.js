// 01·02·04·05·06 단계 화면. app.js의 me, mySubs, submit(), STAGES를 사용합니다.

function keywordCounts(rows) {
  const stop = new Set(["그리고", "하지만", "있다", "없다", "한다", "된다", "것이", "수가", "때문에", "있음", "없음"]);
  const counts = {};
  for (const r of rows) for (const d of r.payload?.diffs || []) {
    for (const w of String(d).split(/[\s,.·/()"'!?~\-]+/)) {
      const k = w.replace(/(은|는|이|가|을|를|에|의|로|으로|와|과|도|만|에서)$/, "").trim();
      if (k.length >= 2 && !stop.has(k)) counts[k] = (counts[k] || 0) + 1;
    }
  }
  return Object.entries(counts).sort((a, b) => b[1] - a[1]);
}

function myLatest(stage) { return mySubs.find((x) => x.stage === stage); }

// ---------------- 01 도입 ----------------
function stage1(root) {
  const last = myLatest(1)?.payload?.diffs || ["", "", ""];
  const ins = [0, 1, 2].map((i) => el("input", { type: "text", maxlength: 60, placeholder: ["예: 사람보다 훨씬 빠르다", "예: 여러 공격을 동시에 한다", "예: 결과를 보고 스스로 다음 단계를 정한다"][i], value: last[i] || "" }));
  const st = el("span", { class: "status" });
  const kw = el("div", { class: "kw" });
  async function loadKw() {
    const rows = await sbSelect({ class_code: me.class_code, stage: 1 }).catch(() => []);
    const latest = {}; for (const r of rows) if (!latest[r.team + "|" + r.nickname]) latest[r.team + "|" + r.nickname] = r;
    const top = keywordCounts(Object.values(latest)).slice(0, 24);
    kw.replaceChildren(...(top.length ? top.map(([k, n]) => el("span", {}, k, el("i", {}, n))) : [el("span", {}, "아직 제출이 없어요")]));
  }
  root.append(
    el("div", { class: "card" }, el("h2", {}, "01 도입 · 사람 해커와 무엇이 다른가?"),
      el("p", { class: "sub" }, "사전 과제로 읽은 사건 사례를 떠올리며, AI 에이전트 공격이 기존 공격과 다른 점 3가지를 적어 주세요. (5분)"),
      ...ins.map((x, i) => [el("label", { class: "f" }, `차이 ${i + 1}`), x]),
      el("div", { class: "row", style: "margin-top:12px" },
        el("button", { class: "btn green", onclick: () => {
          const diffs = ins.map((x) => x.value.trim());
          if (diffs.some((d) => !d)) return setStatus(st, "세 칸을 모두 채워 주세요.", "err");
          submit(1, { diffs }, null, st, loadKw);
        } }, "제출"), st)),
    el("div", { class: "card" }, el("h3", {}, "반 전체 키워드"), el("p", { class: "sub" }, "숫자는 같은 단어가 나온 횟수예요."), kw));
  loadKw();
}

// ---------------- 02 공격 구조 분해 ----------------
const KILLCHAIN = ["정찰", "초기 접근", "실행·권한 상승", "측면 이동", "지속성 확보", "수집·유출"];
const TACTICS = ["Reconnaissance(정찰)", "Resource Development(자원 개발)", "Initial Access(초기 접근)", "Execution(실행)", "Persistence(지속성)", "Privilege Escalation(권한 상승)", "Defense Evasion(방어 회피)", "Credential Access(자격 증명 접근)", "Discovery(탐색)", "Lateral Movement(측면 이동)", "Collection(수집)", "Command and Control(명령·제어)", "Exfiltration(유출)", "Impact(영향)"];
// 저학년용 쉬운 설명: 전술 → [쉬운 말, 도둑 비유]
const TACTIC_INFO = {
  "Reconnaissance(정찰)": ["들어가기 전에 겉에서 살피기", "건물 밖에서 출입문과 CCTV 위치를 관찰"],
  "Resource Development(자원 개발)": ["공격 도구와 기반 준비", "공구, 위조 출입증, 도주 차량 마련"],
  "Initial Access(초기 접근)": ["처음 안으로 들어가기", "열린 창문이나 고장 난 문으로 진입"],
  "Execution(실행)": ["안에서 내 도구 작동시키기", "들어가서 가져온 공구를 꺼내 씀"],
  "Persistence(지속성)": ["쫓겨나도 다시 들어올 길 만들기", "열쇠를 복사해 두거나 뒷문을 몰래 열어 둠"],
  "Privilege Escalation(권한 상승)": ["더 높은 권한 얻기", "청소원 출입증으로 시작해 관리실 마스터키 손에 넣기"],
  "Defense Evasion(방어 회피)": ["들키지 않기", "CCTV 사각지대로 다니고 발자국 지우기"],
  "Credential Access(자격 증명 접근)": ["비밀번호·열쇠 훔치기", "경비실 열쇠함에서 열쇠 꾸러미를 꺼냄"],
  "Discovery(탐색)": ["안에서 구조 파악하기", "건물 안 평면도를 보고 금고 위치 확인"],
  "Lateral Movement(측면 이동)": ["옆 시스템으로 옮겨 가기", "훔친 열쇠로 다른 사무실 문을 차례로 엶"],
  "Collection(수집)": ["가져갈 것 모으기", "서류와 귀중품을 가방에 담음"],
  "Command and Control(명령·제어)": ["바깥과 연락하기", "무전기로 바깥 공범과 지시를 주고받음"],
  "Exfiltration(유출)": ["밖으로 빼내기", "가방을 들고 건물 밖으로 나감"],
  "Impact(영향)": ["망가뜨리거나 못 쓰게 하기", "물건을 부수거나 문을 잠가 아무도 못 들어가게 함"],
};

// 전술 → 03 웹 서버 로그에서 보이는 징후와 쓸 만한 필드
const TACTIC_SIGNAL = {
  "Reconnaissance(정찰)": ["짧은 시간에 많은 경로를 훑고, 없는 경로라 오류 응답이 늘어요.", ["endpoints_per_min", "error_rate_pct"]],
  "Discovery(탐색)": ["짧은 시간에 많은 경로를 훑고, 없는 경로라 오류 응답이 늘어요.", ["endpoints_per_min", "error_rate_pct"]],
  "Initial Access(초기 접근)": ["여러 취약점을 동시에 시도해서 오류 응답과 세션이 늘어요.", ["error_rate_pct", "concurrent_sessions"]],
  "Execution(실행)": ["여러 취약점을 동시에 시도해서 오류 응답과 세션이 늘어요.", ["error_rate_pct", "concurrent_sessions"]],
  "Credential Access(자격 증명 접근)": ["로그인·권한 요청이 사람보다 훨씬 빠르게 반복돼요.", ["avg_interval_ms"]],
  "Privilege Escalation(권한 상승)": ["로그인·권한 요청이 사람보다 훨씬 빠르게 반복돼요.", ["avg_interval_ms"]],
  "Lateral Movement(측면 이동)": ["한 출발지에서 세션이 여러 개 동시에 열려요.", ["concurrent_sessions"]],
  "Persistence(지속성)": ["한 출발지에서 세션이 여러 개 동시에 열려요.", ["concurrent_sessions"]],
  "Collection(수집)": ["탐색은 멈추고, 세션을 여러 개 연 채 빠른 요청만 이어져요.", ["concurrent_sessions", "avg_interval_ms"]],
  "Exfiltration(유출)": ["탐색은 멈추고, 세션을 여러 개 연 채 빠른 요청만 이어져요.", ["concurrent_sessions", "avg_interval_ms"]],
  "Command and Control(명령·제어)": ["탐색은 멈추고, 세션을 여러 개 연 채 빠른 요청만 이어져요.", ["concurrent_sessions", "avg_interval_ms"]],
  "Defense Evasion(방어 회피)": ["사람처럼 느리게 요청하거나 세션 수를 줄여 숨어요. 징후 하나만 보면 놓쳐요.", []],
  "Resource Development(자원 개발)": ["공격 준비 단계라 이 웹 서버 로그에는 잘 드러나지 않아요.", []],
  "Impact(영향)": ["서비스 장애처럼 결과가 크게 드러나지만, 이 로그의 세션 징후로는 잘 보이지 않아요.", []],
};

const REF_MAP = [["Reconnaissance(정찰)", true], ["Initial Access(초기 접근)", true], ["Privilege Escalation(권한 상승)", false], ["Lateral Movement(측면 이동)", true], ["Persistence(지속성)", true], ["Exfiltration(유출)", false]];

function stage2(root) {
  const last = myLatest(2)?.payload?.map;
  const rows = KILLCHAIN.map((phase, i) => {
    const sel = el("select", {}, el("option", { value: "" }, "전술 선택"), TACTICS.map((t) => el("option", { value: t, selected: last?.[i]?.tactic === t }, t)));
    const par = el("input", { type: "checkbox", checked: !!last?.[i]?.parallel });
    const info = el("div", { class: "tinfo" });
    const showInfo = () => { const t = TACTIC_INFO[sel.value]; info.textContent = t ? `${t[0]}. 비유: ${t[1]}` : ""; };
    sel.addEventListener("change", showInfo); showInfo();
    return { phase, sel, par, info };
  });
  const st = el("span", { class: "status" });
  const ref = el("div");
  const teamBox = el("div", { class: "scroll" });
  function showRef() {
    const mine = myLatest(2)?.payload?.map; if (!mine) return;
    ref.replaceChildren(el("h3", { style: "margin-top:16px" }, "참고 답과 비교"),
      el("div", { class: "list" }, KILLCHAIN.map((p, i) => {
        const ok = mine[i]?.tactic === REF_MAP[i][0];
        return el("div", { class: "fb " + (ok ? "good" : "warn") }, `${p}: 내 답 ${mine[i]?.tactic || "-"}${mine[i]?.parallel ? " (병렬)" : ""} · 참고 ${REF_MAP[i][0]}${REF_MAP[i][1] ? " (병렬로 실행되기 쉬움)" : ""}`);
      })),
      el("p", { class: "sub", style: "margin-top:8px" }, "정답이 하나만 있는 건 아니에요. 조끼리 다르게 고른 이유를 서로 설명해 보세요."));
  }
  async function loadTeam() {
    const all = await sbSelect({ class_code: me.class_code, team: me.team, stage: 2 }).catch(() => []);
    const latest = []; const seen = new Set();
    for (const r of all) if (!seen.has(r.nickname)) { seen.add(r.nickname); latest.push(r); }
    if (!latest.length) return teamBox.replaceChildren(el("div", { class: "item" }, "아직 팀 제출이 없어요."));
    teamBox.replaceChildren(el("table", { class: "t" },
      el("thead", {}, el("tr", {}, el("th", {}, "킬체인 단계"), latest.map((r) => el("th", {}, r.nickname)))),
      el("tbody", {}, KILLCHAIN.map((p, i) => el("tr", {}, el("td", {}, p), latest.map((r) => {
        const m = r.payload.map[i]; return el("td", {}, (m?.tactic || "-").replace(/\(.*\)/, ""), m?.parallel ? " ⇉" : "");
      }))))));
  }
  root.append(
    el("div", { class: "card" }, el("h2", {}, "02 공격 구조 분해"),
      el("p", { class: "sub" }, "가상 사건: 공격자가 목표만 정하자, 오케스트레이터 에이전트가 서브에이전트들에게 정찰·취약점 확인·자격 증명 수집·측면 이동을 나눠 맡겼다. 서브에이전트들은 결과를 공유하며 동시에 움직였고, 사람이 2주 걸릴 일을 10시간 만에 끝냈다. 각 단계에 맞는 ATT&CK 전술을 고르고, 병렬로 실행됐을 단계에 체크하세요. 전술을 고르면 아래에 쉬운 설명과 비유가 나와요."),
      el("table", { class: "t maptable" }, el("thead", {}, el("tr", {}, el("th", {}, "킬체인 단계"), el("th", {}, "ATT&CK 전술"), el("th", {}, "병렬 실행"))),
        el("tbody", {}, rows.map((r) => el("tr", {}, el("td", {}, r.phase), el("td", { style: "min-width:240px" }, r.sel, r.info), el("td", { class: "center" }, r.par))))),
      el("div", { class: "row", style: "margin-top:12px" }, el("button", { class: "btn green", onclick: () => {
        if (rows.some((r) => !r.sel.value)) return setStatus(st, "모든 단계의 전술을 골라 주세요.", "err");
        const map = rows.map((r) => ({ phase: r.phase, tactic: r.sel.value, parallel: r.par.checked }));
        const score = map.filter((m, i) => m.tactic === REF_MAP[i][0]).length;
        submit(2, { map }, score, st, async () => { showRef(); await loadTeam(); });
      } }, "공격 지도 제출"), st), ref),
    el("div", { class: "card" }, el("h3", {}, `${me.team} 공격 지도 비교`), el("p", { class: "sub" }, "⇉ 표시는 병렬 실행으로 본 단계예요."), teamBox));
  showRef(); loadTeam();
}

// ---------------- 04 방어 설계 ----------------
const ROLES = {
  "ID·권한": ["에이전트·서비스 계정마다 고유 ID를 주고 비인간 ID 목록을 관리한다", "최소 권한·최소 에이전시: 접근 시스템, 할 수 있는 행동, 위임할 수 있는 일을 제한한다", "오래 쓰는 API 키를 없애고 단기 토큰과 자동 교체를 쓴다", "권한 위임 체인을 기록하고 중요한 위임은 사람이 승인한다"],
  "네트워크": ["출발지·토큰 단위로 속도 제한(rate limit)을 건다", "세그먼트를 나눠 측면 이동 경로를 끊는다", "외부로 나가는 통신(이그레스)은 허용 목록으로만 연다", "허니토큰과 미끼 엔드포인트를 곳곳에 둔다"],
  "탐지": ["03에서 만든 기계 속도 징후 규칙을 적용한다", "에이전트의 툴 호출 로그까지 SOC 수집 범위에 넣는다", "한 출발지의 동시 세션 급증에 경보를 건다", "미끼(허니토큰) 접근은 즉시 높은 신뢰도 경보로 처리한다"],
  "대응": ["AI 보조 SOC로 경보를 공격 캠페인 단위로 묶고 분류한다", "자동 차단 플레이북(세션 종료, 토큰 폐기)을 준비한다", "킬 스위치로 의심 에이전트·키를 한 번에 멈출 수 있게 한다", "중요한 조치에는 사람 승인 지점을 두고 사후 검토를 한다"],
};

function stage4(root) {
  const last = myLatest(4)?.payload;
  const roleSel = el("select", {}, Object.keys(ROLES).map((r) => el("option", { value: r, selected: last?.role === r }, r)));
  const list = el("div");
  const note = el("textarea", { maxlength: 400, placeholder: "우리 팀 환경에 맞춘 구체적인 방어 아이디어 (예: 관리자 API는 사내망에서만, 분당 60회 제한)" }, last?.note || "");
  const st = el("span", { class: "status" });
  const design = el("div", { class: "list" });
  let boxes = [];
  function drawList() {
    const items = ROLES[roleSel.value];
    const prev = last?.role === roleSel.value ? last.checked || [] : [];
    boxes = items.map((t) => el("input", { type: "checkbox", checked: prev.includes(t) }));
    list.replaceChildren(...items.map((t, i) => el("label", { class: "check" }, boxes[i], t)));
  }
  roleSel.addEventListener("change", drawList);
  async function loadDesign() {
    const rows = await sbSelect({ class_code: me.class_code, team: me.team, stage: 4 }).catch(() => []);
    design.replaceChildren(...Object.keys(ROLES).map((role) => {
      const r = rows.find((x) => x.payload.role === role);
      if (!r) return el("div", { class: "fb warn" }, `${role}: 아직 담당자 제출이 없어요`);
      return el("div", { class: "item" }, el("div", {}, el("b", {}, role), ` · ${r.nickname} · ${r.payload.checked.length}/${ROLES[role].length}개 적용`),
        el("ul", { style: "margin:6px 0 0;padding-left:18px" }, r.payload.checked.map((c) => el("li", {}, c))),
        r.payload.note ? el("div", { style: "margin-top:6px" }, "메모: ", r.payload.note) : null, el("div", { class: "m" }, timeAgo(r.created_at)));
    }));
  }
  root.append(
    el("div", { class: "card" }, el("h2", {}, "04 방어 설계 · 우리도 분업한다"),
      el("p", { class: "sub" }, "공격자가 에이전트로 일을 나누듯, 팀 안에서 역할을 나눠 동시에 방어안을 만들고 하나로 합칩니다. 내 역할을 고르고 체크리스트에서 적용할 항목을 체크하세요."),
      el("label", { class: "f" }, "내 역할"), roleSel, el("label", { class: "f" }, "체크리스트"), list,
      el("label", { class: "f" }, "구체적인 방어 아이디어(선택)"), note,
      el("div", { class: "row", style: "margin-top:12px" }, el("button", { class: "btn green", onclick: () => {
        const checked = ROLES[roleSel.value].filter((_, i) => boxes[i].checked);
        if (!checked.length) return setStatus(st, "적용할 항목을 하나 이상 체크해 주세요.", "err");
        submit(4, { role: roleSel.value, checked, note: note.value.trim() }, checked.length, st, loadDesign);
      } }, "내 역할 제출"), st)),
    el("div", { class: "card" }, el("h3", {}, `${me.team} 방어 설계서`), el("p", { class: "sub" }, "역할마다 가장 최근 제출을 합쳐서 보여 줘요. 빈 역할이 없게 채워 주세요."), design));
  drawList(); loadDesign();
}

// ---------------- 05 레드·블루 모의 대응 ----------------
const SCENARIOS = [
  { id: 1, title: "공격 이벤트 1 · 기계 속도 정찰", text: "한 출발지(203.0.113.40)에서 동시 세션 14개가 열리고, 분당 48개 엔드포인트를 훑으며 오류 응답이 31%입니다.",
    opts: ["해당 출발지·토큰에 속도 제한을 걸고 세션을 격리한다", "웹 서버 전체를 즉시 내린다", "더 지켜보며 로그만 모은다", "관리자 비밀번호를 바꾼다"], ans: 0,
    why: "징후가 한 출발지에 집중돼 있으니 그 범위만 빠르게 막는 게 맞아요. 전체 중단은 과잉 대응이고, 관찰만 하면 기계 속도 공격은 그사이 다음 단계로 넘어가요." },
  { id: 2, title: "공격 이벤트 2 · 허니토큰 사용", text: "설정 파일에 심어 둔 미끼 API 키가 외부에서 사용됐습니다. 이 키는 실제 업무에 쓰이지 않습니다.",
    opts: ["오탐일 수 있으니 하루 뒤 다시 확인한다", "미끼 키와 연결된 세션을 즉시 끊고, 키가 노출된 경로(어떤 파일·저장소)를 추적한다", "미끼 키를 실제 키로 바꿔 준다", "모든 직원 계정을 잠근다"], ans: 1,
    why: "허니토큰은 정상 사용이 없으니 사용됐다는 것 자체가 높은 신뢰도의 침입 신호예요. 즉시 차단하고 노출 경로를 찾아야 해요." },
  { id: 3, title: "공격 이벤트 3 · 비인간 ID 이상 행동", text: "보고서용 서비스 계정 svc-report가 평소 쓰지 않던 DB 덤프 API를 여러 리전에서 동시에 호출하고 있습니다.",
    opts: ["svc-report의 권한을 회수(킬 스위치)하고 토큰을 폐기한 뒤 재발급은 승인 절차로 한다", "리포트가 늦어지니 권한을 더 넓혀 준다", "DB를 삭제한다", "해당 리전의 사용자에게 공지만 보낸다"], ans: 0,
    why: "비인간 ID가 원래 역할을 벗어나 병렬로 움직이면 탈취된 거예요. 최소 에이전시 원칙대로 그 ID만 멈추고, 다시 쓸 때는 사람이 승인해요." },
  { id: 4, title: "공격 이벤트 4 · 경보 폭주", text: "10분 사이 경보 2,000건이 쏟아졌고 분석가는 2명입니다. 공격자 에이전트는 계속 방법을 바꾸고 있습니다.",
    opts: ["경보를 시간순으로 한 건씩 확인한다", "경보 기능을 잠시 끈다", "AI 보조 SOC로 경보를 캠페인 단위로 묶고, 우선순위 높은 묶음부터 자동 차단 플레이북을 적용한다", "다음 날 아침에 회의를 연다"], ans: 2,
    why: "기계 속도 공격에는 기계 속도 방어가 필요해요. AI로 경보를 묶어 분류하고, 정해 둔 플레이북으로 자동 대응한 뒤 사람이 중요한 판단을 해요." },
];

function stage5(root) {
  const last = myLatest(5)?.payload;
  let idx = 0, results = [], t0 = 0, timerId = null;
  const box = el("div");
  const st = el("span", { class: "status" });
  const board = el("div", { class: "scroll" });

  function cardView() {
    if (idx >= SCENARIOS.length) return finish();
    const s = SCENARIOS[idx];
    const timer = el("div", { class: "timer" }, "0.0초");
    const opts = el("div", { class: "opts hidden" });
    const fb = el("div");
    const startBtn = el("button", { class: "btn", onclick: () => {
      startBtn.remove(); opts.classList.remove("hidden"); t0 = performance.now();
      timerId = setInterval(() => (timer.textContent = ((performance.now() - t0) / 1000).toFixed(1) + "초"), 100);
    } }, "이벤트 시작");
    s.opts.forEach((o, i) => opts.append(el("button", { onclick: () => {
      clearInterval(timerId);
      const seconds = +((performance.now() - t0) / 1000).toFixed(1), correct = i === s.ans;
      results.push({ id: s.id, seconds, correct });
      opts.querySelectorAll("button").forEach((b) => (b.disabled = true));
      fb.replaceChildren(el("div", { class: "fb " + (correct ? "good" : "bad") }, `${correct ? "차단 성공" : "차단 실패"} · ${seconds}초 — ${s.why}`),
        el("button", { class: "btn", style: "margin-top:8px", onclick: () => { idx++; cardView(); } }, idx < SCENARIOS.length - 1 ? "다음 이벤트" : "결과 보기"));
    } }, o)));
    box.replaceChildren(el("div", { class: "scen" },
      el("div", { class: "row" }, el("b", {}, `${s.title} (${idx + 1}/${SCENARIOS.length})`), timer),
      el("p", {}, s.text), startBtn, opts, fb));
  }
  function finish() {
    const blocked = results.filter((r) => r.correct).length;
    const total = results.reduce((a, r) => a + r.seconds, 0);
    box.replaceChildren(el("div", { class: "scen" },
      el("h3", {}, `결과: ${blocked}/${SCENARIOS.length} 차단 · 평균 ${(total / results.length).toFixed(1)}초`),
      el("div", { class: "list" }, results.map((r) => el("div", { class: "item" }, `이벤트 ${r.id}: ${r.correct ? "차단" : "실패"} · ${r.seconds}초`))),
      el("div", { class: "row", style: "margin-top:12px" },
        el("button", { class: "btn green", onclick: () => submit(5, { results, avg_seconds: +(total / results.length).toFixed(1) }, blocked, st, loadBoard) }, "대응 기록 제출"),
        el("button", { class: "btn ghost", onclick: () => { idx = 0; results = []; cardView(); } }, "다시 하기"), st)));
  }
  async function loadBoard() {
    const rows = await sbSelect({ class_code: me.class_code, stage: 5 }).catch(() => []);
    const latest = {}; for (const r of rows) { const k = r.team + "|" + r.nickname; if (!latest[k]) latest[k] = r; }
    const teams = {};
    for (const r of Object.values(latest)) { (teams[r.team] ||= []).push(r); }
    const list = Object.entries(teams).map(([team, rs]) => ({ team, n: rs.length,
      blocked: rs.reduce((a, r) => a + Number(r.score), 0) / rs.length,
      sec: rs.reduce((a, r) => a + Number(r.payload.avg_seconds), 0) / rs.length }))
      .sort((a, b) => b.blocked - a.blocked || a.sec - b.sec);
    board.replaceChildren(el("table", { class: "t" },
      el("thead", {}, el("tr", {}, ["순위", "팀", "제출 인원", "평균 차단 수", "평균 대응 시간"].map((h) => el("th", {}, h)))),
      el("tbody", {}, list.length ? list.map((t, i) => el("tr", { class: t.team === me.team ? "alert" : "" }, el("td", {}, i + 1), el("td", {}, t.team), el("td", {}, t.n),
        el("td", {}, t.blocked.toFixed(1) + " / 4"), el("td", {}, t.sec.toFixed(1) + "초"))) : el("tr", {}, el("td", { colspan: 5 }, "아직 제출이 없어요")))));
  }
  root.append(
    el("div", { class: "card" }, el("h2", {}, "05 레드·블루 모의 대응"),
      el("p", { class: "sub" }, `공격 이벤트 카드 ${SCENARIOS.length}장이 차례로 나옵니다. "이벤트 시작"을 누르면 타이머가 돌아가요. 04에서 만든 팀 방어안을 떠올리며 가장 알맞은 대응을 고르세요.`),
      last ? el("div", { class: "fb good" }, `지난 제출: ${myLatest(5).score}/4 차단 · 평균 ${last.avg_seconds}초`) : null, box),
    el("div", { class: "card" }, el("h3", {}, "팀별 대응 비교"), el("p", { class: "sub" }, "팀원마다 가장 최근 제출을 기준으로 평균을 내요."), board));
  cardView(); loadBoard();
}

// ---------------- 06 정리 ----------------
function stage6(root) {
  const last = myLatest(6)?.payload?.action || "";
  const input = el("textarea", { maxlength: 200, placeholder: "예: 우리 학과 실습 서버의 API에 출발지별 속도 제한을 건다" }, last);
  const st = el("span", { class: "status" });
  const done = STAGES.filter((s) => s.n !== 6 && mySubs.some((x) => x.stage === s.n)).map((s) => s.name);
  root.append(el("div", { class: "card" }, el("h2", {}, "06 정리 · 내일 적용할 한 가지"),
    el("p", { class: "sub" }, "오늘 배운 방어 원칙 중 우리 학교·회사 네트워크에 내일 바로 적용할 한 가지를 한 문장으로 적어 주세요. 개인 실천 카드는 과제로 이어집니다. (10분)"),
    input,
    el("div", { class: "row", style: "margin-top:12px" }, el("button", { class: "btn green", onclick: () => {
      const action = input.value.trim(); if (!action) return setStatus(st, "한 문장을 적어 주세요.", "err");
      submit(6, { action }, null, st);
    } }, "제출"), st),
    el("p", { class: "sub", style: "margin-top:16px" }, `오늘 제출한 단계: ${done.length ? done.join(", ") : "없음"}`)));
}
