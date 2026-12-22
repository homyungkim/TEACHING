// 주차 페이지: 수업 전 · 수업(5단계, 교수자가 연 단계까지) · 수업 후
const params = new URLSearchParams(location.search);
const PREVIEW = params.get("preview") === "1";
let me = getMe();
let unit = null, state = null, stateKnown = false, mine = [], mineOk = true, phase = params.get("p") || null, step = null, openStep = 0;
let notice = null; // {kind, text, actionText, action}
const root = document.getElementById("app");
const idx = (id) => UNITS.findIndex((u) => u.id === id);
const latest = (kind, s) => mine.find((e) => e.kind === kind && (s == null || e.step === s));
const base = (ph, st, kind, payload) => ({ class_code: me.class_code, team: me.team, nickname: me.nickname, unit: unit.id, phase: ph, step: st, kind, payload });
function setStatus(n, t, k) { n.textContent = t; n.className = "status " + (k || ""); }

async function save(ph, st, kind, payload, statusEl, okText, draftKind) {
  try {
    if (statusEl) setStatus(statusEl, "저장 중…");
    await sbAdd("ns_events", base(ph, st, kind, payload));
    if (draftKind) clearDraft(me, unit.id, draftKind);
    touchMe();
    await loadMine();
    if (statusEl) setStatus(statusEl, okText || "저장했어요.", "ok");
    return true;
  } catch (e) { if (statusEl) setStatus(statusEl, e.message + " 적은 내용은 이 기기에 임시 저장돼 있어요. 잠시 뒤 다시 눌러 주세요.", "err"); return false; }
}
async function loadMine() {
  try { mine = await myEvents(me, unit.id) || []; mineOk = true; } catch (e) { mineOk = false; }
}

// 단계 잠금: 상태를 확인하지 못하면 잠근 채로 둔다(오류 때 풀리지 않게)
function computeOpen() {
  if (PREVIEW) return 5;
  if (!stateKnown) return 0;
  if (!state) return 5; // 교수자가 단계 진행을 쓰지 않는 수업: 모두 열림
  if (state.unit === unit.id) return state.open_step;
  return idx(unit.id) < idx(state.unit) ? 5 : 0;
}
const selfPaced = () => PREVIEW || (stateKnown && !state);

async function fetchState() {
  try { state = await classState(me.class_code); stateKnown = true; return true; }
  catch (e) { return false; }
}

async function start() {
  me = getMe();
  document.getElementById("top").replaceChildren(topbar("week"));
  if (!me) { root.replaceChildren(identityForm(start)); return; }
  const ok = await fetchState();
  unit = unitById(params.get("u")) || unitById(state && state.unit) || UNITS[0];
  document.title = `${unitLabel(unit)} · ${unit.title} · 네트워크 보안`;
  await loadMine();
  openStep = computeOpen();
  if (!ok) notice = { kind: "err", text: "수업 상태를 불러오지 못해 단계를 잠가 두었어요. 연결이 돌아오면 자동으로 다시 열려요.", actionText: "다시 시도", action: () => location.reload() };
  if (!phase) phase = openStep > 0 ? "class" : (state && state.unit === unit.id) || !state ? "before" : "after";
  if (step == null) step = Math.max(1, Math.min(5, openStep || 1));
  render();
}

function render() {
  const banners = [];
  if (notice) banners.push(banner(notice.kind, notice.text, notice.actionText, notice.action));
  if (!mineOk) banners.push(banner("err", "내 제출 기록을 불러오지 못했어요. 제출 표시가 실제와 다를 수 있어요.", "다시 불러오기", async () => { await loadMine(); render(); }));
  root.replaceChildren(
    ...banners,
    el("div", { style: "display:flex;flex-direction:column;gap:8px" },
      el("a", { class: "crumb", href: "index.html" }, "← 15주 학습 지도"),
      el("span", { class: "mono kicker" }, unit.ch ? `${unitLabel(unit)} · 이론편 ${unit.ch}장 · 실습편 실습 ${unit.ch}` : `${unitLabel(unit)} · 실습편 0부`),
      el("h1", {}, unit.lesson),
      PREVIEW ? el("p", { class: "chip now", style: "align-self:flex-start" }, "교수자 미리 보기 · 모든 단계가 열려 있어요(학생 화면에는 연 단계까지만 보여요)") : null),
    phaseTabs(),
    el("div", { role: "tabpanel", id: "panel" }, phase === "before" ? beforeView() : phase === "after" ? afterView() : classView()));
}

