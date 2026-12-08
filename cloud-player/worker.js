const HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>NO QUIT AI Cloud Player</title>
<style>
*{box-sizing:border-box}body{margin:0;min-height:100vh;background:#05070d;color:#e8f6ff;font-family:system-ui,sans-serif;display:flex;flex-direction:column;align-items:center}
h1{font-size:18px;margin:16px 12px 8px}h1 b{color:#00eeff}.wrap{width:100%;max-width:960px;padding:0 10px}
.player{position:relative;width:100%;background:#000;border-radius:14px;overflow:hidden;aspect-ratio:16/9;box-shadow:0 0 0 1px #00eeff33,0 10px 40px #00eeff22}
.player:fullscreen{border-radius:0;aspect-ratio:auto;height:100%}video{width:100%;height:100%;display:block;background:#000}
.bar{position:absolute;left:0;right:0;bottom:0;padding:10px 12px calc(10px + env(safe-area-inset-bottom));background:linear-gradient(transparent,#000c);transition:opacity .25s}
.hide .bar{opacity:0;pointer-events:none}input[type=range]{width:100%;accent-color:#00eeff;height:28px;margin:0}.row{display:flex;align-items:center;gap:6px}
button{background:#ffffff14;color:#fff;border:0;border-radius:10px;min-width:44px;height:44px;font-size:18px;cursor:pointer}button:active{background:#00eeff55}
.time{font-size:13px;font-variant-numeric:tabular-nums;margin-left:4px;flex:1;white-space:nowrap}
.big{position:absolute;inset:0;margin:auto;width:76px;height:76px;border-radius:50%;font-size:30px;background:#00eeffcc;color:#001}.playing .big{display:none}
.spin{position:absolute;inset:0;margin:auto;width:46px;height:46px;border:4px solid #fff3;border-top-color:#00eeff;border-radius:50%;animation:s 1s linear infinite;display:none}.wait .spin{display:block}@keyframes s{to{transform:rotate(1turn)}}
form{display:flex;gap:6px;margin:12px 0}form input{flex:1;min-width:0;height:44px;border-radius:10px;border:1px solid #00eeff44;background:#0b1220;color:#fff;padding:0 12px;font-size:14px}
form button{background:#00eeff;color:#001;font-weight:700;padding:0 14px}p{font-size:12px;color:#8aa;margin:4px 0 20px}
</style></head><body><h1>NO QUIT AI · <b>Cloud Player</b></h1><div class="wrap">
<div class="player" id="p"><video id="v" playsinline preload="metadata"></video><div class="spin"></div><button class="big" id="big" aria-label="Play">▶</button>
<div class="bar"><input type="range" id="seek" min="0" max="1000" value="0" aria-label="Seek"><div class="row"><button id="back" aria-label="Back 10 seconds">⏪</button><button id="play" aria-label="Play or pause">▶</button><button id="fwd" aria-label="Forward 10 seconds">⏩</button><span class="time" id="t">0:00 / 0:00</span><button id="mute" aria-label="Mute">🔊</button><button id="fs" aria-label="Full screen">⛶</button></div></div></div>
<form id="f"><input id="u" type="url" placeholder="Paste a video link (.mp4 / .webm)" aria-label="Video link"><button>Play</button></form>
<p>Share a link like <code>?src=https://…/video.mp4</code>. Double-tap left/right side to jump 10s.</p></div>
<script>
const $=id=>document.getElementById(id),v=$('v'),p=$('p'),seek=$('seek');const DEF='https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.webm';
const q=new URLSearchParams(location.search).get('src');const load=s=>{v.src=s;$('u').value=s===DEF?'':s};load(q||DEF);
const fmt=s=>{if(!isFinite(s))return'0:00';s=Math.floor(s);const h=Math.floor(s/3600),m=Math.floor(s%3600/60),x=String(s%60).padStart(2,'0');return h?h+':'+String(m).padStart(2,'0')+':'+x:m+':'+x};
const toggle=()=>v.paused?v.play():v.pause();const jump=d=>{v.currentTime=Math.max(0,Math.min(v.duration||0,v.currentTime+d))};
$('play').onclick=$('big').onclick=toggle;$('back').onclick=()=>jump(-10);$('fwd').onclick=()=>jump(10);$('mute').onclick=()=>{v.muted=!v.muted;$('mute').textContent=v.muted?'🔇':'🔊'};
$('fs').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(p.requestFullscreen){await p.requestFullscreen();try{await screen.orientation.lock('landscape')}catch(e){}}else if(v.webkitEnterFullscreen)v.webkitEnterFullscreen()}catch(e){}};
let tm;const nudge=()=>{p.classList.remove('hide');clearTimeout(tm);tm=setTimeout(()=>{if(!v.paused)p.classList.add('hide')},2800)};
v.onplay=()=>{p.classList.add('playing');$('play').textContent='⏸';nudge()};v.onpause=()=>{p.classList.remove('playing','hide');$('play').textContent='▶'};
v.onwaiting=()=>p.classList.add('wait');v.oncanplay=v.onplaying=()=>p.classList.remove('wait');
let drag=false;v.ontimeupdate=()=>{if(!drag&&v.duration)seek.value=v.currentTime/v.duration*1000;$('t').textContent=fmt(v.currentTime)+' / '+fmt(v.duration)};
seek.oninput=()=>{drag=true;if(v.duration)v.currentTime=seek.value/1000*v.duration};seek.onchange=()=>{drag=false};
p.addEventListener('pointermove',nudge);let lastTap=0;
v.addEventListener('pointerup',e=>{const now=Date.now();if(now-lastTap<300){const r=v.getBoundingClientRect();jump(e.clientX-r.left<r.width/2?-10:10)}else if(p.classList.contains('hide'))nudge();else toggle();lastTap=now});
document.addEventListener('keydown',e=>{if(e.target.tagName==='INPUT')return;if(e.code==='Space'){e.preventDefault();toggle()}if(e.code==='ArrowLeft')jump(-10);if(e.code==='ArrowRight')jump(10);if(e.code==='KeyF')$('fs').click()});
$('f').onsubmit=e=>{e.preventDefault();const s=$('u').value.trim();if(!s)return;history.replaceState(null,'','?src='+encodeURIComponent(s));load(s);v.play()};
v.onerror=()=>{$('t').textContent='Video could not load - check the link'};
</script></body></html>`;
export default { async fetch(req) {
  if (new URL(req.url).pathname === '/health') return new Response('ok');
  return new Response(HTML, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300', 'x-content-type-options': 'nosniff' } });
} };
