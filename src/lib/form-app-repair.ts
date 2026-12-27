/**
 * Deterministic repair shim for generated form apps (round-2/3 live retest
 * 2026-12-27): the generated expense app showed a success toast and cleared
 * the form, but the entry never appeared in history, the balance never
 * moved and nothing persisted — in preview AND on the published /s/ page.
 * The bug-check gate now rejects that pattern, but a model can still ship
 * a variant of it after the fix rounds, and already-published apps carry
 * the bug. This shim is the safety net: it only acts when a submitted
 * entry is NOT rendered by the app itself immediately after submit. Then
 * it renders the entry into the history/list, recomputes the balance from
 * a captured base (expense subtracts, income adds) on EVERY balance
 * element (main figure and sublabel alike), hides the native
 * empty-history text, persists in localStorage (which the /s/ storage
 * shim mirrors to permanent per-visitor server storage) and re-renders
 * on load. Entries are tracked by unique id, never by name, so saving
 * the same name/amount twice works. Delete recomputes the balance and
 * brings the empty text back. Working apps are untouched: if the app
 * renders the entry, the shim does nothing.
 *
 * Round-4 (2026-12-27, exact served /s/test-expense-*): the app script
 * itself was syntax-dead (`.replace(>g, "&gt;")` — the Workers runtime
 * bans the Function constructor, so the syntax gate silently passed),
 * so NO native submit handler ever ran and nothing called
 * preventDefault. The browser performed a default form navigation and
 * unloaded the page before this shim's setTimeout(0) check could save
 * or render — local fake-DOM tests passed because they dispatched
 * submit without default navigation. Fix: for JS-app forms (no
 * external action) the shim preventDefaults in the capture phase
 * (native handlers still run — preventDefault does not stop
 * propagation) and persists the entry synchronously, removing it
 * again if the app renders the entry itself.
 */

export const FORM_REPAIR_ID = "noquit-form-repair";

