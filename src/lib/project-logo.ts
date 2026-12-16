/** Exact user image bytes are embedded so private previews/downloads never need a public bucket. */
export function applyProjectLogo(html: string, image: string | undefined) {
  if (!image) return html;
  const safe = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(image);
  if (!safe) throw new Error('Invalid project logo');
  let result = html.replaceAll('PROJECT_LOGO_URL', image);
  const icon = `<link rel="icon" href="${image}">`;
  result = /<\/head>/i.test(result) ? result.replace(/<\/head>/i, `${icon}</head>`) : icon + result;
  if (!result.includes(`src="${image}"`) && !result.includes(`src='${image}'`)) {
    const logo = `<img src="${image}" alt="Project logo" width="48" height="48" style="object-fit:contain" />`;
    if (/<header\b[^>]*>/i.test(result)) result = result.replace(/<header\b[^>]*>/i, `$&${logo}`);
    else if (/<body\b[^>]*>/i.test(result)) result = result.replace(/<body\b[^>]*>/i, `$&<header>${logo}</header>`);
    else result = `<header>${logo}</header>${result}`;
  }
  return result;
}