function phaseTabs() {
  const keys = ["before", "class", "after"];
  const cls = !selfPaced() && openStep > 0 && openStep < 5 && state && state.unit === unit.id ? "수업 · 150분 · 진행 중" : "수업 · 150분";
  const labels = { before: ["수업 전", "사전 질문 3개"], class: [cls, "5단계 수업"], after: ["수업 후", "과제와 제출"] };
  const go = (k) => { phase = k; render(); document.querySelector(`.phases [data-k="${k}"]`)?.focus(); };
  return el("div", { class: "phases", role: "tablist", "aria-label": "이번 주 흐름" }, keys.map((k, i) =>
    el("button", { type: "button", role: "tab", "data-k": k, "aria-selected": String(phase === k), "aria-controls": "panel", tabindex: phase === k ? "0" : "-1", onclick: () => go(k),
      onkeydown: (e) => { if (e.key === "ArrowRight") go(keys[(i + 1) % 3]); if (e.key === "ArrowLeft") go(keys[(i + 2) % 3]); } },
      el("small", {}, labels[k][0]), el("span", {}, labels[k][1]))));
}

// 임시 저장되는 입력란
function draftField(tag, kind, field, initial, attrs) {
  const d = getDraft(me, unit.id, kind);
  const val = d && d.v && d.v[field] != null ? d.v[field] : initial || "";
  const node = el(tag, { class: "fld", ...attrs }, tag === "textarea" ? val : null);
  if (tag !== "textarea") node.value = val;
  node.addEventListener("input", () => { const cur = (getDraft(me, unit.id, kind) || {}).v || {}; cur[field] = node.value; setDraft(me, unit.id, kind, cur); const h = node.closest("form")?.querySelector(".draft"); if (h) h.textContent = "임시 저장됨 · 제출해야 교수자에게 보여요"; });
  return node;
}
const draftHint = (kind) => el("p", { class: "draft muted", style: "font-size:13px" }, getDraft(me, unit.id, kind) ? "제출하지 않은 임시 저장 글이 있어요" : "");

// ---------- 수업 전 ----------
function beforeView() {
  const prev = latest("pre");
  const ans = prev ? prev.payload.answers || [] : [];
  const st = el("p", { class: "status", role: "status" });
  const areas = unit.lab.questions.map((q, i) => el("label", {}, `${i + 1}. ${q}`, draftField("textarea", "pre", "a" + i, ans[i], { maxlength: 600 })));
  const form = el("form", { class: "card" }, el("h2", {}, "수업 전에 답해 오세요"),
    el("p", { class: "muted" }, unit.ch ? `실습편 실습 ${unit.ch}의 "이 실습에 필요한 개념" 질문입니다. 정답이 아니어도 괜찮아요. 막히면 이론편 ${unit.ch}장을 다시 봐요.` : "1주차에는 떠오르는 대로 적어요."),
    areas, draftHint("pre"), el("button", { class: "btn" }, prev ? "답 다시 저장" : "답 저장"), st);
  form.addEventListener("submit", async (e) => { e.preventDefault(); const a = areas.map((l) => l.querySelector("textarea").value.trim()); if (a.every((x) => !x)) { setStatus(st, "한 개 이상 적어 주세요.", "err"); return; } if (await save("before", 0, "pre", { answers: a }, st, "답을 저장했어요. 수업에서 이야기해요.", "pre")) form.querySelector(".draft").textContent = ""; });
  return el("div", { class: "row" }, el("div", { class: "grow" }, form),
    el("aside", { class: "side" },
      el("section", { class: "card" }, el("h2", {}, "이번 주 학습 목표"), el("ol", { style: "margin:0;padding-left:20px;display:flex;flex-direction:column;gap:6px;font-size:14px" }, unit.goals.map((g) => el("li", {}, g)))),
      el("section", { class: "card dark" }, el("h2", { style: "font-size:16px" }, "도입 사례"), el("p", { class: "muted" }, unit.hook))));
}

