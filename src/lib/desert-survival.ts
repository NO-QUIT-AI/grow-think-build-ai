// Desert Survival Adventure: one 2.5D world — explore the desert, climb a
// tree and a mountain, collect wood, build a raft and a shelter, cross the
// sea, rescue people and reach the camp. Pure logic (no DOM), unit-testable;
// isometric rendering + input live in DesertSurvival.tsx.
// English is the base text; other app languages override it.
import type { Lang } from "@/i18n/translations";

export type Cell = { x: number; y: number };
export type PickupKind = "water" | "food" | "wood";
export type Pickup = Cell & { id: number; kind: PickupKind; taken: boolean };
export type Person = Cell & { id: number; rescued: boolean };
export type TileKind = "sand" | "grass" | "sea" | "mountain" | "peak" | "tree" | "shore" | "island";

export type DesertState = {
  level: number;
  width: number;
  height: number;
  seaStart: number;
  seaWidth: number;
  player: Cell;
  tree: Cell;
  peak: Cell;
  mountains: Cell[];
  raftSite: Cell; // shore: build raft here with 3 wood
  shelterSite: Cell; // build shelter here with 2 wood
  camp: Cell; // final goal on the island
  pickups: Pickup[];
  people: Person[];
  hazards: Cell[];
  health: number;
  wood: number;
  steps: number;
  climbedTree: boolean;
  climbedMountain: boolean;
  raftBuilt: boolean;
  shelterBuilt: boolean;
  crossedSea: boolean;
  status: "playing" | "won" | "lost";
  lastEvent: string; // event key for the HUD hint, "" = none
};

export const DESERT_MAX_LEVEL = 5;
export const RAFT_WOOD = 3;
export const SHELTER_WOOD = 2;

export function desertLevelConfig(level: number) {
  const l = Math.max(1, Math.min(DESERT_MAX_LEVEL, Math.floor(level) || 1));
  return {
    level: l,
    width: 15 + l, // 16..20
    height: 10 + l, // 11..15
    seaWidth: 3,
    people: 1 + l, // 2..6 to rescue
    hazards: 3 + l * 2, // 5..13 scorpions
    stepCost: 1, // health per step; hazards and distance are the danger
    woodPiles: 7 + l, // enough for raft (3) + shelter (2) + spare
  };
}

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
const key = (c: Cell) => `${c.x},${c.y}`;

export function createDesertLevel(level: number, seed = level * 104729): DesertState {
  const cfg = desertLevelConfig(level);
  const rand = rng(seed);
  const seaStart = cfg.width - cfg.seaWidth - 4; // island is 4 columns wide
  const used = new Set<string>();
  const reserve = (c: Cell) => { used.add(key(c)); return c; };

  const player = reserve({ x: 0, y: cfg.height - 2 });
  const tree = reserve({ x: 3, y: 2 });
  const peak = reserve({ x: 2, y: 0 });
  const mountains: Cell[] = [];
  for (const c of [{x:1,y:0},{x:3,y:0},{x:1,y:1},{x:2,y:1},{x:3,y:1},{x:0,y:1},{x:4,y:0}])
    if (!used.has(key(c))) mountains.push(reserve(c));
  const raftSite = reserve({ x: seaStart - 1, y: Math.floor(cfg.height / 2) });
  const shelterSite = reserve({ x: 5, y: cfg.height - 2 });
  const camp = reserve({ x: cfg.width - 1, y: 1 });

  const place = (zone: "land" | "island" | "any"): Cell => {
    for (let tries = 0; tries < 600; tries++) {
      const x = Math.floor(rand() * cfg.width), y = Math.floor(rand() * cfg.height);
      if (zone === "land" && x >= seaStart) continue;
      if (zone === "island" && x < seaStart + cfg.seaWidth) continue;
      if (zone === "any" && x >= seaStart && x < seaStart + cfg.seaWidth) continue;
      const c = { x, y };
      if (used.has(key(c))) continue;
      return reserve(c);
    }
    for (let y = 0; y < cfg.height; y++) for (let x = 0; x < cfg.width; x++)
      if (!used.has(`${x},${y}`) && !(x >= seaStart && x < seaStart + cfg.seaWidth))
        return reserve({ x, y });
    return { x: 0, y: 0 };
  };

  const pickups: Pickup[] = [];
  let id = 0;
  const add = (kind: PickupKind, zone: "land" | "island") =>
    pickups.push({ ...place(zone), id: id++, kind, taken: false });
  add("water", "land"); add("water", "island"); if (cfg.level >= 3) add("water", "land");
  add("food", "land"); add("food", "island"); if (cfg.level >= 4) add("food", "land");
  for (let i = 0; i < cfg.woodPiles; i++) add("wood", "land");

  const people: Person[] = [];
  for (let i = 0; i < cfg.people; i++)
    people.push({ ...place(i === 0 ? "island" : "any"), id: i, rescued: false });
  const hazards: Cell[] = [];
  for (let i = 0; i < cfg.hazards; i++) hazards.push(place("any"));

  return {
    level: cfg.level, width: cfg.width, height: cfg.height,
    seaStart, seaWidth: cfg.seaWidth, player, tree, peak, mountains,
    raftSite, shelterSite, camp, pickups, people, hazards,
    health: 100, wood: 0, steps: 0,
    climbedTree: false, climbedMountain: false,
    raftBuilt: false, shelterBuilt: false, crossedSea: false,
    status: "playing", lastEvent: "",
  };
}

