/**
 * Sanitize model-generated single-file project HTML before saving.
 *
 * Fixes seen live (AuraBistro, 2026-12-20): the model emitted a chunk of
 * minified CSS as visible body text (no <style> around it) and the layout
 * rendered at half width on phones. This pass:
 *  - moves leaked CSS text back into a real <style> in <head>,
 *  - unescapes &lt;style&gt;...&lt;/style&gt; blocks,
 *  - forces a correct mobile viewport meta,
 *  - injects a small responsive guard so sections use the full width.
 * Legit text and <script> contents are left untouched.
 */

import { repairFormAppHtml } from "./form-app-repair";

const GUARD_ID = "noquit-responsive-guard";
const GUARD_CSS = [
  // overflow-x:hidden on html/body makes overflow-y compute to auto,
  // trapping document scroll on phones (Rider Hisab, 2026-12-21: hard
  // scrolling, page would not go down). clip prevents sideways overflow
  // without creating a scroll container; overscroll contain/none from
  // generated CSS is overridden so pull/scroll reaches the document.
  "html,body{width:100%;max-width:100%;overflow-x:clip!important;overscroll-behavior-y:auto!important}",
  "body{margin:0;-webkit-overflow-scrolling:touch}",
  "*,*::before,*::after{box-sizing:border-box}",
  "img,video,iframe,canvas,svg{max-width:100%}",
  "img,video{height:auto}",
  "table{max-width:100%}",
  "@media (max-width:720px){",
  "body{display:block!important}",
  "main,section,header,footer,nav,article,aside,form{width:100%!important;max-width:100%!important;float:none!important}",
  ".container,.wrap,.wrapper,.inner,.content{width:100%!important;max-width:100%!important}",
  '[class*="grid"]{grid-template-columns:1fr!important}',
  "h1{font-size:clamp(28px,9vw,44px)!important}",
  "}",
  // Reveal-on-scroll sections start opacity:0 and only appear when the
  // page script runs; if that script breaks the whole body stays blank
  // (Aura Bistro live, 2026-12-20). Force them visible.
  ".reveal,.fade-in,.fade-up,.scroll-reveal,[data-aos],[data-reveal]{opacity:1!important;visibility:visible!important;transform:none!important}",
].join("");

const RESCUE_ID = "noquit-visibility-rescue";
// Tab/page apps hide every .page until JS activates one; a dead script
// leaves header-only blank body. This separate script only acts when no
// main/section content is visible, then shows the first page.
const RESCUE_SCRIPT =
  `<script id="${RESCUE_ID}">(function(){function vis(el){var r=el.getBoundingClientRect(),s=getComputedStyle(el);return r.height>40&&s.display!=="none"&&s.visibility!=="hidden"&&parseFloat(s.opacity)>0.05&&(el.innerText||"").trim().length>20}function rescue(){try{var secs=[].slice.call(document.querySelectorAll("main,section,article"));if(secs.some(vis))return;document.querySelectorAll(".reveal,.fade-in,.fade-up,[data-aos],[data-reveal]").forEach(function(el){el.classList.add("visible","show","active");el.style.opacity="1";el.style.visibility="visible"});var pages=[].slice.call(document.querySelectorAll(".page,.tab-page,.view,[data-page],main>div,main>section"));var first=pages.filter(function(el){return (el.innerText||"").trim().length>20})[0];if(first){first.classList.add("active","show","visible");first.style.display="block";first.style.opacity="1";first.style.visibility="visible"}}catch(e){}}if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",function(){setTimeout(rescue,600)});else setTimeout(rescue,600)})();</` + `script>`;