// ---------- 수업 ----------
function classView() {
  const free = selfPaced();
  const tabs = el("nav", { class: "steps", "aria-label": "수업 단계" }, STEPS.map(([name, min], i) => {
    const n = i + 1, cls = free ? "" : n < openStep ? "done" : n === openStep ? "now" : "lock";
    const tag = free ? "열림" : n < openStep ? "지난 단계" : n === openStep ? "지금" : "아직";
    return el("button", { type: "button", class: cls, "aria-current": n === step ? "step" : null, onclick: () => { step = n; render(); } }, el("small", {}, `0${n} · ${min}분 · ${tag}`), el("b", {}, name));
  }));
  const open = step <= openStep;
  const tasks = [
    "오늘의 사건을 읽고, 무엇이 문제였는지 생각을 적어 제출하세요.",
    "핵심 용어 5개를 익히고 활동을 제출하세요.",
    unit.id === "c10" ? "수업 웹 프로그램에서 AI 에이전트 공격의 징후를 찾아 탐지 규칙을 만드세요." : `${unit.lab.title}: ${unit.lab.coreEnd === unit.lab.total ? "전체" : "1~" + unit.lab.coreEnd} 단계를 따라 하세요.`,
    "도입의 사고를 탐지·차단·복구 세 문장으로 막아 보세요.",
    "꼭 알 것 하나를 확인하고 과제를 받아 가세요.",
  ];
  const done = { 1: latest("intro"), 2: latest("concept"), 3: latest("lab"), 4: latest("resp"), 5: latest("quiz") }[step];
  const chip = !open ? el("span", { class: "chip lock" }, stateKnown ? "아직 열리지 않았어요 · 교수자가 열면 보여요" : "연결을 확인하는 중이에요")
    : done ? el("span", { class: "chip done" }, "제출함") : free ? el("span", { class: "chip" }, "열림 · 자유롭게 진행")
    : step === openStep ? el("span", { class: "chip now" }, "진행 중") : el("span", { class: "chip" }, "지난 단계 · 지금 해도 돼요");
  const head = el("section", { class: "focus" }, el("div", { class: "num", "aria-hidden": "true" }, "0" + step),
    el("div", { class: "task" }, el("span", { class: "muted" }, `5단계 중 ${step}단계 · 예상 ${STEPS[step - 1][1]}분`), el("p", { class: "tt" }, tasks[step - 1]), el("div", {}, chip)));
  const body = open ? [stepBody1, stepBody2, stepBody3, stepBody4, stepBody5][step - 1]() : el("div", { class: "lockbox" }, "이 단계는 교수자가 열면 보여요. 지금은 열린 단계를 먼저 끝내요.");
  const termsBox = el("details", { class: "card" }, el("summary", {}, "핵심 용어 5개 펼치기"), el("dl", { style: "margin:0;display:flex;flex-direction:column;gap:10px" }, unit.terms.map(([t, d]) => el("div", { class: "term" }, el("dt", {}, t), el("dd", {}, d)))));
  return el("div", { style: "display:flex;flex-direction:column;gap:24px" }, tabs, head,
    el("div", { class: "row" }, el("div", { class: "grow" }, body), el("aside", { class: "side" }, termsBox)));
}

function textStep(kind, st, label, placeholder, okText) {
  const prev = latest(kind);
  const s = el("p", { class: "status", role: "status" });
  const ta = draftField("textarea", kind, "text", prev ? prev.payload.text : "", { maxlength: 800, placeholder });
  const f = el("form", { class: "card" }, el("label", {}, label, ta), draftHint(kind), el("button", { class: "btn" }, prev ? "다시 제출" : "제출"), s);
  f.addEventListener("submit", async (e) => { e.preventDefault(); if (!ta.value.trim()) { setStatus(s, "한 문장 이상 적어 주세요.", "err"); return; } if (await save("class", st, kind, { text: ta.value.trim() }, s, okText, kind)) f.querySelector(".draft").textContent = ""; });
  return f;
}

function stepBody1() {
  return el("div", { style: "display:flex;flex-direction:column;gap:20px" },
    el("section", { class: "card dark" }, el("span", { class: "mono", style: "font-size:12px;color:#F6B99B" }, "오늘의 사건"), el("h2", { style: "font-size:22px;line-height:1.4" }, unit.hook)),
    textStep("intro", 1, unit.hookQ, "한두 문장으로 적어 보세요", "제출했어요. 모두의 답을 모아 함께 봐요."),
    kevCard());
}
function stepBody2() {
  return el("div", { style: "display:flex;flex-direction:column;gap:20px" },
    el("section", { class: "card" }, el("h2", {}, "네트워크 기초 다리"), el("p", { class: "muted", style: "color:var(--mut2)" }, unit.bridge)),
    unit.id === "c2" ? ripeCard() : unit.id === "c9" ? asCard() : null,
    textStep("concept", 2, `활동 · ${unit.concept}`, "조별로 정리한 내용을 적어요", "제출했어요."));
}

