export const KEYS = {
  CHAT_META: 'st_chat_history_enhancer_meta_v1',
  CHAT_SETTINGS: 'st_chat_history_enhancer_settings_v1',
  TOOL_SETTINGS: 'aviana_tools_settings_v1',
  CHAR_STATE: 'aviana_char_grouping_state_v1',
  CHAR_WORLD_CACHE: 'aviana_char_world_cache_v1',
  PERSONA_STATE: 'aviana_persona_grouping_state_v1',
  REGEX_STATE: 'aviana_regex_collapse_state_v1',
  MASK_RULES: 'aviana_mask_rules_v1',
};

const zhCollator = (() => {
  try {
    return new Intl.Collator(['zh-CN-u-co-pinyin', 'zh-CN', 'en'], {
      numeric: true,
      sensitivity: 'base',
    });
  } catch (_) {
    return null;
  }
})();

export function compareName(a, b) {
  if (zhCollator) return zhCollator.compare(a, b);
  return String(a).localeCompare(String(b), 'zh-CN');
}

const LETTER_BOUNDS = [
  ['A', '阿'], ['B', '八'], ['C', '擦'], ['D', '哒'], ['E', '婀'],
  ['F', '发'], ['G', '旮'], ['H', '哈'], ['J', '讥'], ['K', '咔'],
  ['L', '垃'], ['M', '妈'], ['N', '拿'], ['O', '噢'], ['P', '趴'],
  ['Q', '七'], ['R', '然'], ['S', '撒'], ['T', '他'], ['W', '挖'],
  ['X', '夕'], ['Y', '丫'], ['Z', '匝'],
];

const pinyinSupported = Boolean(
  zhCollator && zhCollator.compare('阿', '八') < 0 && zhCollator.compare('八', '擦') < 0
);

export function getInitialLetter(label) {
  let clean = String(label || '');
  try {
    clean = clean.replace(/^[\p{P}\p{S}\s]+/gu, '');
  } catch (_) {
    clean = clean.replace(/^[^\w\u4e00-\u9fa5]+/g, '');
  }
  clean = clean.trim();
  if (!clean) return '#';
  const ch = clean.charAt(0);
  if (/[A-Za-z]/.test(ch)) return ch.toUpperCase();
  if (/[0-9]/.test(ch)) return '#';
  if (pinyinSupported && /[\u4e00-\u9fff]/.test(ch)) {
    if (zhCollator.compare(ch, '阿') < 0) return '#';
    for (let i = LETTER_BOUNDS.length - 1; i >= 0; i--) {
      if (zhCollator.compare(ch, LETTER_BOUNDS[i][1]) >= 0) {
        return LETTER_BOUNDS[i][0];
      }
    }
  }
  return '#';
}

export function loadJson(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (_) {
    return fallback;
  }
}

export function saveJson(key, val) {
  try {
    window.localStorage.setItem(key, JSON.stringify(val));
  } catch (_) {}
}

export function loadToolSettings() {
  const s = loadJson(KEYS.TOOL_SETTINGS, {});
  const w = Number(s.narrowWidth);
  return {
    enableChatHistory: s.enableChatHistory !== false,
    enableCharGrouping: s.enableCharGrouping !== false,
    enableCharWorldBadge: s.enableCharWorldBadge !== false,
    enablePersonaGrouping: s.enablePersonaGrouping !== false,
    enableRegexCollapse: s.enableRegexCollapse !== false,
    enableWorldInfoFold: s.enableWorldInfoFold !== false,
    enableMaskTool: s.enableMaskTool !== false,
    enableNarrowLists: Boolean(s.enableNarrowLists),
    narrowWidth: Number.isFinite(w) && w >= 60 && w <= 100 ? Math.round(w) : 90,
    regexRowReverse: Boolean(s.regexRowReverse),
  };
}

export function saveToolSettings(s) {
  saveJson(KEYS.TOOL_SETTINGS, s);
}

export function applyNarrowSettings(s) {
  document.body.classList.toggle('aviana-narrow-lists', Boolean(s.enableNarrowLists));
  document.body.classList.toggle('aviana-regex-reverse', Boolean(s.enableNarrowLists && s.regexRowReverse));
  if (s.enableNarrowLists) {
    document.documentElement.style.setProperty('--aviana-narrow-width', `${s.narrowWidth}%`);
  } else {
    document.documentElement.style.removeProperty('--aviana-narrow-width');
  }
}

export function getContextSafe() {
  try {
    return window.SillyTavern?.getContext?.() || null;
  } catch (_) {
    return null;
  }
}