export function tileAt(s: DesertState, x: number, y: number): TileKind {
  if (x === s.peak.x && y === s.peak.y) return "peak";
  if (s.mountains.some((m) => m.x === x && m.y === y)) return "mountain";
  if (x === s.tree.x && y === s.tree.y) return "tree";
  if (x >= s.seaStart && x < s.seaStart + s.seaWidth) return "sea";
  if (x === s.seaStart - 1 || x === s.seaStart + s.seaWidth) return "shore";
  if (x > s.seaStart + s.seaWidth) return "island";
  if (Math.abs(x - s.tree.x) + Math.abs(y - s.tree.y) <= 2) return "grass";
  return "sand";
}

export type DesertGoals = {
  water: boolean; food: boolean; tree: boolean; mountain: boolean;
  raft: boolean; sea: boolean; shelter: boolean; rescue: boolean; camp: boolean;
};
export const desertGoals = (s: DesertState): DesertGoals => ({
  water: s.pickups.some((p) => p.kind === "water" && p.taken),
  food: s.pickups.some((p) => p.kind === "food" && p.taken),
  tree: s.climbedTree,
  mountain: s.climbedMountain,
  raft: s.raftBuilt,
  sea: s.crossedSea,
  shelter: s.shelterBuilt,
  rescue: s.people.every((p) => p.rescued),
  camp: s.status === "won",
});
export const allGoalsDone = (s: DesertState) =>
  Object.entries(desertGoals(s)).every(([k, v]) => k === "camp" || v);