// ---------- 지금 실제로 악용 중인 취약점(CISA KEV) ----------
const kevCache = {};
function kevCard() {
  const box = el("section", { class: "card kev", "aria-live": "polite" },
    el("h2", { style: "font-size:17px" }, "지금 실제로 악용 중인 취약점"),
    el("p", { class: "muted", style: "font-size:13px" }, "불러오는 중…"));
  const fill = (d) => {
    const items = d.items || [];
    box.replaceChildren(
      el("h2", { style: "font-size:17px" }, "지금 실제로 악용 중인 취약점"),
      el("p", { class: "muted", style: "font-size:13px" },
        `미국 CISA가 "실제 공격에 쓰였다"고 확인한 목록(KEV, 전체 ${d.catalog?.count ?? "?"}건, ${d.catalog?.version ?? d.day} 기준)에서 `,
        d.matched ? "이번 주 주제와 관련된 최신 항목이에요." : "이번 주 주제와 딱 맞는 항목이 없어 가장 최근에 추가된 항목을 보여 줘요."),
      el("ul", { class: "kev-list" }, items.map((it) => el("li", {},
        el("div", { class: "kev-top" }, el("b", {}, vulnKo(it.name)), it.ransomware ? el("span", { class: "chip warn" }, "랜섬웨어에 쓰임") : null, el("span", { class: "mono muted" }, `${it.added} 추가`)),
        el("div", { class: "mono", style: "font-size:13px" }, `${it.vendor} · ${it.product}`),
        el("div", { class: "muted", style: "font-size:13px" }, it.name, " · ", el("a", { href: `https://nvd.nist.gov/vuln/detail/${encodeURIComponent(it.cve)}`, target: "_blank", rel: "noopener" }, `${it.cve} 자세히(영문)`))))),
      el("p", { style: "margin:0;font-size:14px" }, "오늘의 사건과 닮은 점이 보이나요? 위 답에 한 줄 덧붙여도 좋아요. 이 제품이 우리 학교에 있다면 무엇부터 할지도 생각해 봐요."));
  };
  if (kevCache[unit.id]) fill(kevCache[unit.id]);
  else kevFor(unit.id).then((d) => { kevCache[unit.id] = d; fill(d); }).catch((e) => box.replaceChildren(
    el("h2", { style: "font-size:17px" }, "지금 실제로 악용 중인 취약점"),
    el("p", { class: "muted", style: "font-size:13px" }, `목록을 불러오지 못했어요. ${e.message} 수업 진행에는 영향이 없어요.`),
    el("a", { href: "https://www.cisa.gov/known-exploited-vulnerabilities-catalog", target: "_blank", rel: "noopener" }, "CISA KEV 목록 직접 보기(영문)")));
  return box;
}

// 관찰 기록(2장·9장 공용, kind "ripe")
function ripeNote(label, ph) {
  const note = draftField("textarea", "ripe", "text", (latest("ripe") || { payload: {} }).payload.text || "", { maxlength: 400, placeholder: ph });
  const ns = el("p", { class: "status", role: "status" });
  const nf = el("form", { style: "display:flex;flex-direction:column;gap:8px" }, el("label", {}, "관찰 기록 · " + label, note), draftHint("ripe"), el("button", { class: "btn ghost" }, "관찰 기록 제출"), ns);
  nf.addEventListener("submit", async (e) => { e.preventDefault(); if (!note.value.trim()) { setStatus(ns, "한 문장 이상 적어 주세요.", "err"); return; } if (await save("class", 2, "ripe", { text: note.value.trim(), ...(ripeLast || {}) }, ns, "제출했어요.", "ripe")) nf.querySelector(".draft").textContent = ""; });
  return nf;
}

