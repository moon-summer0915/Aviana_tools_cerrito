import { KEYS, loadJson, saveJson, getContextSafe } from './utils.js';

const DEFAULT_RULES = [
  { from: '{{user}}', to: '👤 [我]' },
  { from: '{{char}}', to: '🐱 [主角]' },
];

const MASK_STATE = {
  enabled: false,
  isMaskActive: false,
  selectedColor: '#000000',
  selectedOpacity: 85,
  activeRange: null,
  eventsBound: false,
};

export function isMaskCurrentlyActive() {
  return MASK_STATE.isMaskActive;
}

function hexToRgba(hex, alpha) {
  let c = String(hex || '#000000').replace('#', '');
  if (c.length === 3) c = c.split('').map((x) => x + x).join('');
  const r = parseInt(c.substring(0, 2), 16) || 0;
  const g = parseInt(c.substring(2, 4), 16) || 0;
  const b = parseInt(c.substring(4, 6), 16) || 0;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function getSavedRules() {
  const saved = loadJson(KEYS.MASK_RULES, null);
  if (Array.isArray(saved) && saved.length > 0) return saved;
  return DEFAULT_RULES;
}

function compileRules() {
  const ctx = getContextSafe();
  const rawList = getSavedRules();
  const compiled = [];
  const charName = (ctx?.substituteParams?.('{{char}}') || ctx?.name2 || '').trim();
  const userName = (ctx?.substituteParams?.('{{user}}') || ctx?.name1 || '').trim();

  for (const item of rawList) {
    if (!item || !item.from) continue;
    let from = String(item.from).trim();
    const to = item.to ?? '';
    if (from === '{{char}}') from = charName || '{{char}}';
    if (from === '{{user}}') from = userName || '{{user}}';
    if (from) compiled.push({ from, to });
  }
  compiled.sort((a, b) => b.from.length - a.from.length);
  return compiled;
}

function replaceTextNodes(rootEl, rules) {
  if (!rootEl || rules.length === 0) return;
  const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_SKIP;
      const p = node.parentElement;
      if (!p || ['PRE', 'CODE', 'SCRIPT', 'STYLE'].includes(p.tagName)) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  for (const node of nodes) {
    let text = node.nodeValue;
    let changed = false;
    for (const { from, to } of rules) {
      if (text.includes(from)) {
        text = text.replaceAll(from, to);
        changed = true;
      }
    }
    if (changed) node.nodeValue = text;
  }
}

function applyMaskToMessageEl(mesEl, rules) {
  if (!mesEl || rules.length === 0) return;
  const mesText = mesEl.querySelector('.mes_text');
  if (mesText) replaceTextNodes(mesText, rules);
  const headerEl = mesEl.querySelector('.ch_name, .name_text');
  if (headerEl) replaceTextNodes(headerEl, rules);
}

function applyMaskToAll() {
  const rules = compileRules();
  if (rules.length === 0) return;
  document.querySelectorAll('#chat .mes').forEach((mesEl) => applyMaskToMessageEl(mesEl, rules));
}

function ensurePopupEl() {
  let popup = document.getElementById('aviana-mask-popup');
  if (popup) return popup;

  popup = document.createElement('div');
  popup.id = 'aviana-mask-popup';
  popup.className = 'aviana-mask-popup';

  const swatchRow = document.createElement('div');
  swatchRow.className = 'aviana-mask-swatches';
  const presetColors = [
    { color: '#000000', title: '纯黑' },
    { color: '#333333', title: '深灰' },
    { color: '#facc15', title: '荧光黄' },
    { color: '#f43f5e', title: '荧光粉' },
    { color: '#38bdf8', title: '天蓝' },
    { color: '#ffffff', title: '纯白', border: true },
  ];

  presetColors.forEach((c) => {
    const sw = document.createElement('span');
    sw.className = `aviana-mask-swatch ${MASK_STATE.selectedColor === c.color ? 'active' : ''}`;
    sw.dataset.color = c.color;
    sw.title = c.title;
    sw.style.background = c.color;
    if (c.border) sw.style.border = '1px solid #888';
    sw.addEventListener('click', (e) => {
      e.stopPropagation();
      popup.querySelectorAll('.aviana-mask-swatch').forEach((x) => x.classList.remove('active'));
      sw.classList.add('active');
      MASK_STATE.selectedColor = c.color;
    });
    swatchRow.appendChild(sw);
  });

  const pickerLabel = document.createElement('label');
  pickerLabel.className = 'aviana-mask-picker-lbl';
  pickerLabel.title = '自定义颜色';
  pickerLabel.textContent = '🎨';
  const colorInput = document.createElement('input');
  colorInput.type = 'color';
  colorInput.value = MASK_STATE.selectedColor;
  colorInput.style.cssText = 'width:0;height:0;opacity:0;position:absolute;';
  colorInput.addEventListener('input', () => {
    MASK_STATE.selectedColor = colorInput.value;
    popup.querySelectorAll('.aviana-mask-swatch').forEach((x) => x.classList.remove('active'));
  });
  pickerLabel.appendChild(colorInput);
  swatchRow.appendChild(pickerLabel);

  const ctrlRow = document.createElement('div');
  ctrlRow.className = 'aviana-mask-ctrl-row';

  const range = document.createElement('input');
  range.type = 'range';
  range.min = '10';
  range.max = '100';
  range.value = String(MASK_STATE.selectedOpacity);
  range.className = 'aviana-mask-range';

  const valSpan = document.createElement('span');
  valSpan.className = 'aviana-mask-opacity-val';
  valSpan.textContent = `${MASK_STATE.selectedOpacity}%`;

  range.addEventListener('input', () => {
    MASK_STATE.selectedOpacity = parseInt(range.value, 10) || 85;
    valSpan.textContent = `${MASK_STATE.selectedOpacity}%`;
  });

  const applyBtn = document.createElement('button');
  applyBtn.type = 'button';
  applyBtn.className = 'aviana-btn is-active';
  applyBtn.textContent = '打码';
  applyBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    applySelectionMask();
  });

  ctrlRow.appendChild(range);
  ctrlRow.appendChild(valSpan);
  ctrlRow.appendChild(applyBtn);

  popup.appendChild(swatchRow);
  popup.appendChild(ctrlRow);
  ['pointerdown', 'touchstart', 'mousedown'].forEach((evt) => {
    popup.addEventListener(evt, (e) => e.stopPropagation());
  });
  document.body.appendChild(popup);
  return popup;
}

