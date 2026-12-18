const SAFE_IMAGE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

/** A project/build request with an attachment means the real attachment belongs in the build. */
export function shouldUseProjectImage(request: string) {
  const project = /\b(project|web ?site|webpage|web ?app|landing page|page|app)\b|ویب ?سائٹ|ایپ|پیج/i.test(request);
  const action = /\b(build|create|make|edit|change|add|use|include|insert|place|put)\b|bana|bna|lagao|lagana|laga\s+do|daal|shamil|لگا|بناؤ|بنا دو|شامل/i.test(request);
  return project && action;
}

export function mentionsLogo(request: string) {
  return /logo|favicon|لوگو|लोगो/i.test(request);
}

/**
 * The user is pointing at a logo they already have ("mera logo laga do",
 * "yeh wala logo use karo", "attached logo") rather than asking for a new
 * one to be created. Only then may an attachment be treated as their exact
 * logo. A plain creation request — the "Create a logo for my shop" chip —
 * must never claim an earlier, unrelated photo (e.g. a screenshot sent for
 * analysis) as the logo, and must be free to generate a new one.
 */
export function wantsExistingLogo(request: string) {
  if (!mentionsLogo(request)) return false;
  // Possessive must sit close to "logo" ("meri dukaan ka logo"), so that
  // "meri shop ke liye logo banao" (make a logo FOR my shop) stays creation.
  return /\b(my|mera|meri|yeh|ye|yehi|isi|this|that|same|attached|uploaded|existing)\s+(?:\S+\s+){0,2}(logo|favicon)\b|\b(logo|favicon)\s+(wala|wali)\b|\b(logo|favicon)\b[^.]{0,40}\b(laga|lagao|lagana|use|attach|header)\b|میرا\s*لوگو|لوگو\s*(لگا|لگاؤ)|मेरा\s*लोगो/i.test(request);
}

type AssetMessage = { role: string; parts?: readonly { type: string; url?: string }[] };

function fileUrls(messages: readonly AssetMessage[]) {
  return messages.flatMap(m => m.role === "user" ? m.parts ?? [] : [])
    .filter(p => p.type === "file" && typeof p.url === "string")
    .map(p => p.url as string);
}

/**
 * Pick the uploaded asset for this build. Users often send the logo in one
 * message ("ye mera logo hai") and ask for the website in the next, so when
 * the current task has no attachment, fall back to the most recent uploaded
 * image in the conversation — but only when the request actually asks for a
 * logo or for the picture to be placed in a project, so stale attachments
 * never leak into unrelated builds.
 */
export function pickProjectAsset(taskMessages: readonly AssetMessage[], history: readonly AssetMessage[], request: string) {
  const taskImages = fileUrls(taskMessages);
  const fallback = taskImages.length ? [] : fileUrls(history).slice(-1);
  const images = taskImages.length ? taskImages : fallback;
  if (!images.length) return {};
  // Latest attachment wins: a re-sent/corrected logo supersedes the first.
  if (wantsExistingLogo(request)) return { logo: images.at(-1) };
  // A logo attached in this very task for a website/build is theirs to use,
  // even without "mera/my" wording ("website banao, logo ke sath").
  if (mentionsLogo(request) && taskImages.length && shouldUseProjectImage(request)) {
    return { logo: taskImages.at(-1) };
  }
  // "Create a logo…" with a photo attached for reference is a creation
  // request, not permission to reuse that photo as the finished logo.
  if (mentionsLogo(request)) return {};
  if (shouldUseProjectImage(request)) return { image: images.at(-1) };
  return {};
}

/** Preserve the uploaded bytes and guarantee a visible image even if the model omits the placeholder. */
export function applyProjectImage(html: string, image: string | undefined) {
  if (!image) return html;
  if (!SAFE_IMAGE.test(image)) throw new Error("Invalid project image");
  const result = html.replaceAll("PROJECT_IMAGE_URL", image);
  if (result.includes(`src="${image}"`) || result.includes(`src='${image}'`)) return result;
  const tag = `<img src="${image}" alt="User uploaded project image" width="1200" height="900" fetchpriority="high" style="display:block;width:100%;max-width:1200px;height:auto;max-height:70vh;object-fit:contain;margin:0 auto" />`;
  if (/<main\b[^>]*>/i.test(result)) return result.replace(/<main\b[^>]*>/i, `$&${tag}`);
  if (/<body\b[^>]*>/i.test(result)) return result.replace(/<body\b[^>]*>/i, `$&${tag}`);
  return tag + result;
}