const REPAIR_SCRIPT =
  `<script id="${FORM_REPAIR_ID}">(function(){if(window.__nqFormRepair)return;window.__nqFormRepair=1;` +
  `var KEY="__nqai_repair_entries__:"+location.pathname+":"+document.title;` +
  `var counter=0;` +
  `function loadState(){try{var v=JSON.parse(localStorage.getItem(KEY)||"null");if(Array.isArray(v))return{base:null,entries:v};if(v&&Array.isArray(v.entries))return{base:(typeof v.base==="number"?v.base:null),entries:v.entries}}catch(e){}return{base:null,entries:[]}}` +
  `function saveState(s){try{if(!s.entries.length&&s.base===null)localStorage.removeItem(KEY);else localStorage.setItem(KEY,JSON.stringify(s))}catch(e){}}` +
  `function all(){try{return Array.prototype.slice.call(document.querySelectorAll("*"))}catch(e){return[]}}` +
  `function text(el){return ((el&&(el.innerText||el.textContent))||"").trim()}` +
  `function ident(el){return ((el.id||"")+" "+(typeof el.className==="string"?el.className:"")).toLowerCase()}` +
  `function inRepair(el){var n=el;while(n){if(n.getAttribute&&n.getAttribute("data-nq-repair"))return true;n=n.parentNode}return false}` +
  `function listEl(){var best=null,bestScore=-1;all().forEach(function(el){var tag=(el.tagName||"").toUpperCase();if(tag==="SELECT"||tag==="DATALIST"||tag==="INPUT"||tag==="FORM"||tag==="BUTTON"||tag==="OPTION"||tag==="SCRIPT"||tag==="STYLE")return;if(inRepair(el))return;var id=ident(el);var score=0;if(/history/.test(id))score+=4;if(/entries|records/.test(id))score+=3;if(/list/.test(id))score+=2;if(tag==="UL"||tag==="OL"||tag==="TBODY")score+=2;if(!score)return;if(/koi|abhi tak|no entries|nothing|empty/i.test(text(el)))score+=1;if(score>bestScore){bestScore=score;best=el}});if(best)return best;return document.querySelector("tbody,ul,ol")}` +
  `function parseNum(t){var m=String(t||"").match(/-?[\\d,]+(?:\\.\\d+)?/);if(!m)return null;var n=parseFloat(m[0].replace(/,/g,""));return isNaN(n)?null:n}` +
  `function balanceEls(){var list=listEl();var cands=all().filter(function(el){var tag=(el.tagName||"").toUpperCase();if(tag==="INPUT"||tag==="SELECT"||tag==="BUTTON"||tag==="FORM"||tag==="SCRIPT"||tag==="STYLE"||tag==="OPTION")return false;if(inRepair(el))return false;if(list&&list.contains&&list.contains(el))return false;var t=text(el);if(!t||t.length>80||parseNum(t)===null)return false;var id=ident(el);var parentText=el.parentNode?text(el.parentNode):"";var label=t+" "+parentText.slice(0,120);if(/spent|kharcha total|total kharcha|total expense|total income/i.test(label)&&!/balance|baqaya|remaining/i.test(label))return false;if(/balance|baqaya|remaining/.test(id))return true;if(/balance|baqaya|remaining|kul balance/i.test(t))return true;if(/^(aed|rs\\.?|pkr|\\$|€|£)?\\s*-?[\\d,]+(\\.\\d+)?$/i.test(t)&&/balance|baqaya|remaining|kul/i.test(parentText))return true;if(/total/.test(id)&&/balance|baqaya|remaining|kul/i.test(label))return true;return false});return cands.filter(function(el){return !cands.some(function(o){return o!==el&&el.contains&&el.contains(o)})})}` +
  `function captureBase(state){if(state.base!==null)return;var els=balanceEls();if(!els.length)return;els.sort(function(a,b){return text(a).length-text(b).length});state.base=parseNum(text(els[0]))}` +
  `function applyBalance(state){if(state.base===null)return;var total=state.base;state.entries.forEach(function(e){total+=(e.dir||0)*(e.amount||0)});var fmt=(Math.round(total*100)/100).toLocaleString("en-US");balanceEls().forEach(function(el){var t=el.innerText||el.textContent||"";var m=t.match(/-?[\\d,]+(?:\\.\\d+)?/);if(m)el.innerText=t.replace(m[0],fmt)})}` +
  `var EMPTY_RE=/koi|abhi tak|no entries|no records|nothing|empty|none yet|nahi kiya|nahi hai/i;` +
  `function emptyEls(list){if(!list)return[];return all().filter(function(el){if(el===list||inRepair(el))return false;if(!(list.contains&&list.contains(el)))return false;var t=text(el);return t.length>0&&t.length<120&&EMPTY_RE.test(t)&&parseNum(t)===null}).filter(function(el,idx,arr){return !arr.some(function(o){return o!==el&&el.contains&&el.contains(o)})})}` +
  `function repairBox(list){var box=null;Array.prototype.forEach.call(list.children||[],function(c){if(c.getAttribute&&c.getAttribute("data-nq-repair"))box=c});if(!box){box=document.createElement(list.tagName==="TBODY"?"tr":"div");box.setAttribute("data-nq-repair","box");list.appendChild(box)}return box}` +
  `function renderAll(){var state=loadState();var list=listEl();if(!list)return;var box=repairBox(list);box.innerHTML="";state.entries.forEach(function(entry){var row=document.createElement("div");row.setAttribute("data-nq-repair","row");row.style.cssText="display:flex;justify-content:space-between;gap:8px;padding:8px 4px;list-style:none";var label=document.createElement("span");label.textContent=entry.name+(entry.amount?" — "+entry.amount:"");var del=document.createElement("button");del.type="button";del.textContent="\\u00d7";del.setAttribute("aria-label","Delete");del.style.cssText="background:none;border:none;color:#b91c1c;font-size:16px;cursor:pointer";del.onclick=function(){var s=loadState();s.entries=s.entries.filter(function(x){return x.id!==entry.id});saveState(s);renderAll()};row.appendChild(label);row.appendChild(del);box.appendChild(row)});emptyEls(list).forEach(function(el){if(state.entries.length){el.style.display="none";el.setAttribute("data-nq-empty-hidden","1")}else if(el.getAttribute("data-nq-empty-hidden")){el.style.display="";el.removeAttribute("data-nq-empty-hidden")}});applyBalance(state)}` +
  `function nativeRendered(entry){var list=listEl();if(!list)return false;var everything=all();var rows=everything.filter(function(el){if(el===list||inRepair(el))return false;if(!(list.contains&&list.contains(el)))return false;var tag=(el.tagName||"").toUpperCase();if(tag!=="LI"&&tag!=="TR"&&tag!=="DIV"&&tag!=="P")return false;return !everything.some(function(o){return o!==el&&el.contains&&el.contains(o)&&inRepair(o)})});return rows.some(function(el){var t=text(el);if(t.indexOf(entry.name)===-1)return false;if(!entry.amount)return true;var amt=String(entry.amount);var fmt=Number(entry.amount).toLocaleString("en-US");return t.indexOf(amt)!==-1||t.indexOf(fmt)!==-1})}` +
  `function direction(form){var t=((form&&text(form))||"")+" "+document.title+" "+text(document.querySelector("h1"));if(/expense|kharcha|kharch|spend|spent|خرچ/i.test(t))return -1;if(/income|aamdani|salary|earning|آمدنی/i.test(t))return 1;return 0}` +
  `var lastSig="",lastAt=0;function capture(form){if(!form||!form.querySelectorAll)return;var name="",category="",amount=0;form.querySelectorAll("input,textarea,select").forEach(function(inp){var type=(inp.type||"text").toLowerCase();if(type==="submit"||type==="button"||type==="hidden"||type==="checkbox"||type==="radio")return;var v=String(inp.value||"").trim();if(!v)return;var num=parseFloat(v.replace(/,/g,""));var hint=((inp.id||"")+" "+(inp.placeholder||"")+" "+(inp.name||"")).toLowerCase();var looksAmount=type==="number"||/amount|raqam|price|rs|paisa|money/.test(hint);if(looksAmount&&!isNaN(num)&&!amount){amount=num;return}if((inp.tagName||"").toUpperCase()==="SELECT"||/category|type|qisam/.test(hint)){if(!category&&isNaN(num))category=v;return}if(!name&&v.length>=2&&isNaN(num)){name=v;return}if(!amount&&!isNaN(num)&&/^\\d/.test(v))amount=num});var label=name||category;if(!label)return false;if(category&&name&&label.indexOf(category)===-1)label=category+" — "+name;var sig=label+"|"+amount;var now=Date.now();if(sig===lastSig&&now-lastAt<500)return true;lastSig=sig;lastAt=now;var entry={id:"r"+now+"-"+(++counter),name:label,amount:amount,dir:direction(form),at:now};var state=loadState();captureBase(state);state.entries.push(entry);saveState(state);var rendered=false;function undo(){var s=loadState();s.entries=s.entries.filter(function(x){return x.id!==entry.id});if(!s.entries.length&&!rendered)s.base=null;saveState(s);if(rendered)renderAll()}setTimeout(function(){if(nativeRendered(entry)){undo();return}rendered=true;renderAll();setTimeout(function(){if(nativeRendered(entry))undo()},250)},0);return true}` +
  `function jsForm(form){try{var a=form&&form.getAttribute?String(form.getAttribute("action")||"").trim():"";if(!a||a==="#"||/^javascript:/i.test(a))return true;var u=new URL(a,location.href);return u.origin===location.origin&&u.pathname===location.pathname}catch(e){return true}}` +
  `document.addEventListener("submit",function(ev){if(capture(ev.target)&&jsForm(ev.target)&&ev.preventDefault)ev.preventDefault()},true);` +
  `document.addEventListener("click",function(ev){var b=ev.target&&ev.target.closest?ev.target.closest("button"):null;if(!b||!b.form)return;if((b.type||"").toLowerCase()==="submit")return;if(/save|add|shamil|submit|jama/i.test(b.innerText||""))capture(b.form)},true);` +
  `function restore(){if(loadState().entries.length)renderAll()}` +
  `if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",function(){restore();setTimeout(restore,350);setTimeout(restore,1200)});else{restore();setTimeout(restore,350);setTimeout(restore,1200)}` +
  `})();</` +
  `script>`;

/**
 * Inject the repair shim into a generated form app (idempotent). Apps
 * without a form are returned unchanged. Runs at save time and again at
 * /s/ serve time via sanitizeProjectHtml, so already-published broken
 * form apps heal without a rebuild.
 *
 * Round-3 note: an older shim already baked into a saved app must be
 * replaced, not kept — serve-time sanitize runs on every /s/ load, so
 * swapping the old script block for the current one heals published
 * apps (e.g. /s/test-expense-*) without touching their saved HTML.
 */
export function repairFormAppHtml(html: string): string {
  if (!html) return html;
  if (html.includes(FORM_REPAIR_ID)) {
    return html.replace(
      new RegExp(`<script id="${FORM_REPAIR_ID}">[\\s\\S]*?</script>`, "i"),
      REPAIR_SCRIPT,
    );
  }
  if (!/<form\b/i.test(html)) return html;
  if (/<\/body\s*>/i.test(html)) return html.replace(/<\/body\s*>/i, `${REPAIR_SCRIPT}</body>`);
  return html + REPAIR_SCRIPT;
}
