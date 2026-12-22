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
 // Only order/contact-like forms go to the inbox: login, search, newsletter
 // and in-app tool forms (e.g. a hisab entry) must keep working untouched.
 // Generated shop pages (Test Mega Shop) often break naive capture three
 // ways, all handled here: inputs with no name attribute (FormData sees
 // nothing, so fields are read directly with id/placeholder/label keys),
 // contact forms with name+email+message but no phone field, and checkout
 // built as a div/modal whose "Place Order" button never submits a form
 // (captured on click instead, without blocking the site's own handler).
 // The thank-you/reset on real submits is deferred with setTimeout so the
 // site's own submit handler still reads the filled values first.
 const script=`<script data-nqai-site-inbox>(function(){var S=${slug};function send(kind,fields){try{fetch("https://noquitai.com/api/public/site-events",{method:"POST",headers:{"content-type":"text/plain"},body:JSON.stringify({subdomain:S,kind:kind,fields:fields,path:location.pathname}),keepalive:true}).catch(function(){})}catch(e){}}
send("pageview");
var lastSig="",lastAt=0;
function sendForm(fields){var sig=JSON.stringify(fields);var now=Date.now();if(sig===lastSig&&now-lastAt<3000)return false;lastSig=sig;lastAt=now;send("form",fields);return true}
function txt(el){return el?(el.textContent||"").replace(/\\s+/g," ").trim():""}
function labelFor(root,el){if(el.id){try{var l=root.querySelector('label[for="'+String(el.id).replace(/"/g,"")+'"]');if(l&&txt(l))return txt(l)}catch(e){}}var p=el.parentElement;while(p&&p!==root){if(p.tagName==="LABEL"&&txt(p))return txt(p);p=p.parentElement}return ""}
function collect(root){var fields={},els=root.querySelectorAll("input,textarea,select"),i,el,type,val,key;for(i=0;i<els.length;i++){el=els[i];type=String(el.type||el.tagName||"").toLowerCase();if(type==="password"||type==="hidden"||type==="submit"||type==="button"||type==="file"||type==="image"||type==="reset")continue;if((type==="checkbox"||type==="radio")&&!el.checked)continue;val=typeof el.value==="string"?el.value.trim():"";if(!val)continue;key=String(el.name||el.id||el.placeholder||(el.getAttribute?el.getAttribute("aria-label"):"")||labelFor(root,el)||type+" "+(i+1)).replace(/\\s+/g," ").trim().slice(0,60);if(fields[key])key=key+" "+(i+1);fields[key]=val.slice(0,1000)}return fields}
function labelText(root,extra){var s=((root.id||"")+" "+(root.className||"")+" "+(extra||"")),bs=root.querySelectorAll?root.querySelectorAll("button,[type=submit]"):[],i;for(i=0;i<bs.length;i++)s+=" "+txt(bs[i]);return s.toLowerCase()}
function looksOrder(fields,label){var k=Object.keys(fields).join(" ").toLowerCase();var phone=/phone|whatsapp|mobile|contact.?number|\\btel\\b/.test(k);var name=/name|customer/.test(k);var addr=/address|street|city|delivery/.test(k);var msg=/message|comment|question|enquir|inquir|note/.test(k);var email=/email|e-mail/.test(k);if(/log ?in|sign ?in|sign ?up|register|create account|subscribe|newsletter|forgot|verify|otp/.test(label)&&!/order|contact|checkout|book|quote|inquir|enquir/.test(label))return false;if(/search/.test(label)&&!msg&&!addr&&!phone)return false;return /order|contact|checkout|booking|book now|inquir|enquir|quote|whatsapp|send message|get in touch/.test(label)||(phone&&(name||addr||msg||/item|product|order/.test(k)))||(msg&&(name||email||phone))||(addr&&(name||phone||email))||(email&&msg)}
document.addEventListener("click",function(e){var a=e.target&&e.target.closest?e.target.closest("a,button"):null;if(!a)return;var t=((a.href||"")+" "+(a.textContent||"")).toLowerCase();if(t.indexOf("wa.me")>-1||t.indexOf("whatsapp")>-1)send("whatsapp_click");else if(/order|buy|book|checkout/.test(t))send("order_click");
var bt=(a.textContent||"").toLowerCase();if(!/place order|confirm order|complete order|send message|submit message|send enquir|send inquir|confirm booking|book now/.test(bt))return;if(a.type&&String(a.type).toLowerCase()==="submit")return;
var node=a.closest?a.closest("form"):null;if(!node){node=a.parentElement;var depth=0;while(node&&node.tagName!=="BODY"&&depth<7){if(Object.keys(collect(node)).length>=2)break;node=node.parentElement;depth++}}
if(!node||node.tagName==="BODY")return;if(node.querySelector&&node.querySelector('input[type="password"]'))return;if(node.checkValidity&&!node.checkValidity())return;
var fields=collect(node);if(Object.keys(fields).length<2)return;var k2=Object.keys(fields).join(" ").toLowerCase();if(!/name|phone|whatsapp|mobile|address|message/.test(k2))return;if(!looksOrder(fields,labelText(node,bt)))return;sendForm(fields)},true);
document.addEventListener("submit",function(e){var f=e.target;if(!f||f.tagName!=="FORM")return;if(f.querySelector('input[type="password"]'))return;var fields=collect(f);if(!Object.keys(fields).length)return;if(!looksOrder(fields,labelText(f,"")))return;e.preventDefault();sendForm(fields);var sig=JSON.stringify(fields);if(f.__nqaiThanked===sig)return;f.__nqaiThanked=sig;setTimeout(function(){var b=f.querySelector('[type="submit"],button');if(b)b.textContent="Sent ✓ / Bhej diya ✓";var p=document.createElement("p");p.textContent="Shukriya! Aap ka message/order mil gaya hai.";p.style.cssText="padding:12px;font-weight:600";f.appendChild(p);f.reset()},0)},true);})();</script>`;
 return html.includes("</body>")?html.replace("</body>",script+"</body>"):html+script;
}
