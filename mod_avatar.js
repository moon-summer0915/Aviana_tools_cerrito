import { KEYS, loadJson, saveJson, getContextSafe } from './utils.js';

const defCrop = () => ({ xPct: 50, yPct: 50, scale: 100, ox: 0, oy: 0 });

const STATE = {
  enabled: false,
  docClickBound: false,
  lastCssText: '',
};

function getActiveThemeName() {
  try {
    const ctx = getContextSafe();
    const t = ctx?.powerUserSettings?.theme || document.getElementById('themes')?.value;
    return (t && String(t).trim()) || 'Default';
  } catch (_) {
    return 'Default';
  }
}

function loadCfg() {
  const s = loadJson(KEYS.AVATAR_CROP, {});
  const entryMode = ['both', 'magic', 'avatar'].includes(s.entryMode)
    ? s.entryMode
    : (s.allowAvatarClick === false ? 'magic' : 'both');
  return {
    layout: ['default', 'left', 'split', 'top', 'hide'].includes(s.layout) ? s.layout : 'default',
    entryMode,
    showFloatBtn: Boolean(s.showFloatBtn),
    bindTheme: s.bindTheme !== false,
    cardMode: ['sync', 'custom', 'off'].includes(s.cardMode) ? s.cardMode : 'sync',
    crops: s.crops && typeof s.crops === 'object' ? s.crops : {},
    themeCrops: s.themeCrops && typeof s.themeCrops === 'object' ? s.themeCrops : {},
    cardCrops: s.cardCrops && typeof s.cardCrops === 'object' ? s.cardCrops : {},
    themeCardCrops: s.themeCardCrops && typeof s.themeCardCrops === 'object' ? s.themeCardCrops : {},
  };
}

function saveCfg(c) {
  saveJson(KEYS.AVATAR_CROP, c);
}

function getCropMap(cfg, isCardScope) {
  const tName = getActiveThemeName();
  if (isCardScope) {
    if (!cfg.bindTheme) return cfg.cardCrops;
    if (!cfg.themeCardCrops[tName]) cfg.themeCardCrops[tName] = {};
    return cfg.themeCardCrops[tName];
  }
  if (!cfg.bindTheme) return cfg.crops;
  if (!cfg.themeCrops[tName]) cfg.themeCrops[tName] = {};
  return cfg.themeCrops[tName];
}

function extractAvatarKey(src) {
  if (!src) return '';
  try {
    const u = new URL(src, window.location.origin);
    const fileParam = u.searchParams.get('file');
    if (fileParam) return decodeURIComponent(fileParam);
    const seg = u.pathname.split('/').filter(Boolean).pop();
    return seg ? decodeURIComponent(seg) : src;
  } catch (_) {
    return String(src);
  }
}

function getAllTargetImgs() {
  const imgs = [];
  document.querySelectorAll('#chat .mes .avatar img').forEach((img) => imgs.push({ img, kind: 'chat' }));
  document.querySelectorAll('#rm_print_characters_block .character_select .avatar img').forEach((img) => imgs.push({ img, kind: 'card' }));
  const preview = document.getElementById('avatar_load_preview');
  if (preview) imgs.push({ img: preview, kind: 'card' });
  return imgs;
}

function unwrapTightClip(img) {
  const wrap = img.parentElement;
  if (wrap && wrap.classList?.contains('av-tight-clip')) {
    wrap.replaceWith(img);
  }
}

function clearClipOnBox(box) {
  if (box && box.dataset.avClip === '1') {
    const prev = box.dataset.avPrevStyle || '';
    if (prev) box.setAttribute('style', prev);
    else box.removeAttribute('style');
    delete box.dataset.avClip;
    delete box.dataset.avPrevStyle;
  }
}

function resetInlineCrop(img, manageClipFrame = true) {
  if (img.dataset.avImgStyled === '1') {
    const prevImg = img.dataset.avPrevImgStyle || '';
    if (prevImg) img.setAttribute('style', prevImg);
    else img.removeAttribute('style');
    delete img.dataset.avImgStyled;
    delete img.dataset.avPrevImgStyle;
  }
  delete img.dataset.avBaseTransform;
  if (manageClipFrame) {
    unwrapTightClip(img);
    clearClipOnBox(img.closest('.avatar'));
    clearClipOnBox(img.closest('label[for="add_avatar_button"]'));
  }
}

function tagAndGetImgs() {
  const items = getAllTargetImgs();
  items.forEach((it) => {
    const rawSrc = it.img.getAttribute('src') || it.img.src || '';
    if (it.img.dataset.avLastSrc !== rawSrc) {
      it.img.dataset.avLastSrc = rawSrc;
      const k = extractAvatarKey(rawSrc);
      if (k) it.img.dataset.avKey = k;
      else delete it.img.dataset.avKey;
      // 图片 src 变化时（如切换角色卡详情），清掉旧框缓存避免沿用上一张图的裁剪框
      delete it.img.dataset.avAppliedSig;
      if (it.img.id === 'avatar_load_preview') {
        resetInlineCrop(it.img, true);
      }
    }
    it.key = it.img.dataset.avKey || '';
  });
  return items;
}