function hidePopup() {
  const popup = document.getElementById('aviana-mask-popup');
  if (popup) popup.style.display = 'none';
}

function applySelectionMask() {
  const range = MASK_STATE.activeRange;
  if (!range) return;

  const opacityPercent = parseInt(MASK_STATE.selectedOpacity, 10) || 85;
  const alpha = opacityPercent / 100;
  const textVisibility = Math.max(0, 1 - alpha * 1.05).toFixed(2);
  const rgba = hexToRgba(MASK_STATE.selectedColor, alpha);

  const span = document.createElement('span');
  span.className = 'aviana-custom-redact-mask';
  span.title = '轻点此处可取消遮罩';
  span.style.cssText = `background-color: ${rgba} !important;`;

  const innerSpan = document.createElement('span');
  if (opacityPercent >= 98) {
    innerSpan.style.cssText = 'color: transparent !important; user-select: none !important;';
  } else {
    innerSpan.style.cssText = `opacity: ${textVisibility} !important;`;
  }

  try {
    const fragment = range.extractContents();
    innerSpan.appendChild(fragment);
    span.appendChild(innerSpan);
    range.insertNode(span);
  } catch (err) {
    console.error('[AvianaMask] 打码失败:', err);
  }

  window.getSelection()?.removeAllRanges();
  hidePopup();
  MASK_STATE.activeRange = null;
}

function checkTextSelection() {
  if (!MASK_STATE.enabled || !MASK_STATE.isMaskActive) {
    hidePopup();
    return;
  }

  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || sel.isCollapsed) return;
  if (!sel.toString().trim()) return;

  const range = sel.getRangeAt(0);
  const containerEl =
    range.commonAncestorContainer.nodeType === 1
      ? range.commonAncestorContainer
      : range.commonAncestorContainer.parentElement;
  if (!containerEl?.closest('#chat .mes_text')) return;

  MASK_STATE.activeRange = range.cloneRange();
  const rect = range.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return;

  const popup = ensurePopupEl();
  // 使用 fixed 视口坐标（无需 window.scrollY，彻底适配手机端内滚动容器）
  let top = rect.bottom + 14;
  if (top + 96 > window.innerHeight) {
    top = Math.max(10, rect.top - 94);
  }
  let left = rect.left + rect.width / 2 - 118;
  left = Math.min(window.innerWidth - 246, Math.max(10, left));

  popup.style.top = `${top}px`;
  popup.style.left = `${left}px`;
  popup.style.display = 'flex';
}

