/**
 * PWA install for generated websites (/s/<slug>).
 * Serve-time injection (like site-inbox/site-storage): manifest link,
 * theme/apple meta, and an "Install app" pill. The manifest + icon are
 * served by the same /s route (?manifest=1 / ?icon=1) so no extra route
 * or storage is needed. Note: /s pages are sandboxed (opaque origin),
 * so some browsers will not fire beforeinstallprompt there; the pill
 * then shows Add-to-Home-Screen instructions instead. Never add
 * allow-same-origin to make install prompts fire — token safety first.
 */
const cleanSlug = (s: string) => s.toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 80);

export function extractSiteTitle(html: string, fallback: string): string {
  const m = html.match(/<title[^>]*>([^<]{1,120})<\/title>/i);
  const title = (m?.[1] ?? "")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, " ").trim();
  return (title || fallback).slice(0, 60);
}

export function buildSiteManifest(subdomain: string, title: string) {
  const slug = cleanSlug(subdomain);
  const name = title.slice(0, 60) || slug;
  return {
    name,
    short_name: name.slice(0, 24),
    start_url: `/s/${slug}`,
    scope: `/s/${slug}`,
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#0f766e",
    icons: [
      { src: `/s/${slug}?icon=192`, sizes: "192x192", type: "image/svg+xml", purpose: "any" },
      { src: `/s/${slug}?icon=512`, sizes: "512x512", type: "image/svg+xml", purpose: "any maskable" },
    ],
  };
}

export function siteIconSvg(title: string): string {
  const letter = (title.trim().match(/[A-Za-z0-9]/)?.[0] ?? "N").toUpperCase();
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="96" fill="#0f766e"/><text x="50%" y="54%" font-family="system-ui,sans-serif" font-size="280" font-weight="700" fill="#ffffff" text-anchor="middle" dominant-baseline="middle">${letter}</text></svg>`;
}

export function injectSitePwa(html: string, subdomain: string): string {
  if (html.includes("data-nqai-pwa")) return html;
  const slug = cleanSlug(subdomain);
  if (!slug) return html;
  const title = extractSiteTitle(html, slug);
  const esc = title.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  const head = `<link data-nqai-pwa rel="manifest" href="/s/${slug}?manifest=1"><meta name="theme-color" content="#0f766e"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="${esc}"><link rel="apple-touch-icon" href="/s/${slug}?icon=192">`;
  let out = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, `${head}</head>`) : head + html;
  const script = `<script data-nqai-pwa>(function(){try{if(window.matchMedia&&matchMedia('(display-mode: standalone)').matches)return;var deferred=null;addEventListener('beforeinstallprompt',function(e){e.preventDefault();deferred=e;show();});function show(){if(document.getElementById('nqai-install'))return;var b=document.createElement('button');b.id='nqai-install';b.textContent='📲 Install app';b.style.cssText='position:fixed;right:12px;bottom:64px;z-index:2147483000;background:#0f766e;color:#fff;border:0;border-radius:999px;padding:10px 16px;font:600 14px system-ui;box-shadow:0 4px 16px rgba(0,0,0,.25);cursor:pointer';b.onclick=function(){if(deferred){deferred.prompt();deferred=null;b.remove();}else{alert('Phone par install karne ke liye browser menu (⋮) kholo, phir "Add to Home Screen" / "Install app" dabao.');}};document.body.appendChild(b);}if(document.readyState==='loading')addEventListener('DOMContentLoaded',function(){setTimeout(show,2500)});else setTimeout(show,2500);}catch(e){}})();</script>`;
  out = /<\/body>/i.test(out) ? out.replace(/<\/body>/i, `${script}</body>`) : out + script;
  return out;
}