function cropSigOf(key, d, visible) {
  if (!d) return `${key}::none::${visible ? 1 : 0}`;
  return `${key}::${d.xPct},${d.yPct},${d.scale},${d.ox},${d.oy}::${visible ? 1 : 0}`;
}

function applyInlineCropToImg(img, key, d, manageClipFrame) {
  const isVisible = img.offsetParent !== null;
  const sig = cropSigOf(key, d, isVisible);
  if (img.dataset.avAppliedSig === sig) return;
  img.dataset.avAppliedSig = sig;

  const isPreview = img.id === 'avatar_load_preview';
  const clipBox = isPreview
    ? (img.closest('label[for="add_avatar_button"]') || img.closest('.avatar'))
    : img.closest('.avatar');

  const isModified = Boolean(d && (d.scale > 100 || d.ox !== 0 || d.oy !== 0 || d.xPct !== 50 || d.yPct !== 50));
  const needClip = Boolean(d && (d.scale > 100 || d.ox !== 0 || d.oy !== 0));

  if (!isModified) {
    resetInlineCrop(img, manageClipFrame);
    return;
  }

  // 在修改内联样式前记录图片原有的定位和 CSS transform（避免覆盖美化的居中/绝对定位）
  if (img.dataset.avImgStyled !== '1') {
    const baseCs = getComputedStyle(img);
    img.dataset.avBaseTransform = baseCs.transform || 'none';
    img.dataset.avBasePosition = baseCs.position || 'static';
    img.dataset.avImgStyled = '1';
    img.dataset.avPrevImgStyle = img.getAttribute('style') || '';
  }

  const basePos = img.dataset.avBasePosition || 'static';
  const isPositioned = basePos === 'absolute' || basePos === 'fixed';
  const hasBaseTransform = Boolean(img.dataset.avBaseTransform && img.dataset.avBaseTransform !== 'none');

  let allowTransform = needClip && !hasBaseTransform;

  if (manageClipFrame) {
    if (!needClip) {
      unwrapTightClip(img);
      clearClipOnBox(clipBox);
    } else if (!isVisible) {
      // 抽屉未展开时先不做包裹裁剪，防止量出 0px/异常尺寸把图裁没
      allowTransform = false;
      unwrapTightClip(img);
      clearClipOnBox(clipBox);
    } else {
      const imgR = img.getBoundingClientRect();
      const boxR = clipBox ? clipBox.getBoundingClientRect() : null;
      const boxIsTight = Boolean(
        clipBox && boxR && imgR.width > 20 && imgR.height > 20 &&
        Math.abs(boxR.width - imgR.width) <= 14 &&
        Math.abs(boxR.height - imgR.height) <= 14
      );

      if (boxIsTight) {
        unwrapTightClip(img);
        if (clipBox.dataset.avClip !== '1') {
          const csImg = getComputedStyle(img);
          const csBox = getComputedStyle(clipBox);
          clipBox.dataset.avClip = '1';
          clipBox.dataset.avPrevStyle = clipBox.getAttribute('style') || '';
          clipBox.style.setProperty('overflow', 'hidden', 'important');
          if (csImg.borderRadius && csImg.borderRadius !== '0px' && (!csBox.borderRadius || csBox.borderRadius === '0px')) {
            clipBox.style.setProperty('border-radius', csImg.borderRadius, 'important');
          }
          if (!isPreview) {
            if (csImg.borderTopWidth !== '0px' && csBox.borderTopWidth === '0px') {
              clipBox.style.setProperty('border', csImg.border, 'important');
            }
            if (csImg.boxShadow && csImg.boxShadow !== 'none' && (!csBox.boxShadow || csBox.boxShadow === 'none')) {
              clipBox.style.setProperty('box-shadow', csImg.boxShadow, 'important');
            }
          }
        }
      } else if (!isPreview && !isPositioned && !hasBaseTransform && imgR.width > 20 && imgR.height > 20) {
        // 仅对气泡/角色列表里非绝对定位的普通头像尝试 tight-clip 包裹，角色卡详情大图绝不包裹 span
        clearClipOnBox(clipBox);
        let tight = img.parentElement;
        if (!tight || !tight.classList?.contains('av-tight-clip')) {
          const csImg = getComputedStyle(img);
          tight = document.createElement('span');
          tight.className = 'av-tight-clip';
          tight.style.cssText = [
            'display:inline-block!important',
            'overflow:hidden!important',
            'line-height:0!important',
            'vertical-align:middle!important',
            `width:${Math.round(imgR.width)}px!important`,
            `height:${Math.round(imgR.height)}px!important`,
            csImg.borderRadius ? `border-radius:${csImg.borderRadius}!important` : '',
            csImg.borderTopWidth !== '0px' ? `border:${csImg.border}!important` : '',
            csImg.boxShadow && csImg.boxShadow !== 'none' ? `box-shadow:${csImg.boxShadow}!important` : '',
          ].filter(Boolean).join(';');
          img.replaceWith(tight);
          tight.appendChild(img);
        }
      } else {
        // 角色卡详情页外框与图片不紧贴或使用绝对定位美化时：安全降级为仅 object-position 移位，绝不吞掉头像
        allowTransform = false;
        unwrapTightClip(img);
        clearClipOnBox(clipBox);
      }
    }
  }

  img.style.setProperty('object-fit', 'cover', 'important');
  img.style.setProperty('object-position', `${d.xPct}% ${d.yPct}%`, 'important');

  if (allowTransform) {
    img.style.setProperty('transform-origin', `${d.xPct}% ${d.yPct}%`, 'important');
    img.style.setProperty('transform', `translate(${d.ox}px, ${d.oy}px) scale(${(d.scale / 100).toFixed(2)})`, 'important');
    if (!isPreview) {
      img.style.setProperty('border', 'none', 'important');
      img.style.setProperty('box-shadow', 'none', 'important');
      img.style.setProperty('border-radius', '0', 'important');
    }
  } else {
    img.style.removeProperty('transform-origin');
    img.style.removeProperty('transform');
    img.style.removeProperty('border');
    img.style.removeProperty('box-shadow');
    img.style.removeProperty('border-radius');
  }
}

