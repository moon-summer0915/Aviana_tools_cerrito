import { KEYS, loadJson, saveJson, getContextSafe } from './utils.js';

const DEFAULT_SPLASH = {
  enabled: true,
  mode: 'book',
  bookLayout: 'single',
  showBookCover: true,
  coverImage: '',
  autoFlip: true,
  autoFlipSec: 2.5,
  autoFade: true,
  title: '',
  loadingText: '正在唤醒酒馆…',
  bgImage: '',
  password: '1234',
  lockHint: '',
  petalIcons: ['🌸', '✨', '🪷', '🫧'],
  quotes: [
    '故事正在铺开，请稍候片刻…',
    '风吹过玉兰枝头，世界线正在收束。',
    '每一次重逢，都是蓄谋已久的开篇。',
  ],
  theme: {},
};

function parsePetalIcons(raw) {
  const str = String(raw || '').trim();
  if (!str) return DEFAULT_SPLASH.petalIcons;
  let parts = str.split(/[\s,，、]+/).filter(Boolean);
  if (parts.length === 1 && !/^(https?:\/\/|\/|data:image\/)/i.test(parts[0])) {
    if (typeof Intl !== 'undefined' && Intl.Segmenter) {
      const seg = new Intl.Segmenter('zh', { granularity: 'grapheme' });
      const chars = Array.from(seg.segment(parts[0]), (s) => s.segment).filter((c) => c.trim());
      if (chars.length > 1) parts = chars;
    }
  }
  return parts.length ? parts : DEFAULT_SPLASH.petalIcons;
}

export function loadSplashConfig() {
  const s = loadJson(KEYS.SPLASH_CONFIG, {});
  const sec = Number(s.autoFlipSec);
  return {
    ...DEFAULT_SPLASH,
    ...s,
    showBookCover: s.showBookCover !== false,
    autoFlip: s.autoFlip !== false,
    autoFlipSec: Number.isFinite(sec) && sec >= 0.8 && sec <= 20 ? sec : 2.5,
    loadingText: typeof s.loadingText === 'string' && s.loadingText.trim() ? s.loadingText.trim() : DEFAULT_SPLASH.loadingText,
    petalIcons: Array.isArray(s.petalIcons) && s.petalIcons.length > 0 ? s.petalIcons : DEFAULT_SPLASH.petalIcons,
    quotes: Array.isArray(s.quotes) && s.quotes.length > 0 ? s.quotes : DEFAULT_SPLASH.quotes,
  };
}

function captureThemeSnapshot() {
  try {
    const cs = getComputedStyle(document.body);
    return {
      bg: cs.getPropertyValue('--SmartThemeBlurTintColor').trim() || cs.backgroundColor || '#181a22',
      fg: cs.getPropertyValue('--SmartThemeBodyColor').trim() || cs.color || '#f0f2f5',
      bd: cs.getPropertyValue('--SmartThemeBorderColor').trim() || 'rgba(128,128,128,0.3)',
      ac: cs.getPropertyValue('--SmartThemeQuoteColor').trim() || cs.getPropertyValue('--SmartThemeEmColor').trim() || '#4691f5',
    };
  } catch (_) {
    return {};
  }
}

export function syncSplashCache() {
  const ctx = getContextSafe();
  if (!ctx) return;

  const curCfg = loadJson(KEYS.SPLASH_CONFIG, null);
  if (curCfg) {
    curCfg.theme = captureThemeSnapshot();
    saveJson(KEYS.SPLASH_CONFIG, curCfg);
  }

  const chars = Array.isArray(ctx.characters) ? ctx.characters : [];
  if (chars.length === 0) return;

  const domImgs = new Map();
  document.querySelectorAll('#rm_print_characters_block .character_select').forEach((el) => {
    const chid = el.getAttribute('chid');
    const src = el.querySelector('.avatar img')?.getAttribute('src');
    if (chid !== null && src) domImgs.set(String(chid), src);
  });

  const cached = chars.slice(0, 120).map((ch, idx) => ({
    name: ch.name || '未命名',
    img: domImgs.get(String(idx)) || `/thumbnail?type=avatar&file=${encodeURIComponent(ch.avatar || '')}`,
  }));

  saveJson(KEYS.SPLASH_CHARS, cached);
}

const TERMUX_INSTALL_CMD = `cd ~/SillyTavern && F=$(find . -maxdepth 6 -name 'aviana_splash_patch*' 2>/dev/null | head -n 1) && [ -n "$F" ] && node "$F" || echo "未找到文件"`;
const TERMUX_RESTORE_CMD = `cd ~/SillyTavern && F=$(find . -maxdepth 6 -name 'aviana_splash_patch*' 2>/dev/null | head -n 1) && [ -n "$F" ] && node "$F" --restore || echo "未找到文件"`;