export function moveDesert(s: DesertState, dx: number, dy: number): DesertState {
  if (s.status !== "playing") return s;
  const player = {
    x: Math.max(0, Math.min(s.width - 1, s.player.x + Math.sign(dx))),
    y: Math.max(0, Math.min(s.height - 1, s.player.y + Math.sign(dy))),
  };
  if (player.x === s.player.x && player.y === s.player.y) return s;
  const tile = tileAt(s, player.x, player.y);
  if (tile === "sea" && !s.raftBuilt) return { ...s, lastEvent: "needRaft" };

  const cfg = desertLevelConfig(s.level);
  let health = s.health - cfg.stepCost - (tile === "mountain" || tile === "peak" ? 1 : 0);
  let wood = s.wood;
  let event = "";
  const pickups = s.pickups.map((p) => {
    if (!p.taken && p.x === player.x && p.y === player.y) {
      if (p.kind === "water") { health += 35; event = "gotWater"; }
      if (p.kind === "food") { health += 25; event = "gotFood"; }
      if (p.kind === "wood") { wood += 1; event = "gotWood"; }
      return { ...p, taken: true };
    }
    return p;
  });
  let rescuedNow = false;
  const people = s.people.map((p) => {
    if (!p.rescued && p.x === player.x && p.y === player.y) { rescuedNow = true; return { ...p, rescued: true }; }
    return p;
  });
  if (rescuedNow) { health += 10; event = "rescued"; }
  if (s.hazards.some((h) => h.x === player.x && h.y === player.y)) { health -= 12; event = "scorpion"; }

  const next: DesertState = {
    ...s, player, pickups, people, wood, steps: s.steps + 1,
    health: Math.max(0, Math.min(100, health)),
    climbedTree: s.climbedTree || tile === "tree",
    climbedMountain: s.climbedMountain || tile === "peak",
    crossedSea: s.crossedSea || player.x >= s.seaStart + s.seaWidth,
    lastEvent: event,
  };
  if (tile === "tree" && !s.climbedTree) next.lastEvent = "climbedTree";
  if (tile === "peak" && !s.climbedMountain) next.lastEvent = "climbedMountain";

  if (player.x === s.raftSite.x && player.y === s.raftSite.y && !next.raftBuilt) {
    if (next.wood >= RAFT_WOOD) { next.wood -= RAFT_WOOD; next.raftBuilt = true; next.lastEvent = "builtRaft"; }
    else next.lastEvent = "needWoodRaft";
  }
  if (player.x === s.shelterSite.x && player.y === s.shelterSite.y && !next.shelterBuilt) {
    if (next.wood >= SHELTER_WOOD) { next.wood -= SHELTER_WOOD; next.shelterBuilt = true; next.lastEvent = "builtShelter"; health += 15; next.health = Math.min(100, next.health + 15); }
    else next.lastEvent = "needWoodShelter";
  }
  if (player.x === s.camp.x && player.y === s.camp.y) {
    if (allGoalsDone(next)) { next.status = "won"; next.lastEvent = "won"; }
    else next.lastEvent = "needGoals";
  }
  if (next.status === "playing" && next.health <= 0) { next.status = "lost"; next.lastEvent = "lost"; }
  return next;
}

export const desertScore = (s: DesertState) =>
  s.status === "won" ? Math.max(50, s.level * 200 + s.health * 2 + s.people.length * 50 - s.steps) : 0;

