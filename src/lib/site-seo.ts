/** SEO + share-card for generated /s/ sites: serve-time meta, idempotent. */
const esc=(s:string)=>s.replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;");
export function injectSiteSeo(html:string, subdomain:string):string{
  if(html.includes("data-nq-seo")) return html;
  const title=(html.match(/<title>([^<]+)<\/title>/i)?.[1]||subdomain).trim().slice(0,80);
  const desc=(html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)/i)?.[1]||`${title} — NO QUIT AI se bani website`).slice(0,160);
  const url=`https://noquitai.com/s/${subdomain}`;
  const img=`https://noquitai.com/s/${subdomain}?icon=1`;
  const tags=`<meta data-nq-seo name="description" content="${esc(desc)}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="website"><meta property="og:url" content="${url}"><meta property="og:image" content="${img}"><meta name="twitter:card" content="summary"><link rel="canonical" href="${url}">`;
  return html.includes("</head>")?html.replace("</head>",tags+"</head>"):tags+html;
}
