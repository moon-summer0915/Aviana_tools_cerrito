import fs from 'node:fs';
import path from 'node:path';

const HEAD_START = '<!-- AVIANA_SPLASH_HEAD_START -->';
const HEAD_END = '<!-- AVIANA_SPLASH_HEAD_END -->';
const BODY_START = '<!-- AVIANA_SPLASH_BODY_START -->';
const BODY_END = '<!-- AVIANA_SPLASH_BODY_END -->';

function resolveIndexHtml() {
  const selfDir = path.dirname(decodeURIComponent(new URL(import.meta.url).pathname));
  const candidates = [
    path.resolve(process.cwd(), 'public', 'index.html'),
    path.resolve(selfDir, '../../../../public/index.html'),
    path.resolve(selfDir, '../../../public/index.html'),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function stripBlock(html, startTag, endTag) {
  const re = new RegExp(`\\s*${startTag}[\\s\\S]*?${endTag}\\s*`, 'g');
  return html.replace(re, '\n');
}

const HEAD_SNIPPET = `${HEAD_START}
<script>
(function(){
  try {
    var c = JSON.parse(localStorage.getItem('aviana_splash_config_v1') || '{}');
    if (c.enabled !== false) document.documentElement.classList.add('aviana-splash-active');
  } catch (e) {
    document.documentElement.classList.add('aviana-splash-active');
  }
})();
</script>
<style>
  html.aviana-splash-active #preloader,
  html.aviana-splash-active .splash-screen,
  html.aviana-splash-active dialog:not(#aviana-splash-root):has(.splash-screen),
  html.aviana-splash-active dialog:not(#aviana-splash-root):has(.splash-screen)::backdrop {
    opacity: 0 !important;
    visibility: hidden !important;
    pointer-events: none !important;
  }
</style>
${HEAD_END}`;

const BODY_SNIPPET = `${BODY_START}
<dialog id="aviana-splash-root" style="display:none;"></dialog>
<style id="aviana-splash-style">
  dialog#aviana-splash-root {
    max-width: none !important;
    max-height: none !important;
    border: none !important;
    outline: none !important;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    transition: opacity 0.45s ease;
    overflow: hidden;
    user-select: none;
    -webkit-tap-highlight-color: transparent;
  }
  dialog#aviana-splash-root::backdrop { display: none !important; }
  dialog#aviana-splash-root.is-fading { opacity: 0 !important; pointer-events: none !important; }
  dialog#aviana-splash-root * { box-sizing: border-box; }
  .av-sp-bgmask {
    position: absolute; inset: 0;
    background: rgba(0, 0, 0, 0.22);
    backdrop-filter: blur(5px);
    -webkit-backdrop-filter: blur(5px);
    pointer-events: none;
  }
  .av-sp-card {
    position: relative; z-index: 2;
    width: 100%; max-width: 400px;
    border-radius: 18px;
    padding: 18px 16px;
    background: var(--av-card, rgba(255, 255, 255, 0.14));
    border: 1px solid var(--av-bd, rgba(128, 128, 128, 0.28));
    box-shadow: 0 16px 40px rgba(0, 0, 0, 0.28);
    backdrop-filter: blur(14px);
    -webkit-backdrop-filter: blur(14px);
    display: flex; flex-direction: column; gap: 12px;
  }

  /* 仿真精装书外壳 */
  .av-sp-card.is-book-theme {
    background: linear-gradient(135deg, #fcf8ee 0%, #f5edd9 100%);
    color: #3d3126;
    border: 1px solid #d8c8ae;
    border-left: 10px solid #8c6b4f;
    border-radius: 6px 14px 14px 6px;
    padding: 16px 16px 14px 18px;
    box-shadow:
      4px 4px 0 0 #ebe0ca,
      5px 5px 0 0 #cbb89c,
      8px 8px 0 0 #e2d4ba,
      9px 9px 0 0 #bfa989,
      0 18px 36px rgba(35, 22, 10, 0.30);
  }
  .av-sp-card.is-book-cover {
    background: linear-gradient(145deg, #5c4030 0%, #3d281c 100%);
    color: #f6ead4;
    border: 1px solid #7d5b45;
    border-left: 12px solid #2a1a12;
    border-radius: 5px 14px 14px 5px;
    box-shadow:
      3px 3px 0 0 #dfd2ba,
      5px 5px 0 0 #b8a385,
      7px 7px 0 0 #d4c3a4,
      0 20px 42px rgba(15, 8, 2, 0.45);
  }
  .av-sp-ribbon {
    position: absolute; top: -4px; right: 22px; width: 18px; height: 36px;
    background: linear-gradient(180deg, #b84a4a, #943434);
    clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 78%, 0 100%);
    box-shadow: 0 2px 6px rgba(0,0,0,0.22); pointer-events: none; z-index: 6;
  }

  /* 双层 3D 真翻书舞台 */
  .av-sp-book-stage {
    position: relative;
    min-height: 285px;
    perspective: 1400px;
    touch-action: pan-y;
  }
  .av-sp-book-layer {
    position: relative;
    width: 100%;
    min-height: 285px;
    display: flex; flex-direction: column; justify-content: center; gap: 10px;
    padding: 16px 14px;
    border-radius: 6px;
    background:
      linear-gradient(90deg, rgba(120, 88, 52, 0.13) 0%, rgba(255, 255, 255, 0) 12%, rgba(255, 255, 255, 0) 94%, rgba(120, 88, 52, 0.06) 100%),
      repeating-linear-gradient(180deg, transparent 0px, transparent 27px, rgba(160, 132, 96, 0.13) 28px),
      #faf3e2;
    border: 1px solid rgba(160, 132, 96, 0.28);
  }
  .av-sp-book-layer.is-cover-layer {
    background: linear-gradient(145deg, #5c4030 0%, #3d281c 100%);
    border: 1.5px solid rgba(235, 205, 152, 0.55);
    padding: 18px 14px;
    cursor: pointer;
    overflow: hidden;
  }
  .av-sp-layer-turning {
    position: absolute;
    inset: 0;
    z-index: 5;
    transform-origin: left center;
    transform-style: preserve-3d;
    transition: transform 0.48s cubic-bezier(0.32, 0.72, 0.28, 1), opacity 0.15s ease;
    pointer-events: none;
  }
  .av-sp-layer-turning .av-sp-book-layer {
    position: absolute;
    inset: 0;
    backface-visibility: hidden;
    -webkit-backface-visibility: hidden;
    box-shadow: 6px 0 20px rgba(45, 28, 12, 0.25);
  }
  .av-sp-page-back {
    position: absolute;
    inset: 0;
    border-radius: 6px;
    backface-visibility: hidden;
    -webkit-backface-visibility: hidden;
    transform: rotateY(180deg);
    background: linear-gradient(90deg, #e5d7be 0%, #f7f0e0 85%, #e8dbc2 100%);
    border: 1px solid rgba(160, 132, 96, 0.3);
    box-shadow: inset -14px 0 28px rgba(70, 45, 18, 0.18);
  }
  .av-sp-layer-turning.is-cover-turn .av-sp-page-back {
    background: linear-gradient(90deg, #dfd0b4 0%, #efe4cc 100%);
  }

  .av-sp-cover-bg { position: absolute; inset: 0; background-size: cover; background-position: center; z-index: 0; }
  .av-sp-cover-scrim { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(25, 16, 10, 0.24) 0%, rgba(25, 16, 10, 0.62) 100%); z-index: 1; }
  .av-sp-cover-inner {
    position: relative; z-index: 2;
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    text-align: center; gap: 12px; padding: 18px 12px;
    border: 1px solid rgba(235, 205, 152, 0.38); border-radius: 4px;
    width: 100%; min-height: 225px;
  }
  .av-sp-cover-title {
    font-weight: 700; letter-spacing: 2px; line-height: 1.45;
    font-family: Georgia, "Songti SC", serif;
    text-shadow: 0 2px 8px rgba(0, 0, 0, 0.48);
    white-space: pre-line; word-break: break-word;
  }
  .av-sp-cover-author {
    font-size: 13px; opacity: 0.88; line-height: 1.5;
    font-family: Georgia, "Songti SC", serif;
    white-space: pre-line; word-break: break-word;
  }
  .av-sp-cover-tip {
    font-size: 12px; padding: 5px 14px; border-radius: 999px; margin-top: 4px;
    background: rgba(255, 245, 225, 0.16); border: 1px solid rgba(235, 205, 152, 0.45);
  }

  .av-sp-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; padding-bottom: 6px; border-bottom: 1px dashed rgba(140, 110, 78, 0.32); }
  .av-sp-title { font-size: 15.5px; font-weight: 700; line-height: 1.38; font-family: Georgia, "Songti SC", serif; white-space: pre-line; word-break: break-word; }
  .av-sp-sub { font-size: 12px; opacity: 0.78; padding-right: 24px; flex-shrink: 0; }

  .av-sp-single { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 12px; }
  .av-sp-photo {
    position: relative; padding: 7px 7px 14px 7px; background: #fffdf8;
    border: 1px solid rgba(150, 125, 95, 0.35); border-radius: 6px;
    box-shadow: 0 5px 14px rgba(55, 38, 20, 0.18); transform: rotate(-1.2deg);
  }
  .av-sp-photo::before {
    content: ""; position: absolute; top: -8px; left: 50%; transform: translateX(-50%) rotate(2deg);
    width: 48px; height: 15px; background: rgba(215, 190, 145, 0.65); border: 1px solid rgba(180, 150, 105, 0.35);
  }
  .av-sp-photo img { display: block; width: 164px; height: 204px; max-width: 52vw; border-radius: 4px; object-fit: cover; }
  .av-sp-char-name { font-size: 17px; font-weight: 700; font-family: Georgia, "Songti SC", serif; letter-spacing: 0.5px; }
  .av-sp-quote { font-size: 14px; line-height: 1.75; opacity: 0.92; word-break: break-word; font-family: Georgia, "Songti SC", serif; padding: 0 6px; white-space: pre-line; }
  .av-sp-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px 10px; }
  .av-sp-grid.is-6 { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px 8px; }
  .av-sp-cell { display: flex; flex-direction: column; align-items: center; gap: 5px; text-align: center; }
  .av-sp-cell img { width: 72px; height: 90px; padding: 3px; background: #fffdf8; border-radius: 6px; object-fit: cover; border: 1px solid rgba(150, 125, 95, 0.42); box-shadow: 0 2px 6px rgba(55, 38, 20, 0.14); }
  .av-sp-grid.is-6 .av-sp-cell img { width: 60px; height: 76px; }
  .av-sp-cell span { font-size: 12px; width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
  .av-sp-nav { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
  .av-sp-btn {
    padding: 6px 12px; border-radius: 999px; cursor: pointer; font-size: 12px;
    color: inherit; background: rgba(128, 128, 128, 0.14);
    border: 1px solid rgba(128, 128, 128, 0.3); touch-action: manipulation; white-space: nowrap;
  }
  .is-book-theme .av-sp-btn { background: rgba(140, 107, 79, 0.10); border-color: rgba(140, 107, 79, 0.32); }
  .is-book-cover .av-sp-btn { background: rgba(255, 245, 225, 0.14); border-color: rgba(235, 205, 152, 0.38); color: #f6ead4; }
  .av-sp-btn:active { transform: scale(0.96); }
  .av-sp-btn.is-primary { background: var(--av-ac, #4691f5); color: #fff; border-color: transparent; font-weight: 600; }
  .av-sp-dots { display: flex; justify-content: center; gap: 8px; padding: 6px 0; }
  .av-sp-dot { width: 12px; height: 12px; border-radius: 50%; border: 1.5px solid var(--av-ac, #8ab4f8); }
  .av-sp-dot.filled { background: var(--av-ac, #8ab4f5); }
  .av-sp-keypad { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
  .av-sp-key { padding: 12px 0; border-radius: 12px; font-size: 17px; font-weight: 600; cursor: pointer; color: inherit; background: rgba(128, 128, 128, 0.13); border: 1px solid var(--av-bd, rgba(128, 128, 128, 0.25)); touch-action: manipulation; }
  .av-sp-key:active { transform: scale(0.94); }
  .av-sp-input { width: 100%; padding: 10px 12px; border-radius: 10px; font-size: 16px; outline: none; color: inherit; background: rgba(128, 128, 128, 0.12); border: 1px solid var(--av-bd, rgba(128, 128, 128, 0.35)); }
  .av-sp-petal-stage { position: relative; height: 220px; border-radius: 12px; overflow: hidden; background: rgba(128, 128, 128, 0.08); border: 1px solid var(--av-bd, rgba(128, 128, 128, 0.22)); display: flex; align-items: center; justify-content: center; text-align: center; padding: 16px; }
  .av-sp-petal { position: absolute; font-size: 26px; cursor: pointer; padding: 8px; min-width: 42px; min-height: 42px; touch-action: manipulation; display: inline-flex; align-items: center; justify-content: center; transition: transform 0.2s ease, opacity 0.2s ease, left 0.45s ease, top 0.45s ease; z-index: 3; }
  .av-sp-petal img { width: 30px; height: 30px; object-fit: contain; pointer-events: none; }
  @keyframes avFloatA { 0% { transform: translate(0, 0) rotate(0deg); } 50% { transform: translate(24px, -22px) rotate(18deg); } 100% { transform: translate(-18px, 18px) rotate(-14deg); } }
  @keyframes avFloatB { 0% { transform: translate(0, 0) rotate(0deg); } 50% { transform: translate(-26px, 20px) rotate(-20deg); } 100% { transform: translate(20px, -16px) rotate(15deg); } }
  @keyframes avFloatC { 0% { transform: translate(0, 0) rotate(0deg); } 50% { transform: translate(16px, 26px) rotate(12deg); } 100% { transform: translate(-22px, -20px) rotate(-18deg); } }
  .av-sp-foot { display: flex; align-items: flex-end; justify-content: space-between; gap: 8px; font-size: 12px; opacity: 0.85; padding-top: 6px; border-top: 1px dashed rgba(140, 110, 78, 0.22); }
  .is-book-cover .av-sp-foot { border-top-color: rgba(235, 205, 152, 0.28); }
  .av-sp-status { white-space: pre-line; line-height: 1.45; }
  .av-sp-skip { text-decoration: underline; cursor: pointer; padding: 4px; touch-action: manipulation; white-space: nowrap; flex-shrink: 0; }

  /* 精致玻璃态等待卡片（支持多行加载文字+当前美化背景） */
  .av-sp-wait-box {
    position: relative; z-index: 2;
    max-width: 320px; min-width: 210px;
    padding: 20px 24px; border-radius: 20px;
    background: var(--av-card, rgba(255, 255, 255, 0.18));
    border: 1px solid var(--av-bd, rgba(128, 128, 128, 0.32));
    box-shadow: 0 14px 36px rgba(0, 0, 0, 0.25);
    backdrop-filter: blur(14px); -webkit-backdrop-filter: blur(14px);
    display: flex; flex-direction: column; align-items: center; text-align: center; gap: 12px;
  }
  .av-sp-wait-ring {
    width: 34px; height: 34px; border-radius: 50%;
    border: 2.5px solid rgba(128, 128, 128, 0.22);
    border-top-color: var(--av-ac, #4691f5);
    animation: avSpin 0.9s linear infinite;
  }
  @keyframes avSpin { to { transform: rotate(360deg); } }
  .av-sp-wait-txt {
    font-size: 14px; font-weight: 600; line-height: 1.55;
    white-space: pre-line; word-break: break-word;
  }
</style>
<script>
(function(){
  if (!document.documentElement.classList.contains('aviana-splash-active')) return;
  var root = document.getElementById('aviana-splash-root');
  if (!root) return;

  var cfg = {};
  var chars = [];
  try { cfg = JSON.parse(localStorage.getItem('aviana_splash_config_v1') || '{}'); } catch(e) {}
  try { chars = JSON.parse(localStorage.getItem('aviana_splash_chars_cache_v1') || '[]'); } catch(e) {}
  if (!Array.isArray(chars)) chars = [];

  function normLines(s) {
    return String(s || '').split('\\\\n').join('\\n').trim();
  }

  var mode = cfg.mode || 'book';
  var theme = cfg.theme || {};
  var bg = theme.bg || '#181a22';
  var fg = theme.fg || '#f0f2f5';
  var bd = theme.bd || 'rgba(128,128,128,0.3)';
  var ac = theme.ac || '#4691f5';
  var effectiveBgImg = (cfg.bgImage && cfg.bgImage.trim()) || (theme.bgImg && theme.bgImg.trim()) || '';
  var loadingText = normLines(cfg.loadingText) || '正在唤醒酒馆…';

  document.documentElement.appendChild(root);
  root.style.cssText = [
    'position:fixed!important',
    'top:0!important',
    'left:0!important',
    'right:0!important',
    'bottom:0!important',
    'width:100vw!important',
    'height:100vh!important',
    'height:100dvh!important',
    'margin:0!important',
    'padding:18px!important',
    'z-index:2147483647!important',
    'display:flex!important',
    'align-items:center!important',
    'justify-content:center!important',
    'background-color:' + bg + '!important',
    'background-size:cover!important',
    'background-position:center!important',
    'color:' + fg + '!important'
  ].join(';');

  root.style.setProperty('--av-bg', bg);
  root.style.setProperty('--av-fg', fg);
  root.style.setProperty('--av-bd', bd);
  root.style.setProperty('--av-ac', ac);

  if (typeof root.showModal === 'function') {
    try { root.showModal(); } catch(e) { root.setAttribute('open', ''); }
  } else {
    root.setAttribute('open', '');
  }
  root.addEventListener('cancel', function(e){
    e.preventDefault();
    e.stopPropagation();
  });

  if (effectiveBgImg) {
    root.style.setProperty('background-image', 'url("' + effectiveBgImg.replace(/"/g, '%22') + '")', 'important');
    var bgMask = document.createElement('div');
    bgMask.className = 'av-sp-bgmask';
    root.appendChild(bgMask);
  }

  var quotes = (Array.isArray(cfg.quotes) && cfg.quotes.length) ? cfg.quotes : [
    '故事正在铺开，请稍候片刻…',
    '风吹过玉兰枝头，世界线正在收束。',
    '每一次重逢，都是蓄谋已久的开篇。'
  ];

  var stReady = false;
  var lockUnlocked = (mode !== 'lock');
  var dismissed = false;
  var pptTimer = 0;

  var topObs = new MutationObserver(function(){
    if (dismissed || typeof root.showModal !== 'function') return;
    var dlgs = document.querySelectorAll('dialog[open]');
    for (var i = 0; i < dlgs.length; i++) {
      var d = dlgs[i];
      if (d !== root && !d.dataset.avianaSeenDlg) {
        d.dataset.avianaSeenDlg = '1';
        try {
          if (root.open) root.close();
          root.showModal();
        } catch(e) {}
        break;
      }
    }
  });
  topObs.observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['open'] });

  function dismissSplash() {
    if (dismissed) return;
    dismissed = true;
    clearInterval(pptTimer);
    topObs.disconnect();
    root.classList.add('is-fading');
    document.documentElement.classList.remove('aviana-splash-active');
    setTimeout(function(){
      try { if (root.open && typeof root.close === 'function') root.close(); } catch(e) {}
      root.remove();
    }, 480);
  }

  function minimizeToCleanWait() {
    if (stReady && lockUnlocked) {
      dismissSplash();
      return;
    }
    clearInterval(pptTimer);
    card.style.display = 'none';
    if (!root.querySelector('.av-sp-wait-box')) {
      var box = document.createElement('div');
      box.className = 'av-sp-wait-box';
      var ring = document.createElement('div');
      ring.className = 'av-sp-wait-ring';
      var txt = document.createElement('div');
      txt.className = 'av-sp-wait-txt';
      txt.textContent = loadingText;
      box.appendChild(ring);
      box.appendChild(txt);
      root.appendChild(box);
    }
  }

  function tryAutoExit() {
    if (!stReady || !lockUnlocked) return;
    if (cfg.autoFade !== false || mode === 'lock' || root.querySelector('.av-sp-wait-box')) {
      dismissSplash();
    } else {
      var stEl = root.querySelector('.av-sp-status');
      var skEl = root.querySelector('.av-sp-skip');
      if (stEl) stEl.textContent = '✨ 加载完成';
      if (skEl) skEl.textContent = '立即进入 ›';
    }
  }

  function shuffleArr(arr) {
    var copy = arr.slice();
    for (var i = copy.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  var card = document.createElement('div');
  card.className = 'av-sp-card' + (mode === 'book' ? ' is-book-theme' : '');
  root.appendChild(card);

  if (mode === 'book') {
    var ribbon = document.createElement('div');
    ribbon.className = 'av-sp-ribbon';
    card.appendChild(ribbon);
  }

  var rawCustomTitle = normLines(cfg.title);
  var head = document.createElement('div');
  head.className = 'av-sp-head';
  var title = document.createElement('div');
  title.className = 'av-sp-title';
  var bookTitle = rawCustomTitle || (mode === 'lock' ? '🔐 请输入通行密码' : mode === 'petals' ? '🌸 轻点解闷' : '📖 角色手账');
  title.textContent = bookTitle;
  var sub = document.createElement('div');
  sub.className = 'av-sp-sub';
  sub.textContent = mode === 'lock' ? '🔒' : 'Loading...';
  head.appendChild(title);
  head.appendChild(sub);
  card.appendChild(head);

  if (mode === 'book') {
    var layout = cfg.bookLayout || 'single';
    var perPage = layout === 'grid6' ? 6 : layout === 'grid4' ? 4 : 1;
    var rawList = (layout === 'quotes' || chars.length === 0)
      ? quotes.map(function(q){ return { isQuote: true, quote: q }; })
      : chars;
    var list = shuffleArr(rawList);
    var totalPages = Math.max(1, Math.ceil(list.length / perPage));
    var hasCover = cfg.showBookCover !== false;
    var page = hasCover ? -1 : 0;
    var flipping = false;
    var autoPlaying = cfg.autoFlip !== false;
    var flipMs = Math.max(800, Math.round((Number(cfg.autoFlipSec) || 2.5) * 1000));

    var stage = document.createElement('div');
    stage.className = 'av-sp-book-stage';
    var underLayer = document.createElement('div');
    underLayer.className = 'av-sp-book-layer';
    stage.appendChild(underLayer);
    card.appendChild(stage);

    var nav = document.createElement('div');
    nav.className = 'av-sp-nav';
    var prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'av-sp-btn';
    prevBtn.textContent = '◀ 上页';

    var midBox = document.createElement('div');
    midBox.style.cssText = 'display:flex;align-items:center;gap:6px;';
    var pageInfo = document.createElement('span');
    pageInfo.className = 'av-sp-sub';
    pageInfo.style.paddingRight = '0';
    var autoBtn = document.createElement('button');
    autoBtn.type = 'button';
    autoBtn.className = 'av-sp-btn';
    autoBtn.style.cssText = 'padding:3px 8px;font-size:11px;';
    autoBtn.textContent = autoPlaying ? '⏸ 轮播' : '▶ 轮播';
    midBox.appendChild(pageInfo);
    midBox.appendChild(autoBtn);

    var nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'av-sp-btn';
    nextBtn.textContent = '下页 ▶';

    nav.appendChild(prevBtn);
    nav.appendChild(midBox);
    nav.appendChild(nextBtn);
    card.appendChild(nav);

    function buildPageInto(targetLayer, pageIdx) {
      targetLayer.textContent = '';
      var isCover = (pageIdx === -1);
      targetLayer.className = 'av-sp-book-layer' + (isCover ? ' is-cover-layer' : '');

      if (isCover) {
        if (cfg.coverImage) {
          var bgDiv = document.createElement('div');
          bgDiv.className = 'av-sp-cover-bg';
          bgDiv.style.backgroundImage = 'url("' + cfg.coverImage.replace(/"/g, '%22') + '")';
          var scrim = document.createElement('div');
          scrim.className = 'av-sp-cover-scrim';
          targetLayer.appendChild(bgDiv);
          targetLayer.appendChild(scrim);
        }
        var inner = document.createElement('div');
        inner.className = 'av-sp-cover-inner';
        var cTitle = document.createElement('div');
        cTitle.className = 'av-sp-cover-title';
        cTitle.textContent = rawCustomTitle || '角色手账';
        cTitle.style.fontSize = (Number(cfg.coverTitleSize) || 22) + 'px';
        if (cfg.coverTitleColor) cTitle.style.color = cfg.coverTitleColor;
        inner.appendChild(cTitle);

        var authorTxt = normLines(cfg.coverAuthor);
        if (authorTxt) {
          var cAuth = document.createElement('div');
          cAuth.className = 'av-sp-cover-author';
          cAuth.textContent = authorTxt;
          if (cfg.coverTitleColor) cAuth.style.color = cfg.coverTitleColor;
          inner.appendChild(cAuth);
        }

        var cTip = document.createElement('div');
        cTip.className = 'av-sp-cover-tip';
        cTip.textContent = '轻点封面翻开书页 ›';
        inner.appendChild(cTip);
        targetLayer.appendChild(inner);
        return;
      }

      var slice = list.slice(pageIdx * perPage, pageIdx * perPage + perPage);
      if (slice.length && slice[0].isQuote) {
        var qBox = document.createElement('div');
        qBox.className = 'av-sp-single';
        var qTxt = document.createElement('div');
        qTxt.className = 'av-sp-quote';
        qTxt.textContent = '“' + slice[0].quote + '”';
        qBox.appendChild(qTxt);
        targetLayer.appendChild(qBox);
      } else if (perPage === 1 && slice[0]) {
        var c = slice[0];
        var wrap = document.createElement('div');
        wrap.className = 'av-sp-single';
        if (c.img) {
          var frame = document.createElement('div');
          frame.className = 'av-sp-photo';
          var im = document.createElement('img');
          im.src = c.img;
          frame.appendChild(im);
          wrap.appendChild(frame);
        }
        var nm = document.createElement('div');
        nm.className = 'av-sp-char-name';
        nm.textContent = c.name;
        wrap.appendChild(nm);
        targetLayer.appendChild(wrap);
      } else {
        var grid = document.createElement('div');
        grid.className = 'av-sp-grid' + (perPage === 6 ? ' is-6' : '');
        slice.forEach(function(c){
          var cell = document.createElement('div');
          cell.className = 'av-sp-cell';
          if (c.img) {
            var im = document.createElement('img');
            im.src = c.img;
            cell.appendChild(im);
          }
          var sp = document.createElement('span');
          sp.textContent = c.name;
          cell.appendChild(sp);
          grid.appendChild(cell);
        });
        targetLayer.appendChild(grid);
      }
    }

    function syncBookChrome(pageIdx) {
      var isCover = (pageIdx === -1);
      card.classList.toggle('is-book-cover', isCover);
      card.classList.toggle('is-book-theme', !isCover);
      head.style.display = isCover ? 'none' : 'flex';
      if (isCover) {
        pageInfo.textContent = '封面';
        prevBtn.textContent = '◀ 尾页';
        nextBtn.textContent = '翻开 ▶';
      } else {
        prevBtn.textContent = '◀ 上页';
        nextBtn.textContent = '下页 ▶';
        pageInfo.textContent = (pageIdx + 1) + ' / ' + totalPages;
      }
    }

    function nextPageIdx(cur, dir) {
      if (hasCover) {
        if (cur === -1) return dir > 0 ? 0 : totalPages - 1;
        if (dir > 0) return cur + 1 >= totalPages ? -1 : cur + 1;
        return cur - 1 < 0 ? -1 : cur - 1;
      }
      return (cur + dir + totalPages) % totalPages;
    }

    function flipTo(dir, fromUser) {
      if (flipping) return;
      var targetPage = nextPageIdx(page, dir);
      if (targetPage === page) return;
      if (fromUser && autoPlaying) restartAutoFlip();
      flipping = true;

      var turning = document.createElement('div');
      var turnFront = document.createElement('div');
      var turnBack = document.createElement('div');
      turnBack.className = 'av-sp-page-back';

      if (dir > 0) {
        // 往后翻：底层立刻露出下一页，顶层当前页沿着左书脊向左边掀开 145°
        turning.className = 'av-sp-layer-turning' + (page === -1 ? ' is-cover-turn' : '');
        buildPageInto(turnFront, page);
        turning.appendChild(turnFront);
        turning.appendChild(turnBack);

        page = targetPage;
        buildPageInto(underLayer, page);
        syncBookChrome(page);
        stage.appendChild(turning);

        turning.style.transform = 'rotateY(0deg)';
        turning.style.opacity = '1';
        void turning.offsetWidth;
        turning.style.transform = 'rotateY(-145deg)';
        setTimeout(function(){ turning.style.opacity = '0'; }, 330);
        setTimeout(function(){ turning.remove(); flipping = false; }, 500);
      } else {
        // 往前翻：底层保持当前页，顶层把上一页从左边 -145° 翻回来盖到书面上
        turning.className = 'av-sp-layer-turning' + (targetPage === -1 ? ' is-cover-turn' : '');
        buildPageInto(turnFront, targetPage);
        turning.appendChild(turnFront);
        turning.appendChild(turnBack);
        stage.appendChild(turning);

        turning.style.transition = 'none';
        turning.style.transform = 'rotateY(-145deg)';
        turning.style.opacity = '0.2';
        void turning.offsetWidth;
        turning.style.transition = '';
        turning.style.transform = 'rotateY(0deg)';
        turning.style.opacity = '1';

        setTimeout(function(){
          page = targetPage;
          buildPageInto(underLayer, page);
          syncBookChrome(page);
          turning.remove();
          flipping = false;
        }, 490);
      }
    }

    function restartAutoFlip() {
      clearInterval(pptTimer);
      if (!autoPlaying || dismissed) return;
      pptTimer = setInterval(function(){
        if (!dismissed && autoPlaying) flipTo(1, false);
      }, flipMs);
    }

    autoBtn.onclick = function(e){
      e.stopPropagation();
      autoPlaying = !autoPlaying;
      autoBtn.textContent = autoPlaying ? '⏸ 轮播' : '▶ 轮播';
      restartAutoFlip();
    };

    prevBtn.onclick = function(){ flipTo(-1, true); };
    nextBtn.onclick = function(){ flipTo(1, true); };
    stage.onclick = function(){
      if (page === -1) flipTo(1, true);
    };

    var swipeX = null;
    stage.addEventListener('touchstart', function(e){
      if (e.touches && e.touches[0]) swipeX = e.touches[0].clientX;
    }, { passive: true });
    stage.addEventListener('touchend', function(e){
      if (swipeX === null || !e.changedTouches || !e.changedTouches[0]) return;
      var dx = e.changedTouches[0].clientX - swipeX;
      swipeX = null;
      if (dx < -38) flipTo(1, true);
      else if (dx > 38) flipTo(-1, true);
    }, { passive: true });

    buildPageInto(underLayer, page);
    syncBookChrome(page);
    if (autoPlaying) restartAutoFlip();
  }

  if (mode === 'lock') {
    var pwd = String(cfg.password || '1234');
    var isNumeric = /^[0-9]{1,8}$/.test(pwd);
    var typed = '';
    var hintEl = document.createElement('div');
    hintEl.className = 'av-sp-sub';
    hintEl.textContent = cfg.lockHint || (isNumeric ? '输入 ' + pwd.length + ' 位数字密码（连点标题5次可紧急跳过）' : '输入暗号解锁');
    card.appendChild(hintEl);

    if (isNumeric) {
      var dots = document.createElement('div');
      dots.className = 'av-sp-dots';
      for (var d = 0; d < pwd.length; d++) {
        var dot = document.createElement('span');
        dot.className = 'av-sp-dot';
        dots.appendChild(dot);
      }
      card.appendChild(dots);

      var pad = document.createElement('div');
      pad.className = 'av-sp-keypad';
      ['1','2','3','4','5','6','7','8','9','清空','0','⌫'].forEach(function(k){
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'av-sp-key';
        b.textContent = k;
        b.onclick = function(){
          if (k === '清空') typed = '';
          else if (k === '⌫') typed = typed.slice(0, -1);
          else if (typed.length < pwd.length) typed += k;
          Array.from(dots.children).forEach(function(el, idx){
            el.classList.toggle('filled', idx < typed.length);
          });
          if (typed.length === pwd.length) {
            if (typed === pwd) {
              lockUnlocked = true;
              hintEl.textContent = stReady ? '🔓 解锁成功！' : '🔓 解锁成功，等待酒馆加载完自动进入…';
              tryAutoExit();
            } else {
              hintEl.textContent = '❌ 密码不对，请重试';
              typed = '';
              setTimeout(function(){
                Array.from(dots.children).forEach(function(el){ el.classList.remove('filled'); });
              }, 260);
            }
          }
        };
        pad.appendChild(b);
      });
      card.appendChild(pad);
    } else {
      var inp = document.createElement('input');
      inp.type = 'password';
      inp.className = 'av-sp-input';
      inp.placeholder = '输入暗号…';
      var okBtn = document.createElement('button');
      okBtn.type = 'button';
      okBtn.className = 'av-sp-btn is-primary';
      okBtn.textContent = '解锁进入';
      okBtn.onclick = function(){
        if (inp.value.trim() === pwd) {
          lockUnlocked = true;
          hintEl.textContent = stReady ? '🔓 解锁成功！' : '🔓 解锁成功，等待加载…';
          tryAutoExit();
        } else {
          hintEl.textContent = '❌ 暗号不对';
          inp.value = '';
        }
      };
      card.appendChild(inp);
      card.appendChild(okBtn);
    }

    var titleTap = 0;
    title.onclick = function(){
      if (++titleTap >= 5) { lockUnlocked = true; dismissSplash(); }
    };
  }

  if (mode === 'petals') {
    var count = 0;
    var stage = document.createElement('div');
    stage.className = 'av-sp-petal-stage';
    var msg = document.createElement('div');
    msg.className = 'av-sp-quote';
    msg.textContent = '轻点飘动的小元素，抽取一句随机语录 ✨';
    stage.appendChild(msg);
    card.appendChild(stage);

    var icons = (Array.isArray(cfg.petalIcons) && cfg.petalIcons.length) ? cfg.petalIcons : ['🌸', '✨', '🪷', '🫧'];
    var animNames = ['avFloatA', 'avFloatB', 'avFloatC'];

    function randomSpot(el) {
      el.style.left = Math.round(6 + Math.random() * 76) + '%';
      el.style.top = Math.round(6 + Math.random() * 68) + '%';
    }

    for (var i = 0; i < 8; i++) {
      (function(idx){
        var p = document.createElement('span');
        p.className = 'av-sp-petal';
        var item = String(icons[idx % icons.length] || '🌸');
        var low = item.toLowerCase();
        var isImg = low.indexOf('http://') === 0 || low.indexOf('https://') === 0 || low.indexOf('/') === 0 || low.indexOf('data:image/') === 0;
        if (isImg) {
          var im = document.createElement('img');
          im.src = item;
          p.appendChild(im);
        } else {
          p.textContent = item;
        }
        randomSpot(p);
        var aName = animNames[Math.floor(Math.random() * animNames.length)];
        var dur = (3.6 + Math.random() * 3.0).toFixed(2) + 's';
        var delay = (-Math.random() * 3).toFixed(2) + 's';
        p.style.animation = aName + ' ' + dur + ' ease-in-out ' + delay + ' infinite alternate';

        p.addEventListener('pointerdown', function(e){
          e.preventDefault();
          e.stopPropagation();
          count++;
          sub.textContent = '已戳 ' + count + ' 次';
          msg.textContent = '“' + quotes[Math.floor(Math.random() * quotes.length)] + '”';
          p.style.opacity = '0.2';
          p.style.transform = 'scale(1.35)';
          setTimeout(function(){
            randomSpot(p);
            p.style.opacity = '';
            p.style.transform = '';
          }, 220);
        });
        stage.appendChild(p);
      })(i);
    }
  }

  var foot = document.createElement('div');
  foot.className = 'av-sp-foot';
  var statusEl = document.createElement('span');
  statusEl.className = 'av-sp-status';
  statusEl.textContent = loadingText;
  var emergencyTap = 0;
  statusEl.onclick = function(){
    if (mode !== 'lock' && ++emergencyTap >= 5) dismissSplash();
  };
  var skipEl = document.createElement('span');
  skipEl.className = 'av-sp-skip';
  skipEl.textContent = mode === 'lock' ? '' : '收起卡片 ›';
  skipEl.onclick = minimizeToCleanWait;
  foot.appendChild(statusEl);
  foot.appendChild(skipEl);
  card.appendChild(foot);

  var sawLoader = false;
  var appReadyFired = false;
  var appReadyHooked = false;
  var goneTicks = 0;

  function markReady() {
    if (stReady) return;
    clearInterval(timer);
    stReady = true;
    sub.textContent = 'Ready';
    statusEl.textContent = lockUnlocked ? '✨ 加载完成' : '✨ 后台已就绪，等待解锁';
    tryAutoExit();
  }

  var timer = setInterval(function(){
    if (!appReadyHooked) {
      try {
        var c = window.SillyTavern && window.SillyTavern.getContext && window.SillyTavern.getContext();
        if (c && c.eventSource && c.eventTypes && c.eventTypes.APP_READY) {
          appReadyHooked = true;
          c.eventSource.on(c.eventTypes.APP_READY, function(){
            appReadyFired = true;
            markReady();
          });
        }
      } catch(e) {}
    }

    if (appReadyFired) {
      markReady();
      return;
    }

    var sp = document.querySelector('.splash-screen');
    if (sp) sawLoader = true;

    var pre = document.getElementById('preloader');
    var preGone = !pre || pre.style.display === 'none' || getComputedStyle(pre).display === 'none';
    var spGone = !sp || sp.style.display === 'none' || getComputedStyle(sp).display === 'none';

    if (sawLoader && spGone && preGone && document.readyState === 'complete') {
      goneTicks++;
      if (goneTicks >= 3) markReady();
    } else {
      goneTicks = 0;
    }
  }, 180);
})();
</script>
${BODY_END}`;

const target = resolveIndexHtml();
if (!target) {
  console.error('❌ 找不到 SillyTavern/public/index.html，请在 ~/SillyTavern 目录下运行此脚本！');
  process.exit(1);
}

const backupPath = `${target}.aviana.bak`;
const scriptJsPath = path.resolve(path.dirname(target), 'script.js');
const scriptBakPath = `${scriptJsPath}.aviana.bak`;
const isRestore = process.argv.includes('--restore');

if (isRestore) {
  if (fs.existsSync(backupPath)) {
    fs.copyFileSync(backupPath, target);
    console.log('✅ 已从备份还原 index.html:', target);
  } else {
    let html = fs.readFileSync(target, 'utf8');
    html = stripBlock(html, HEAD_START, HEAD_END);
    html = stripBlock(html, BODY_START, BODY_END);
    fs.writeFileSync(target, html, 'utf8');
    console.log('✅ 已移除互动开屏注入代码:', target);
  }
  if (fs.existsSync(scriptBakPath)) {
    fs.copyFileSync(scriptBakPath, scriptJsPath);
    console.log('✅ 已还原 script.js 备份');
  }
  process.exit(0);
}

if (fs.existsSync(scriptJsPath)) {
  const sRaw = fs.readFileSync(scriptJsPath, 'utf8');
  if (sRaw.includes('custom-splash/hook.js')) {
    if (!fs.existsSync(scriptBakPath)) fs.writeFileSync(scriptBakPath, sRaw, 'utf8');
    const cleaned = sRaw
      .split('\n')
      .filter((line) => !line.includes('custom-splash/hook.js'))
      .join('\n');
    fs.writeFileSync(scriptJsPath, cleaned, 'utf8');
    console.log('🧹 已清理 public/script.js 里的旧开屏钩子（原文件已备份）');
  }
}

let html = fs.readFileSync(target, 'utf8');
if (!fs.existsSync(backupPath) && !html.includes(BODY_START)) {
  fs.copyFileSync(target, backupPath);
  console.log('📦 已备份原版 index.html 至:', backupPath);
}

html = stripBlock(html, HEAD_START, HEAD_END);
html = stripBlock(html, BODY_START, BODY_END);

html = html.replace(/<\/head>/i, () => `${HEAD_SNIPPET}\n</head>`);
html = html.replace(/<\/body>/i, () => `${BODY_SNIPPET}\n</body>`);

fs.writeFileSync(target, html, 'utf8');
console.log('🎉 互动开屏壳已成功注入！');