// ---------- 9장: 통신사 네트워크의 경계를 RIPEstat으로 읽어 보기(읽기 전용) ----------
const AS_PRESETS = [["KT", "4766"], ["SK브로드밴드", "9318"], ["LG유플러스", "3786"], ["Verizon(미국)", "701"], ["AT&T(미국)", "7018"]];
const num = (n) => (n == null ? "?" : Number(n).toLocaleString("ko-KR"));
function asCard() {
  const s = el("p", { class: "status", role: "status" });
  const out = el("div", { style: "display:flex;flex-direction:column;gap:10px" });
  const asIn = el("input", { class: "fld", maxlength: 12, placeholder: "AS 번호 (예: 4766)", autocomplete: "off", inputmode: "numeric", "aria-label": "확인할 AS 번호" });
  let busy = false;
  async function check(v) {
    const asn = String(v).trim().replace(/^AS/i, "");
    if (!/^\d{1,10}$/.test(asn)) { setStatus(s, "AS 번호를 숫자로 적어 주세요(예: 4766).", "err"); return; }
    if (busy) return; busy = true; asIn.value = asn; setStatus(s, "RIPEstat에 묻는 중…"); out.replaceChildren();
    try {
      const [ov, rs] = await Promise.all([ripe("as-overview", "resource=AS" + asn).catch(() => null), ripe("routing-status", "resource=AS" + asn)]);
      const v4 = (rs.announced_space || {}).v4 || {}, v6 = (rs.announced_space || {}).v6 || {};
      if (!v4.prefixes && !v6.prefixes) { setStatus(s, "지금 인터넷에 주소를 알리지 않는 AS예요. 다른 번호로 해 봐요.", "err"); return; }
      const sample = rs.last_seen && rs.last_seen.prefix;
      const rv = sample ? await ripe("rpki-validation", `resource=${asn}&prefix=${encodeURIComponent(sample)}`).catch(() => null) : null;
      const vis = (rs.visibility || {}).v4 || {};
      ripeLast = { asn: "AS" + asn, holder: ov && ov.holder, prefixes_v4: v4.prefixes, neighbours: rs.observed_neighbours, sample, status: rv && rv.status };
      out.replaceChildren(
        el("dl", { class: "ripe-dl" },
          el("dt", {}, "운영 기관"), el("dd", {}, el("span", { class: "mono" }, "AS" + asn), ov && ov.holder ? ` · ${ov.holder}` : ""),
          el("dt", {}, "알리는 주소 묶음"), el("dd", {}, `IPv4 ${num(v4.prefixes)}개(주소 약 ${num(v4.ips)}개) · IPv6 ${num(v6.prefixes)}개`),
          el("dt", {}, "맞닿은 이웃 네트워크"), el("dd", {}, el("b", {}, `${num(rs.observed_neighbours)}곳`), " · 이웃과 맞닿는 경계마다 경계 라우터가 있어요"),
          el("dt", {}, "전 세계 관측점"), el("dd", {}, `${num(vis.ris_peers_seeing)} / ${num(vis.total_ris_peers)}곳에서 이 경로가 보여요`),
          sample ? [el("dt", {}, "표본 묶음 RPKI"), el("dd", { class: rv ? RPKI_KO(rv.status)[0] : "" }, el("span", { class: "mono" }, sample), " · ", rv ? RPKI_KO(rv.status)[1] : "확인하지 못했어요")] : null),
        el("p", { class: "card", style: "margin:0;background:#F4F6F8;font-size:14px" },
          `이웃 ${num(rs.observed_neighbours)}곳과 맞닿은 경계 장비 가운데 한 대만 장악해도, 그 경계를 지나는 트래픽을 보고 바꿀 수 있어요. Salt Typhoon이 통신사 라우터를 노린 까닭이에요.`));
      setStatus(s, "");
    } catch (e) { setStatus(s, "RIPEstat에서 답을 받지 못했어요. " + e.message, "err"); }
    finally { busy = false; }
  }
  const f = el("form", { class: "ripe-ask" }, asIn, el("button", { class: "btn" }, "확인"));
  f.addEventListener("submit", (e) => { e.preventDefault(); check(asIn.value); });
  return el("section", { class: "card" },
    el("h2", { style: "font-size:17px" }, "통신사 네트워크의 경계 살펴보기 · RIPEstat"),
    el("p", { class: "muted", style: "color:var(--mut2)" }, "통신사 하나가 인터넷에 알리는 주소 묶음과, 맞닿은 이웃 네트워크 수를 공개 자료로 읽어 봐요. 숫자가 곧 지켜야 할 경계의 크기예요. 읽기만 하므로 실제 인터넷에는 아무 영향이 없어요."),
    el("div", { class: "ripe-presets" }, AS_PRESETS.map(([n, a]) => el("button", { class: "btn ghost", type: "button", onclick: () => check(a) }, n))),
    f, s, out,
    ripeNote("경계 라우터 한 대가 뚫렸다면 무엇을 보면 알아챌 수 있을까요? 한두 문장", "예: KT는 이웃이 600곳이 넘는다. 경계 라우터 설정이 바뀌거나 낯선 곳으로 트래픽이 복사되면…"));
}

// ---------- 2장: 실제 인터넷 경로를 RIPEstat으로 읽어 보기(읽기 전용) ----------
const RIPE_PRESETS = [["RIPE NCC 누리집", "193.0.6.139"], ["KT DNS", "168.126.63.1"], ["Google DNS", "8.8.8.8"], ["Cloudflare DNS", "1.1.1.1"]];
const RPKI_KO = (st) => /^valid$/i.test(st) ? ["ok-t", "정상(valid) · ROA가 이 AS의 알림을 허가해요"]
  : /invalid/i.test(st) ? ["warn-t", "비정상(invalid) · ROA와 맞지 않아요. 하이재킹이라면 이렇게 보여요"]
  : ["now-t", "ROA 없음(unknown) · 누가 알려도 막을 근거가 없어요"];
