// CISA KEV(실제로 악용 중인 취약점) → 장 주제에 맞는 3건. 하루에 한 번만 CISA에서 받아 DB에 캐시(학생 수와 무관하게 하루 1회).
// GET ?unit=c2  →  { catalog, day, unit, matched, items:[...] }
import { CORS, db, json } from "./common.ts";

const FEEDS = [
  "https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json",
  "https://raw.githubusercontent.com/cisagov/kev-data/main/known_exploited_vulnerabilities.json",
];
// 장 주제 → 공급사·제품·이름·설명에서 찾을 말(대소문자 무시, 단어 경계)
const TOPICS: Record<string, string[]> = {
  w1: ["router", "browser", "DNS", "Chrome", "Wi-Fi"],
  c1: ["VPN", "Ivanti", "Connect Secure", "FortiOS", "GlobalProtect", "NetScaler", "Citrix", "SSL VPN"],
  c2: ["BGP", "DNS", "router", "routing", "IOS XE", "Junos", "ARP", "DHCP"],
  c3: ["certificate", "OpenSSL", "signature", "cryptographic", "PKI", "SAML"],
  c4: ["TLS", "SSL", "SSH", "OpenSSH", "IPsec", "VPN"],
  c5: ["firewall", "IPS", "IDS", "PAN-OS", "FortiGate", "FortiOS", "SonicOS", "Sophos", "Check Point"],
  c6: ["Wi-Fi", "wireless", "Android", "iOS", "baseband", "Qualcomm", "Samsung"],
  c7: ["SSL-VPN", "VPN", "authentication bypass", "SSO", "Okta", "Active Directory", "Ivanti", "SonicWall"],
  c8: ["Kubernetes", "Docker", "container", "cloud", "Jenkins", "Redis", "Confluence", "GitLab", "Azure", "AWS"],
  c9: ["Cisco", "Juniper", "router", "edge", "Fortinet", "Ivanti", "Citrix", "SonicWall", "Zyxel", "D-Link", "Palo Alto"],
  c10: ["Langflow", "Ollama", "LLM", "AI", "machine learning", "MCP", "Model Context Protocol", "AI agent"],
  c11: ["SCADA", "PLC", "ICS", "Siemens", "Schneider", "Rockwell", "industrial", "HMI", "Mitsubishi"],
  c12: ["medical", "hospital", "building", "Siemens", "Schneider", "DICOM", "PACS", "power grid", "UPS", "BACnet"],
  c13: ["aviation", "drone", "GPS", "GNSS", "satellite", "airport"],
  c14: ["vehicle", "automotive", "Tesla", "Kia", "railway", "maritime", "telematics"],
  c15: ["SIEM", "Splunk", "log", "endpoint", "EDR", "Exchange", "Windows", "SharePoint"],
};
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const RX = Object.fromEntries(Object.entries(TOPICS).map(([k, ws]) => [k, new RegExp(`\\b(${ws.map(esc).join("|")})\\b`, "i")]));

type Kev = { cveID: string; vendorProject: string; product: string; vulnerabilityName: string; dateAdded: string; shortDescription: string; requiredAction: string; dueDate: string; knownRansomwareCampaignUse: string };

async function fetchFeed() {
  for (const u of FEEDS) {
    try { const r = await fetch(u, { headers: { "User-Agent": "netsec-class (education)" } }); if (r.ok) return await r.json(); } catch { /* 다음 주소 */ }
  }
  throw new Error("KEV 목록을 받지 못했어요.");
}

const slim = (v: Kev) => ({
  cve: v.cveID, vendor: v.vendorProject, product: v.product, name: v.vulnerabilityName, added: v.dateAdded,
  desc: (v.shortDescription || "").slice(0, 400), action: (v.requiredAction || "").slice(0, 200), due: v.dueDate,
  ransomware: v.knownRansomwareCampaignUse === "Known",
});

async function build() {
  const feed = await fetchFeed();
  const all: Kev[] = (feed.vulnerabilities || []).slice().sort((a: Kev, b: Kev) => (b.dateAdded || "").localeCompare(a.dateAdded || ""));
  const latest = all.slice(0, 3).map(slim);
  const units: Record<string, { matched: boolean; items: any[] }> = {};
  for (const [k, rx] of Object.entries(RX)) {
    const hit = all.filter((v) => rx.test(`${v.vendorProject} ${v.product} ${v.vulnerabilityName} ${v.shortDescription}`)).slice(0, 3).map(slim);
    units[k] = hit.length ? { matched: true, items: hit } : { matched: false, items: latest };
  }
  return { catalog: { version: feed.catalogVersion, released: feed.dateReleased, count: feed.count }, units };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const unit = new URL(req.url).searchParams.get("unit") || "w1";
  if (!TOPICS[unit]) return json({ error: "알 수 없는 단원이에요." }, 400);
  const day = new Date().toISOString().slice(0, 10);
  const out = (d: any, dayOf: string) => json({ day: dayOf, unit, catalog: d.catalog, ...d.units[unit] }, 200, { "Cache-Control": "public, max-age=900" });
  try {
    const cur = await db(`ns_kev_cache?day=eq.${day}&select=day,data,created_at`);
    const row = cur.ok && cur.body?.[0];
    if (row?.data) return out(row.data, day);
    // 오늘 것을 아무도 만들지 않았으면 자리를 잡고 만든다(동시에 몰려도 1번만)
    const stale = row && Date.now() - new Date(row.created_at).getTime() > 3 * 60 * 1000;
    let mine = false;
    if (!row) {
      const ins = await db("ns_kev_cache", { method: "POST", headers: { Prefer: "resolution=ignore-duplicates,return=representation" }, body: JSON.stringify({ day, data: null }) });
      mine = ins.ok && Array.isArray(ins.body) && ins.body.length > 0;
    } else if (stale) {
      const upd = await db(`ns_kev_cache?day=eq.${day}&created_at=eq.${encodeURIComponent(row.created_at)}`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ created_at: new Date().toISOString() }) });
      mine = upd.ok && Array.isArray(upd.body) && upd.body.length > 0;
    }
    if (!mine) {
      // 누군가 만드는 중: 가장 최근 캐시를 보여 준다
      const prev = await db("ns_kev_cache?data=not.is.null&order=day.desc&limit=1&select=day,data");
      if (prev.ok && prev.body?.[0]) return out(prev.body[0].data, prev.body[0].day);
    }
    const data = await build();
    if (mine) await db(`ns_kev_cache?day=eq.${day}`, { method: "PATCH", body: JSON.stringify({ data }) });
    await db(`ns_kev_cache?day=lt.${new Date(Date.now() - 14 * 864e5).toISOString().slice(0, 10)}`, { method: "DELETE" });
    return out(data, day);
  } catch (e) {
    return json({ error: (e as Error).message || "KEV 목록을 불러오지 못했어요." }, 502);
  }
});
