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
  if (mentionsLogo(request)) return { logo: taskImages[0] ?? images[0] };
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
