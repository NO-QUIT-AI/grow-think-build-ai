import {useEffect,useState} from "react";
import {createFileRoute} from "@tanstack/react-router";
import JSZip from "jszip";
import {Download,Plus,Table2,Trash2} from "lucide-react";
import {Button} from "@/components/ui/button";
import {Input} from "@/components/ui/input";
import {Label} from "@/components/ui/label";
import {columnTotal,emptyTable,parseCsv,safeFileName,tableToCsv,xlsxFiles,type DataTable} from "@/lib/data-table";
export const Route=createFileRoute("/_authenticated/data-table")({head:()=>({meta:[{title:"Data Table + Excel Download — NO QUIT AI"}]}),component:Page});
const KEY="nqai-data-table-v1";
function Page(){
 const [t,setT]=useState<DataTable>(emptyTable);const [paste,setPaste]=useState("");const [msg,setMsg]=useState("");
 useEffect(()=>{try{const s=localStorage.getItem(KEY);if(s)setT(JSON.parse(s))}catch{}},[]);
 useEffect(()=>{try{localStorage.setItem(KEY,JSON.stringify(t))}catch{}},[t]);
 const setCell=(r:number,c:number,v:string)=>setT(x=>({...x,rows:x.rows.map((row,i)=>i===r?row.map((cell,j)=>j===c?v:cell):row)}));
 const setCol=(c:number,v:string)=>setT(x=>({...x,columns:x.columns.map((col,i)=>i===c?v:col)}));
 function save(blob:Blob,name:string){const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=name;a.click();URL.revokeObjectURL(a.href)}
 async function xlsx(){const zip=new JSZip();for(const[p,c]of Object.entries(xlsxFiles(t)))zip.file(p,c);save(await zip.generateAsync({type:"blob",mimeType:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}),safeFileName(t.title)+".xlsx");setMsg("Excel file download ho gayi ✅")}
 return <main className="light-tool-page mx-auto max-w-3xl space-y-5 p-4 text-slate-900">
  <h1 className="flex items-center gap-2 rounded-2xl bg-white p-4 text-2xl font-bold text-slate-900 shadow"><Table2/> Data Table + Excel Download</h1>
  <p className="rounded-2xl bg-white p-4 shadow">Dukaan ke order, hisaab ya list yahan likho. Table isi phone mein save rehti hai. Phir Excel ya CSV file download karke kisi ko bhi bhej do.</p>
  <section className="space-y-3 rounded-2xl bg-white p-4 shadow">
   <div><Label>Table ka naam</Label><Input className="bg-white text-slate-900" value={t.title} onChange={e=>setT({...t,title:e.target.value})}/></div>
   <div className="overflow-x-auto"><table className="w-full min-w-[520px] border-collapse text-sm">
    <thead><tr>{t.columns.map((c,i)=><th key={i} className="border bg-emerald-50 p-1"><Input className="bg-white font-bold text-slate-900" value={c} onChange={e=>setCol(i,e.target.value)}/></th>)}<th className="border bg-emerald-50 p-1"/></tr></thead>
    <tbody>{t.rows.map((row,r)=><tr key={r}>{row.map((cell,c)=><td key={c} className="border p-1"><Input className="bg-white text-slate-900" value={cell} onChange={e=>setCell(r,c,e.target.value)}/></td>)}<td className="border p-1"><Button variant="ghost" size="icon" aria-label="Row delete" onClick={()=>setT(x=>({...x,rows:x.rows.length>1?x.rows.filter((_,i)=>i!==r):[x.columns.map(()=>"")]}))}><Trash2 className="h-4 w-4"/></Button></td></tr>)}
    <tr>{t.columns.map((_,c)=>{const total=columnTotal(t,c);return <td key={c} className="border bg-slate-50 p-2 font-bold">{c===0?"Total":total===null?"":total}</td>})}<td className="border bg-slate-50"/></tr></tbody>
   </table></div>
   <div className="flex flex-wrap gap-2">
    <Button variant="outline" className="bg-white text-slate-900 hover:bg-slate-100 hover:text-slate-900" onClick={()=>setT(x=>({...x,rows:[...x.rows,x.columns.map(()=>"")]}))}><Plus/> Row add karo</Button>
    <Button variant="outline" className="bg-white text-slate-900 hover:bg-slate-100 hover:text-slate-900" onClick={()=>setT(x=>({...x,columns:[...x.columns,"Naya column"],rows:x.rows.map(r=>[...r,""])}))}><Plus/> Column add karo</Button>
    <Button variant="outline" className="bg-white text-slate-900 hover:bg-slate-100 hover:text-slate-900" onClick={()=>{if(confirm("Poori table saaf kar dun?"))setT(emptyTable())}}>Saaf karo</Button>
   </div>
   {msg&&<p className="rounded-lg bg-emerald-50 p-3 text-sm">{msg}</p>}
   <div className="grid grid-cols-2 gap-3">
    <Button onClick={xlsx}><Download/> Excel (.xlsx)</Button>
    <Button variant="secondary" onClick={()=>{save(new Blob([tableToCsv(t)],{type:"text/csv;charset=utf-8"}),safeFileName(t.title)+".csv");setMsg("CSV file download ho gayi ✅")}}><Download/> CSV</Button>
   </div>
  </section>
  <section className="space-y-3 rounded-2xl bg-white p-4 shadow">
   <h2 className="font-bold">Purani list yahan chipkao</h2>
   <p className="text-sm">CSV text chipka kar table bana lo. Pehli line column ke naam hogi.</p>
   <textarea className="min-h-24 w-full rounded-md border bg-white p-3 text-slate-900" value={paste} onChange={e=>setPaste(e.target.value)} placeholder={"Naam,Qeemat\nAli,500"}/>
   <Button variant="outline" className="bg-white text-slate-900 hover:bg-slate-100 hover:text-slate-900" onClick={()=>{if(paste.trim()){setT({...parseCsv(paste),title:t.title});setMsg("Table ban gayi ✅")}}}>Table banao</Button>
  </section>
 </main>
}
