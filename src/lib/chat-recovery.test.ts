import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convertToModelMessages, type UIMessage } from 'ai';
import { currentTask, repairHistory, canContinueTool, restoreChunks } from './chat-recovery';
import { createChunkAssembler } from './build-chunks';
import { applyProjectLogo } from './project-logo';
import { applyProjectImage, pickProjectAsset, shouldUseProjectImage } from './project-image';
const user = (text: string): UIMessage => ({ id: text, role: 'user', parts: [{ type: 'text', text }] });
test('Continue targets portfolio, not earlier security audit', () => {
  assert.equal(currentTask([user('Security audit'), user('Build complete portfolio website'), user('???'), user('Continue')])[0]?.id, 'Build complete portfolio website');
});
test('interrupted tool call gets a result accepted by provider conversion', async () => {
  const messages: UIMessage[] = [user('Build portfolio'), { id: 'a', role: 'assistant', parts: [{ type: 'tool-build_website', toolCallId: 'call_00', state: 'input-available', input: { name: 'Portfolio', html: '<html>' } }] }];
  const model = await convertToModelMessages(repairHistory(messages));
  assert.equal(model.some(m => m.role === 'tool'), true);
  assert.ok(JSON.stringify(model).includes('interrupted'));
});
test('streaming input with no valid arguments is dropped', async () => {
  const messages: UIMessage[] = [{ id:'a', role:'assistant', parts:[{ type:'tool-build_website', toolCallId:'orphan', state:'input-streaming', input: undefined }] }];
  assert.equal(repairHistory(messages)[0]?.parts.length, 0);
});
test('private build chunks and learning do not exhaust approved plan, privileged tools still require approval', () => {
  assert.equal(canContinueTool('build_website', true), true);
  assert.equal(canContinueTool('save_knowledge', true), true);
  assert.equal(canContinueTool('github_commit', true), false);
  assert.equal(canContinueTool('self_patch', true), false);
  assert.equal(canContinueTool('build_website', false), false);
});
test('Continue reconstructs acknowledged partial code without replaying side effects', () => {
  const a = createChunkAssembler(1000);
  restoreChunks([{ id:'a', role:'assistant', parts:[{ type:'tool-build_website', toolCallId:'c', state:'output-available', input:{html:'<html>',part:1,done:false}, output:{received:1} }] }], a);
  assert.deepEqual(a.add('build','</html>',2,true), {complete:true,content:'<html></html>'});
});
test('logo uses exact uploaded bytes in header and favicon', () => {
  const logo = 'data:image/png;base64,aGVsbG8=';
  const result = applyProjectLogo('<html><head></head><body><header><img src="PROJECT_LOGO_URL"></header></body></html>',logo);
  assert.equal(result.split(logo).length, 3);
  assert.ok(!result.includes('PROJECT_LOGO_URL'));
});
test('unsafe external image references are not accepted as a project logo', () => {
  assert.throws(() => applyProjectLogo('<html/>','https://example.com/other.png'));
});
test('project image placeholder preserves the exact uploaded bytes without making it a favicon', () => {
  const image = 'data:image/png;base64,aGVsbG8=';
  const result = applyProjectImage('<html><head></head><body><main><img src="PROJECT_IMAGE_URL"></main></body></html>', image);
  assert.equal(result.split(image).length, 2);
  assert.ok(!result.includes('PROJECT_IMAGE_URL'));
  assert.ok(!result.includes('rel="icon"'));
});
test('project image is inserted into main when the model omits its placeholder', () => {
  const image = 'data:image/webp;base64,aGVsbG8=';
  const result = applyProjectImage('<html><body><main><h1>Shop</h1></main></body></html>', image);
  assert.ok(result.includes(`<main><img src="${image}"`));
  assert.ok(result.includes('<h1>Shop</h1>'));
});
test('logo uploaded in an earlier message is used when the build is asked later', () => {
  const logo = 'data:image/png;base64,aGVsbG8=';
  const history: UIMessage[] = [
    { id: '1', role: 'user', parts: [{ type: 'text', text: 'Ye mera logo hai' }, { type: 'file', mediaType: 'image/png', url: logo }] },
    { id: '2', role: 'assistant', parts: [{ type: 'text', text: 'Theek hai' }] },
    user('Ab meri shop ki website banao aur mera logo laga do'),
  ];
  const task = currentTask(history);
  assert.deepEqual(pickProjectAsset(task, history, 'Ab meri shop ki website banao aur mera logo laga do'), { logo });
  // Urdu-script logo requests are recognised too.
  assert.deepEqual(pickProjectAsset(task, history, 'میری ویب سائٹ بناؤ اور میرا لوگو لگا دو'), { logo });
  // A stale attachment never leaks into an unrelated request.
  assert.deepEqual(pickProjectAsset(task, history, 'Mujhe ek CV bana do'), {});
});
test('logo is still visible when generated HTML has no header or body', () => {
  const logo = 'data:image/png;base64,aGVsbG8=';
  const result = applyProjectLogo('<main><h1>Shop</h1></main>', logo);
  assert.ok(result.includes(`<img src="${logo}"`));
});
test('only build or placement requests turn an attachment into a project asset', () => {
  assert.equal(shouldUseProjectImage('Is image ko mere project mein lagao'), true);
  assert.equal(shouldUseProjectImage('Build a website and include this photo'), true);
  assert.equal(shouldUseProjectImage('Analyze this website screenshot'), false);
  assert.equal(shouldUseProjectImage('Edit this photo'), false);
});

