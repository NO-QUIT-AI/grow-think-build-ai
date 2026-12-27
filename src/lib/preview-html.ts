// Safe preview HTML for sandboxed iframes (Studio Live Preview, Project Card).
//
// Generated apps save form data to localStorage, but a sandboxed iframe
// WITHOUT allow-same-origin throws a SecurityError on any localStorage
// access. That one throw killed the whole inline script: blank white
// preview on open and a dead Save button (live self-test 2026-12-27).
// Adding allow-same-origin would expose the app's login tokens to generated
// code, so instead we inject an in-memory storage shim BEFORE the app's own
// scripts run. Preview data then saves for the session; the published /s/
// page keeps its permanent per-visitor server storage.

import { repairFormAppHtml } from "./form-app-repair";

const SHIM = `<script>(function(){try{var t="__nqai_probe__";window.localStorage.setItem(t,"1");window.localStorage.removeItem(t);return}catch(e){}var m={};var s={getItem:function(k){return Object.prototype.hasOwnProperty.call(m,k)?m[k]:null},setItem:function(k,v){m[k]=String(v)},removeItem:function(k){delete m[k]},clear:function(){m={}},key:function(i){return Object.keys(m)[i]||null}};Object.defineProperty(s,"length",{get:function(){return Object.keys(m).length}});try{Object.defineProperty(window,"localStorage",{value:s,configurable:true})}catch(e){}try{Object.defineProperty(window,"sessionStorage",{value:s,configurable:true})}catch(e){}})();</script>`;

/** Inject the storage shim as the first script in <head> (or document start). */
export function previewHtml(html: string): string {
  if (!html) return html;
  // Form-app repair also runs in preview (toast-but-no-render safety net);
  // repairFormAppHtml is idempotent and form-only.
  const repaired = repairFormAppHtml(html);
  if (repaired.includes("__nqai_probe__")) return repaired;
  const head = repaired.match(/<head\b[^>]*>/i);
  if (head?.index !== undefined) {
    const at = head.index + head[0].length;
    return repaired.slice(0, at) + SHIM + repaired.slice(at);
  }
  const body = repaired.match(/<body\b[^>]*>/i);
  if (body?.index !== undefined) {
    const at = body.index + body[0].length;
    return repaired.slice(0, at) + SHIM + repaired.slice(at);
  }
  return SHIM + repaired;
}
