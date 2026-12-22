// 학기 홈: 이번 주 요약 + 15주 학습 지도
const root = document.getElementById("app");

async function start() {
  const me = getMe();
  document.getElementById("top").replaceChildren(topbar("home"));
  if (!me) { root.replaceChildren(identityForm(start)); return; }
  let state = null, mine = [], errs = [];
  try { state = await classState(me.class_code); } catch (e) { errs.push("수업 상태를 불러오지 못했어요."); }
  const cur = unitById(state && state.unit) || UNITS[0];
  const open = state && state.unit === cur.id ? state.open_step : 0;
  try { mine = await myEvents(me, cur.id) || []; } catch (e) { errs.push("내 제출 기록을 불러오지 못했어요."); }
  const has = (k) => mine.some((e) => e.kind === k);
  const curIdx = UNITS.findIndex((u) => u.id === cur.id);
  const code = cur.ch ? `netsec check ch${String(cur.ch).padStart(2, "0")}` : "netsec check";
  const labLine = cur.id === "c10" ? "수업 웹 프로그램 03~06 수업에서" : `${cur.lab.title.split(",")[0]} · 수업 단계`;

  const hero = el("section", { class: "card hero" },
    el("div", { class: "route mono" }, el("span", { class: "r-ext" }, "203.0.113.10"), "→", el("span", { class: "r-dmz" }, "198.51.100.10"), "→", el("span", { class: "r-int" }, "10.20.30.10"), el("span", {}, "이번 주 경로")),
    el("h1", {}, `${unitLabel(cur)} · ${cur.title}`),
    el("p", { style: "margin:0;font-size:16px;color:var(--mut2)" }, `${cur.lesson}. 도입 사례: ${cur.hook}.`),
    el("ol", { class: "prog", "aria-label": "수업 5단계" }, STEPS.map(([n, m], i) => el("li", { class: !state ? "" : i + 1 < open ? "done" : i + 1 === open ? "now" : "" }, el("span", { class: "b" }), `0${i + 1} ${n}`, el("small", {}, `${m}분${state && i + 1 === open ? " · 진행 중" : ""}`)))),
    el("div", { style: "display:flex;flex-wrap:wrap;gap:10px" },
      el("a", { class: "btn", href: `week.html?u=${cur.id}&p=class` }, "수업 화면 열기"),
      el("a", { class: "btn ghost", href: `week.html?u=${cur.id}&p=before` }, "사전 질문 3개 답하기")));
  const item = (ok, text) => el("li", {}, el("span", { class: "box" + (ok ? " ok" : ""), "aria-hidden": "true" }), el("span", {}, (ok ? "마침 · " : "") + text));
  const todo = el("aside", { class: "card dark", style: "flex:1 1 300px;min-width:0", "aria-label": "이번 주 할 일" },
    el("h2", { style: "font-size:17px" }, "이번 주 할 일"),
    el("ul", { class: "todo" }, item(has("pre"), "사전 질문 3개 · 수업 전"), item(has("lab"), labLine), item(has("hw"), "수업 후 과제 · 개인 노트북"), item(has("check"), `${code} 결과 제출`)));

  const card = (u) => {
    const i = UNITS.findIndex((x) => x.id === u.id), now = u.id === cur.id, past = i < curIdx && u.week && cur.week && u.week < cur.week;
    const meta = `${u.ch ? (u.week ? `${u.week}주 · ${u.ch}장` : `${u.ch}장 · 택 2`) : "1주"}${now ? " · 이번 주" : past ? " · 지남" : ""}`;
    return el("a", { class: "wk" + (now ? " now" : ""), href: `week.html?u=${u.id}` }, el("span", { class: "m mono" }, meta), el("b", {}, u.title), el("small", {}, u.id === "c10" ? "수업 웹 프로그램 · 실습 10 과제" : u.ch ? `실습 ${u.ch}${u.ch >= 11 && u.ch <= 14 ? " 1부" : ""}` : "실습실 점검·첫 패킷"));
  };
  const zone = (key, ids, extra) => el("div", { class: "zone " + ZONES[key].cls }, el("h3", {}, ZONES[key].name), el("div", { class: "zgrid" }, ids.map((id) => card(unitById(id))), extra || []));
  const finalCard = el("div", { class: "wk", style: "cursor:default" }, el("span", { class: "m mono" }, "15주"), el("b", {}, "기말 평가"), el("small", {}, "실습편 부록 B 종합 프로젝트"));
  const map = el("section", { "aria-labelledby": "map", style: "display:flex;flex-direction:column;gap:14px" },
    el("h2", { id: "map", style: "font-size:24px" }, "15주 학습 지도"),
    el("div", { class: "zones" },
      el("div", { class: "zrow" }, zone("base", ["w1"]), zone("ext", ["c1", "c2", "c3", "c4", "c5"])),
      el("div", { class: "zrow" }, zone("dmz", ["c6", "c7", "c8", "c9"]), zone("ai", ["c10"])),
      el("div", { class: "zrow" }, zone("field", ["c11", "c12", "c13", "c14"]), zone("soc", ["c15"], [finalCard]))));
  const frame = el("section", { class: "card", style: "flex-direction:row;flex-wrap:wrap;align-items:center;gap:16px 32px" },
    el("div", { style: "flex:1 1 240px" }, el("h2", {}, "15주 내내 쓰는 틀"), el("p", { class: "muted" }, "매주 도입 사고를 이 세 칸으로 다시 씁니다.")),
    el("div", { class: "frame", style: "flex:3 1 520px" }, el("div", { class: "f d" }, el("b", {}, "탐지"), "___를 보면 알 수 있다"), el("div", { class: "f k" }, el("b", {}, "차단"), "___를 막는다"), el("div", { class: "f r" }, el("b", {}, "복구"), "___를 바꾼다")));
  root.replaceChildren(
    ...(errs.length ? [banner("err", errs.join(" ") + " 표시가 실제와 다를 수 있어요.", "다시 시도", () => location.reload())] : []),
    el("div", { class: "row", style: "gap:20px" }, hero, todo), map, frame,
    el("p", { class: "muted", style: "font-size:13px" }, "모든 실습은 PC 안의 NetSec Lab 실습실에서만 합니다. 실명·학번은 입력하지 마세요. 실습실 공용 PC에서는 수업이 끝날 때 위쪽 '나가기'를 눌러 주세요."));
}
start();