export function syncMaskButtonsState() {
  const panelBtn = document.getElementById('aviana_mask_panel_toggle');
  if (panelBtn) {
    panelBtn.classList.toggle('is-active', MASK_STATE.isMaskActive);
    panelBtn.textContent = MASK_STATE.isMaskActive ? '🔓 正在打码中（点此复原）' : '📷 截图打码/恢复';
  }
  const menuText = document.querySelector('#aviana_mask_menu_toggle span');
  const menuIcon = document.querySelector('#aviana_mask_menu_toggle i');
  if (menuText) menuText.textContent = MASK_STATE.isMaskActive ? '复原打码（打码模式开启中）' : '截图打码 / 恢复';
  if (menuIcon) menuIcon.className = MASK_STATE.isMaskActive ? 'fa-solid fa-unlock' : 'fa-solid fa-camera';
}

export async function toggleGlobalMask() {
  MASK_STATE.isMaskActive = !MASK_STATE.isMaskActive;
  hidePopup();
  syncMaskButtonsState();

  if (MASK_STATE.isMaskActive) {
    applyMaskToAll();
    window.toastr?.warning?.('🔒 打码已开启！长按划选文字可调色遮罩，截完图再次点击复原。', '截图保护');
  } else {
    const ctx = getContextSafe();
    if (typeof ctx?.reloadCurrentChat === 'function') {
      await ctx.reloadCurrentChat();
    } else if (typeof window.reloadCurrentChat === 'function') {
      await window.reloadCurrentChat();
    }
    window.toastr?.success?.('🔓 已全部还原！', '复原成功');
  }
}

export function openMaskSettingsModal() {
  document.getElementById('aviana-modal-dialog')?.remove();

  const dialog = document.createElement('dialog');
  dialog.id = 'aviana-modal-dialog';
  dialog.className = 'aviana-modal-dialog';

  const titleEl = document.createElement('div');
  titleEl.className = 'aviana-modal-title';
  titleEl.textContent = '⚙️ 截图打码替换名单';
  dialog.appendChild(titleEl);

  const descEl = document.createElement('div');
  descEl.className = 'aviana-modal-desc';
  descEl.textContent = '全局保存（所有角色通用），长名字优先匹配，支持 {{user}} 和 {{char}}。';
  dialog.appendChild(descEl);

  const listWrap = document.createElement('div');
  listWrap.className = 'aviana-mask-rules-wrap';

  const addRow = (from = '', to = '') => {
    const row = document.createElement('div');
    row.className = 'aviana-mask-grid-row';

    const fromInp = document.createElement('input');
    fromInp.type = 'text';
    fromInp.className = 'aviana-modal-input aviana-mask-from';
    fromInp.value = from;
    fromInp.placeholder = '原名';

    const arrow = document.createElement('span');
    arrow.className = 'aviana-mask-arrow';
    arrow.textContent = '➔';

    const toInp = document.createElement('input');
    toInp.type = 'text';
    toInp.className = 'aviana-modal-input aviana-mask-to';
    toInp.value = to;
    toInp.placeholder = '替换为';

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'aviana-btn';
    delBtn.textContent = '✕';
    delBtn.style.color = '#ff5c5c';
    delBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      row.remove();
    });

    row.appendChild(fromInp);
    row.appendChild(arrow);
    row.appendChild(toInp);
    row.appendChild(delBtn);
    listWrap.appendChild(row);
  };

  getSavedRules().forEach((r) => addRow(r.from, r.to));
  dialog.appendChild(listWrap);

  const actions = document.createElement('div');
  actions.className = 'aviana-modal-actions';

  const leftActions = document.createElement('div');
  leftActions.className = 'aviana-modal-actions-group';
  const addBtn = document.createElement('button');
  addBtn.type = 'button';
  addBtn.className = 'aviana-btn';
  addBtn.textContent = '➕ 新增一条';
  addBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    addRow('', '');
    listWrap.scrollTop = listWrap.scrollHeight;
  });
  leftActions.appendChild(addBtn);

  const rightActions = document.createElement('div');
  rightActions.className = 'aviana-modal-actions-group';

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
  cancelBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    closeModal();
  });

  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = 'aviana-btn is-active';
  saveBtn.textContent = '保存';
  saveBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const collected = [];
    listWrap.querySelectorAll('.aviana-mask-grid-row').forEach((row) => {
      const from = row.querySelector('.aviana-mask-from')?.value.trim() || '';
      const to = row.querySelector('.aviana-mask-to')?.value.trim() || '';
      if (from) collected.push({ from, to });
    });
    saveJson(KEYS.MASK_RULES, collected);
    closeModal();
    window.toastr?.success?.('已保存打码替换规则！', '设置完成');
    if (MASK_STATE.isMaskActive) applyMaskToAll();
  });

  rightActions.appendChild(cancelBtn);
  rightActions.appendChild(saveBtn);
  actions.appendChild(leftActions);
  actions.appendChild(rightActions);
  dialog.appendChild(actions);

  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    e.stopPropagation();
    closeModal();
  });
  ['pointerdown', 'touchstart'].forEach((evt) => {
    dialog.addEventListener(evt, (e) => e.stopPropagation());
  });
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