function syncFloatBtn(cfg) {
  const existing = document.getElementById('av-avt-float-btn');
  const shouldShow = STATE.enabled && cfg.showFloatBtn;
  if (!shouldShow) {
    existing?.remove();
    return;
  }
  if (existing) return;

  const btn = document.createElement('button');
  btn.id = 'av-avt-float-btn';
  btn.type = 'button';
  btn.title = '调整头像图片位置/缩放';
  btn.textContent = '🖼️';
  btn.style.cssText = [
    'position:fixed!important',
    'right:12px!important',
    'top:54px!important',
    'width:34px!important',
    'height:34px!important',
    'border-radius:50%!important',
    'z-index:2147482000!important',
    'display:flex!important',
    'align-items:center!important',
    'justify-content:center!important',
    'font-size:16px!important',
    'cursor:pointer!important',
    'opacity:0.75!important',
    'color:var(--SmartThemeBodyColor, #fff)!important',
    'background:var(--SmartThemeBlurTintColor, rgba(24,26,34,0.75))!important',
    'border:1px solid var(--SmartThemeBorderColor, rgba(128,128,128,0.4))!important',
    'box-shadow:0 4px 12px rgba(0,0,0,0.28)!important',
    'backdrop-filter:blur(8px)!important',
    '-webkit-backdrop-filter:blur(8px)!important',
    'padding:0!important',
    'touch-action:manipulation!important',
  ].join(';');
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    openAvatarTunerPanel('', '', 'chat');
  });
  document.body.appendChild(btn);
}

