const SAFE_IMAGE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

/** A project/build request with an attachment means the real attachment belongs in the build. */
export function shouldUseProjectImage(request: string) {
  const project = /\b(project|web ?site|webpage|web ?app|landing page|page|app)\b/i.test(request);
  const action = /\b(build|create|make|edit|change|add|use|include|insert|place|put)\b|bana|bna|lagao|lagana|laga\s+do|daal|shamil/i.test(request);
  return project && action;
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
