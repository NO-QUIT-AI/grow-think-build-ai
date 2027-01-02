import {createHash,randomBytes,timingSafeEqual} from "node:crypto";
import {isNoquitKey,keyPrefix} from "./noquit-api";
const TAG="noquit-api-key";
type Rec={hash:string;prefix:string;name:string;created:string;revoked?:boolean};
const hash=(k:string)=>createHash("sha256").update(k).digest("hex");
async function db(){return (await import("@/integrations/supabase/client.server")).supabaseAdmin as any}
export async function createNoquitKey(userId:string,name:string){
 const sb=await db();const {data:old}=await sb.from("knowledge").select("id,content").eq("user_id",userId).contains("tags",[TAG]).limit(10);
 const active=(old??[]).filter((r:any)=>{try{return !JSON.parse(r.content).revoked}catch{return false}});
 if(active.length>=3)throw new Error("Zyada se zyada 3 active keys ho sakti hain — pehle ek band karo.");
 const key="nq_live_"+randomBytes(24).toString("base64url");
 const rec:Rec={hash:hash(key),prefix:keyPrefix(key),name:name.slice(0,40)||"Meri key",created:new Date().toISOString()};
 const {data,error}=await sb.from("knowledge").insert({user_id:userId,topic:"NO QUIT API key",content:JSON.stringify(rec),tags:[TAG]}).select("id").single();
 if(error)throw new Error(error.message);
 return {id:data.id,key,...rec,hash:undefined};
}
export async function listNoquitKeys(userId:string){
 const sb=await db();const {data,error}=await sb.from("knowledge").select("id,content,created_at").eq("user_id",userId).contains("tags",[TAG]).order("created_at",{ascending:false}).limit(10);
 if(error)throw new Error(error.message);
 return (data??[]).map((r:any)=>{try{const p=JSON.parse(r.content) as Rec;return{id:r.id,prefix:p.prefix,name:p.name,created:p.created,revoked:!!p.revoked}}catch{return null}}).filter(Boolean);
}
export async function revokeNoquitKey(userId:string,id:string){
 const sb=await db();const {data}=await sb.from("knowledge").select("id,content").eq("id",id).eq("user_id",userId).contains("tags",[TAG]).maybeSingle();
 if(!data)throw new Error("Key nahi mili");
 const p=JSON.parse(data.content) as Rec;p.revoked=true;
 const {error}=await sb.from("knowledge").update({content:JSON.stringify(p)}).eq("id",id).eq("user_id",userId);
 if(error)throw new Error(error.message);return{ok:true};
}
export async function verifyNoquitKey(key:unknown):Promise<{userId:string;id:string}|null>{
 if(!isNoquitKey(key))return null;const h=hash(key);const sb=await db();
 const {data}=await sb.from("knowledge").select("id,user_id,content").contains("tags",[TAG]).ilike("content",`%${h}%`).limit(5);
 for(const r of data??[]){try{const p=JSON.parse(r.content) as Rec;if(p.revoked)continue;const a=Buffer.from(p.hash),b=Buffer.from(h);if(a.length===b.length&&timingSafeEqual(a,b))return{userId:r.user_id,id:r.id}}catch{}}
 return null;
}