export function openSplashConfiguratorModal() {
  document.getElementById('aviana-modal-dialog')?.remove();
  const cfg = loadSplashConfig();

  const dialog = document.createElement('dialog');
  dialog.id = 'aviana-modal-dialog';
  dialog.className = 'aviana-modal-dialog';

  const titleEl = document.createElement('div');
  titleEl.className = 'aviana-modal-title';
  titleEl.textContent = '🎨 定制互动开屏（0秒替换1.19开屏）';
  dialog.appendChild(titleEl);

  const descEl = document.createElement('div');
  descEl.className = 'aviana-modal-desc';
  descEl.textContent = '注入一次后，改书本封面/PPT间隔/加载文字/图标只需在这里点保存，刷新即生效！';
  dialog.appendChild(descEl);

  const form = document.createElement('div');
  form.className = 'aviana-sp-form';

  const mkField = (labelText, el) => {
    const box = document.createElement('div');
    box.className = 'aviana-sp-field';
    const lbl = document.createElement('div');
    lbl.className = 'aviana-sp-lbl';
    lbl.textContent = labelText;
    box.appendChild(lbl);
    box.appendChild(el);
    return box;
  };

  const enableLabel = document.createElement('label');
  enableLabel.className = 'aviana-narrow-row';
  enableLabel.style.cursor = 'pointer';
  const enableCb = document.createElement('input');
  enableCb.type = 'checkbox';
  enableCb.checked = cfg.enabled;
  const enableTxt = document.createElement('span');
  enableTxt.textContent = '启用自定义互动开屏（关闭则恢复默认）';
  enableLabel.appendChild(enableCb);
  enableLabel.appendChild(enableTxt);
  form.appendChild(enableLabel);

  const modeSel = document.createElement('select');
  modeSel.className = 'aviana-select';
  modeSel.style.width = '100%';
  [
    { v: 'book', t: '📖 仿真翻书（封面 + 随机角色/语录 + PPT轮播）' },
    { v: 'lock', t: '🔐 密码锁 / 暗号解锁' },
    { v: 'petals', t: '🌸 戳飘落元素 / 随机语录互动' },
  ].forEach((o) => {
    const opt = document.createElement('option');
    opt.value = o.v;
    opt.textContent = o.t;
    if (cfg.mode === o.v) opt.selected = true;
    modeSel.appendChild(opt);
  });
  form.appendChild(mkField('开屏互动模式', modeSel));

  // 翻书专属配置组
  const bookGroup = document.createElement('div');
  bookGroup.className = 'aviana-sp-form';
  bookGroup.style.maxHeight = 'none';
  bookGroup.style.overflow = 'visible';

  const layoutSel = document.createElement('select');
  layoutSel.className = 'aviana-select';
  layoutSel.style.width = '100%';
  [
    { v: 'single', t: '一页 1 个角色（大竖版照片 + 名字）' },
    { v: 'grid4', t: '一页 4 个角色头像墙' },
    { v: 'grid6', t: '一页 6 个角色头像墙' },
    { v: 'quotes', t: '仅翻自定义语录（不展示角色）' },
  ].forEach((o) => {
    const opt = document.createElement('option');
    opt.value = o.v;
    opt.textContent = o.t;
    if (cfg.bookLayout === o.v) opt.selected = true;
    layoutSel.appendChild(opt);
  });
  bookGroup.appendChild(mkField('翻书内页排版', layoutSel));

  const coverLabel = document.createElement('label');
  coverLabel.className = 'aviana-narrow-row';
  coverLabel.style.cursor = 'pointer';
  const coverCb = document.createElement('input');
  coverCb.type = 'checkbox';
  coverCb.checked = cfg.showBookCover;
  const coverTxt = document.createElement('span');
  coverTxt.textContent = '先显示仿真精装封面，翻开后看内页';
  coverLabel.appendChild(coverCb);
  coverLabel.appendChild(coverTxt);
  bookGroup.appendChild(coverLabel);

  const coverImgInp = document.createElement('input');
  coverImgInp.type = 'text';
  coverImgInp.className = 'aviana-modal-input';
  coverImgInp.value = cfg.coverImage;
  coverImgInp.placeholder = '图片链接，留空为复古精装硬壳封面';
  const coverImgField = mkField('自定义书本封面图（可选）', coverImgInp);
  bookGroup.appendChild(coverImgField);

  const pptLabel = document.createElement('label');
  pptLabel.className = 'aviana-narrow-row';
  pptLabel.style.cursor = 'pointer';
  const pptCb = document.createElement('input');
  pptCb.type = 'checkbox';
  pptCb.checked = cfg.autoFlip;
  const pptTxt = document.createElement('span');
  pptTxt.textContent = '不点击时自动随机翻页（PPT 模式）';
  pptLabel.appendChild(pptCb);
  pptLabel.appendChild(pptTxt);
  bookGroup.appendChild(pptLabel);

  const pptSecInp = document.createElement('input');
  pptSecInp.type = 'number';
  pptSecInp.min = '0.8';
  pptSecInp.max = '20';
  pptSecInp.step = '0.5';
  pptSecInp.className = 'aviana-modal-input';
  pptSecInp.value = String(cfg.autoFlipSec);
  const pptSecField = mkField('自动翻页间隔（秒，如 2.5）', pptSecInp);
  bookGroup.appendChild(pptSecField);

  form.appendChild(bookGroup);

  // 漂浮物设置
  const petalWrap = document.createElement('div');
  const petalInp = document.createElement('input');
  petalInp.type = 'text';
  petalInp.className = 'aviana-modal-input';
  petalInp.value = cfg.petalIcons.join(' ');
  petalInp.placeholder = '空格隔开，如 🌸 ✨ 🐱 ⭐ 或贴图片链接';
  petalWrap.appendChild(petalInp);

  const petalPresets = document.createElement('div');
  petalPresets.className = 'aviana-narrow-row';
  petalPresets.style.marginTop = '6px';
  ['🌸 ✨ 🪷 🫧', '⭐ 🌙 ☁️ ✨', '🐱 🐾 💖 🎀', '🍁 🍂 🕯️ ☕'].forEach((preset) => {
    const pBtn = document.createElement('button');
    pBtn.type = 'button';
    pBtn.className = 'aviana-btn aviana-btn-mini';
    pBtn.textContent = preset;
    pBtn.onclick = (e) => {
      e.stopPropagation();
      petalInp.value = preset;
    };
    petalPresets.appendChild(pBtn);
  });
  petalWrap.appendChild(petalPresets);
  const petalField = mkField('飘落可戳元素（支持 Emoji / 文字 / 图片链接）', petalWrap);
  form.appendChild(petalField);

  // 密码设置
  const pwdInp = document.createElement('input');
  pwdInp.type = 'text';
  pwdInp.className = 'aviana-modal-input';
  pwdInp.value = cfg.password;
  pwdInp.placeholder = '纯数字显示九宫格，文字显示暗号框';
  const pwdField = mkField('解锁密码 / 暗号（连点标题5次可紧急跳过）', pwdInp);
  form.appendChild(pwdField);

  // 通用文字与背景
  const titleInp = document.createElement('input');
  titleInp.type = 'text';
  titleInp.className = 'aviana-modal-input';
  titleInp.value = cfg.title;
  titleInp.placeholder = '留空默认显示 📖 角色手账';
  form.appendChild(mkField('书名 / 顶部标题（可选）', titleInp));

  const loadingInp = document.createElement('input');
  loadingInp.type = 'text';
  loadingInp.className = 'aviana-modal-input';
  loadingInp.value = cfg.loadingText;
  loadingInp.placeholder = '例如：正在唤醒酒馆…';
  form.appendChild(mkField('加载提示文字（自定义左下角文字）', loadingInp));

  const bgInp = document.createElement('input');
  bgInp.type = 'text';
  bgInp.className = 'aviana-modal-input';
  bgInp.value = cfg.bgImage;
  bgInp.placeholder = '图片链接，留空自动使用当前主题色';
  form.appendChild(mkField('整个开屏的背景图链接（可选）', bgInp));

  const quoteArea = document.createElement('textarea');
  quoteArea.className = 'aviana-modal-input aviana-sp-textarea';
  quoteArea.rows = 3;
  quoteArea.value = cfg.quotes.join('\n');
  quoteArea.placeholder = '每行一条语录';
  const quoteField = mkField('语录库（每行一条，纯语录翻书/花瓣共用）', quoteArea);
  form.appendChild(quoteField);

  const fadeLabel = document.createElement('label');
  fadeLabel.className = 'aviana-narrow-row';
  fadeLabel.style.cursor = 'pointer';
  const fadeCb = document.createElement('input');
  fadeCb.type = 'checkbox';
  fadeCb.checked = cfg.autoFade;
  const fadeTxt = document.createElement('span');
  fadeTxt.textContent = '酒馆加载完成后自动淡出进主页';
  fadeLabel.appendChild(fadeCb);
  fadeLabel.appendChild(fadeTxt);
  form.appendChild(fadeLabel);

  const cmdBox = document.createElement('div');
  cmdBox.className = 'aviana-modal-sec';
  const cmdTitle = document.createElement('div');
  cmdTitle.className = 'aviana-modal-sec-title';
  cmdTitle.textContent = '📱 Termux 首次注入 / 更新补丁指令：';
  const cmdBtns = document.createElement('div');
  cmdBtns.className = 'aviana-narrow-row';
  cmdBtns.style.marginTop = '6px';

  const copyInstallBtn = document.createElement('button');
  copyInstallBtn.type = 'button';
  copyInstallBtn.className = 'aviana-btn';
  copyInstallBtn.textContent = '📋 复制注入指令';
  copyInstallBtn.onclick = async (e) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(TERMUX_INSTALL_CMD);
      window.toastr?.success?.('已复制注入指令，去 Termux 粘贴回车即可！');
    } catch (_) {
      window.prompt('复制下面这行到 Termux 运行：', TERMUX_INSTALL_CMD);
    }
  };

  const copyRestoreBtn = document.createElement('button');
  copyRestoreBtn.type = 'button';
  copyRestoreBtn.className = 'aviana-btn';
  copyRestoreBtn.textContent = '↩️ 复制还原原版指令';
  copyRestoreBtn.onclick = async (e) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(TERMUX_RESTORE_CMD);
      window.toastr?.info?.('已复制还原指令');
    } catch (_) {
      window.prompt('复制下面这行到 Termux 还原：', TERMUX_RESTORE_CMD);
    }
  };

  cmdBtns.appendChild(copyInstallBtn);
  cmdBtns.appendChild(copyRestoreBtn);
  cmdBox.appendChild(cmdTitle);
  cmdBox.appendChild(cmdBtns);
  form.appendChild(cmdBox);

  const syncFieldVis = () => {
    const isBook = modeSel.value === 'book';
    bookGroup.style.display = isBook ? 'flex' : 'none';
    coverImgField.style.display = isBook && coverCb.checked ? 'flex' : 'none';
    pptSecField.style.display = isBook && pptCb.checked ? 'flex' : 'none';
    petalField.style.display = modeSel.value === 'petals' ? 'flex' : 'none';
    pwdField.style.display = modeSel.value === 'lock' ? 'flex' : 'none';
    quoteField.style.display = modeSel.value === 'lock' ? 'none' : 'flex';
  };
  modeSel.addEventListener('change', syncFieldVis);
  coverCb.addEventListener('change', syncFieldVis);
  pptCb.addEventListener('change', syncFieldVis);
  syncFieldVis();

  dialog.appendChild(form);

  const actions = document.createElement('div');
  actions.className = 'aviana-modal-actions';
  actions.style.marginTop = '12px';

  const closeModal = () => {
    try {
      if (dialog.open && typeof dialog.close === 'function') dialog.close();
    } catch (_) {}
    dialog.remove();
  };

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'aviana-btn';
  cancelBtn.textContent = '取消';
  cancelBtn.onclick = (e) => { e.stopPropagation(); closeModal(); };

  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = 'aviana-btn is-active';
  saveBtn.textContent = '保存配置';
  saveBtn.onclick = (e) => {
    e.stopPropagation();
    const quotes = quoteArea.value.split('\n').map((x) => x.trim()).filter(Boolean);
    const flipSec = Number(pptSecInp.value);
    saveJson(KEYS.SPLASH_CONFIG, {
      enabled: enableCb.checked,
      mode: modeSel.value,
      bookLayout: layoutSel.value,
      showBookCover: coverCb.checked,
      coverImage: coverImgInp.value.trim(),
      autoFlip: pptCb.checked,
      autoFlipSec: Number.isFinite(flipSec) && flipSec >= 0.8 && flipSec <= 20 ? flipSec : 2.5,
      autoFade: fadeCb.checked,
      title: titleInp.value.trim(),
      loadingText: loadingInp.value.trim() || DEFAULT_SPLASH.loadingText,
      bgImage: bgInp.value.trim(),
      password: pwdInp.value.trim() || '1234',
      petalIcons: parsePetalIcons(petalInp.value),
      quotes: quotes.length ? quotes : DEFAULT_SPLASH.quotes,
      theme: captureThemeSnapshot(),
    });
    syncSplashCache();
    closeModal();
    window.toastr?.success?.('开屏配置已保存！如果已运行过 Termux 注入指令，下次刷新即可生效～');
  };

  actions.appendChild(cancelBtn);
  actions.appendChild(saveBtn);
  dialog.appendChild(actions);

  dialog.addEventListener('cancel', (e) => { e.preventDefault(); e.stopPropagation(); closeModal(); });
  ['pointerdown', 'touchstart'].forEach((evt) => dialog.addEventListener(evt, (e) => e.stopPropagation()));
  dialog.addEventListener('click', (e) => {
    e.stopPropagation();
    if (e.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closeModal();
    }
  });

  document.body.appendChild(dialog);
  if (typeof dialog.showModal === 'function') {
    try { dialog.showModal(); } catch (_) { dialog.setAttribute('open', ''); }
  } else {
    dialog.setAttribute('open', '');
  }
}
