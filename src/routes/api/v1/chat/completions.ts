import {createFileRoute} from "@tanstack/react-router";import {generateText} from "ai";import {createAIModel} from "@/lib/ai-provider.server";import {validMessages,NOQUIT_API_MODEL,NOQUIT_API_DAILY_LIMIT} from "@/lib/noquit-api";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"Authorization, Content-Type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const err=(m:string,s:number)=>Response.json({error:{message:m,type:"noquit_error"}},{status:s,headers:cors});
export const Route=createFileRoute("/api/v1/chat/completions")({server:{handlers:{
 OPTIONS:async()=>new Response(null,{headers:cors}),
 POST:async({request})=>{
  const key=request.headers.get("authorization")?.replace(/^Bearer\s+/i,"");
  const {verifyNoquitKey}=await import("@/lib/noquit-api.server");const owner=await verifyNoquitKey(key);
  if(!owner)return err("NO QUIT API key ghalat ya band hai. noquitai.com/api-keys se nayi key banao.",401);
  const body=await request.json().catch(()=>null) as any;const messages=validMessages(body?.messages);
  if(!messages)return err("messages chahiye: [{role:'user',content:'salam'}] (max 20, har ek 4000 haroof)",400);
  const {claimDailyAiSlot}=await import("@/lib/ai-daily-cap.server");const slot=await claimDailyAiSlot(owner.userId,"ai_noquit_api");
  if(!slot.ok)return err(`Aaj ki free limit (${NOQUIT_API_DAILY_LIMIT}/day) khatam — kal dobara.`,429);
  try{
   const system=messages.filter(m=>m.role==="system").map(m=>m.content).join("\n")||"You are NO QUIT AI, a helpful assistant. Reply in the user's language.";
   const rest=messages.filter(m=>m.role!=="system");
   const {text}=await generateText({model:createAIModel(false,"chat",true),maxRetries:0,abortSignal:request.signal,system,messages:rest as any,maxOutputTokens:800});
   return Response.json({id:"nq-"+Date.now(),object:"chat.completion",model:NOQUIT_API_MODEL,choices:[{index:0,message:{role:"assistant",content:text},finish_reason:"stop"}]},{headers:cors});
  }catch{return err("AI abhi jawab nahi de raha — thori dair baad try karo.",502)}
 }
}}});
