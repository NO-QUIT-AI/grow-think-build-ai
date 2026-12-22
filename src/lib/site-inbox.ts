export type SiteEventKind = "pageview" | "whatsapp_click" | "order_click" | "form";
export interface SiteEventInput { subdomain: string; kind: SiteEventKind; fields?: Record<string,string>; path?: string }
const clean=(v:unknown,n:number)=>typeof v==="string"?v.replace(/[\u0000-\u001f]/g," ").trim().slice(0,n):"";
export function parseSiteEvent(raw:unknown):SiteEventInput|null{
 if(!raw||typeof raw!=="object")return null; const r=raw as Record<string,unknown>;
 const subdomain=clean(r["subdomain"],80).toLowerCase(); if(!/^[a-z0-9][a-z0-9-]{1,79}$/.test(subdomain))return null;
 const kind=r["kind"]; if(kind!=="pageview"&&kind!=="whatsapp_click"&&kind!=="order_click"&&kind!=="form")return null;
 let fields:Record<string,string>|undefined;
 if(kind==="form"){
   if(!r["fields"]||typeof r["fields"]!=="object"||Array.isArray(r["fields"]))return null;
   fields={}; let total=0;
   for(const [k,v] of Object.entries(r["fields"] as Record<string,unknown>).slice(0,20)){
     const key=clean(k,60); const val=clean(v,1000); if(!key||!val)continue;
     // Never store password/card-like fields from generated forms.
     if(/pass|card|cvv|pin|otp|secret|token/i.test(key))continue;
     fields[key]=val; total+=key.length+val.length; if(total>5000)break;
   }
   if(!Object.keys(fields).length)return null;
 }
 return {subdomain,kind,...(fields?{fields}:{}),path:clean(r["path"],200)||"/"};
}
export function summarizeAnalytics(rows:{kind:string;created_at:string}[],now=new Date()){
 const day=86400000, t=now.getTime();
 const c=(kind:string,since:number)=>rows.filter(r=>r.kind===kind&&new Date(r.created_at).getTime()>=since).length;
 return {viewsToday:c("pageview",t-day),views7d:c("pageview",t-7*day),views30d:c("pageview",t-30*day),
 whatsapp30d:c("whatsapp_click",t-30*day),orderClicks30d:c("order_click",t-30*day),forms30d:c("form",t-30*day)};
}
export function injectSiteInbox(html:string,subdomain:string):string{
 if(html.includes("data-nqai-site-inbox"))return html;
 const slug=JSON.stringify(subdomain.toLowerCase());
 // Only order/contact-like forms go to the inbox: login, search and in-app
 // tool forms (e.g. a hisab entry) must keep working untouched. The
 // thank-you/reset is deferred with setTimeout so the site's own submit
 // handler still reads the filled values first (capture phase runs first).
 const script=`<script data-nqai-site-inbox>(function(){var S=${slug};function send(kind,fields){try{fetch("https://noquitai.com/api/public/site-events",{method:"POST",headers:{"content-type":"text/plain"},body:JSON.stringify({subdomain:S,kind:kind,fields:fields,path:location.pathname}),keepalive:true}).catch(function(){})}catch(e){}}
send("pageview");
document.addEventListener("click",function(e){var a=e.target&&e.target.closest?e.target.closest("a,button"):null;if(!a)return;var t=((a.href||"")+" "+(a.textContent||"")).toLowerCase();if(t.indexOf("wa.me")>-1||t.indexOf("whatsapp")>-1)send("whatsapp_click");else if(/order|buy|book|checkout/.test(t))send("order_click")},true);
document.addEventListener("submit",function(e){var f=e.target;if(!f||f.tagName!=="FORM")return;if(f.querySelector('input[type="password"]'))return;var fields={};try{new FormData(f).forEach(function(v,k){if(typeof v==="string"&&v.trim())fields[k]=v.trim()})}catch(err){}var keys=Object.keys(fields);if(!keys.length)return;var b=f.querySelector('[type="submit"],button');var label=((f.id||"")+" "+(f.className||"")+" "+(b?b.textContent||"":"")).toLowerCase();var keyText=keys.join(" ").toLowerCase();var looksOrder=/order|contact|book|checkout|inquir|enquir|quote|message|whatsapp/.test(label)||(/phone|whatsapp|mobile/.test(keyText)&&/name|address|message|order|item|product/.test(keyText));if(!looksOrder)return;e.preventDefault();send("form",fields);setTimeout(function(){if(b)b.textContent="Sent ✓ / Bhej diya ✓";var p=document.createElement("p");p.textContent="Shukriya! Aap ka message/order mil gaya hai.";p.style.cssText="padding:12px;font-weight:600";f.appendChild(p);f.reset()},0)},true);})();</script>`;
 return html.includes("</body>")?html.replace("</body>",script+"</body>"):html+script;
}