export function getCurrentCharKey() {
  const ctx = getContextSafe();
  if (!ctx) return 'default';
  if (ctx.groupId) return `group:${ctx.groupId}`;
  const avatar = ctx.characters?.[ctx.characterId]?.avatar;
  return avatar ? `char:${avatar}` : 'default';
}

export function normalizeName(fileName) {
  return String(fileName || '').replace(/\.jsonl$/i, '').trim();
}

export function getChatItemKey(fileName) {
  return `${getCurrentCharKey()}::${normalizeName(fileName)}`;
}

export function getItemContainer(el, list) {
  let cur = el;
  while (cur && cur.parentElement !== list) cur = cur.parentElement;
  return cur && cur.parentElement === list ? cur : el;
}

export function hookSearchAutoExpand(inputSelector, listEl, searchingClass, onToggle = null) {
  const inp = document.querySelector(inputSelector);
  if (!inp) return;
  if (inp.dataset.avianaSearchHooked !== '1') {
    inp.dataset.avianaSearchHooked = '1';
    inp.addEventListener('input', () => {
      const hasQ = inp.value.trim().length > 0;
      const prev = listEl.classList.contains(searchingClass);
      listEl.classList.toggle(searchingClass, hasQ);
      if (onToggle && prev !== hasQ) onToggle();
    });
  }
  listEl.classList.toggle(searchingClass, inp.value.trim().length > 0);
}

export function openModal({
  title,
  desc = '',
  sections = null,
  inputMode = false,
  defaultValue = '',
  placeholder = '',
  extraBtnText = '',
  onExtraBtn = null,
  onConfirm = null,
}) {
  document.getElementById('aviana-modal-dialog')?.remove();

  const dialog = document.createElement('dialog');
  dialog.id = 'aviana-modal-dialog';
  dialog.className = 'aviana-modal-dialog';

  const titleEl = document.createElement('div');
  titleEl.className = 'aviana-modal-title';
  titleEl.textContent = title;
  dialog.appendChild(titleEl);

  if (desc) {
    const descEl = document.createElement('div');
    descEl.className = 'aviana-modal-desc';
    descEl.textContent = desc;
    dialog.appendChild(descEl);
  }

  if (Array.isArray(sections) && sections.length > 0) {
    const secWrap = document.createElement('div');
    secWrap.className = 'aviana-modal-sections';
    sections.forEach((sec) => {
      const box = document.createElement('div');
      box.className = 'aviana-modal-sec';
      const lbl = document.createElement('div');
      lbl.className = 'aviana-modal-sec-title';
      lbl.textContent = sec.title;
      box.appendChild(lbl);
      const items = Array.isArray(sec.items) ? sec.items : [];
      if (items.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'aviana-modal-sec-empty';
        empty.textContent = '无';
        box.appendChild(empty);
      } else {
        items.forEach((txt) => {
          const line = document.createElement('div');
          line.className = 'aviana-modal-sec-item';
          line.textContent = txt;
          box.appendChild(line);
        });
      }
      secWrap.appendChild(box);
    });
    dialog.appendChild(secWrap);
  }

  let input = null;
  if (inputMode) {
    input = document.createElement('input');
    input.type = 'text';
    input.className = 'aviana-modal-input';
    input.value = defaultValue;
    input.placeholder = placeholder;
    dialog.appendChild(input);
  }

  const actions = document.createElement('div');
  actions.className = 'aviana-modal-actions';
  const leftActions = document.createElement('div');
  leftActions.className = 'aviana-modal-actions-group';
  const rightActions = document.createElement('div');
  rightActions.className = 'aviana-modal-actions-group';

  const closeModal = () => {
    try {
      if (dialog.open && typeof dialog.close === 'function') dialog.close();
    } catch (_) {}
    dialog.remove();
  };

  if (inputMode) {
    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'aviana-btn';
    clearBtn.textContent = '清空';
    clearBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      input.value = '';
      input.focus();
    });
    leftActions.appendChild(clearBtn);
  }

  if (extraBtnText && typeof onExtraBtn === 'function') {
    const extraBtn = document.createElement('button');
    extraBtn.type = 'button';
    extraBtn.className = 'aviana-btn';
    extraBtn.textContent = extraBtnText;
    extraBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeModal();
      onExtraBtn();
    });
    leftActions.appendChild(extraBtn);
  }

  if (inputMode) {
    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'aviana-btn';
    cancelBtn.textContent = '取消';
    cancelBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeModal();
    });
    rightActions.appendChild(cancelBtn);

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    saveBtn.className = 'aviana-btn is-active';
    saveBtn.textContent = '确定';
    saveBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const val = input.value;
      closeModal();
      onConfirm?.(val);
    });
    rightActions.appendChild(saveBtn);

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        saveBtn.click();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeModal();
      }
    });
  } else {
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'aviana-btn is-active';
    closeBtn.textContent = '关闭';
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeModal();
    });
    rightActions.appendChild(closeBtn);
  }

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
  if (input) setTimeout(() => { try { input.focus(); } catch (_) {} }, 60);
}