function applyBaseAndAllCrops() {
  if (!STATE.enabled) return;

  const c = loadCfg();
  const chatMap = getCropMap(c, false);
  const cardMap = getCropMap(c, true);
  syncFloatBtn(c);
  onAvatarMagicMenuOpened();

  let layoutCss = '';
  const resetPos = `html body #chat .mes .mesAvatarWrapper { position: relative !important; inset: auto !important; top: auto !important; left: auto !important; right: auto !important; bottom: auto !important; }`;
  if (c.layout === 'left') {
    layoutCss = `${resetPos} html body #chat .mes { flex-direction: row !important; }`;
  } else if (c.layout === 'split') {
    layoutCss = `${resetPos}
      html body #chat .mes[is_user="false"] { flex-direction: row !important; }
      html body #chat .mes[is_user="true"] { flex-direction: row-reverse !important; }`;
  } else if (c.layout === 'top') {
    layoutCss = `${resetPos}
      html body #chat .mes { flex-direction: column !important; align-items: center !important; }
      html body #chat .mes .mesAvatarWrapper { margin-bottom: 6px !important; }`;
  } else if (c.layout === 'hide') {
    layoutCss = `html body #chat .mes .mesAvatarWrapper { display: none !important; }`;
  }

  const canTapAvatar = c.entryMode === 'avatar' || c.entryMode === 'both';
  const avatarClickCss = canTapAvatar
    ? `
      html body #chat .mes .avatar::before,
      html body #chat .mes .avatar::after { pointer-events: none !important; }
      html body #chat .mes .mesAvatarWrapper .avatar,
      html body #chat .mes .mesAvatarWrapper .avatar img { pointer-events: auto !important; cursor: pointer !important; }
    `
    : '';

  // 不再篡改 label[for="add_avatar_button"] 的宽高，避免破坏美化主题对角色卡头像的定位
  const nextCss = `
    html body #avatar_load_preview,
    html body .av-tight-clip {
      pointer-events: auto !important;
    }
    dialog#av-avatar-panel::backdrop { background: transparent !important; }
    dialog#av-avatar-panel::before, dialog#av-avatar-panel::after { content: none !important; display: none !important; }
    dialog#av-avatar-panel * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
    .av-avt-row { position: relative; z-index: 2; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; width: 100%; min-height: 30px; }
    .av-avt-pill {
      padding: 4px 9px; border-radius: 999px; cursor: pointer; font-size: 11.5px;
      border: 1px solid var(--SmartThemeBorderColor, rgba(128,128,128,0.35));
      background: rgba(128,128,128,0.14); color: inherit; touch-action: manipulation; white-space: nowrap;
    }
    .av-avt-pill:disabled { opacity: 0.35; cursor: default; }
    .av-avt-pill.is-on {
      background: rgba(70, 145, 245, 0.28);
      border-color: var(--SmartThemeQuoteColor, #4691f5); font-weight: 600;
    }
    .av-avt-step {
      width: 26px !important; height: 26px !important; padding: 0 !important;
      border-radius: 50% !important; display: inline-flex !important; align-items: center !important; justify-content: center !important;
      font-size: 14px !important; font-weight: 700 !important; flex-shrink: 0 !important;
    }
    #av-avatar-panel input[type="range"].av-avt-slider {
      -webkit-appearance: none !important; appearance: none !important;
      flex: 1 1 80px !important; min-width: 70px !important; height: 6px !important;
      margin: 10px 2px !important; padding: 0 !important; border-radius: 999px !important;
      background: rgba(128, 128, 128, 0.35) !important; border: none !important; outline: none !important;
      box-shadow: none !important; cursor: pointer !important; touch-action: pan-x !important;
      position: relative !important; z-index: 3 !important; pointer-events: auto !important;
    }
    #av-avatar-panel input[type="range"].av-avt-slider::before,
    #av-avatar-panel input[type="range"].av-avt-slider::after { content: none !important; display: none !important; }
    #av-avatar-panel input[type="range"].av-avt-slider::-webkit-slider-thumb {
      -webkit-appearance: none !important; appearance: none !important;
      width: 20px !important; height: 20px !important; border-radius: 50% !important;
      background: var(--SmartThemeQuoteColor, #4691f5) !important;
      border: 2px solid #ffffff !important; box-shadow: 0 1px 4px rgba(0, 0, 0, 0.45) !important;
      margin: 0 !important; transform: none !important;
    }
    .av-avt-lbl { width: 52px; opacity: 0.9; flex-shrink: 0; font-size: 11.5px; }
    .av-avt-val { width: 42px; text-align: right; opacity: 0.88; flex-shrink: 0; font-size: 11.5px; }
    .av-avt-cur-name { font-size: 12px; font-weight: 600; max-width: 115px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .av-avt-hint { font-size: 11px; opacity: 0.68; line-height: 1.35; }
    ${avatarClickCss}
    ${layoutCss}
  `;

  let style = document.getElementById('av-avatar-tuner-style');
  if (!style) {
    style = document.createElement('style');
    style.id = 'av-avatar-tuner-style';
    document.head.appendChild(style);
  }
  if (STATE.lastCssText !== nextCss) {
    STATE.lastCssText = nextCss;
    style.textContent = nextCss;
  }

  tagAndGetImgs().forEach(({ img, kind, key }) => {
    if (!key) return;
    let raw = null;
    if (kind === 'chat') raw = chatMap[key];
    else if (c.cardMode === 'sync') raw = chatMap[key];
    else if (c.cardMode === 'custom') raw = cardMap[key];
    const d = raw ? { ...defCrop(), ...raw } : null;
    applyInlineCropToImg(img, key, d, true);
  });
}