test('same-message logo upload with Roman Urdu prompt is picked (ShopKart case)', () => {
  const logo = 'data:image/png;base64,aGVsbG8=';
  const history: UIMessage[] = [
    { id: '1', role: 'user', parts: [
      { type: 'text', text: 'Is image mein meri dukaan ka logo hai. Isi logo ko use karke meri dukaan ShopKart ki website banao. Logo website ke upar header mein lagana hai, naya logo mat banana, yehi wala lagana hai.' },
      { type: 'file', mediaType: 'image/png', url: logo },
    ] },
  ];
  const task = currentTask(history);
  assert.deepEqual(pickProjectAsset(task, history, 'Is image mein meri dukaan ka logo hai. Isi logo ko use karke meri dukaan ShopKart ki website banao. Logo website ke upar header mein lagana hai, naya logo mat banana, yehi wala lagana hai.'), { logo });
});
test('model placeholder logo img is replaced with the uploaded logo', () => {
  const logo = 'data:image/png;base64,aGVsbG8=';
  const html = '<html><head></head><body><header><img id="shopLogo" src="" alt="ShopKart logo"><span>SK</span><h1>ShopKart</h1></header></body></html>';
  const result = applyProjectLogo(html, logo);
  assert.ok(result.includes(`<img id="shopLogo" src="${logo}"`));
  // Re-applying (mirror writes) must not duplicate favicon or logo img.
  const again = applyProjectLogo(result, logo);
  assert.equal(again.split('rel="icon"').length, 2);
  assert.equal(again.split(`src="${logo}"`).length, 2);
});
test('generated placeholder logo URL is replaced, other images untouched', () => {
  const logo = 'data:image/jpeg;base64,aGVsbG8=';
  const html = '<body><header><img class="brand-logo" src="https://example.com/sk-placeholder.png"></header><img src="https://example.com/product.jpg"></body>';
  const result = applyProjectLogo(html, logo);
  assert.ok(result.includes(`src="${logo}"`));
  assert.ok(!result.includes('sk-placeholder'));
  assert.ok(result.includes('https://example.com/product.jpg'));
});

test('brand placeholder imgs without the word logo are repaired in header and footer, no duplicate injected', () => {
  const logo = 'data:image/png;base64,aGVsbG8=';
  // ShopKart v3 evidence: real logo injected above the header while the
  // header/footer brand imgs (alt="ShopKart", no "logo" anywhere) stayed broken.
  const html = '<html><head></head><body><header><img src="" alt="ShopKart"><h1>ShopKart</h1><button>Cart</button></header><main>Products</main><footer><img src="shopkart.png" alt="ShopKart"></footer></body></html>';
  const result = applyProjectLogo(html, logo);
  assert.equal(result.split(`src="${logo}"`).length, 3); // header + footer, nothing injected
  assert.ok(!result.includes('alt="Project logo"'));
  assert.ok(!result.includes('src=""'));
  assert.ok(!result.includes('shopkart.png'));
});

test('fake data URI placeholder logo is replaced, not skipped', () => {
  const logo = 'data:image/png;base64,aGVsbG8=';
  const html = '<body><header><img src="data:image/png;base64,AAAA" alt="ShopKart logo"><h1>ShopKart</h1></header></body>';
  const result = applyProjectLogo(html, logo);
  assert.ok(result.includes(`src="${logo}"`));
  assert.ok(!result.includes('base64,AAAA'));
  assert.ok(!result.includes('alt="Project logo"'));
});

test('unquoted src and placeholder srcset do not keep the logo broken', () => {
  const logo = 'data:image/webp;base64,aGVsbG8=';
  const html = '<body><header><img class="brand" src=logo.png srcset="logo.png 1x, logo@2x.png 2x" alt="Shop"></header></body>';
  const result = applyProjectLogo(html, logo);
  assert.ok(result.includes(`src="${logo}"`));
  assert.ok(!result.includes('srcset'));
  assert.ok(!result.includes('logo@2x'));
});

test('previously injected logo is removed once the header placeholder is repaired', () => {
  const logo = 'data:image/png;base64,aGVsbG8=';
  const html = `<body><header><img src="${logo}" alt="Project logo" width="48" height="48"><img src="" alt="ShopKart"><h1>ShopKart</h1></header></body>`;
  const result = applyProjectLogo(html, logo);
  assert.equal(result.split(`src="${logo}"`).length, 2); // exactly one logo img
  assert.ok(!result.includes('alt="Project logo"'));
  // And re-applying stays at one.
  assert.equal(applyProjectLogo(result, logo).split(`src="${logo}"`).length, 2);
});

test('large uploaded logo is embedded intact into the header placeholder', () => {
  const logo = `data:image/png;base64,${'A'.repeat(200_000)}`;
  const html = '<body><header><img src="" alt="ShopKart"></header></body>';
  const result = applyProjectLogo(html, logo);
  assert.ok(result.includes(`src="${logo}"`));
  assert.ok(!result.includes('alt="Project logo"'));
});

test('valid remote header image is kept and the logo is injected alongside it', () => {
  const logo = 'data:image/png;base64,aGVsbG8=';
  const html = '<body><header><img src="https://example.com/banner.jpg" alt="Sale banner"><h1>Shop</h1></header></body>';
  const result = applyProjectLogo(html, logo);
  assert.ok(result.includes('https://example.com/banner.jpg'));
  assert.ok(result.includes(`src="${logo}"`));
});
