import {useState} from "react";
import {createFileRoute} from "@tanstack/react-router";
import {Copy,MessageSquareText,Share2} from "lucide-react";
import {Button} from "@/components/ui/button";
import {Label} from "@/components/ui/label";
import {supabase} from "@/integrations/supabase/client";
import type {BossMessage} from "@/lib/boss-message";
export const Route=createFileRoute("/_authenticated/boss-message")({head:()=>({meta:[{title:"Boss ko Message Likho — NO QUIT AI"},{name:"description",content:"Roman Urdu likho, boss/customer ke liye saaf English message tayyar."}]}),component:Page});
const EXAMPLES=["boss ko bolo kal bike kharab hai ek din chutti chahiye","customer ko bolo order 30 minute late hoga traffic hai sorry","dukaan ke liye likho kal se subah 9 baje khulegi"];
function Page(){
 const [text,setText]=useState("");const [out,setOut]=useState<BossMessage|null>(null);const [busy,setBusy]=useState(false);const [msg,setMsg]=useState("");
 async function run(){if(text.trim().length<3){setMsg("Pehle apni baat likho");return}setBusy(true);setMsg("");
  try{const {data}=await supabase.auth.getSession();const token=data.session?.access_token;
   const r=await fetch("/api/boss-message",{method:"POST",headers:{"Content-Type":"application/json",...(token?{Authorization:`Bearer ${token}`}:{})},body:JSON.stringify({text})});
   if(!r.ok)throw new Error(await r.text());setOut(await r.json() as BossMessage);
  }catch(e){setMsg(e instanceof Error?e.message:"Kuch ruk gaya, dobara try karo")}finally{setBusy(false)}}
 return <main className="light-tool-page mx-auto max-w-3xl space-y-5 p-4 text-slate-900">
  <h1 className="flex items-center gap-2 rounded-2xl bg-white p-4 text-2xl font-bold text-slate-900 shadow"><MessageSquareText/> Boss ko Message Likho</h1>
  <p className="rounded-2xl bg-white p-4 shadow">Roman Urdu mein apni baat likho, boss/customer ke liye saaf English message tayyar milega — sath Urdu matlab bhi, taake bhejne se pehle samajh aa jaye. Muft hai.</p>
  <section className="space-y-3 rounded-2xl bg-white p-4 shadow">
   <Label>Apni baat likho</Label>
   <textarea className="min-h-28 w-full rounded-md border bg-white p-3 text-slate-900" value={text} onChange={e=>setText(e.target.value)} placeholder="boss ko bolo kal ek din chutti chahiye"/>
   <div className="flex flex-wrap gap-2">{EXAMPLES.map(x=><Button key={x} variant="outline" size="sm" className="bg-white text-slate-900 hover:bg-slate-100 hover:text-slate-900" onClick={()=>setText(x)}>{x.slice(0,38)}…</Button>)}</div>
   <Button className="w-full" disabled={busy} onClick={run}>{busy?"Message ban raha hai…":"English message banao"}</Button>
   {msg&&<p className="rounded-lg bg-rose-50 p-3 text-sm">{msg}</p>}
  </section>
  {out&&<section className="space-y-3 rounded-2xl bg-white p-4 shadow">
   <h2 className="font-bold">English message (copy karke bhejo)</h2>
   <p className="whitespace-pre-wrap rounded-lg bg-emerald-50 p-3">{out.english||"—"}</p>
   <div className="flex gap-2">
    <Button variant="outline" className="bg-white text-slate-900 hover:bg-slate-100 hover:text-slate-900" onClick={async()=>{await navigator.clipboard.writeText(out.english);setMsg("Copy ho gaya ✅")}}><Copy/> Copy</Button>
    <Button variant="outline" className="bg-white text-slate-900 hover:bg-slate-100 hover:text-slate-900" onClick={()=>window.open(`https://wa.me/?text=${encodeURIComponent(out.english)}`,"_blank")}><Share2/> WhatsApp par bhejo</Button>
   </div>
   {out.urdu&&<><h2 className="font-bold">Urdu matlab</h2><p className="rounded-lg bg-slate-50 p-3">{out.urdu}</p></>}
   {out.question&&<p className="rounded-lg bg-amber-50 p-3 text-sm">Sawal: {out.question}</p>}
  </section>}
 </main>
}