function updateLiveCropFast(key, d, prevNeedClip, scope) {
  const needClip = d.scale > 100 || d.ox !== 0 || d.oy !== 0;
  const crossClip = needClip !== prevNeedClip;
  const cfg = loadCfg();
  const safeKey = key.replace(/\\/g, '\\\\').replace(/"/g, '\\"');

  if (scope === 'chat') {
    document.querySelectorAll(`#chat .mes .avatar img[data-av-key="${safeKey}"]`).forEach((img) => {
      applyInlineCropToImg(img, key, d, crossClip);
    });
  }
  if (scope === 'card' || (scope === 'chat' && cfg.cardMode === 'sync')) {
    document.querySelectorAll(`#rm_print_characters_block .character_select .avatar img[data-av-key="${safeKey}"]`).forEach((img) => {
      applyInlineCropToImg(img, key, d, crossClip);
    });
    const preview = document.getElementById('avatar_load_preview');
    if (preview && (preview.dataset.avKey === key || extractAvatarKey(preview.getAttribute('src') || preview.src) === key)) {
      applyInlineCropToImg(preview, key, d, crossClip);
    }
  }
}

function findLatestAvatarInfo(isUser) {
  const list = Array.from(document.querySelectorAll(`#chat .mes[is_user="${isUser ? 'true' : 'false'}"]`));
  for (let i = list.length - 1; i >= 0; i--) {
    const img = list[i].querySelector('.avatar img');
    if (img) {
      const key = img.dataset.avKey || extractAvatarKey(img.getAttribute('src') || img.src);
      const name = list[i].querySelector('.ch_name, .name_text')?.textContent?.trim() || (isUser ? 'User' : '角色');
      if (key) return { key, name };
    }
  }
  return { key: '', name: isUser ? 'User' : '角色' };
}

function findActiveCardAvatarInfo() {
  const preview = document.getElementById('avatar_load_preview');
  const pSrc = preview?.getAttribute('src') || preview?.src || '';
  if (preview && pSrc && !pSrc.includes('ai4.png')) {
    const k = extractAvatarKey(pSrc);
    const name = document.getElementById('character_name_pole')?.value?.trim() || findLatestAvatarInfo(false).name;
    if (k) return { key: k, name };
  }
  const ctx = getContextSafe();
  const ch = ctx?.characters?.[ctx.characterId];
  if (ch?.avatar) return { key: ch.avatar, name: ch.name || ch.avatar };
  return findLatestAvatarInfo(false);
}

export function openAvatarTunerPanel(initialKey = '', initialName = '', initialScope = 'chat') {
  const old = document.getElementById('av-avatar-panel');
  if (old) {
    try { if (old.open && typeof old.close === 'function') old.close(); } catch (_) {}
    old.remove();
  }

  tagAndGetImgs();
  let curScope = initialScope === 'card' ? 'card' : 'chat';
  let curKey = initialKey;
  let curName = initialName;
  if (!curKey) {
    const info = curScope === 'card' ? findActiveCardAvatarInfo() : findLatestAvatarInfo(false);
    curKey = info.key;
    curName = info.name;
  }

  let undoStack = [];
  let redoStack = [];
  const clearHistory = () => { undoStack = []; redoStack = []; };

  const panel = document.createElement('dialog');
  panel.id = 'av-avatar-panel';
  panel.style.cssText = [
    'position:fixed!important',
    'left:50%!important',
    'right:auto!important',
    'top:auto!important',
    'bottom:12px!important',
    'transform:translateX(-50%)!important',
    'margin:0!important',
    'width:calc(100vw - 24px)!important',
    'max-width:410px!important',
    'height:fit-content!important',
    'max-height:74dvh!important',
    'overflow-y:auto!important',
    'z-index:2147483647!important',
    'padding:12px 14px!important',
    'border-radius:14px!important',
    'font-size:12px!important',
    'color:var(--SmartThemeBodyColor, #f0f2f5)!important',
    'background-color:var(--SmartThemeBlurTintColor, rgba(24, 26, 34, 0.95))!important',
    'background-image:linear-gradient(var(--SmartThemeBlurTintColor, rgba(24,26,34,0.92)), var(--SmartThemeBlurTintColor, rgba(24,26,34,0.92)))!important',
    'border:1px solid var(--SmartThemeBorderColor, rgba(128,128,128,0.4))!important',
    'box-shadow:0 10px 32px rgba(0,0,0,0.48)!important',
    'backdrop-filter:blur(14px)!important',
    '-webkit-backdrop-filter:blur(14px)!important',
    'display:flex!important',
    'flex-direction:column!important',
    'gap:8px!important',
  ].join(';');

  const closePanel = () => {
    try { if (panel.open && typeof panel.close === 'function') panel.close(); } catch (_) {}
    panel.remove();
  };

  panel.addEventListener('cancel', (e) => { e.preventDefault(); e.stopPropagation(); closePanel(); });
  panel.addEventListener('click', (e) => {
    e.stopPropagation();
    if (e.target === panel) {
      const r = panel.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) closePanel();
    }
  });

  const sameCrop = (a, b) =>
    a.xPct === b.xPct && a.yPct === b.yPct && a.scale === b.scale && a.ox === b.ox && a.oy === b.oy;

  const render = () => {
    const cfg = loadCfg();
    const isEditingCard = curScope === 'card';
    const cropMap = getCropMap(cfg, isEditingCard);
    const liveObj = { ...defCrop(), ...(curKey ? cropMap[curKey] : {}) };
    panel.textContent = '';

    const head = document.createElement('div');
    head.className = 'av-avt-row';
    head.style.justifyContent = 'space-between';

    const left = document.createElement('div');
    left.style.cssText = 'display:flex;align-items:center;gap:4px;flex-wrap:wrap;';
    const curLbl = document.createElement('span');
    curLbl.className = 'av-avt-cur-name';
    curLbl.textContent = `🖼️ ${curName || '未找到头像'}`;
    left.appendChild(curLbl);

    const pickCharBtn = document.createElement('button');
    pickCharBtn.type = 'button';
    pickCharBtn.className = `av-avt-pill ${curScope === 'chat' ? 'is-on' : ''}`;
    pickCharBtn.textContent = '🎭气泡';
    pickCharBtn.onclick = () => {
      curScope = 'chat';
      const i = findLatestAvatarInfo(false);
      if (i.key) { curKey = i.key; curName = i.name; }
      clearHistory();
      render();
    };

    const pickUserBtn = document.createElement('button');
    pickUserBtn.type = 'button';
    pickUserBtn.className = 'av-avt-pill';
    pickUserBtn.textContent = '👤我';
    pickUserBtn.onclick = () => {
      curScope = 'chat';
      const i = findLatestAvatarInfo(true);
      if (i.key) { curKey = i.key; curName = i.name; }
      clearHistory();
      render();
    };

    const pickCardBtn = document.createElement('button');
    pickCardBtn.type = 'button';
    pickCardBtn.className = `av-avt-pill ${curScope === 'card' ? 'is-on' : ''}`;
    pickCardBtn.textContent = '📇角色卡';
    pickCardBtn.onclick = () => {
      curScope = 'card';
      const i = findActiveCardAvatarInfo();
      if (i.key) { curKey = i.key; curName = i.name; }
      clearHistory();
      render();
    };

    left.appendChild(pickCharBtn);
    left.appendChild(pickUserBtn);
    left.appendChild(pickCardBtn);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button'; closeBtn.className = 'av-avt-pill'; closeBtn.textContent = '✕';
    closeBtn.onclick = closePanel;
    head.appendChild(left);
    head.appendChild(closeBtn);
    panel.appendChild(head);

    const opRow = document.createElement('div');
    opRow.className = 'av-avt-row';
    opRow.style.justifyContent = 'space-between';

    const histGroup = document.createElement('div');
    histGroup.style.cssText = 'display:flex;align-items:center;gap:4px;';

    const undoBtn = document.createElement('button');
    undoBtn.type = 'button'; undoBtn.className = 'av-avt-pill'; undoBtn.textContent = '↩️ 撤回';
    undoBtn.disabled = undoStack.length === 0;

    const redoBtn = document.createElement('button');
    redoBtn.type = 'button'; redoBtn.className = 'av-avt-pill'; redoBtn.textContent = '↪️ 前进';
    redoBtn.disabled = redoStack.length === 0;

    const applySnapshot = (snap) => {
      if (!curKey) return;
      const latest = loadCfg();
      const m = getCropMap(latest, isEditingCard);
      if (sameCrop(snap, defCrop())) delete m[curKey];
      else m[curKey] = { ...snap };
      saveCfg(latest);
      applyBaseAndAllCrops();
      render();
    };

    undoBtn.onclick = () => {
      if (undoStack.length === 0) return;
      redoStack.push({ ...liveObj });
      applySnapshot(undoStack.pop());
    };
    redoBtn.onclick = () => {
      if (redoStack.length === 0) return;
      undoStack.push({ ...liveObj });
      applySnapshot(redoStack.pop());
    };

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button'; resetBtn.className = 'av-avt-pill'; resetBtn.textContent = '还原';
    resetBtn.onclick = () => {
      if (curKey && !sameCrop(liveObj, defCrop())) {
        undoStack.push({ ...liveObj });
        redoStack = [];
        delete cropMap[curKey];
        saveCfg(cfg);
      }
      applyBaseAndAllCrops();
      render();
    };

    histGroup.appendChild(undoBtn);
    histGroup.appendChild(redoBtn);
    histGroup.appendChild(resetBtn);

    const bindBtn = document.createElement('button');
    bindBtn.type = 'button';
    bindBtn.className = `av-avt-pill ${cfg.bindTheme ? 'is-on' : ''}`;
    bindBtn.textContent = cfg.bindTheme ? `🎨 ${getActiveThemeName()}` : '🌐 全局共用';
    bindBtn.onclick = () => {
      cfg.bindTheme = !cfg.bindTheme;
      saveCfg(cfg);
      clearHistory();
      applyBaseAndAllCrops();
      render();
    };

    opRow.appendChild(histGroup);
    opRow.appendChild(bindBtn);
    panel.appendChild(opRow);

    const cardSyncRow = document.createElement('div');
    cardSyncRow.className = 'av-avt-row';
    const csl = document.createElement('span'); csl.className = 'av-avt-lbl'; csl.textContent = '角色卡';
    cardSyncRow.appendChild(csl);
    [
      { k: 'sync', t: '同步气泡' },
      { k: 'custom', t: '独立调位置' },
      { k: 'off', t: '不改角色卡' },
    ].forEach((cm) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `av-avt-pill ${cfg.cardMode === cm.k ? 'is-on' : ''}`;
      b.textContent = cm.t;
      b.onclick = () => {
        cfg.cardMode = cm.k;
        saveCfg(cfg);
        if (cm.k !== 'custom' && curScope === 'card') curScope = 'chat';
        if (cm.k === 'custom' && curScope === 'chat') {
          const cardM = getCropMap(cfg, true);
          const chatM = getCropMap(cfg, false);
          if (curKey && !cardM[curKey] && chatM[curKey]) {
            cardM[curKey] = { ...chatM[curKey] };
            saveCfg(cfg);
          }
        }
        applyBaseAndAllCrops();
        render();
      };
      cardSyncRow.appendChild(b);
    });
    panel.appendChild(cardSyncRow);

    if (isEditingCard && cfg.cardMode !== 'custom') {
      const noteBox = document.createElement('div');
      noteBox.className = 'av-avt-hint';
      noteBox.style.padding = '4px 2px';
      noteBox.textContent = cfg.cardMode === 'sync'
        ? '当前角色卡列表和详情页正在自动同步聊天气泡的裁剪位置（保留各自方/圆外框）。若方圆框需要单独调，请点上方「独立调位置」。'
        : '当前已设为「不改角色卡」，点上方「同步气泡」或「独立调位置」即可启用。';
      panel.appendChild(noteBox);
    } else {
      const commitCrop = () => {
        if (!curKey) return;
        const latest = loadCfg();
        const m = getCropMap(latest, isEditingCard);
        if (sameCrop(liveObj, defCrop())) delete m[curKey];
        else m[curKey] = { ...liveObj };
        saveCfg(latest);
        applyBaseAndAllCrops();
      };

      const syncHistBtns = () => {
        undoBtn.disabled = undoStack.length === 0;
        redoBtn.disabled = redoStack.length === 0;
      };

      const mkSlider = (lbl, min, max, stepSize, val, unit, onTick) => {
        const row = document.createElement('div');
        row.className = 'av-avt-row';
        const l = document.createElement('span'); l.className = 'av-avt-lbl'; l.textContent = lbl;
        const minusBtn = document.createElement('button');
        minusBtn.type = 'button'; minusBtn.className = 'av-avt-pill av-avt-step'; minusBtn.textContent = '−';
        const r = document.createElement('input'); r.type = 'range'; r.className = 'av-avt-slider';
        r.min = String(min); r.max = String(max); r.value = String(val);
        const plusBtn = document.createElement('button');
        plusBtn.type = 'button'; plusBtn.className = 'av-avt-pill av-avt-step'; plusBtn.textContent = '+';
        const v = document.createElement('span'); v.className = 'av-avt-val'; v.textContent = val + unit;

        let dragStartSnap = null;
        const captureStart = () => { if (!dragStartSnap) dragStartSnap = { ...liveObj }; };

        r.addEventListener('pointerdown', captureStart);
        r.addEventListener('touchstart', captureStart, { passive: true });
        r.oninput = () => {
          if (!curKey) return;
          captureStart();
          const prevClip = liveObj.scale > 100 || liveObj.ox !== 0 || liveObj.oy !== 0;
          const n = parseInt(r.value, 10);
          v.textContent = n + unit;
          onTick(n);
          updateLiveCropFast(curKey, liveObj, prevClip, curScope);
        };
        r.onchange = () => {
          if (dragStartSnap && !sameCrop(dragStartSnap, liveObj)) {
            undoStack.push(dragStartSnap);
            if (undoStack.length > 30) undoStack.shift();
            redoStack = [];
            syncHistBtns();
          }
          dragStartSnap = null;
          commitCrop();
        };

        const nudge = (delta) => {
          if (!curKey) return;
          const curVal = parseInt(r.value, 10);
          const nextVal = Math.min(max, Math.max(min, curVal + delta));
          if (nextVal === curVal) return;
          undoStack.push({ ...liveObj });
          if (undoStack.length > 30) undoStack.shift();
          redoStack = [];
          syncHistBtns();
          r.value = String(nextVal);
          v.textContent = nextVal + unit;
          onTick(nextVal);
          commitCrop();
        };
        minusBtn.onclick = () => nudge(-stepSize);
        plusBtn.onclick = () => nudge(stepSize);

        row.appendChild(l);
        row.appendChild(minusBtn);
        row.appendChild(r);
        row.appendChild(plusBtn);
        row.appendChild(v);
        panel.appendChild(row);
      };

      mkSlider('图片缩放', 100, 250, 5, liveObj.scale, '%', (n) => { liveObj.scale = n; });
      mkSlider('上下位置', 0, 100, 5, liveObj.yPct, '%', (n) => { liveObj.yPct = n; });
      mkSlider('左右位置', 0, 100, 5, liveObj.xPct, '%', (n) => { liveObj.xPct = n; });
      mkSlider('微调上下', -50, 50, 2, liveObj.oy, 'px', (n) => { liveObj.oy = n; });
      mkSlider('微调左右', -50, 50, 2, liveObj.ox, 'px', (n) => { liveObj.ox = n; });
    }

    const layRow = document.createElement('div');
    layRow.className = 'av-avt-row';
    const ll = document.createElement('span'); ll.className = 'av-avt-lbl'; ll.textContent = '布局';
    layRow.appendChild(ll);
    [
      { k: 'default', t: '默认' }, { k: 'left', t: '靠左' },
      { k: 'split', t: '分列' }, { k: 'top', t: '顶中' }, { k: 'hide', t: '隐藏' },
    ].forEach((l) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `av-avt-pill ${cfg.layout === l.k ? 'is-on' : ''}`;
      b.textContent = l.t;
      b.onclick = () => { cfg.layout = l.k; saveCfg(cfg); applyBaseAndAllCrops(); render(); };
      layRow.appendChild(b);
    });
    panel.appendChild(layRow);

    const trigRow = document.createElement('div');
    trigRow.className = 'av-avt-row';
    const tl = document.createElement('span');
    tl.className = 'av-avt-lbl';
    tl.textContent = '呼出';
    trigRow.appendChild(tl);

    [
      { k: 'magic', t: '仅魔法棒' },
      { k: 'avatar', t: '仅点头像' },
      { k: 'both', t: '两个都用' },
    ].forEach((m) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `av-avt-pill ${cfg.entryMode === m.k ? 'is-on' : ''}`;
      b.textContent = m.t;
      b.onclick = () => {
        cfg.entryMode = m.k;
        saveCfg(cfg);
        applyBaseAndAllCrops();
        render();
      };
      trigRow.appendChild(b);
    });

    const floatBtnToggle = document.createElement('button');
    floatBtnToggle.type = 'button';
    floatBtnToggle.className = `av-avt-pill ${cfg.showFloatBtn ? 'is-on' : ''}`;
    floatBtnToggle.textContent = '悬浮按钮';
    floatBtnToggle.onclick = () => {
      cfg.showFloatBtn = !cfg.showFloatBtn;
      saveCfg(cfg);
      applyBaseAndAllCrops();
      render();
    };
    trigRow.appendChild(floatBtnToggle);
    panel.appendChild(trigRow);
  };

  render();
  document.body.appendChild(panel);
  if (typeof panel.showModal === 'function') {
    try { panel.showModal(); } catch (_) { panel.setAttribute('open', ''); }
  } else {
    panel.setAttribute('open', '');
  }
}

