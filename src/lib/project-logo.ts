/** Exact user image bytes are embedded so private previews/downloads never need a public bucket. */

const IMG_TAG = /<img\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi;

function attr(tag: string, name: string) {
  const match = tag.match(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
  return match ? match[1] ?? match[2] ?? match[3] : undefined;
}

/** Point an <img> at the exact uploaded bytes, dropping any srcset that would override src. */
function setSrc(tag: string, image: string) {
  const noSrcset = tag.replace(/\s+srcset\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  if (/\bsrc\s*=/i.test(noSrcset)) {
    return noSrcset.replace(/\bsrc\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/i, () => `src="${image}"`);
  }
  return noSrcset.replace(/<img/i, () => `<img src="${image}"`);
}

function isInjectedLogo(tag: string) {
  return attr(tag, 'data-project-logo') !== undefined || attr(tag, 'alt') === 'Project logo';
}

function isLogoish(tag: string) {
  const label = [attr(tag, 'id'), attr(tag, 'class'), attr(tag, 'alt'), attr(tag, 'title')]
    .filter(Boolean)
    .join(' ');
  if (/logo|brand|favicon/i.test(label)) return true;
  const src = attr(tag, 'src') ?? '';
  return /(^|[/_-])logo([._/-]|$)/i.test(src);
}

/**
 * A src that cannot show the user's logo in a saved single-file site: empty,
 * a placeholder token, a fake/truncated data URI the model invented, a blob:
 * URL from its own session, or a relative file that does not exist.
 */
function isPlaceholderSrc(src: string | undefined, image: string) {
  if (src === undefined) return true;
  const value = src.trim();
  if (!value || value === '#' || /^(about:blank|undefined|null)$/i.test(value)) return true;
  if (/placeholder|PROJECT_LOGO/i.test(value)) return true;
  if (value === image) return false;
  if (/^(data:|blob:)/i.test(value)) return true;
  return !/^(https?:)?\/\//i.test(value);
}

export function applyProjectLogo(html: string, image: string | undefined) {
  if (!image) return html;
  const safe = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(image);
  if (!safe) throw new Error('Invalid project logo');
  let result = html.replaceAll('PROJECT_LOGO_URL', () => image);

  // The model often writes its own placeholder logo tag instead of
  // PROJECT_LOGO_URL: <img id="shopLogo" src="">, a fake data URI, or a
  // brand img with no "logo" word at all (<img src="" alt="ShopKart"> in the
  // header, a relative src in the footer). Those rendered as broken icons
  // while a second logo was injected above the header. Repair every
  // logo-ish img, plus the first placeholder img in each header/nav/footer
  // that has no logo-ish img, so the real logo sits in the header itself.
  const sections = [...result.matchAll(/<(header|nav|footer)\b[^>]*>[\s\S]*?<\/\1>/gi)].map((m) => ({
    start: m.index,
    end: m.index + m[0].length,
  }));
  const imgs = [...result.matchAll(IMG_TAG)].map((m) => ({ tag: m[0], index: m.index }));
  const repair = new Set<number>();
  for (const { tag, index } of imgs) {
    if (!isInjectedLogo(tag) && isLogoish(tag)) repair.add(index);
  }
  for (const section of sections) {
    const inside = imgs.filter(({ index }) => index >= section.start && index < section.end);
    if (inside.some(({ index }) => repair.has(index))) continue;
    const placeholder = inside.find(
      ({ tag }) => !isInjectedLogo(tag) && isPlaceholderSrc(attr(tag, 'src'), image),
    );
    if (placeholder) repair.add(placeholder.index);
  }
  result = result.replace(IMG_TAG, (tag, offset: number) =>
    repair.has(offset) ? setSrc(tag, image) : tag,
  );

  // Dedupe logos injected by an earlier apply (mirror writes): if a real
  // header/footer logo now exists, the injected copy above the header goes.
  const hasRealLogo = [...result.matchAll(IMG_TAG)].some(
    (m) => !isInjectedLogo(m[0]) && attr(m[0], 'src') === image,
  );
  let keptInjected = false;
  result = result.replace(IMG_TAG, (tag) => {
    if (!isInjectedLogo(tag)) return tag;
    if (hasRealLogo || keptInjected) return '';
    keptInjected = true;
    return setSrc(tag, image);
  });

  const icon = `<link rel="icon" href="${image}">`;
  if (!result.includes(`href="${image}"`) && !result.includes(`href='${image}'`)) {
    if (/<link\b[^>]*\brel\s*=\s*["'][^"']*icon[^"']*["'][^>]*>/i.test(result)) {
      result = result.replace(/<link\b[^>]*\brel\s*=\s*["'][^"']*icon[^"']*["'][^>]*>/i, () => icon);
    } else {
      result = /<\/head>/i.test(result)
        ? result.replace(/<\/head>/i, () => `${icon}</head>`)
        : icon + result;
    }
  }

  const hasLogoImg = [...result.matchAll(IMG_TAG)].some((m) => attr(m[0], 'src') === image);
  if (!hasLogoImg) {
    const logo = `<img src="${image}" alt="Project logo" data-project-logo="1" width="48" height="48" style="object-fit:contain" />`;
    if (/<header\b[^>]*>/i.test(result)) {
      result = result.replace(/<header\b[^>]*>/i, (open) => `${open}${logo}`);
    } else if (/<body\b[^>]*>/i.test(result)) {
      result = result.replace(/<body\b[^>]*>/i, (open) => `${open}<header>${logo}</header>`);
    } else {
      result = `<header>${logo}</header>${result}`;
    }
  }
  return result;
}