const STORAGE_ID = "noquit-storage-shim";
// Published /s/ pages run sandboxed with an opaque origin (deliberately:
// generated scripts must never read the logged-in user's app token), so
// real localStorage throws and generated apps silently lost all data on
// refresh (Rider Hisab, 2026-12-21). Hash-only persistence then lost data
// again when the plain link was reopened (Rider Hisab, 2026-12-24).
// Permanent fix: the server injects __NQ_STORAGE_CONFIG__ (visitor token
// from an HttpOnly cookie + that visitor's saved state, see
// src/lib/site-storage.ts). This shim, first in <head>, restores the
// saved localStorage KV and app hash state (e.g. #data=...) synchronously
// before generated scripts run, then saves every change back to
// /api/public/site-storage. The save stays until the visitor taps the
// injected "Delete saved data" button. A copied hash link still wins
// over the server copy. Without config (preview/migration pending) it
// falls back to hash-only. allow-same-origin must NOT be added instead
// (token theft). Limits: ~120k chars per visitor per site.
const STORAGE_SCRIPT =
  `<script id="${STORAGE_ID}">(function(){var CFG=(typeof __NQ_STORAGE_CONFIG__!=="undefined"?__NQ_STORAGE_CONFIG__:null);` +
  `var nativeOK=false;try{localStorage.setItem("__nq_t__","1");localStorage.removeItem("__nq_t__");nativeOK=true}catch(e){}` +
  `var K="nqstore=",data={},hasSaved=!!(CFG&&CFG.saved&&(CFG.saved.hash||Object.keys(CFG.saved.kv||{}).length));` +
  `function parts(){return location.hash.slice(1).split("&").filter(function(x){return x})}` +
  `function appHash(){return parts().filter(function(x){return x.indexOf(K)!==0}).join("&")}` +
  `function loadHashKv(){try{var p=parts();for(var i=0;i<p.length;i++){if(p[i].indexOf(K)===0){var v=JSON.parse(decodeURIComponent(p[i].slice(K.length)));if(v&&typeof v==="object")data=v}}}catch(e){}}` +
  `function writeHash(){try{var p=parts().filter(function(x){return x.indexOf(K)!==0});var enc=encodeURIComponent(JSON.stringify(data));if(enc.length<=120000&&Object.keys(data).length)p.push(K+enc);var u=p.length?"#"+p.join("&"):location.pathname+location.search;try{history.replaceState(null,"",u)}catch(e){if(p.length)location.hash=u}}catch(e){}}` +
  `loadHashKv();` +
  // Phone in-app browsers may not store the HttpOnly cookie, so every
  // refresh looked like a new visitor and the save was unreachable.
  // Carry the token in the query too: refresh/back keep it, and the
  // server accepts it when the cookie is absent. Fragment-only
  // replaceState by the app preserves the query.
  `if(CFG){try{var qs=new URLSearchParams(location.search);if(qs.get("nqv")!==CFG.token){qs.set("nqv",CFG.token);history.replaceState(null,"",location.pathname+"?"+qs.toString()+location.hash)}}catch(e){}}` +
  `if(CFG&&CFG.saved){var skv=CFG.saved.kv||{};for(var k in skv){if(!(k in data))data[k]=skv[k]}` +
  // A copied link whose hash is only the app's empty default (or a
  // WhatsApp-truncated #data= link) must not hide the server save:
  // booting empty looked like data loss, and the next new entry then
  // overwrote the good save. Non-empty hash links still win.
  `var curHash=appHash();if(CFG.saved.hash&&!emptyish(CFG.saved.hash,{})&&(!curHash||emptyish(curHash,{}))){try{history.replaceState(null,"",location.pathname+location.search+"#"+CFG.saved.hash)}catch(e){location.hash=CFG.saved.hash}}}` +
  `if(nativeOK){try{for(var k2 in data){if(localStorage.getItem(k2)===null)localStorage.setItem(k2,data[k2])}}catch(e){}}else{writeHash()}` +
  `function currentKv(){if(!nativeOK)return data;var out={};try{for(var i=0;i<localStorage.length;i++){var kk=localStorage.key(i);if(kk)out[kk]=localStorage.getItem(kk)}}catch(e){}return out}` +
  `var timer=null,lastSent="",retries=0;` +
  `function emptyish(hash,kv){if(Object.keys(kv).length)return false;if(!hash)return true;var dp=hash.split("&").filter(function(x){return x.indexOf("data=")===0})[0];if(!dp)return false;try{var v=JSON.parse(decodeURIComponent(dp.slice(5)));var walk=function(x){if(Array.isArray(x))return x.length>0||x.some(walk);if(x&&typeof x==="object")return Object.keys(x).some(function(k){return walk(x[k])});return false};return !walk(v)}catch(e){return false}}` +
  `function status(txt,bad){if(!document.body)return;var el=document.getElementById("nq-save-status");if(!el){el=document.createElement("button");el.id="nq-save-status";el.type="button";el.style.cssText="position:fixed;left:10px;bottom:10px;z-index:2147483647;background:#fff;border:1px solid #bbf7d0;border-radius:999px;padding:7px 12px;font:600 12px system-ui;box-shadow:0 2px 10px rgba(0,0,0,.18)";el.onclick=function(){lastSent="";persist()};document.body.appendChild(el)}el.textContent=txt;el.style.color=bad?"#b91c1c":"#15803d";el.style.borderColor=bad?"#fca5a5":"#bbf7d0"}` +
  // text/plain + token in body = CORS simple request, no preflight for
  // phone browsers/bot filters to drop. Status pill proves save on phone.
  `function persist(){if(!CFG)return;var state={kv:currentKv(),hash:appHash()};if(emptyish(state.hash,state.kv))return;var body=JSON.stringify({subdomain:CFG.subdomain,token:CFG.token,state:state});if(body===lastSent||body.length>120000)return;lastSent=body;status("Saving...");try{fetch("https://noquitai.com/api/public/site-storage",{method:"POST",headers:{"content-type":"text/plain;charset=UTF-8"},body:body,keepalive:true}).then(function(r){if(!r.ok)throw 0;hasSaved=true;retries=0;status("\\u2713 Saved");showDelete();showCopyLink()}).catch(function(){lastSent="";if(retries<3){retries++;status("\\u26A0 Not saved, retrying...",true);setTimeout(persist,1500*retries)}else status("\\u26A0 Not saved - tap to retry",true)})}catch(e){lastSent="";status("\\u26A0 Not saved - tap to retry",true)}}` +
  `function beacon(){if(!CFG||!navigator.sendBeacon)return;var state={kv:currentKv(),hash:appHash()};if(emptyish(state.hash,state.kv))return;var body=JSON.stringify({subdomain:CFG.subdomain,token:CFG.token,state:state});if(body===lastSent||body.length>120000)return;try{if(navigator.sendBeacon("https://noquitai.com/api/public/site-storage",new Blob([body],{type:"text/plain;charset=UTF-8"})))lastSent=body}catch(e){}}` +
  `function schedule(){if(!CFG)return;clearTimeout(timer);timer=setTimeout(persist,250)}` +
  // Apps write state via history.replaceState (no hashchange): intercept
  // it so a save starts at once, not up to ~2s later via polling.
  `try{["replaceState","pushState"].forEach(function(m){var orig=history[m];history[m]=function(){var r=orig.apply(history,arguments);schedule();return r}})}catch(e){}` +
  `window.addEventListener("hashchange",function(){loadHashKv();schedule()});` +
  `window.addEventListener("pagehide",function(){clearTimeout(timer);beacon();persist()});` +
  `document.addEventListener("visibilitychange",function(){if(document.visibilityState==="hidden"){clearTimeout(timer);beacon();persist()}});` +
  `var lastHash=appHash(),lastKv=JSON.stringify(currentKv());setInterval(function(){var h=appHash(),kv=JSON.stringify(currentKv());if(h!==lastHash||kv!==lastKv){lastHash=h;lastKv=kv;schedule()}},500);` +
  // Personal saved link (no hash JSON for WhatsApp to truncate, identity
  // in ?nqv=): tap it in WhatsApp/Chrome/any browser and the same save
  // opens. Private — whoever holds it can see/delete the saved data.
  `function showCopyLink(){if(!CFG||!hasSaved||document.getElementById("nq-copy-link")||!document.body)return;var b=document.createElement("button");b.id="nq-copy-link";b.type="button";b.textContent="\\uD83D\\uDD17 Copy my saved link";b.style.cssText="position:fixed;left:10px;bottom:52px;z-index:2147483647;background:#fff;color:#15803d;border:1px solid #bbf7d0;border-radius:999px;padding:7px 12px;font:600 12px system-ui;box-shadow:0 2px 10px rgba(0,0,0,.18)";` +
  `b.onclick=function(){persist();var link=location.protocol+"//"+location.host+location.pathname+"?nqv="+CFG.token;var done=function(){status("\\u2713 Link copied - save it in WhatsApp")};try{navigator.clipboard.writeText(link).then(done,function(){prompt("Copy your personal saved link (private - do not share it publicly). Save it in WhatsApp and open it from there:",link)})}catch(e){prompt("Copy your personal saved link (private - do not share it publicly). Save it in WhatsApp and open it from there:",link)}};document.body.appendChild(b)}` +
  `function showDelete(){if(!CFG||!hasSaved||document.getElementById("nq-delete-saved")||!document.body)return;var b=document.createElement("button");b.id="nq-delete-saved";b.type="button";b.textContent="\\uD83D\\uDDD1 Delete saved data";b.style.cssText="position:fixed;right:10px;bottom:10px;z-index:2147483647;background:#fff;color:#b91c1c;border:1px solid #fca5a5;border-radius:999px;padding:7px 12px;font:600 12px system-ui;box-shadow:0 2px 10px rgba(0,0,0,.18)";` +
  `b.onclick=function(){if(!confirm("Delete saved data from this phone? Your saved hisab/data will be removed. This cannot be undone."))return;b.disabled=true;b.textContent="Deleting...";fetch("https://noquitai.com/api/public/site-storage",{method:"DELETE",headers:{"content-type":"text/plain;charset=UTF-8"},body:JSON.stringify({subdomain:CFG.subdomain,token:CFG.token})}).then(function(r){if(!r.ok)throw 0;data={};hasSaved=false;lastSent="";try{if(nativeOK)localStorage.clear()}catch(e){}try{history.replaceState(null,"",location.pathname+location.search)}catch(e){}alert("Saved data deleted.");location.reload()}).catch(function(){b.disabled=false;b.textContent="\\uD83D\\uDDD1 Delete saved data";alert("Delete failed. Saved data is still there, try again.")})};document.body.appendChild(b)}` +
  `function initUi(){showDelete();showCopyLink();if(CFG&&hasSaved)status("\\u2713 Saved")}if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",initUi);else initUi();` +
  `function make(store,persistLocal){return{getItem:function(k){k=String(k);return Object.prototype.hasOwnProperty.call(store,k)?store[k]:null},setItem:function(k,v){store[String(k)]=String(v);if(persistLocal){writeHash();schedule()}},removeItem:function(k){delete store[String(k)];if(persistLocal){writeHash();schedule()}},clear:function(){for(var k in store)delete store[k];if(persistLocal){writeHash();schedule()}},key:function(i){return Object.keys(store)[i]||null},get length(){return Object.keys(store).length}}}` +
  `if(!nativeOK){try{Object.defineProperty(window,"localStorage",{value:make(data,true),configurable:true})}catch(e){}` +
  `try{Object.defineProperty(window,"sessionStorage",{value:make({},false),configurable:true})}catch(e){}}` +
  `schedule();})();</` +
  `script>`;