function openForMes(mes) {
  const img = mes?.querySelector?.('.avatar img');
  const key = img ? (img.dataset.avKey || extractAvatarKey(img.getAttribute('src') || img.src)) : '';
  const isUser = mes?.getAttribute?.('is_user') === 'true';
  const name = mes?.querySelector?.('.ch_name, .name_text')?.textContent?.trim() || (isUser ? 'User' : '角色');
  openAvatarTunerPanel(key, name, 'chat');
}

function bindGlobalAvatarClickOnce() {
  if (STATE.docClickBound) return;
  STATE.docClickBound = true;
  document.addEventListener('click', (e) => {
    if (!STATE.enabled) return;
    const mode = loadCfg().entryMode;
    if (mode !== 'avatar' && mode !== 'both') return;
    const avt = e.target?.closest?.('#chat .mes .avatar');
    if (!avt) return;
    const mes = avt.closest('.mes');
    if (!mes) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    openForMes(mes);
  }, true);
}

export function onAvatarMagicMenuOpened() {
  if (!STATE.enabled) return;
  const mode = loadCfg().entryMode;
  if (mode !== 'magic' && mode !== 'both') {
    document.getElementById('av-avt-magic-item')?.remove();
    return;
  }
  const menu = document.getElementById('extensionsMenu');
  if (!menu || document.getElementById('av-avt-magic-item')) return;
  const item = document.createElement('div');
  item.id = 'av-avt-magic-item';
  item.className = 'list-group-item flex-container flexGap5 interactable';
  item.tabIndex = 0;
  item.innerHTML = '<i class="fa-solid fa-crop-simple"></i><span>调整头像图片位置/缩放</span>';

  let lastFire = 0;
  const fire = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const now = Date.now();
    if (now - lastFire < 350) return;
    lastFire = now;
    if (menu.offsetParent !== null) document.getElementById('extensionsMenuButton')?.click();
    openAvatarTunerPanel('', '', 'chat');
  };
  item.addEventListener('pointerdown', (e) => e.stopPropagation());
  item.addEventListener('pointerup', fire);
  item.addEventListener('click', fire);
  menu.appendChild(item);
}

