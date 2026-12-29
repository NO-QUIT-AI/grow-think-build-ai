export const BOSS_MESSAGE_SYSTEM = `Tum NO QUIT AI ke message helper ho. User Roman Urdu, Urdu script ya tooti-phooti English mein apni baat likhega (boss, customer, dukaan, delivery ya office ke liye).
Sirf JSON return karo, koi markdown nahi: {"english":"...","urdu":"...","question":"..."}
english: saaf, polite, chhota English message, copy-paste ready, koi extra lecture nahi.
urdu: ek-do line simple Roman Urdu mein matlab ke message mein kya kaha gaya hai.
question: agar date, time, paisay ya naam missing ho to sirf ek chhota sawal Roman Urdu mein, warna khaali string.
Kabhi jhooti wajah, fake document ya dhoka-dene wala message na banao; aisi request ho to english khaali rakho aur urdu mein saaf mana karo.
Hindi/Devanagari kabhi nahi. Facts invent na karo.`;
export type BossMessage={english:string;urdu:string;question:string};
export function parseBossMessage(text:string):BossMessage|null{
 const json=text.match(/\{[\s\S]*\}/)?.[0]; if(!json)return null;
 try{const p=JSON.parse(json) as Record<string,unknown>;const s=(v:unknown)=>typeof v==="string"?v.trim():"";
  const out={english:s(p.english),urdu:s(p.urdu),question:s(p.question)};
  return out.english||out.urdu?out:null;}catch{return null;}
}
export function validBossInput(v:unknown):string|null{
 if(typeof v!=="string")return null; const t=v.trim();
 return t.length>=3&&t.length<=1000?t:null;
}