const RULE_RE = /[^{}]+\{[^{}]*:[^{}]*\}/g;
const SELECTOR_START =
  /(?:@(?:media|supports|keyframes)[^{]*|[.#:*][\w\-:.#\s,>+~[\]="'()]*|[a-z][\w-]*(?:\s*[.#:][\w-]+)*(?:\s*,\s*[.#a-z:*][\w\-:.#\s,>+~[\]="'()]*)*)\s*\{/;

/** Split a text node into [keptText, leakedCss] when it looks like CSS rules. */
function extractLeakedCss(text: string): [string, string] {
  const rules = text.match(RULE_RE) ?? [];
  if (rules.length < 2) return [text, ""];
  // CSS-ish density: most of the node should be braces/declarations, not prose.
  const braces = (text.match(/[{}]/g) ?? []).length;
  const decls = (text.match(/[a-z-]+\s*:[^;{}]+;/g) ?? []).length;
  if (braces < 4 || decls < 3) return [text, ""];
  const startMatch = SELECTOR_START.exec(text);
  const lastBrace = text.lastIndexOf("}");
  if (!startMatch || lastBrace < startMatch.index) return [text, ""];
  const css = text.slice(startMatch.index, lastBrace + 1).trim();
  const kept = (text.slice(0, startMatch.index) + text.slice(lastBrace + 1)).trim();
  // Only treat as leaked CSS if the extracted part really is rule-shaped.
  if ((css.match(RULE_RE) ?? []).length < 2) return [text, ""];
  return [kept, css];
}

export function sanitizeProjectHtml(raw: string): string {
  let html = raw.trim();
  // Round-4 (2026-12-27, served /s/test-expense-*): the generated
  // escapeHtml was `.replace(>g, "&gt;")` — a dropped regex slash made
  // the whole app script syntax-dead, so no submit handler ever ran.
  // The Workers runtime bans the Function constructor, so the syntax
  // gate could not catch it. Heal the mangled single-char regex
  // pattern at save/serve time so published apps run again.
  html = html.replace(
    /\.replace\(\s*([<>&"'])(gi?)\s*,/g,
    ".replace(/$1/$2,",
  );
  // Strip markdown fences the model sometimes wraps HTML in.
  html = html.replace(/^```(?:html)?\s*/i, "").replace(/\s*```$/, "");
  // Unescape escaped style blocks so the CSS actually applies.
  html = html.replace(
    /&lt;style\b[^&]*?&gt;([\s\S]*?)&lt;\/style\s*&gt;/gi,
    (_m, css: string) =>
      `<style>${css.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")}</style>`,
  );

  // An unclosed <script>/<style> (truncated generation) would leave its
  // JS/CSS as a plain text token, where leaked-CSS extraction can eat it
  // and kill the page. Close them before walking tokens.
  for (const tag of ["script", "style"]) {
    const opens = (html.match(new RegExp(`<${tag}\\b`, "gi")) ?? []).length;
    const closes = (html.match(new RegExp(`</${tag}\\s*>`, "gi")) ?? []).length;
    if (opens > closes) html += `</${tag}>`.repeat(opens - closes);
  }

  // Walk tokens; style/script/pre/code/textarea contents are protected,
  // other text is checked for leaked CSS. Stray unmatched closers are
  // dropped, and a lone "<" in text is kept instead of swallowing a tag.
  const tokenRe =
    /(<style\b[^>]*>[\s\S]*?<\/style\s*>|<script\b[^>]*>[\s\S]*?<\/script\s*>|<(pre|code|textarea)\b[^>]*>[\s\S]*?<\/\2\s*>|<\/?[a-zA-Z][^>]*>|<![^>]*>|[^<]+|<)/gi;
  const leaked: string[] = [];
  let out = "";
  for (const token of html.match(tokenRe) ?? [html]) {
    if (/^<\/(style|script)\s*>$/i.test(token)) continue; // stray closer
    if (token.startsWith("<")) {
      out += token;
    } else {
      const [kept, css] = extractLeakedCss(token);
      if (css) leaked.push(css);
      out += kept;
    }
  }
  html = out;

  // Ensure document structure.
  if (!/<html[\s>]/i.test(html)) {
    html = `<!doctype html><html lang="en"><head></head><body>${html}</body></html>`;
  } else if (!/<!doctype/i.test(html)) {
    html = `<!doctype html>${html}`;
  }
  if (!/<head[\s>]/i.test(html)) {
    html = html.replace(/<html([^>]*)>/i, "<html$1><head></head>");
  }
  if (!/<body[\s>]/i.test(html)) {
    html = html.replace(/<\/head\s*>/i, "</head><body>") + "</body>";
  }

  // Correct viewport (a fixed/desktop width makes phones render half-width).
  const viewport = '<meta name="viewport" content="width=device-width, initial-scale=1">';
  if (/<meta[^>]+name=["']viewport["'][^>]*>/i.test(html)) {
    html = html.replace(/<meta[^>]+name=["']viewport["'][^>]*>/i, viewport);
  } else {
    html = html.replace(/<head([^>]*)>/i, `<head$1>${viewport}`);
  }
  if (!/<meta[^>]+charset/i.test(html)) {
    html = html.replace(/<head([^>]*)>/i, '<head$1><meta charset="utf-8">');
  }

  // Leaked CSS goes into head; guard goes last so it wins on mobile.
  const additions =
    (leaked.length ? `<style data-noquit-recovered-css>${leaked.join("\n")}</style>` : "") +
    (html.includes(GUARD_ID) ? "" : `<style id="${GUARD_ID}">${GUARD_CSS}</style>`);
  if (additions) html = html.replace(/<\/head\s*>/i, `${additions}</head>`);
  // Storage shim first in head so it runs before any generated script
  // touches localStorage. Serve-time sanitizing heals old published
  // projects on next publish without a rebuild.
  if (!html.includes(STORAGE_ID)) {
    html = html.replace(/<head([^>]*)>/i, `<head$1>${STORAGE_SCRIPT}`);
  }
  if (!html.includes(RESCUE_ID)) {
    html = /<\/body\s*>/i.test(html)
      ? html.replace(/<\/body\s*>/i, `${RESCUE_SCRIPT}</body>`)
      : html + RESCUE_SCRIPT;
  }
  // Form-app repair (round-2 retest 2026-12-27): generated Save showed a
  // toast but dropped the entry. Serve-time injection heals already
  // published form apps; the shim only acts when the app itself fails
  // to render a submitted entry.
  return repairFormAppHtml(html);
}