export function attachDragHandle({ handleEl, headerEl, headerClass, containerEl, groupKey, onReorder }) {
  handleEl.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
  });

  handleEl.addEventListener('pointerdown', (e) => {
    if (e.button && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    try { handleEl.setPointerCapture?.(e.pointerId); } catch (_) {}

    const headers = Array.from(containerEl.children).filter((el) => el.classList?.contains(headerClass));
    if (headers.length < 2) return;

    headerEl.classList.add('aviana-dragging');
    let targetHeader = null;
    let dropAfter = false;

    const clearMarks = () => headers.forEach((h) => h.classList.remove('aviana-drop-before', 'aviana-drop-after'));

    const onMove = (ev) => {
      ev.preventDefault();
      clearMarks();
      const y = ev.clientY;
      let best = null;
      let bestDist = Infinity;
      let after = false;
      for (const h of headers) {
        if (h === headerEl) continue;
        const rect = h.getBoundingClientRect();
        const mid = rect.top + rect.height / 2;
        const dist = Math.abs(y - mid);
        if (dist < bestDist) {
          bestDist = dist;
          best = h;
          after = y > mid;
        }
      }
      if (best) {
        targetHeader = best;
        dropAfter = after;
        best.classList.add(after ? 'aviana-drop-after' : 'aviana-drop-before');
      }
    };

    const cleanup = () => {
      headerEl.classList.remove('aviana-dragging');
      clearMarks();
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', onUp);
      document.removeEventListener('pointercancel', onCancel);
    };

    const onUp = (ev) => {
      ev.preventDefault();
      cleanup();
      if (!targetHeader || targetHeader === headerEl) return;
      const order = headers.map((h) => h.dataset.groupKey).filter(Boolean);
      const fromIdx = order.indexOf(groupKey);
      const toKey = targetHeader.dataset.groupKey;
      if (fromIdx === -1 || !toKey) return;
      order.splice(fromIdx, 1);
      let toIdx = order.indexOf(toKey);
      if (toIdx === -1) return;
      if (dropAfter) toIdx += 1;
      order.splice(toIdx, 0, groupKey);
      onReorder(order);
    };

    const onCancel = () => cleanup();
    document.addEventListener('pointermove', onMove, { passive: false });
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onCancel);
  });
}

export function createFolderHeader({
  headerClass,
  groupKey,
  label,
  isCollapsed,
  dotColor = '',
  pillText = '',
  hasCurrent = false,
  draggable = false,
  containerEl = null,
  onToggle,
  onReorder = null,
}) {
  const header = document.createElement('div');
  header.className = `aviana-folder-header ${headerClass}`;
  header.dataset.groupKey = groupKey;

  const left = document.createElement('div');
  left.className = 'aviana-folder-left';

  if (draggable && containerEl && onReorder) {
    const handle = document.createElement('span');
    handle.className = 'aviana-drag-handle';
    handle.textContent = '⋮⋮';
    handle.title = '按住拖动调整分类顺序';
    attachDragHandle({ handleEl: handle, headerEl: header, headerClass, containerEl, groupKey, onReorder });
    left.appendChild(handle);
  }

  const arrow = document.createElement('span');
  arrow.className = 'aviana-folder-arrow';
  arrow.textContent = isCollapsed ? '▶' : '▼';
  left.appendChild(arrow);

  if (dotColor) {
    const dot = document.createElement('span');
    dot.className = 'aviana-tag-dot';
    dot.style.backgroundColor = dotColor;
    left.appendChild(dot);
  }

  const title = document.createElement('span');
  title.className = 'aviana-folder-title';
  title.textContent = label;
  left.appendChild(title);

  const stats = document.createElement('div');
  stats.className = 'aviana-folder-stats';
  if (hasCurrent) {
    const curPill = document.createElement('span');
    curPill.className = 'aviana-folder-pill has-current';
    curPill.textContent = '★ 含当前';
    stats.appendChild(curPill);
  }
  if (pillText) {
    const pill = document.createElement('span');
    pill.className = 'aviana-folder-pill';
    pill.textContent = pillText;
    stats.appendChild(pill);
  }

  header.appendChild(left);
  header.appendChild(stats);

  header.addEventListener('click', (e) => {
    e.stopPropagation();
    onToggle();
  });

  return header;
}