let ripeLast = null;
function ripeCard() {
  const s = el("p", { class: "status", role: "status" });
  const out = el("div", { style: "display:flex;flex-direction:column;gap:10px" });
  const ip = el("input", { class: "fld", maxlength: 45, placeholder: "IP 주소 (예: 193.0.6.139)", autocomplete: "off", "aria-label": "확인할 IP 주소" });
  let busy = false;
  async function check(addr) {
    addr = addr.trim();
    if (!/^(\d{1,3}(\.\d{1,3}){3}|(?=.*:)[0-9a-fA-F:]{2,39})$/.test(addr)) { setStatus(s, "IPv4(예: 8.8.8.8)나 IPv6 주소를 적어 주세요.", "err"); return; }
    if (busy) return; busy = true; ip.value = addr; setStatus(s, "RIPEstat에 묻는 중…"); out.replaceChildren();
    try {
      const ni = await ripe("network-info", "resource=" + encodeURIComponent(addr));
      if (!ni || !ni.prefix || !ni.asns || !ni.asns.length) { setStatus(s, "이 주소를 알리는 경로를 찾지 못했어요(사설 주소이거나 인터넷에 알려지지 않은 주소).", "err"); return; }
      const asn = ni.asns[0];
      const [ov, rv] = await Promise.all([ripe("as-overview", "resource=AS" + asn).catch(() => null), ripe("rpki-validation", `resource=${asn}&prefix=${encodeURIComponent(ni.prefix)}`)]);
      const [cls, txt] = RPKI_KO(rv.status);
      ripeLast = { ip: addr, prefix: ni.prefix, asn: "AS" + asn, holder: ov && ov.holder, status: rv.status };
      out.replaceChildren(
        el("dl", { class: "ripe-dl" },
          el("dt", {}, "주소 묶음(프리픽스)"), el("dd", { class: "mono" }, ni.prefix),
          el("dt", {}, "이 묶음을 알리는 AS"), el("dd", {}, el("span", { class: "mono" }, ni.asns.map((a) => "AS" + a).join(", ")), ov && ov.holder ? ` · ${ov.holder}` : ""),
          el("dt", {}, "RPKI 검사"), el("dd", { class: cls }, txt)),
        el("button", { class: "btn ghost", type: "button", onclick: () => fake(ni.prefix) }, "만약 다른 AS(AS64512)가 같은 묶음을 알린다면?"));
      setStatus(s, "");
    } catch (e) { setStatus(s, "RIPEstat에서 답을 받지 못했어요. " + e.message, "err"); }
    finally { busy = false; }
  }
  async function fake(prefix) {
    setStatus(s, "가짜 알림을 검사하는 중…");
    try {
      const rv = await ripe("rpki-validation", `resource=64512&prefix=${encodeURIComponent(prefix)}`);
      const [cls, txt] = RPKI_KO(rv.status);
      out.append(el("p", { class: "card", style: "margin:0;background:#F4F6F8" }, el("b", {}, `AS64512가 ${prefix}를 알리면 → `), el("span", { class: cls }, txt),
        el("br"), el("span", { class: "muted", style: "font-size:13px" }, /invalid/i.test(rv.status) ? "RPKI 검사를 켠 라우터는 이 알림을 버려요. 그래서 ROA는 꼭 맞게 등록해야 해요." : "ROA가 없으면 가짜 알림도 걸러지지 않아요.")));
      setStatus(s, "");
    } catch (e) { setStatus(s, "검사하지 못했어요. " + e.message, "err"); }
  }
  const nf = ripeNote("확인한 결과를 Orange España 사고와 이어 한두 문장", "예: KT DNS는 ROA가 없어 가짜 알림도 걸러지지 않았다. Orange España는 RIPE 계정을 뺏겨 ROA 자체가 바뀌었으니…");
  const f = el("form", { class: "ripe-ask" }, ip, el("button", { class: "btn" }, "확인"));
  f.addEventListener("submit", (e) => { e.preventDefault(); check(ip.value); });
  return el("section", { class: "card" },
    el("h2", { style: "font-size:17px" }, "실제 인터넷에서 확인하기 · RIPEstat"),
    el("p", { class: "muted", style: "color:var(--mut2)" }, "인터넷 주소 묶음을 어느 AS가 알리고 있는지, 그 알림이 RPKI(ROA)로 허가된 것인지 공개 자료로 읽어 봐요. 읽기만 하므로 실제 인터넷에는 아무 영향이 없어요."),
    el("div", { class: "ripe-presets" }, RIPE_PRESETS.map(([n, a]) => el("button", { class: "btn ghost", type: "button", onclick: () => check(a) }, n))),
    f, s, out, nf);
}
function helpList() {
  const reqs = mine.filter((e) => e.kind === "help");
  if (!reqs.length) return null;
  const doneRefs = new Set(mine.filter((e) => e.kind === "help_done").map((e) => e.payload.ref));
  return el("ul", { style: "margin:0;padding-left:18px;font-size:14px;display:flex;flex-direction:column;gap:4px" }, reqs.slice(0, 3).map((h) =>
    el("li", {}, h.payload.text, " · ", doneRefs.has(h.id) ? el("span", { class: "ok-t" }, "교수자가 확인했어요") : el("span", { class: "now-t" }, "기다리는 중"))));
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
    cb.addEventListener("change", async () => { const d = [...root.querySelectorAll(".checks.cls input:checked")].map((x) => Number(x.value)); const ok = await save("class", 3, "lab", { done: d, total: lab.classItems.length }, s, `${d.length} / ${lab.classItems.length} 저장했어요.`); if (!ok) cb.checked = !cb.checked; });
    return el("li", {}, el("label", {}, cb, el("span", { class: "sn" }, it.from === it.to ? `${it.from}단계` : `${it.from}~${it.to}단계`), el("span", {}, it.text)));
  });
  const help = el("input", { class: "fld", maxlength: 200, placeholder: "어느 단계에서 무엇이 막혔나요? (예: 5단계 MAC이 안 바뀜)" });
  const hs = el("p", { class: "status", role: "status" });
  const hf = el("form", { style: "display:flex;flex-direction:column;gap:8px" }, el("label", {}, "막혔어요 · 도움 요청", help), el("button", { class: "btn ghost" }, "교수자에게 알리기"), hs, helpList());
  hf.addEventListener("submit", async (e) => { e.preventDefault(); if (!help.value.trim()) return; if (await save("class", 3, "help", { text: help.value.trim() }, hs, "교수자 현황판에 알렸어요.")) render(); });
  return el("section", { class: "card" },
    el("div", { style: "display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;align-items:baseline" }, el("h2", {}, lab.title), el("span", { class: "mono muted", style: "font-size:13px" }, `${lab.tools} · 실습편 약 ${lab.mins}분`)),
    el("div", { class: "cmd mono" }, el("span", { class: "p" }, "student@netsec-lab"), ":", el("span", { class: "d" }, "~/netsec-lab"), "$ " + cmd),
    el("p", { class: "muted" }, unit.id === "w1" ? "실습실 PC는 조교가 설치해 두었어요. 실습편 0부를 따라 점검해요." : "실습편 '따라 하기'의 명령·화면·확인할 것을 따라가고, 마친 단계에 표시해요. 나머지 단계는 수업 후 과제예요."),
    el("ul", { class: "checks cls" }, boxes), s, hf);
}
function stepBody4() {
  const prev = latest("resp");
  const p = prev ? prev.payload : {};
  const s = el("p", { class: "status", role: "status" });
  const f = (n, cls, label, ph) => el("label", {}, el("span", { class: cls }, label), draftField("input", "resp", n, p[n], { name: n, maxlength: 300, placeholder: ph }));
  const form = el("form", { class: "card" }, el("p", { class: "muted", style: "color:var(--mut2)" }, `도입 사건: ${unit.hook}. 조별로 빈칸 문장 틀을 채워요.`),
    f("detect", "d-t", "탐지 · ___를 보면 알 수 있다", "무엇을 보면 알아챌 수 있을까?"), f("block", "k-t", "차단 · ___를 막는다", "무엇을 막으면 될까?"), f("recover", "r-t", "복구 · ___를 바꾼다", "무엇을 되돌리고 바꿀까?"),
    draftHint("resp"), el("button", { class: "btn" }, `${me.team} 대응 흐름 제출`), s);
  form.addEventListener("submit", async (e) => { e.preventDefault(); const d = Object.fromEntries(new FormData(form)); if (!d.detect.trim() || !d.block.trim() || !d.recover.trim()) { setStatus(s, "세 칸을 모두 채워 주세요.", "err"); return; } if (await save("class", 4, "resp", d, s, "제출했어요. 아래 쉬운 답과 비교해 보세요.", "resp")) render(); });
  const out = unit.id === "c10" ? [el("section", { class: "card" }, el("p", { class: "muted", style: "color:var(--mut2)" }, "이 주의 대응 설계는 수업 웹 프로그램의 04 방어 설계와 05 모의 대응으로 해요. 마친 뒤 아래 세 문장으로 정리해요."), el("a", { class: "btn ghost", href: "ai/index.html#s4" }, "수업 웹 프로그램 04 열기")), form] : [form];
  if (prev) out.push(el("section", { class: "card", style: "background:var(--amb-t);border-color:#F0D9A8" }, el("h2", { style: "font-size:16px" }, "비교해 보기 · 쉬운 답"),
    el("p", { style: "margin:0" }, el("b", { class: "d-t" }, "탐지 "), unit.easy[0]), el("p", { style: "margin:0" }, el("b", { class: "k-t" }, "차단 "), unit.easy[1]), el("p", { style: "margin:0" }, el("b", { class: "r-t" }, "복구 "), unit.easy[2])));
  return el("div", { style: "display:flex;flex-direction:column;gap:20px" }, out);
}
function stepBody5() {
  // 핵심 용어 5개로 3문항
  const t = unit.terms, prev = latest("quiz");
  const qs = [0, 2, 4].map((k) => ({ k, def: t[k][1], ans: t[k][0], opts: [t[k][0], t[(k + 1) % 5][0], t[(k + 3) % 5][0]].sort() }));
  const s = el("p", { class: "status", role: "status" });
  const form = el("form", { class: "card" }, el("h2", { style: "font-size:18px" }, "용어 퀴즈 3문항"),
    qs.map((q, i) => el("fieldset", { style: "border:0;margin:0;padding:0;display:flex;flex-direction:column;gap:6px" }, el("legend", { style: "font-weight:600;margin-bottom:6px" }, `${i + 1}. "${q.def}"에 맞는 용어는?`),
      q.opts.map((o) => el("label", { style: "flex-direction:row;align-items:center;gap:10px;font-weight:400;min-height:44px" }, el("input", { type: "radio", name: "q" + i, value: o, checked: prev && prev.payload.choices && prev.payload.choices[i] === o, style: "width:20px;height:20px" }), o)))),
    el("button", { class: "btn" }, "답 확인"), s);
  form.addEventListener("submit", async (e) => {
    e.preventDefault(); const fd = new FormData(form); const ch = qs.map((q, i) => fd.get("q" + i));
    if (ch.some((c) => !c)) { setStatus(s, "세 문항 모두 골라 주세요.", "err"); return; }
    const right = qs.filter((q, i) => ch[i] === q.ans).length;
    await save("class", 5, "quiz", { choices: ch, score: right, total: 3, correct: right === 3 }, s, right === 3 ? "3문항 모두 맞았어요!" : `${right} / 3 맞았어요. 정답: ${qs.map((q) => q.ans).join(", ")}`);
  });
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
    cb.addEventListener("change", async () => { const d = [...root.querySelectorAll(".hw input:checked")].map((x) => Number(x.value)); const ok = await save("after", 0, "hw", { done: d, total: items.length }, s, `${d.length} / ${items.length} 저장했어요.`); if (!ok) cb.checked = !cb.checked; });
    return el("li", {}, el("label", {}, cb, el("span", { class: "sn" }, unit.id === "w1" ? "과제" : it.from === it.to ? `${it.from}단계` : `${it.from}~${it.to}단계`), el("span", {}, it.text)));
  });
  const chk = latest("check");
  const cs = el("p", { class: "status", role: "status" });
  const line = draftField("input", "check", "line", chk ? chk.payload.line : "", { maxlength: 120, placeholder: "예: 통과 10 / 실패 0" });
  const cf = el("form", { class: "card" },
    el("div", { style: "display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;align-items:baseline" }, el("h2", {}, "확인 스크립트 결과 제출"), el("span", { class: "mono muted", style: "font-size:14px" }, code)),
    el("label", {}, "결과 마지막 줄을 그대로 옮겨 적어요", line),
    el("p", { class: "muted" }, '[실패] 줄이 있으면 실습편 "자주 생기는 문제"를 먼저 봐요. 화면 캡처는 교수자가 정한 곳(LMS 등)에 함께 올려요.'),
    el("button", { class: "btn" }, "결과 제출"), cs);
  cf.addEventListener("submit", async (e) => {
    e.preventDefault(); const v = line.value.trim(); const m = v.match(/통과\s*(\d+)\s*\/\s*실패\s*(\d+)/);
    if (!m && !/문제\s*0/.test(v)) { setStatus(cs, '"통과 N / 실패 M" 모양으로 적어 주세요.', "err"); return; }
    const pass = m ? Number(m[2]) === 0 : true;
    await save("after", 0, "check", { line: v, pass }, cs, pass ? "제출했어요. 실패 0, 잘했어요." : "제출했어요. 실패 항목을 고친 뒤 다시 제출해요.", "check");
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
// 교수자가 단계를 넘기면 10초 안에 반영 + 알림
setInterval(async () => {
  if (!me || !unit) return;
  const ok = await fetchState();
  if (!ok) { if (!notice || notice.kind !== "err") { notice = { kind: "err", text: "서버와 연결이 끊겼어요. 다시 연결되면 자동으로 이어져요.", actionText: "다시 시도", action: () => location.reload() }; render(); } return; }
  const before = openStep; const hadErr = notice && notice.kind === "err";
  openStep = computeOpen();
  if (hadErr) notice = null;
  if (openStep !== before || hadErr) {
    if (openStep > before && !selfPaced() && openStep >= 1) {
      const n = openStep;
      notice = { kind: "info", text: `새 단계가 열렸어요: 0${n} ${STEPS[n - 1][0]}`, actionText: "지금 보기", action: () => { phase = "class"; step = n; notice = null; render(); scrollTo(0, 0); } };
    }
    const a = document.activeElement;
    if (!a || !["TEXTAREA", "INPUT"].includes(a.tagName)) render(); // 입력 중이면 다시 그리지 않음(글은 임시 저장됨)
  }
}, 10000);
