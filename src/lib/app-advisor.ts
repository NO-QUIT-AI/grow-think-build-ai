/**
 * App Advisor — owner-only improvement advisor (pure, deterministic, $0).
 *
 * NO QUIT AI looks at its own health reports + tool list and SUGGESTS what
 * to add/fix next, in chat-like Q&A. It NEVER modifies code, publishes,
 * spends, or messages anyone: every suggestion is for Imran + Muse to
 * approve and build together (agreed 2026-12-18: app reports, Muse fixes,
 * Imran approves publish). No AI call is made here, so it costs nothing
 * and cannot leak data; health messages arrive already sanitized.
 */
export const ADVISOR_RULE =
  "Main sirf suggestion deti hun — code khud nahi badalti, publish nahi karti, paisa nahi lagati. Har kaam Imran Bhai ki haan se Muse karega.";

export interface AdvisorHealth {
  tool: string;
  message: string;
  status: string;
  report_count: number;
  route?: string;
  last_seen_at?: string;
}

export interface AdvisorSuggestion {
  id: string;
  title: string;
  why: string; // user benefit, plain words
  priority: "high" | "medium" | "low";
  score: number;
  cost: string;
  effort: string;
  source: "health" | "roadmap" | "retention";
  approval: string;
}

/** Tools already in the app — advisor must not suggest building these again. */
export const ADVISOR_TOOLS = [
  "App/Website Maker", "Image-to-App", "Purani Version Wapas Lao", "Logo Maker",
  "CV Maker", "Invoice Maker", "QR Shop", "WhatsApp Order Link", "Business Card",
  "Background Remover", "Passport Photo", "Bol Kar Kaam Karo (Urdu voice)",
  "Video Voice Cleaner + Captions", "Video Background Changer", "Community Chat",
  "Free Call + Group Call", "Jalsa nearby chat", "Help Assistant", "Ludo Dost",
  "Order Inbox + Analytics", "Studio Edit Code", "Guest tools", "Block/Report",
  "Data Table + Excel/CSV", "Boss ko Message Likho", "How to Learn from AI",
  "Play Store AAB Maker", "Urdu Sunao (text-to-voice)",
] as const;

/** Known next steps (free-first). Advisor ranks these; it does not start them. */
const ROADMAP: Omit<AdvisorSuggestion, "score">[] = [
  { id: "call-turn-test", title: "Call ka asal 2/3-phone test + TURN", why: "Community/call hi app ki pehchan hai; mobile-to-mobile call har network par chale to user app rakhega.", priority: "high", cost: "Free tier pehle", effort: "Test + chhota setup", source: "retention", approval: "Secret sirf secure tareeqe se, Imran ki haan se" },
  { id: "template-gallery", title: "Template Gallery (tayyar design chunno)", why: "Naya user khaali screen se ghabrata hai; tayyar dukaan/salon design chun kar foran shuru karega.", priority: "medium", cost: "Free", effort: "Darmiyana", source: "roadmap", approval: "Imran ki haan, phir Muse banaye + publish approval alag" },
  { id: "project-health-autofix", title: "Har project ki health + Auto-Fix button", why: "User ki website toote to app khud bataaye aur ek tap par Muse ke liye fix tayyar ho — bharosa barhega.", priority: "medium", cost: "Free", effort: "Darmiyana", source: "roadmap", approval: "Imran ki haan, phir Muse banaye + publish approval alag" },
  { id: "custom-domain-on", title: "User ka apna domain ON karo", why: "Dukaan apne naam ke domain par chale to professional lagegi; pehle 100 free hain.", priority: "medium", cost: "Pehle 100 free, card step hai", effort: "Setup + test", source: "roadmap", approval: "Earning ke baad, Imran ki alag haan (card/DNS)" },
  { id: "invite-funnel", title: "Share/invite se download naapo", why: "Pata chale kaun sa video/dost download la raha hai — mehnat sahi jagah lagegi, 1,000 downloads ka rasta saaf hoga.", priority: "medium", cost: "Free", effort: "Chhota", source: "retention", approval: "Imran ki haan, phir Muse banaye + publish approval alag" },
];

const PRIORITY_SCORE = { high: 70, medium: 45, low: 20 } as const;

// 12 ghantay se dobara na aane wali ghalti top par nahi rakho: fix publish
// ho chuka ho to report open rehti hai aur Advisor wahi purani ghalti roz
// ginata rehta tha (Imran, 2026-12-30: "already theek kar di hain, next
// batao"). Aisi report "purani — shayad theek ho gayi, verify karke band
// karo" group mein jaati hai; dobara aaye to khud wapas top par aa jayegi.
const STALE_AFTER_MS = 12 * 60 * 60 * 1000;

