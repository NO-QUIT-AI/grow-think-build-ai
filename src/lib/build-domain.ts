/** Own-domain setup for a published build: a domain bought elsewhere forwards to the build's public link. */
export type DomainCheck = "connected" | "not_pointing" | "unreachable" | "not_published" | "no_domain";

export function normalizeDomain(input: string) {
  const d = input.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "");
  return /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(d) && d.length <= 253 && !/(^|\.)(noquitai\.com|lovable\.app|lovable\.dev)$/.test(d) ? d : null;
}

/** True when a forwarding address (or a masked-forwarding page) leads to this build and no other. */
export function pointsToBuild(target: string, subdomain: string) {
  const t = target.toLowerCase();
  return new RegExp(`(^|[/"'=\\s])(https?:)?//(www\\.)?noquitai\\.com/s/${subdomain}([/"'?#\\s]|$)`).test(t)
    || new RegExp(`(^|[/"'=\\s])(https?:)?//${subdomain}\\.noquitai\\.com([/"'?#\\s]|$)`).test(t);
}
