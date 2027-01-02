import {useEffect,useState} from "react";
import {createFileRoute} from "@tanstack/react-router";
import {KeyRound,Copy,Trash2} from "lucide-react";
import {Button} from "@/components/ui/button";
import {supabase} from "@/integrations/supabase/client";
export const Route=createFileRoute("/_authenticated/api-keys")({head:()=>({meta:[{title:"NO QUIT API Keys — NO QUIT AI"}]}),component:Page});
type K={id:string;prefix:string;name:string;created:string;revoked:boolean};
function Page(){
 const [keys,setKeys]=useState<K[]>([]);const [fresh,setFresh]=useState("");const [name,setName]=useState("Meri app");const [msg,setMsg]=useState("");const [busy,setBusy]=useState(false);
 async function call(body:unknown){const {data}=await supabase.auth.getSession();const t=data.session?.access_token;const r=await fetch("/api/noquit-keys",{method:"POST",headers:{"Content-Type":"application/json",...(t?{Authorization:`Bearer ${t}`}:{})},body:JSON.stringify(body)});if(!r.ok)throw new Error(await r.text());return r.json()}
 async function load(){try{setKeys((await call({action:"list"})).keys)}catch(e){setMsg(e instanceof Error?e.message:"Ruk gaya")}}
 useEffect(()=>{void load()},[]);
 async function create(){setBusy(true);try{const r=await call({action:"create",name});setFresh(r.key);await load()}catch(e){setMsg(e instanceof Error?e.message:"Ruk gaya")}finally{setBusy(false)}}
 async function revoke(id:string){await call({action:"revoke",id});await load()}
 const example=`fetch("https://noquitai.com/api/v1/chat/completions",{\n method:"POST",\n headers:{"Content-Type":"application/json","Authorization":"Bearer TUMHARI_KEY"},\n body:JSON.stringify({model:"noquit-free",messages:[{role:"user",content:"Salam!"}]})\n})`;
 return <main className="light-tool-page mx-auto max-w-3xl space-y-5 p-4 text-slate-900">
  <h1 className="flex items-center gap-2 rounded-2xl bg-white p-4 text-2xl font-bold text-slate-900 shadow"><KeyRound/> NO QUIT API Keys</h1>
  <p className="rounded-2xl bg-white p-4 shadow">Apni key banao aur apni app/website ke backend mein lagao — jaise bari companies ki key lagti hai, waise hi NO QUIT ki key lagegi. Free version: <b>roz 20 jawab</b>, zyada se zyada 3 keys. Key sirf ek dafa dikhegi, copy karke safe jagah rakho. Key kisi ko mat do — jis ke paas key hogi woh tumhari limit use karega.</p>
  <section className="space-y-3 rounded-2xl bg-white p-4 shadow">
   <label className="text-sm font-medium">Key ka naam</label>
   <input className="w-full rounded-md border bg-white p-3 text-slate-900" value={name} onChange={e=>setName(e.target.value)} maxLength={40}/>
   <Button className="w-full" disabled={busy} onClick={create}>{busy?"Ban rahi hai…":"Nayi key banao"}</Button>
   {fresh&&<div className="space-y-2 rounded-lg bg-emerald-50 p-3"><p className="font-bold">Tumhari key (abhi copy karo, dobara nahi dikhegi):</p><code className="block break-all rounded bg-white p-2 text-sm">{fresh}</code><Button variant="outline" className="bg-white text-slate-900 hover:bg-slate-100 hover:text-slate-900" onClick={async()=>{await navigator.clipboard.writeText(fresh);setMsg("Copy ho gayi ✅")}}><Copy/> Copy</Button></div>}
   {msg&&<p className="rounded-lg bg-amber-50 p-3 text-sm">{msg}</p>}
  </section>
  <section className="space-y-3 rounded-2xl bg-white p-4 shadow">
   <h2 className="font-bold">Meri keys</h2>
   {keys.length===0?<p className="text-sm">Abhi koi key nahi bani.</p>:keys.map(k=><div key={k.id} className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 p-3"><div><p className="font-medium">{k.name} {k.revoked?"(band)":""}</p><code className="text-sm">{k.prefix}</code></div>{!k.revoked&&<Button variant="outline" size="sm" className="bg-white text-slate-900 hover:bg-slate-100 hover:text-slate-900" onClick={()=>revoke(k.id)}><Trash2/> Band karo</Button>}</div>)}
  </section>
  <section className="space-y-2 rounded-2xl bg-white p-4 shadow">
   <h2 className="font-bold">Apni app mein aise lagao</h2>
   <pre className="overflow-x-auto rounded-lg bg-slate-900 p-3 text-xs text-white">{example}</pre>
   <p className="text-sm">Model ka naam: <code>noquit-free</code>. Jawab OpenAI wale style mein aayega.</p>
  </section>
 </main>
}
