export type GameMode = "fire" | "earthquake" | "flood" | "war";
export type Scene = { image: string; text: string; options: [string, string, string]; correct: 0 | 1 | 2; why: string };
export type Game = { id: GameMode; emoji: string; title: string; blurb: string; scenes: Scene[]; tips: string[] };

/** Free Pollinations image URL (no key, no cost). */
export const sceneImage = (prompt: string) =>
  `https://image.pollinations.ai/prompt/${encodeURIComponent(`${prompt}, safety education illustration, cartoon style, clear, family friendly`)}?width=768&height=432&nologo=true&seed=7`;

export const GAMES: Game[] = [
  { id: "fire", emoji: "🔥", title: "Fire", blurb: "Your home is on fire. What do you do?", scenes: [
    { image: "apartment hallway with smoke and fire, lift and stairs", text: "There is fire in your building. How do you go down?",
      options: ["Take the lift — it is faster", "Use the stairs", "Hide in the bathroom"], correct: 1,
      why: "Lifts can stop or fill with smoke during a fire. Always use the stairs." },
    { image: "room filling with black smoke, wet cloth on table", text: "Smoke is filling the room. What do you do?",
      options: ["Cover nose and mouth with a wet cloth", "Breathe deeply and run", "Open all windows and wait"], correct: 0,
      why: "A wet cloth filters some smoke. Smoke kills faster than fire." },
    { image: "person crawling low under smoke toward exit door", text: "Smoke is near the ceiling. How do you move?",
      options: ["Stand up and run", "Stay low and crawl to the exit", "Jump over furniture"], correct: 1,
      why: "Clean air stays near the floor. Stay low and move to the exit." },
  ], tips: ["Never use the lift during a fire.", "Cover your mouth with a wet cloth.", "Stay low under the smoke.", "Touch a door first — if it is hot, do not open it.", "Once outside, never go back in. Call emergency services."] },
  { id: "earthquake", emoji: "🌍", title: "Earthquake", blurb: "The ground is shaking. Stay safe!", scenes: [
    { image: "living room shaking during earthquake, sturdy table", text: "The house starts shaking. Where do you go?",
      options: ["Under a strong table", "Next to the glass window", "Run down the stairs"], correct: 0,
      why: "Drop, cover and hold on under a strong table to protect your head from falling things." },
    { image: "doorway and heavy door swinging during earthquake", text: "You are near a door. What do you do?",
      options: ["Stand in the doorway", "Move away from doors and windows", "Hold the door handle"], correct: 1,
      why: "Doors can swing and hit you, and glass can break. Move away from them." },
    { image: "people walking to open park after earthquake, away from buildings", text: "The shaking has stopped. Where do you go?",
      options: ["Stay inside under a cupboard", "Go to an open place away from buildings and wires", "Stand under an electric pole"], correct: 1,
      why: "Aftershocks can bring down walls and wires. An open space is safest." },
  ], tips: ["Drop, cover and hold on.", "Stay away from glass, doors and heavy shelves.", "Do not use the lift.", "After the shaking, go to an open place.", "Be ready for aftershocks."] },
  { id: "flood", emoji: "🌊", title: "Flood", blurb: "Water is coming. Act fast!", scenes: [
    { image: "flood water rising in house ground floor, stairs to upper floor", text: "Water is entering your house. Where do you go?",
      options: ["Go to the upper floor or roof", "Stay in the basement", "Walk into the street water"], correct: 0,
      why: "Water rises fast. Higher floors keep you away from it." },
    { image: "electric switch board near flood water in house", text: "Water is near the electric sockets. What do you do?",
      options: ["Touch the switches to check", "Turn off the main power if it is safe", "Charge your phone there"], correct: 1,
      why: "Water and electricity together can kill. Switch off the main power from a dry place." },
    { image: "family storing clean bottled drinking water during flood", text: "Flood water is everywhere. What do you drink?",
      options: ["Flood water", "Saved clean or boiled water", "Water from the street"], correct: 1,
      why: "Flood water is dirty and spreads sickness. Save clean drinking water early." },
  ], tips: ["Move to higher ground or upper floors.", "Switch off the electricity.", "Save clean drinking water.", "Never walk or drive through moving water.", "Keep your phone charged and listen to official news."] },
  { id: "war", emoji: "💣", title: "War", blurb: "Danger outside. Stay calm and safe.", scenes: [
    { image: "city street with distant explosion smoke, person lying flat on ground", text: "You hear a loud bomb sound nearby. What do you do?",
      options: ["Lie flat on the ground and cover your head", "Run to look at what happened", "Stand still in the open"], correct: 0,
      why: "Lying flat protects you from flying pieces and the blast." },
    { image: "room with big glass window and safe inner hallway", text: "You are inside a house during attacks. Where do you stay?",
      options: ["Near the big window", "In an inner room away from windows", "On the roof"], correct: 1,
      why: "Glass can break and hurt you. Inner rooms or basements are safer." },
    { image: "phone showing scary unverified message, family emergency bag", text: "A scary message is spreading on the phone. What do you do?",
      options: ["Forward it to everyone", "Believe it and panic", "Check official news before believing"], correct: 2,
      why: "Rumours cause panic. Only trust official news and keep your emergency bag ready." },
  ], tips: ["Lie flat if you hear an explosion.", "Stay away from windows.", "Keep an emergency bag: water, food, medicine, torch, documents.", "Go to a safe shelter or inner room.", "Do not believe rumours — trust official news."] },
];
