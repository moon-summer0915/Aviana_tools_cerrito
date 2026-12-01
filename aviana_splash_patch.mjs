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
    min-height: 255px; display: flex; flex-direction: column; justify-content: center; gap: 10px;
    padding: 14px 12px; border-radius: 12px;
    background: rgba(128, 128, 128, 0.10);
    border: 1px solid var(--av-bd, rgba(128, 128, 128, 0.25));
  }
  .av-sp-single { display: flex; flex-direction: column; align-items: center; text-align: center; gap: 10px; }
  .av-sp-single img {
    width: 168px; height: 212px; max-width: 56vw;
    border-radius: 16px; object-fit: cover;
    border: 2px solid var(--av-ac, #8ab4f8);
    box-shadow: 0 6px 18px rgba(0, 0, 0, 0.22);
  }
  .av-sp-char-name { font-size: 17px; font-weight: 700; }
  .av-sp-quote { font-size: 13.5px; line-height: 1.55; opacity: 0.92; word-break: break-word; }
  .av-sp-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
  .av-sp-grid.is-6 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .av-sp-cell { display: flex; flex-direction: column; align-items: center; gap: 5px; text-align: center; }
  .av-sp-cell img {
    width: 72px; height: 90px; border-radius: 12px; object-fit: cover;
    border: 1px solid var(--av-bd, rgba(128,128,128,0.35));
  }
  .av-sp-grid.is-6 .av-sp-cell img { width: 62px; height: 78px; border-radius: 10px; }
  .av-sp-cell span { font-size: 12px; width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .av-sp-nav { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .av-sp-btn {
    padding: 7px 14px; border-radius: 999px; cursor: pointer; font-size: 12.5px;
    color: inherit; background: rgba(128, 128, 128, 0.14);
    border: 1px solid var(--av-bd, rgba(128, 128, 128, 0.3));
    touch-action: manipulation;
  }
  .av-sp-btn:active { transform: scale(0.96); }
  .av-sp-btn.is-primary { background: var(--av-ac, #4691f5); color: #fff; border-color: transparent; font-weight: 600; }
  .av-sp-dots { display: flex; justify-content: center; gap: 8px; padding: 6px 0; }
  .av-sp-dot { width: 12px; height: 12px; border-radius: 50%; border: 1.5px solid var(--av-ac, #8ab4f8); }
  .av-sp-dot.filled { background: var(--av-ac, #8ab4f5); }
  .av-sp-keypad { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
  .av-sp-key {
    padding: 12px 0; border-radius: 12px; font-size: 17px; font-weight: 600; cursor: pointer;
    color: inherit; background: rgba(128, 128, 128, 0.13);
    border: 1px solid var(--av-bd, rgba(128, 128, 128, 0.25));
    touch-action: manipulation;
  }
  .av-sp-key:active { transform: scale(0.94); }
  .av-sp-input {
    width: 100%; padding: 10px 12px; border-radius: 10px; font-size: 16px; outline: none;
    color: inherit; background: rgba(128, 128, 128, 0.12);
    border: 1px solid var(--av-bd, rgba(128, 128, 128, 0.35));
  }
  .av-sp-petal-stage {
    position: relative; height: 220px; border-radius: 12px; overflow: hidden;
    background: rgba(128, 128, 128, 0.08);
    border: 1px solid var(--av-bd, rgba(128, 128, 128, 0.22));
    display: flex; align-items: center; justify-content: center; text-align: center; padding: 16px;
  }
  .av-sp-petal {
    position: absolute; font-size: 26px; cursor: pointer;
    padding: 8px; min-width: 42px; min-height: 42px;
    touch-action: manipulation;
    display: inline-flex; align-items: center; justify-content: center;
    transition: transform 0.2s ease, opacity 0.2s ease, left 0.45s ease, top 0.45s ease;
    z-index: 3;
  }
  .av-sp-petal img { width: 30px; height: 30px; object-fit: contain; pointer-events: none; }
  @keyframes avFloatA {
    0% { transform: translate(0, 0) rotate(0deg); }
    50% { transform: translate(24px, -22px) rotate(18deg); }
    100% { transform: translate(-18px, 18px) rotate(-14deg); }
  }
  @keyframes avFloatB {
    0% { transform: translate(0, 0) rotate(0deg); }
    50% { transform: translate(-26px, 20px) rotate(-20deg); }
    100% { transform: translate(20px, -16px) rotate(15deg); }
  }
  @keyframes avFloatC {
    0% { transform: translate(0, 0) rotate(0deg); }
    50% { transform: translate(16px, 26px) rotate(12deg); }
    100% { transform: translate(-22px, -20px) rotate(-18deg); }
  }
  .av-sp-foot { display: flex; align-items: center; justify-content: space-between; font-size: 12px; opacity: 0.85; padding-top: 4px; }
  .av-sp-skip { text-decoration: underline; cursor: pointer; opacity: 0.78; padding: 4px; touch-action: manipulation; }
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

  // 关键：当酒馆 1.19 自己的 <dialog> 加载框弹出时，立即把我们的 <dialog> 提到顶层，否则所有按钮都会被锁死点不动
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
    topObs.disconnect();
    root.classList.add('is-fading');
    document.documentElement.classList.remove('aviana-splash-active');
    setTimeout(function(){
      try { if (root.open && typeof root.close === 'function') root.close(); } catch(e) {}
      root.remove();
    }, 480);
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
    var rawList = (layout === 'quotes' || chars.length === 0)
      ? quotes.map(function(q){ return { isQuote: true, quote: q }; })
      : chars;
    // 每次进入都洗牌，确保上下页切换的是随机角色
    var list = shuffleArr(rawList);
    var totalPages = Math.max(1, Math.ceil(list.length / perPage));
    var page = 0;

    var body = document.createElement('div');
    body.className = 'av-sp-book-body';
    card.appendChild(body);

    var nav = document.createElement('div');
    nav.className = 'av-sp-nav';
    var prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'av-sp-btn';
    prevBtn.textContent = '◀ 上一页';
    var pageInfo = document.createElement('span');
    pageInfo.className = 'av-sp-sub';
    var nextBtn = document.createElement('button');
    nextBtn.type = 'button';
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
