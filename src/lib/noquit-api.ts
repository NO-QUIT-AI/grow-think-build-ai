export const NOQUIT_API_MODEL="noquit-free";
export const NOQUIT_API_DAILY_LIMIT=20;
export function isNoquitKey(v:unknown):v is string{return typeof v==="string"&&/^nq_live_[A-Za-z0-9_-]{32,}$/.test(v)}
export function keyPrefix(k:string){return k.slice(0,16)+"…"}
export function validMessages(v:unknown){if(!Array.isArray(v)||!v.length||v.length>20)return null;const out:{role:"system"|"user"|"assistant";content:string}[]=[];let total=0;for(const m of v){if(!m||typeof m!=="object")return null;const r=(m as any).role,c=(m as any).content;if(!["system","user","assistant"].includes(r)||typeof c!=="string"||!c.trim()||c.length>4000)return null;total+=c.length;if(total>8000)return null;out.push({role:r,content:c})}return out.some(m=>m.role==="user")?out:null}
