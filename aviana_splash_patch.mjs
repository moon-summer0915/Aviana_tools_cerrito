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
  html.aviana-splash-active .splash-screen {
    opacity: 0 !important;
    visibility: hidden !important;
    pointer-events: none !important;
  }
</style>
${HEAD_END}`;

const BODY_SNIPPET = `${BODY_START}
<div id="aviana-splash-root" style="display:none;"></div>
<style id="aviana-splash-style">
  #aviana-splash-root {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    transition: opacity 0.45s ease;
    overflow: hidden;
    user-select: none;
    -webkit-tap-highlight-color: transparent;
  }
  #aviana-splash-root.is-fading { opacity: 0 !important; pointer-events: none !important; }
  #aviana-splash-root * { box-sizing: border-box; }
  .av-sp-bgmask {
    position: absolute; inset: 0;
    background: rgba(0, 0, 0, 0.25);
    backdrop-filter: blur(6px);
    -webkit-backdrop-filter: blur(6px);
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
  .av-sp-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .av-sp-title { font-size: 16px; font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .av-sp-sub { font-size: 12px; opacity: 0.78; }
  .av-sp-book-body {
    min-height: 220px; display: flex; flex-direction: column; justify-content: center; gap: 10px;
    padding: 12px; border-radius: 12px;
    background: rgba(128, 128, 128, 0.10);
    border: 1px solid var(--av-bd, rgba(128, 128, 128, 0.25));
  }
  .av-sp-single { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 10px; }
  .av-sp-single img { width: 88px; height: 88px; border-radius: 50%; object-fit: cover; border: 2px solid var(--av-ac, #8ab4f8); }
  .av-sp-char-name { font-size: 16px; font-weight: 700; }
  .av-sp-quote { font-size: 13px; line-height: 1.55; opacity: 0.9; word-break: break-word; }
  .av-sp-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
  .av-sp-grid.is-6 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .av-sp-cell { display: flex; flex-direction: column; align-items: center; gap: 5px; text-align: center; }
  .av-sp-cell img { width: 54px; height: 54px; border-radius: 12px; object-fit: cover; border: 1px solid var(--av-bd, rgba(128,128,128,0.35)); }
  .av-sp-cell span { font-size: 12px; width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .av-sp-nav { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .av-sp-btn {
    padding: 6px 12px; border-radius: 999px; cursor: pointer; font-size: 12.5px;
    color: inherit; background: rgba(128, 128, 128, 0.14);
    border: 1px solid var(--av-bd, rgba(128, 128, 128, 0.3));
  }
  .av-sp-btn.is-primary { background: var(--av-ac, #4691f5); color: #fff; border-color: transparent; font-weight: 600; }
  .av-sp-dots { display: flex; justify-content: center; gap: 8px; padding: 6px 0; }
  .av-sp-dot { width: 12px; height: 12px; border-radius: 50%; border: 1.5px solid var(--av-ac, #8ab4f8); }
  .av-sp-dot.filled { background: var(--av-ac, #8ab4f5); }
  .av-sp-keypad { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
  .av-sp-key {
    padding: 11px 0; border-radius: 12px; font-size: 17px; font-weight: 600; cursor: pointer;
    color: inherit; background: rgba(128, 128, 128, 0.13);
    border: 1px solid var(--av-bd, rgba(128, 128, 128, 0.25));
  }
  .av-sp-key:active { transform: scale(0.95); }
  .av-sp-input {
    width: 100%; padding: 10px 12px; border-radius: 10px; font-size: 16px; outline: none;
    color: inherit; background: rgba(128, 128, 128, 0.12);
    border: 1px solid var(--av-bd, rgba(128, 128, 128, 0.35));
  }
  .av-sp-petal-stage {
    position: relative; height: 210px; border-radius: 12px; overflow: hidden;
    background: rgba(128, 128, 128, 0.08);
    border: 1px solid var(--av-bd, rgba(128, 128, 128, 0.22));
    display: flex; align-items: center; justify-content: center; text-align: center; padding: 14px;
  }
  .av-sp-petal {
    position: absolute; font-size: 24px; cursor: pointer;
    animation: avPetalFall 4.5s linear infinite;
    touch-action: manipulation;
    display: inline-flex; align-items: center; justify-content: center;
  }
  .av-sp-petal img { width: 28px; height: 28px; object-fit: contain; pointer-events: none; }
  @keyframes avPetalFall {
    0% { transform: translateY(-25px) rotate(0deg); opacity: 0.95; }
    100% { transform: translateY(225px) rotate(220deg); opacity: 0.25; }
  }
  .av-sp-foot { display: flex; align-items: center; justify-content: space-between; font-size: 12px; opacity: 0.85; padding-top: 4px; }
  .av-sp-skip { text-decoration: underline; cursor: pointer; opacity: 0.75; }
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

  var mode = cfg.mode || 'book';
  var theme = cfg.theme || {};
  var bg = theme.bg || '#181a22';
  var fg = theme.fg || '#f0f2f5';
  var bd = theme.bd || 'rgba(128,128,128,0.3)';
  var ac = theme.ac || '#4691f5';

  // 直接挂载到 <html> 根元素并内联全屏置顶样式，彻底脱离 body 与 #sheld 的遮挡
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

  if (cfg.bgImage) {
    root.style.setProperty('background-image', 'url("' + cfg.bgImage.replace(/"/g, '%22') + '")', 'important');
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

  function dismissSplash() {
    if (dismissed) return;
    dismissed = true;
    root.classList.add('is-fading');
    document.documentElement.classList.remove('aviana-splash-active');
    setTimeout(function(){ root.remove(); }, 480);
  }

  function tryAutoExit() {
    if (!stReady || !lockUnlocked) return;
    if (cfg.autoFade !== false || mode === 'lock') {
      dismissSplash();
    } else {
      var stEl = root.querySelector('.av-sp-status');
      if (stEl) stEl.textContent = '✨ 加载完成 · 点右下角进入';
    }
  }

  var card = document.createElement('div');
  card.className = 'av-sp-card';
  root.appendChild(card);

  var head = document.createElement('div');
  head.className = 'av-sp-head';
  var title = document.createElement('div');
  title.className = 'av-sp-title';
  title.textContent = cfg.title || (mode === 'lock' ? '🔐 请输入通行密码' : mode === 'petals' ? '🌸 轻点解闷' : '📖 角色手账');
  var sub = document.createElement('div');
  sub.className = 'av-sp-sub';
  sub.textContent = mode === 'lock' ? '🔒' : 'Loading...';
  head.appendChild(title);
  head.appendChild(sub);
  card.appendChild(head);

  if (mode === 'book') {
    var layout = cfg.bookLayout || 'single';
    var perPage = layout === 'grid6' ? 6 : layout === 'grid4' ? 4 : 1;
    var list = (layout === 'quotes' || chars.length === 0) ? quotes.map(function(q){ return { isQuote: true, quote: q }; }) : chars;
    var totalPages = Math.max(1, Math.ceil(list.length / perPage));
    var page = Math.floor(Math.random() * totalPages);

    var body = document.createElement('div');
    body.className = 'av-sp-book-body';
    card.appendChild(body);

    var nav = document.createElement('div');
    nav.className = 'av-sp-nav';
    var prevBtn = document.createElement('button');
    prevBtn.className = 'av-sp-btn';
    prevBtn.textContent = '◀ 上一页';
    var pageInfo = document.createElement('span');
    pageInfo.className = 'av-sp-sub';
    var nextBtn = document.createElement('button');
    nextBtn.className = 'av-sp-btn';
    nextBtn.textContent = '下一页 ▶';
    nav.appendChild(prevBtn);
    nav.appendChild(pageInfo);
    nav.appendChild(nextBtn);
    card.appendChild(nav);

    function renderPage() {
      body.textContent = '';
      pageInfo.textContent = (page + 1) + ' / ' + totalPages;
      var slice = list.slice(page * perPage, page * perPage + perPage);
      if (slice.length && slice[0].isQuote) {
        var qBox = document.createElement('div');
        qBox.className = 'av-sp-single';
        var qTxt = document.createElement('div');
        qTxt.className = 'av-sp-quote';
        qTxt.textContent = '“' + slice[0].quote + '”';
        qBox.appendChild(qTxt);
        body.appendChild(qBox);
      } else if (perPage === 1 && slice[0]) {
        var c = slice[0];
        var wrap = document.createElement('div');
        wrap.className = 'av-sp-single';
        if (c.img) {
          var im = document.createElement('img');
          im.src = c.img;
          wrap.appendChild(im);
        }
        var nm = document.createElement('div');
        nm.className = 'av-sp-char-name';
        nm.textContent = c.name;
        wrap.appendChild(nm);
        var qt = document.createElement('div');
        qt.className = 'av-sp-quote';
        qt.textContent = c.quote || quotes[page % quotes.length];
        wrap.appendChild(qt);
        body.appendChild(wrap);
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
        body.appendChild(grid);
      }
    }
    prevBtn.onclick = function(){ page = (page - 1 + totalPages) % totalPages; renderPage(); };
    nextBtn.onclick = function(){ page = (page + 1) % totalPages; renderPage(); };
    renderPage();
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
    msg.textContent = '轻点飘落的小元素，抽取一句随机语录 ✨';
    stage.appendChild(msg);
    card.appendChild(stage);

    var icons = (Array.isArray(cfg.petalIcons) && cfg.petalIcons.length) ? cfg.petalIcons : ['🌸', '✨', '🪷', '🫧'];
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
        p.style.left = (8 + (idx * 11) % 82) + '%';
        p.style.animationDelay = (idx * 0.55) + 's';
        p.style.animationDuration = (3.4 + (idx % 3) * 0.9) + 's';
        p.onclick = function(){
          count++;
          sub.textContent = '已戳 ' + count + ' 次';
          msg.textContent = '“' + quotes[Math.floor(Math.random() * quotes.length)] + '”';
          p.style.opacity = '0.2';
          setTimeout(function(){ p.style.opacity = ''; }, 400);
        };
        stage.appendChild(p);
      })(i);
    }
  }

  var foot = document.createElement('div');
  foot.className = 'av-sp-foot';
  var statusEl = document.createElement('span');
  statusEl.className = 'av-sp-status';
  statusEl.textContent = '正在唤醒酒馆…';
  var skipEl = document.createElement('span');
  skipEl.className = 'av-sp-skip';
  skipEl.textContent = mode === 'lock' ? '' : '立即进入 ›';
  skipEl.onclick = dismissSplash;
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