// ---- Text: English base, selected app language overrides ----
export const DESERT_TEXT = {
  en: {
    title: "Desert Survival Adventure",
    blurb: "Explore a 2.5D desert world: climb a tree and a mountain, collect wood, build a raft and a shelter, cross the sea, rescue people and reach the camp!",
    play: "Play Desert Survival", level: "Level", health: "Health", steps: "Steps", wood: "Wood",
    goalWater: "Find water", goalFood: "Find food", goalTree: "Climb the tree",
    goalMountain: "Climb the mountain", goalRaft: "Build a raft (3 wood)",
    goalSea: "Cross the sea", goalShelter: "Build a shelter (2 wood)",
    goalRescue: "Rescue people", goalCamp: "Reach the camp",
    hint: "Tap the arrows, swipe, or use arrow keys. Avoid scorpions!",
    won: "You completed the adventure! 🎉", lost: "Your health ran out. Try again — collect water and food on the way!",
    nextLevel: "Next level →", playAgain: "Play again", chooseAnother: "Back to games",
    score: "Score", allLevels: "You finished all levels. Adventure hero! 🏆",
    events: {
      needRaft: "The sea is deep! Build a raft first — collect 3 wood and come to the shore 🔨",
      needWoodRaft: "You need 3 wood to build the raft 🪵",
      needWoodShelter: "You need 2 wood to build the shelter 🪵",
      needGoals: "Finish all goals first, then come to the camp!",
      gotWater: "Water found! Health restored 💧", gotFood: "Food found! Health restored 🍞",
      gotWood: "Wood collected 🪵", rescued: "Person rescued! ❤️",
      scorpion: "Scorpion sting! Health lost 🦂",
      climbedTree: "You climbed the tree! You can see far 🌴",
      climbedMountain: "You climbed the mountain peak! 🚩",
      builtRaft: "Raft built! Now cross the sea ⛵",
      builtShelter: "Shelter built! Safe place to rest ⛺",
      won: "", lost: "",
    } as Record<string, string>,
  },
  ur: {
    title: "Desert Survival Adventure",
    blurb: "2.5D sehra ki duniya ghoomein: darakht aur pahaar par charhein, lakri jama karein, kashti aur shelter banayein, samandar paar karein, logon ko bachayein aur camp tak pohanchain!",
    play: "Desert Survival khelein", level: "Level", health: "Sehat", steps: "Qadam", wood: "Lakri",
    goalWater: "Paani dhoondein", goalFood: "Khana dhoondein", goalTree: "Darakht par charhein",
    goalMountain: "Pahaar par charhein", goalRaft: "Kashti banayein (3 lakri)",
    goalSea: "Samandar paar karein", goalShelter: "Shelter banayein (2 lakri)",
    goalRescue: "Logon ko bachayein", goalCamp: "Camp tak pohanchain",
    hint: "Arrow dabayein, swipe karein ya keyboard ke arrow use karein. Bichhoo se bachein!",
    won: "Adventure mukammal! 🎉", lost: "Sehat khatam ho gayi. Dobara try karein — raste mein paani aur khana lein!",
    nextLevel: "Agla level →", playAgain: "Dobara khelein", chooseAnother: "Games par wapas",
    score: "Score", allLevels: "Saaray levels mukammal. Adventure hero! 🏆",
    events: {
      needRaft: "Samandar gehra hai! Pehle kashti banayein — 3 lakri jama karke kinare aayein 🔨",
      needWoodRaft: "Kashti ke liye 3 lakri chahiye 🪵",
      needWoodShelter: "Shelter ke liye 2 lakri chahiye 🪵",
      needGoals: "Pehle saaray goals mukammal karein, phir camp aayein!",
      gotWater: "Paani mil gaya! Sehat behtar 💧", gotFood: "Khana mil gaya! Sehat behtar 🍞",
      gotWood: "Lakri mil gayi 🪵", rescued: "Banda bacha liya! ❤️",
      scorpion: "Bichhoo ne kaat liya! Sehat kam 🦂",
      climbedTree: "Darakht par charh gaye! Door tak nazar aata hai 🌴",
      climbedMountain: "Pahaar ki choti par pohanch gaye! 🚩",
      builtRaft: "Kashti ban gayi! Ab samandar paar karein ⛵",
      builtShelter: "Shelter ban gaya! Aaram ki jagah ⛺",
      won: "", lost: "",
    } as Record<string, string>,
  },
  hi: {
    title: "Desert Survival Adventure",
    blurb: "2.5D रेगिस्तान की दुनिया घूमें: पेड़ और पहाड़ पर चढ़ें, लकड़ी जमा करें, नाव और आश्रय बनाएं, समुद्र पार करें, लोगों को बचाएं और कैंप तक पहुंचें!",
    play: "Desert Survival खेलें", level: "लेवल", health: "सेहत", steps: "कदम", wood: "लकड़ी",
    goalWater: "पानी खोजें", goalFood: "खाना खोजें", goalTree: "पेड़ पर चढ़ें",
    goalMountain: "पहाड़ पर चढ़ें", goalRaft: "नाव बनाएं (3 लकड़ी)",
    goalSea: "समुद्र पार करें", goalShelter: "आश्रय बनाएं (2 लकड़ी)",
    goalRescue: "लोगों को बचाएं", goalCamp: "कैंप तक पहुंचें",
    hint: "तीर दबाएं, स्वाइप करें या कीबोर्ड के तीर इस्तेमाल करें। बिच्छू से बचें!",
    won: "एडवेंचर पूरा! 🎉", lost: "सेहत खत्म हो गई। फिर कोशिश करें — रास्ते में पानी और खाना लें!",
    nextLevel: "अगला लेवल →", playAgain: "फिर खेलें", chooseAnother: "गेम्स पर वापस",
    score: "स्कोर", allLevels: "सभी लेवल पूरे। एडवेंचर हीरो! 🏆",
    events: {
      needRaft: "समुद्र गहरा है! पहले नाव बनाएं — 3 लकड़ी जमा करके किनारे आएं 🔨",
      needWoodRaft: "नाव के लिए 3 लकड़ी चाहिए 🪵",
      needWoodShelter: "आश्रय के लिए 2 लकड़ी चाहिए 🪵",
      needGoals: "पहले सभी लक्ष्य पूरे करें, फिर कैंप आएं!",
      gotWater: "पानी मिल गया! सेहत बेहतर 💧", gotFood: "खाना मिल गया! सेहत बेहतर 🍞",
      gotWood: "लकड़ी मिल गई 🪵", rescued: "व्यक्ति को बचाया! ❤️",
      scorpion: "बिच्छू ने काटा! सेहत कम 🦂",
      climbedTree: "पेड़ पर चढ़ गए! दूर तक दिखता है 🌴",
      climbedMountain: "पहाड़ की चोटी पर पहुंच गए! 🚩",
      builtRaft: "नाव बन गई! अब समुद्र पार करें ⛵",
      builtShelter: "आश्रय बन गया! आराम की जगह ⛺",
      won: "", lost: "",
    } as Record<string, string>,
  },
  ar: {
    title: "Desert Survival Adventure",
    blurb: "استكشف عالم صحراء ثلاثي الأبعاد تقريباً: تسلق شجرة وجبلاً، اجمع الخشب، ابنِ قارباً ومأوى، اعبر البحر، أنقذ الناس وصل إلى المخيم!",
    play: "العب Desert Survival", level: "المستوى", health: "الصحة", steps: "الخطوات", wood: "الخشب",
    goalWater: "ابحث عن الماء", goalFood: "ابحث عن الطعام", goalTree: "تسلق الشجرة",
    goalMountain: "تسلق الجبل", goalRaft: "ابنِ قارباً (3 خشب)",
    goalSea: "اعبر البحر", goalShelter: "ابنِ مأوى (2 خشب)",
    goalRescue: "أنقذ الناس", goalCamp: "صل إلى المخيم",
    hint: "اضغط الأسهم أو اسحب أو استخدم أسهم لوحة المفاتيح. تجنب العقارب!",
    won: "أكملت المغامرة! 🎉", lost: "نفدت صحتك. حاول مجدداً — خذ الماء والطعام في الطريق!",
    nextLevel: "المستوى التالي ←", playAgain: "العب مجدداً", chooseAnother: "عودة إلى الألعاب",
    score: "النقاط", allLevels: "أنهيت كل المستويات. بطل المغامرة! 🏆",
    events: {
      needRaft: "البحر عميق! ابنِ قارباً أولاً — اجمع 3 خشب وتعال إلى الشاطئ 🔨",
      needWoodRaft: "تحتاج 3 خشب لبناء القارب 🪵",
      needWoodShelter: "تحتاج 2 خشب لبناء المأوى 🪵",
      needGoals: "أكمل كل الأهداف أولاً، ثم تعال إلى المخيم!",
      gotWater: "وجدت الماء! تحسنت الصحة 💧", gotFood: "وجدت الطعام! تحسنت الصحة 🍞",
      gotWood: "جمعت الخشب 🪵", rescued: "أنقذت شخصاً! ❤️",
      scorpion: "لدغة عقرب! نقصت الصحة 🦂",
      climbedTree: "تسلقت الشجرة! ترى بعيداً 🌴",
      climbedMountain: "وصلت قمة الجبل! 🚩",
      builtRaft: "بُني القارب! الآن اعبر البحر ⛵",
      builtShelter: "بُني المأوى! مكان آمن للراحة ⛺",
      won: "", lost: "",
    } as Record<string, string>,
  },
} as const;

export type DesertText = (typeof DESERT_TEXT)["en"];
export const desertText = (lang: Lang): DesertText =>
  (DESERT_TEXT[lang] ?? DESERT_TEXT.en) as DesertText;
