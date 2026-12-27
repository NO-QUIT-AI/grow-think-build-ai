/**
 * Deterministic repair shim for generated form apps (round-2 live retest
 * 2026-12-27): the generated expense app showed a success toast and cleared
 * the form, but the entry never appeared in history, the balance never
 * moved and nothing persisted — in preview AND on the published /s/ page.
 * The bug-check gate now rejects that pattern, but a model can still ship
 * a variant of it after the fix rounds, and already-published apps carry
 * the bug. This shim is the safety net: it only acts when a submitted
 * entry is NOT rendered by the app itself shortly after submit. Then it
 * renders the entry into the history/list, recomputes the balance/total
 * (expense subtracts, income adds), persists it in localStorage (which
 * the /s/ storage shim mirrors to permanent per-visitor server storage)
 * and re-renders it on load. Working apps are untouched: if the app
 * renders the entry, the shim does nothing.
 */

export const FORM_REPAIR_ID = "noquit-form-repair";

const REPAIR_SCRIPT =
  `<script id="${FORM_REPAIR_ID}">(function(){if(window.__nqFormRepair)return;window.__nqFormRepair=1;` +
  `var KEY="__nqai_repair_entries__:"+location.pathname+":"+document.title;` +
  `function load(){try{var v=JSON.parse(localStorage.getItem(KEY)||"[]");return Array.isArray(v)?v:[]}catch(e){return[]}}` +
  `function save(a){try{localStorage.setItem(KEY,JSON.stringify(a))}catch(e){}}` +
  `function listEl(){return document.querySelector("[id*='list' i],[id*='history' i],[id*='entries' i],[id*='records' i],[class*='history' i],[class*='entries' i],tbody,ul,ol")}` +
  `function balanceEl(){var el=document.querySelector("[id*='balance' i],[id*='total' i],[id*='baqaya' i],[class*='balance' i]");if(el)return el;var best=null,bestLen=1e9;document.querySelectorAll("div,span,p,h1,h2,h3,strong").forEach(function(n){var t=(n.innerText||"").trim();if(t.length<60&&/balance|kul|total|baqaya|remaining/i.test(t)&&/\\d/.test(t)&&t.length<bestLen){best=n;bestLen=t.length}});return best}` +
  `function adjust(amount,dir){if(!amount||!dir)return;var el=balanceEl();if(!el)return;var t=el.innerText||"";var m=t.match(/-?[\\d,]+(?:\\.\\d+)?/);if(!m)return;var cur=parseFloat(m[0].replace(/,/g,""));if(isNaN(cur))return;var next=cur+dir*amount;var fmt=(Math.round(next*100)/100).toLocaleString("en-US");el.innerText=t.replace(m[0],fmt)}` +
  `function direction(form){var t=((form&&form.innerText)||"")+" "+document.title+" "+((document.querySelector("h1")||{}).innerText||"");if(/expense|kharcha|kharch|spend|spent|خرچ/i.test(t))return -1;if(/income|aamdani|salary|earning|آمدنی/i.test(t))return 1;return 0}` +
  `function rendered(name){var list=listEl();var hay=(list?list.innerText:document.body.innerText)||"";return hay.indexOf(name)!==-1}` +
  `function renderEntry(entry,withBalance){if(rendered(entry.name))return false;var list=listEl();if(!list)return false;var lt=(list.innerText||"").trim();if(lt.length<90&&/koi|no |empty|abhi tak|nothing|none/i.test(lt)&&!list.querySelector("li,tr"))list.innerHTML="";var row=document.createElement(list.tagName==="TBODY"?"tr":"li");row.style.cssText="display:flex;justify-content:space-between;gap:8px;padding:8px 4px;list-style:none";var label=document.createElement("span");label.textContent=entry.name+(entry.amount?" — "+entry.amount:"");var del=document.createElement("button");del.type="button";del.textContent="\\u00d7";del.setAttribute("aria-label","Delete");del.style.cssText="background:none;border:none;color:#b91c1c;font-size:16px;cursor:pointer";del.onclick=function(){var a=load().filter(function(x){return !(x.name===entry.name&&x.at===entry.at)});save(a);row.remove();adjust(entry.amount,-entry.dir)};row.appendChild(label);row.appendChild(del);list.appendChild(row);if(withBalance)adjust(entry.amount,entry.dir);return true}` +
  `var lastCapture="";function capture(form){if(!form||!form.querySelectorAll)return;var name="",amount=0;form.querySelectorAll("input,textarea,select").forEach(function(inp){var type=(inp.type||"text").toLowerCase();if(type==="submit"||type==="button"||type==="hidden"||type==="checkbox"||type==="radio")return;var v=String(inp.value||"").trim();if(!v)return;var num=parseFloat(v.replace(/,/g,""));var looksAmount=type==="number"||/amount|raqam|price|rs|paisa|money/i.test((inp.id||"")+" "+(inp.placeholder||"")+" "+(inp.name||""));if(looksAmount&&!isNaN(num)&&!amount)amount=num;else if(!name&&v.length>=2&&isNaN(num))name=v;else if(!amount&&!isNaN(num)&&/^\\d/.test(v))amount=num});if(!name)return;var sig=name+"|"+amount;var now=Date.now();if(sig===lastCapture.split("@")[0]&&now-Number(lastCapture.split("@")[1]||0)<1500)return;lastCapture=sig+"@"+now;var dir=direction(form);setTimeout(function(){if(rendered(name))return;var entry={name:name,amount:amount,dir:dir,at:now};var a=load();a.push(entry);save(a);renderEntry(entry,true)},180)}` +
  `document.addEventListener("submit",function(ev){capture(ev.target)},true);` +
  `document.addEventListener("click",function(ev){var b=ev.target&&ev.target.closest?ev.target.closest("button"):null;if(!b||!b.form)return;if((b.type||"").toLowerCase()==="submit")return;if(/save|add|shamil|submit|jama/i.test(b.innerText||""))capture(b.form)},true);` +
  `function restore(){load().forEach(function(entry){renderEntry(entry,true)})}` +
  `if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",function(){setTimeout(restore,350)});else setTimeout(restore,350);` +
  `})();</` +
  `script>`;

/**
 * Inject the repair shim into a generated form app (idempotent). Apps
 * without a form are returned unchanged. Runs at save time and again at
 * /s/ serve time via sanitizeProjectHtml, so already-published broken
 * form apps heal without a rebuild.
 */
export function repairFormAppHtml(html: string): string {
  if (!html || html.includes(FORM_REPAIR_ID)) return html;
  if (!/<form\b/i.test(html)) return html;
  if (/<\/body\s*>/i.test(html)) return html.replace(/<\/body\s*>/i, `${REPAIR_SCRIPT}</body>`);
  return html + REPAIR_SCRIPT;
}