/**
 * Purani report: benign noise jo fix/filter ho chuki (ResizeObserver),
 * purane preview ki ghalti, ya 12 ghantay se dobara na aane wali report.
 * Ye asal nayi ghaltiyon ke saath gin kar mashwara ghalat nahi karti —
 * alag "purana" suggestion mein dikhti hai.
 */
export function isStaleHealth(r: AdvisorHealth, now = Date.now()): boolean {
  if (/ResizeObserver loop/i.test(r.message)) return true;
  if (/lovable.*preview|preview.*(chunk|module)/i.test(r.message)) return true;
  const seen = r.last_seen_at ? Date.parse(r.last_seen_at) : Number.NaN;
  return Number.isFinite(seen) && now - seen > STALE_AFTER_MS;
}

export function buildSuggestions(health: AdvisorHealth[] = [], now = Date.now()): AdvisorSuggestion[] {
  const out: AdvisorSuggestion[] = [];
  // 1) Open health problems first — har ghalti (route + message) ki APNI
  //    ginti. Pehle tool par group karke saari ginti pehli ghalti par
  //    chipak jaati thi (×27 wala bug, 2026-12-30).
  type Group = { tool: string; route: string; message: string; count: number; lastSeen: number };
  const groups = new Map<string, Group>();
  const stale: AdvisorHealth[] = [];
  for (const r of health) {
    if (r.status !== "open") continue;
    if (isStaleHealth(r, now)) { stale.push(r); continue; }
    const route = r.route?.trim() || "";
    const key = `${route}|${r.message.replace(/\d+/g, "#")}`;
    const seen = r.last_seen_at ? Date.parse(r.last_seen_at) : Number.NaN;
    const cur = groups.get(key) ?? { tool: r.tool, route, message: r.message, count: 0, lastSeen: 0 };
    cur.count += Math.max(1, r.report_count || 1);
    if (Number.isFinite(seen)) cur.lastSeen = Math.max(cur.lastSeen, seen);
    groups.set(key, cur);
  }
  for (const v of groups.values()) {
    const ageHours = v.lastSeen ? Math.max(0, (now - v.lastSeen) / 3_600_000) : 999;
    out.push({
      id: `health-${(v.route || v.tool).toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${v.message.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40)}`,
      title: v.route
        ? `${v.route} par ghalti theek karo (×${v.count})`
        : `${v.tool} ki ghalti theek karo (×${v.count})`,
      why: `App khud report kar rahi hai: “${v.message.slice(0, 120)}”${v.lastSeen ? ` — aakhri dafa ${new Date(v.lastSeen).toISOString().slice(0, 16).replace("T", " ")} UTC` : ""}. User ko ye tootna nazar aata hoga, pehle ye theek ho.`,
      priority: v.count >= 5 ? "high" : "medium",
      // Zyada dohraayi + nayi ghalti pehle; roadmap (max 70) se hamesha upar.
      score: 80 + Math.min(20, v.count) + Math.max(0, 0.9 - ageHours / 1000),
      cost: "Free", effort: "Pehle Muse test karke wajah dhoonde",
      source: "health",
      approval: "Imran ki haan, Muse fix + khud test, publish approval alag",
    });
  }
  if (stale.length) {
    const total = stale.reduce((n, r) => n + Math.max(1, r.report_count || 1), 0);
    out.push({
      id: "health-stale-reports",
      title: `Purani reports verify karke band karo (×${total}, ${stale.length} report)`,
      why: `Ye reports fix/filter ho chuki hain ya 12 ghantay se dobara nahi aayen — shayad theek ho gayi hain (${stale.slice(0, 3).map((r) => `“${r.message.slice(0, 60)}”`).join(", ")}). Inhein band karne se asal nayi ghalti saaf nazar aayegi.`,
      priority: "low", score: 10,
      cost: "Free", effort: "Chhota",
      source: "health",
      approval: "Imran ki haan, phir Muse health page par band kare",
    });
  }
  // 2) Roadmap gaps, ranked.
  for (const r of ROADMAP) out.push({ ...r, score: PRIORITY_SCORE[r.priority] });
  return out.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title));
}

export interface AdvisorAnswer { text: string; suggestions: AdvisorSuggestion[] }

const has = (q: string, words: string[]) => words.some((w) => q.includes(w));