export function onAvatarThemeChanged() {
  if (!STATE.enabled) return;
  getAllTargetImgs().forEach(({ img }) => {
    delete img.dataset.avAppliedSig;
    resetInlineCrop(img, true);
  });
  applyBaseAndAllCrops();
}

export function processAvatarTuner(enabled) {
  STATE.enabled = Boolean(enabled);
  if (!STATE.enabled) {
    STATE.lastCssText = '';
    document.getElementById('av-avatar-tuner-style')?.remove();
    document.getElementById('av-avatar-panel')?.remove();
    document.getElementById('av-avt-magic-item')?.remove();
    document.getElementById('av-avt-float-btn')?.remove();
    document.querySelectorAll('img[data-av-img-styled="1"]').forEach((img) => {
      resetInlineCrop(img, true);
    });
    document.querySelectorAll('[data-av-applied-sig]').forEach((img) => {
      delete img.dataset.avAppliedSig;
      delete img.dataset.avLastSrc;
      delete img.dataset.avKey;
      delete img.dataset.avBasePosition;
    });
    document.querySelectorAll('[data-av-clip="1"]').forEach((box) => {
      clearClipOnBox(box);
    });
    return;
  }

  bindGlobalAvatarClickOnce();
  onAvatarMagicMenuOpened();
  applyBaseAndAllCrops();
}