function bindGlobalEventsOnce() {
  if (MASK_STATE.eventsBound) return;
  MASK_STATE.eventsBound = true;

  let selTimer = 0;
  const triggerSelectionCheck = (delay = 160) => {
    if (!MASK_STATE.enabled || !MASK_STATE.isMaskActive) return;
    clearTimeout(selTimer);
    selTimer = setTimeout(checkTextSelection, delay);
  };

  document.addEventListener('selectionchange', () => triggerSelectionCheck(180));
  document.addEventListener('touchend', () => triggerSelectionCheck(120));
  document.addEventListener('mouseup', () => triggerSelectionCheck(100));

  ['mousedown', 'touchstart'].forEach((evt) => {
    document.addEventListener(evt, (e) => {
      if (!e.target?.closest?.('#aviana-mask-popup')) hidePopup();
    });
  });

  document.addEventListener('click', (e) => {
    const maskSpan = e.target?.closest?.('.aviana-custom-redact-mask');
    if (!maskSpan || !MASK_STATE.isMaskActive) return;
    e.stopPropagation();
    const parent = maskSpan.parentNode;
    while (maskSpan.firstChild) {
      const child = maskSpan.firstChild;
      while (child.firstChild) maskSpan.insertBefore(child.firstChild, child);
      parent.insertBefore(child, maskSpan);
    }
    parent.removeChild(maskSpan);
    parent.normalize();
  });
}

function closeMagicMenuIfOpen() {
  const menu = document.getElementById('extensionsMenu');
  if (menu && menu.offsetParent !== null) {
    document.getElementById('extensionsMenuButton')?.click();
  }
}

function ensureMagicMenuItems() {
  const menu = document.getElementById('extensionsMenu');
  if (!menu) return;

  if (!document.getElementById('aviana_mask_menu_toggle')) {
    const item = document.createElement('div');
    item.id = 'aviana_mask_menu_toggle';
    item.className = 'list-group-item flex-container flexGap5 interactable';
    item.tabIndex = 0;
    item.innerHTML = '<i class="fa-solid fa-camera"></i><span>截图打码 / 恢复</span>';
    item.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      closeMagicMenuIfOpen();
      toggleGlobalMask();
    });
    menu.appendChild(item);
  }

  if (!document.getElementById('aviana_mask_menu_settings')) {
    const setItem = document.createElement('div');
    setItem.id = 'aviana_mask_menu_settings';
    setItem.className = 'list-group-item flex-container flexGap5 interactable';
    setItem.tabIndex = 0;
    setItem.innerHTML = '<i class="fa-solid fa-gear"></i><span>打码名单设置</span>';
    setItem.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      closeMagicMenuIfOpen();
      openMaskSettingsModal();
    });
    menu.appendChild(setItem);
  }
  syncMaskButtonsState();
}

export function processMaskTool(enabled) {
  MASK_STATE.enabled = Boolean(enabled);
  document.getElementById('aviana-mask-bar')?.remove();

  if (!enabled) {
    document.getElementById('aviana_mask_menu_toggle')?.remove();
    document.getElementById('aviana_mask_menu_settings')?.remove();
    hidePopup();
    if (MASK_STATE.isMaskActive) {
      MASK_STATE.isMaskActive = false;
      getContextSafe()?.reloadCurrentChat?.();
    }
    return;
  }

  bindGlobalEventsOnce();
  ensureMagicMenuItems();
  syncMaskButtonsState();
}

export function onMaskMessageRendered(messageId) {
  if (!MASK_STATE.enabled || !MASK_STATE.isMaskActive) return;
  const mesEl = document.querySelector(`#chat .mes[mesid="${messageId}"]`);
  if (mesEl) applyMaskToMessageEl(mesEl, compileRules());
}

export function onMaskChatChanged() {
  MASK_STATE.isMaskActive = false;
  hidePopup();
  syncMaskButtonsState();
}