/** Chat-like Q&A over health + roadmap. Deterministic, no AI call, no action. */
export function answerAdvisor(question: string, health: AdvisorHealth[] = []): AdvisorAnswer {
  const q = ` ${question.toLowerCase()} `;
  const all = buildSuggestions(health);
  const open = health.filter((r) => r.status === "open" && !isStaleHealth(r));
  const staleCount = health.filter((r) => r.status === "open" && isStaleHealth(r)).length;
  const pick = (ids: string[]) => all.filter((s) => ids.includes(s.id));
  let text: string;
  let suggestions: AdvisorSuggestion[];

  if (has(q, ["bug", "ghalti", "error", "toot", "health", "problem", "masla", "خرابی", "غلطی"])) {
    suggestions = all.filter((s) => s.source === "health");
    text = open.length
      ? `Bhai, abhi ${open.length} open problem report hain${staleCount ? `, ${staleCount} purani report alag rakhi hain` : ""}. Sab se zyada dohraayi jaane wali pehle theek karni chahiye — neeche list hai. ${ADVISOR_RULE}`
      : `Bhai, abhi koi open problem report nahi — app theek chal rahi hai. ✅ Phir agla qadam roadmap se lete hain. ${ADVISOR_RULE}`;
    if (!suggestions.length) suggestions = all.slice(0, 3);
  } else if (has(q, ["paisa", "earning", "kamai", "ads", "admob", "adsense", "پیسہ", "کمائی"])) {
    suggestions = pick(["custom-domain-on", "invite-funnel", "template-gallery"]);
    text = `Bhai, earning-first rule yaad hai: pehle free cheezen jo user laayen aur roken, paisa baad mein. AdMob/AdSense review ka result aane tak kharcha zero rakho. ${ADVISOR_RULE}`;
  } else if (has(q, ["download", "user", "retention", "delete", "wapas", "ڈاؤن لوڈ"])) {
    suggestions = pick(["call-turn-test", "invite-funnel", "template-gallery"]);
    text = `Bhai, log poochte hain “mujhe kya faida?” — jawab roz ka kaam aur doston se call/chat hai. Jo cheez user ko kal wapas laaye, wahi pehle. ${ADVISOR_RULE}`;
  } else if (has(q, ["call", "chat", "community", "dost", "کال"])) {
    suggestions = pick(["call-turn-test"]);
    text = `Bhai, call/chat hamari pehchan hai. Asal 2/3-phone test pass ho jaye to is ka video bhi sachai se ban sakega. ${ADVISOR_RULE}`;
  } else if (has(q, ["fazool", "fazol", "extra", "duplicate", "hide", "hatao", "nahi hone", "نہیں ہونے", "فضول"])) {
    suggestions = [];
    text = `Bhai, sach ye hai: core tools rakho — App Maker, Community/Call, Bol Kar Kaam Karo, Order Inbox. Duplicate/overlap wale chhupao, delete nahi: QR Shop + WhatsApp Order ek jagah, Business Card + CV ek jagah, Video tools ek group mein. Ludo sirf Friends mein rakho, home par nahi. Passport tab dikhao jab real-photo test pass ho. Is se app saaf lagegi, user confuse nahi hoga. ${ADVISOR_RULE}`;
  } else if (has(q, ["chahiye", "needed", "missing", "kami hai tool", "چاہیے"])) {
    suggestions = pick(["template-gallery", "project-health-autofix", "invite-funnel"]);
    text = `Bhai, mujhe ye tools chahiye jo abhi nahi hain: Template Gallery, project health+Auto-Fix, share/invite naapna. Data Table, Boss Message, Learn from AI aur AAB Maker ban chuke hain. Ye roz ke kaam aur customer laane ke liye hain. ${ADVISOR_RULE}`;
  } else if (has(q, ["tool", "feature", "naya", "add", "daalo", "dalo", "ٹیول", "نیا"])) {
    suggestions = all.filter((s) => s.source !== "health").slice(0, 4);
    text = `Bhai, app mein pehle se ${ADVISOR_TOOLS.length} tools hain (${ADVISOR_TOOLS.slice(0, 5).join(", ")} waghera). Naya tool wahi jo roz kaam aaye — neeche sab se faida-mand hain. ${ADVISOR_RULE}`;
  } else {
    // Default: "next kya karen / kami kya hai"
    suggestions = all.slice(0, 3);
    text = open.length
      ? `Bhai, meri kami pehle woh hai jo main khud report kar rahi hun (${open.length} open problem), phir user ko rokne wali cheezen. Mera suggestion neeche hai, number 1 sab se pehle. ${ADVISOR_RULE}`
      : `Bhai, sehat theek hai, koi taaza open problem nahi${staleCount ? ` — ${staleCount} purani report ab bhi open likhi hain, woh neeche alag suggestion mein hain` : ""}. Ab kami user ko rokne aur dukaan ko customer dilane mein hai — mera suggestion neeche hai, number 1 sab se pehle. ${ADVISOR_RULE}`;
  }
  return { text, suggestions };
}

/** Copy-ready brief for Muse/Imran — suggestion only, approval explicit. */
export function suggestionBrief(s: AdvisorSuggestion): string {
  return `App Advisor suggestion: ${s.title}\nFaida: ${s.why}\nPriority: ${s.priority} · Cost: ${s.cost} · Kaam: ${s.effort}\nApproval: ${s.approval}\nNote: ${ADVISOR_RULE}`;
}
