// 교수자 현황판 (읽기 전용)
const STAGE_NAMES = ["01 도입", "02 공격 구조", "03 탐지", "04 방어 설계", "05 모의 대응", "06 정리"];
const ROLE_NAMES = ["ID·권한", "네트워크", "탐지", "대응"];
const codeIn = document.getElementById("code"), board = document.getElementById("board"), st = document.getElementById("st");
let timer = null;

function kwCounts(rows) {
  const counts = {};
  for (const r of rows) for (const d of r.payload?.diffs || []) for (const w of String(d).split(/[\s,.·/()"'!?~\-]+/)) {
    const k = w.replace(/(은|는|이|가|을|를|에|의|로|으로|와|과|도|만|에서)$/, "").trim();
    if (k.length >= 2) counts[k] = (counts[k] || 0) + 1;
  }
  return Object.entries(counts).sort((a, b) => b[1] - a[1]);
}

function latestPer(rows, keyFn) { const m = {}; for (const r of rows) { const k = keyFn(r); if (!m[k]) m[k] = r; } return Object.values(m); }

async function load() {
  const code = codeIn.value.trim().toUpperCase();
  if (!code) return setStatus(st, "수업 코드를 입력해 주세요.", "err");
  localStorage.setItem("ns-teacher-code", code);
  let rows;
  try { rows = await sbSelect({ class_code: code }, "created_at.desc", 2000); } catch (e) { return setStatus(st, e.message, "err"); }
  setStatus(st, `${new Date().toLocaleTimeString("ko-KR")} 갱신 · 제출 ${rows.length}건`, "ok");
  const teams = [...new Set(rows.map((r) => r.team))].sort();
  const people = (team, stage) => new Set(rows.filter((r) => r.team === team && r.stage === stage).map((r) => r.nickname)).size;
  const members = (team) => new Set(rows.filter((r) => r.team === team).map((r) => r.nickname)).size;

  const progress = el("div", { class: "card" }, el("h3", {}, "팀별 진행 현황 (제출한 인원 / 팀 인원)"),
    teams.length ? el("div", { class: "scroll" }, el("table", { class: "t" },
      el("thead", {}, el("tr", {}, el("th", {}, "팀"), STAGE_NAMES.map((s) => el("th", {}, s)))),
      el("tbody", {}, teams.map((t) => el("tr", {}, el("td", {}, t), [1, 2, 3, 4, 5, 6].map((s) => el("td", {}, `${people(t, s)} / ${members(t)}`)))))))
      : el("p", { class: "sub" }, "아직 제출이 없어요."));

  const kw = kwCounts(latestPer(rows.filter((r) => r.stage === 1), (r) => r.team + "|" + r.nickname)).slice(0, 30);
  const kwCard = el("div", { class: "card" }, el("h3", {}, "01 차이점 키워드"), el("div", { class: "kw" }, kw.length ? kw.map(([k, n]) => el("span", {}, k, el("i", {}, n))) : el("span", {}, "아직 없음")));

  const det = latestPer(rows.filter((r) => r.stage === 3).sort((a, b) => Number(b.score) - Number(a.score)), (r) => r.team + "|" + r.nickname);
  const detCard = el("div", { class: "card" }, el("h3", {}, "03 탐지 규칙 순위 (개인 최고 F1)"),
    el("div", { class: "scroll" }, el("table", { class: "t" },
      el("thead", {}, el("tr", {}, ["순위", "팀", "닉네임", "F1", "TP/FP/FN", "규칙"].map((h) => el("th", {}, h)))),
      el("tbody", {}, det.map((r, i) => { const c = r.payload.rule;
        const txt = `${c.c1.field} ${c.c1.op} ${c.c1.value}` + (c.useC2 && c.c2.value !== "" ? ` ${c.join} ${c.c2.field} ${c.c2.op} ${c.c2.value}` : "");
        return el("tr", {}, el("td", {}, i + 1), el("td", {}, r.team), el("td", {}, r.nickname), el("td", {}, Number(r.score).toFixed(2)), el("td", {}, `${r.payload.tp}/${r.payload.fp}/${r.payload.fn}`), el("td", {}, txt)); })))));

  const def = rows.filter((r) => r.stage === 4);
  const defCard = el("div", { class: "card" }, el("h3", {}, "04 팀 방어 설계 역할 채움"),
    el("div", { class: "scroll" }, el("table", { class: "t" },
      el("thead", {}, el("tr", {}, el("th", {}, "팀"), ROLE_NAMES.map((r) => el("th", {}, r)))),
      el("tbody", {}, teams.map((t) => el("tr", {}, el("td", {}, t), ROLE_NAMES.map((role) => {
        const r = def.find((x) => x.team === t && x.payload.role === role);
        return el("td", {}, r ? `${r.nickname} (${r.payload.checked.length}/4)` : "—");
      })))))));

  const drill = latestPer(rows.filter((r) => r.stage === 5), (r) => r.team + "|" + r.nickname);
  const byTeam = teams.map((t) => { const rs = drill.filter((r) => r.team === t); return { t, n: rs.length,
    b: rs.length ? rs.reduce((a, r) => a + Number(r.score), 0) / rs.length : 0,
    s: rs.length ? rs.reduce((a, r) => a + Number(r.payload.avg_seconds), 0) / rs.length : 0 }; }).filter((x) => x.n);
  const drillCard = el("div", { class: "card" }, el("h3", {}, "05 모의 대응 결과"),
    el("table", { class: "t" }, el("thead", {}, el("tr", {}, ["팀", "제출 인원", "평균 차단 수", "평균 대응 시간"].map((h) => el("th", {}, h)))),
      el("tbody", {}, byTeam.map((x) => el("tr", {}, el("td", {}, x.t), el("td", {}, x.n), el("td", {}, x.b.toFixed(1) + " / 4"), el("td", {}, x.s.toFixed(1) + "초"))))));

  const acts = latestPer(rows.filter((r) => r.stage === 6), (r) => r.team + "|" + r.nickname);
  const actCard = el("div", { class: "card" }, el("h3", {}, "06 내일 적용할 한 가지"),
    el("div", { class: "list" }, acts.length ? acts.map((r) => el("div", { class: "item" }, el("b", {}, `${r.team} · ${r.nickname}`), " — ", r.payload.action)) : el("div", { class: "item" }, "아직 없음")));

  board.replaceChildren(progress, el("div", { class: "grid2" }, kwCard, drillCard), detCard, defCard, actCard);
}

document.getElementById("load").addEventListener("click", () => { load(); clearInterval(timer); timer = setInterval(load, 10000); });
codeIn.value = localStorage.getItem("ns-teacher-code") || "";
if (codeIn.value) { load(); timer = setInterval(load, 10000); }
