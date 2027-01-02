
import {useState} from "react";
import {createFileRoute} from "@tanstack/react-router";
import JSZip from "jszip";
import {Download,PackageCheck,ShieldCheck} from "lucide-react";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {aabFiles,validateAab} from "@/lib/play-aab";
export const Route=createFileRoute("/_authenticated/play-store-aab")({head:()=>({meta:[{title:"Play Store AAB Maker — NO QUIT AI"}]}),component:Page});
function Page(){
 const [appName,setAppName]=useState("");const [packageId,setPackageId]=useState("com.myshop.app");const [siteUrl,setSiteUrl]=useState("https://noquitai.com/s/");const [versionName,setVersionName]=useState("1.0.0");const [versionCode,setVersionCode]=useState(1);const [msg,setMsg]=useState("");
 async function download(){const input={appName,packageId,siteUrl,versionName,versionCode};const errors=validateAab(input);if(errors.length){setMsg(errors[0]);return}const zip=new JSZip();for(const [path,content] of Object.entries(aabFiles(input)))zip.file(path,content);const blob=await zip.generateAsync({type:"blob"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=`${packageId}-aab-build-pack.zip`;a.click();URL.revokeObjectURL(a.href);setMsg("Build pack download ho gaya. README parho, phir GitHub Actions se asal .aab banao.")}
 return <main className="light-tool-page mx-auto max-w-2xl space-y-5 p-4 text-slate-900">
  <h1 className="flex items-center gap-2 rounded-2xl bg-white p-4 text-2xl font-bold text-slate-900 shadow"><PackageCheck/> Play Store AAB Maker</h1>
  <section className="rounded-2xl bg-white p-4 shadow"><h2 className="font-bold">AAB kya hai?</h2><p>AAB (Android App Bundle) woh file hai jo Google Play Console maangta hai. Ye tool nakli AAB nahi deta. Ye free build pack deta hai; GitHub Actions us se asal signed .aab banata hai.</p><p className="mt-2 flex gap-2"><ShieldCheck className="shrink-0 text-emerald-600"/> Signing key sirf tumhari hai. Key kabhi chat ya public jagah mat dalo; sirf apne GitHub Secrets mein rakho.</p></section>
  <section className="space-y-3 rounded-2xl bg-white p-4 shadow">
   <div><Label>App name</Label><Input className="bg-white text-slate-900" value={appName} onChange={e=>setAppName(e.target.value)} placeholder="My Shop"/></div>
   <div><Label>Package ID</Label><Input className="bg-white text-slate-900" value={packageId} onChange={e=>setPackageId(e.target.value)}/></div>
   <div><Label>Apni website ka link</Label><Input className="bg-white text-slate-900" value={siteUrl} onChange={e=>setSiteUrl(e.target.value)}/></div>
   <div className="grid grid-cols-2 gap-3"><div><Label>Version</Label><Input className="bg-white text-slate-900" value={versionName} onChange={e=>setVersionName(e.target.value)}/></div><div><Label>Version code</Label><Input className="bg-white text-slate-900" type="number" min={1} value={versionCode} onChange={e=>setVersionCode(Number(e.target.value))}/></div></div>
   {msg&&<p className="rounded-lg bg-emerald-50 p-3 text-sm">{msg}</p>}
   <Button onClick={download} className="w-full"><Download/> Free AAB build pack download karo</Button>
   <ol className="list-decimal space-y-1 pl-5 text-sm"><li>ZIP apne GitHub repo mein upload karo.</li><li>Signing key (.jks) ko pehle base64 mein badlo (README mein tareeqa hai), phir woh lambi line GitHub Secrets mein rakho — raw file paste nahi chalegi.</li><li>Actions mein Build Play Store AAB chalao.</li><li>.aab download karke Play Console mein dalo.</li></ol>
  </section></main>
}
