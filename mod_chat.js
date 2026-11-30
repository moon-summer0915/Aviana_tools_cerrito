import {
  KEYS,
  loadJson,
  saveJson,
  getContextSafe,
  normalizeName,
  getChatItemKey,
  getItemContainer,
  hookSearchAutoExpand,
  openModal,
  createFolderHeader,
} from './utils.js';

let chatLayoutSig = '';
let chatOrigSeq = 0;

export function resetChatSig() {
  chatLayoutSig = '';
}

export function recordCurrentChatState() {
  const ctx = getContextSafe();
  if (!ctx) return;

  if (ctx.chatId && ctx.name1) {
    const key = getChatItemKey(ctx.chatId);
    const map = loadJson(KEYS.CHAT_META, {});
    if (!map[key]) map[key] = {};
    if (map[key].user !== ctx.name1) {
      map[key].user = ctx.name1;
      saveJson(KEYS.CHAT_META, map);
    }
  }

  const avatar = ctx.characters?.[ctx.characterId]?.avatar;
  const chatWorld = ctx.chatMetadata?.world_info || '';
  if (avatar) {
    const wCache = loadJson(KEYS.CHAR_WORLD_CACHE, {});
    if (wCache[avatar] !== chatWorld) {
      if (chatWorld) wCache[avatar] = chatWorld;
      else delete wCache[avatar];
      saveJson(KEYS.CHAR_WORLD_CACHE, wCache);
    }
  }
}

function parseYearMonth(text) {
  const str = String(text || '').trim();
  if (!str) return null;
  let m = str.match(/(20\d{2}|19\d{2})\s*[-/.年]\s*(\d{1,2})(?:\s*[-/.月]\s*(\d{1,2}))?/);
  if (m) {
    const year = parseInt(m[1], 10);
    const month = Math.min(12, Math.max(1, parseInt(m[2], 10)));
    const day = m[3] ? Math.min(31, Math.max(1, parseInt(m[3], 10))) : 1;
    return { year, month, sortTs: new Date(year, month - 1, day).getTime() };
  }
  const ts = Date.parse(str);
  if (!Number.isNaN(ts)) {
    const dt = new Date(ts);
    return { year: dt.getFullYear(), month: dt.getMonth() + 1, sortTs: ts };
  }
  m = str.match(/\b(20\d{2}|19\d{2})\b/);
  if (m) {
    const year = parseInt(m[1], 10);
    return { year, month: null, sortTs: new Date(year, 0, 1).getTime() };
  }
  return null;
}

function formatRawDate(rawText) {
  const text = (rawText || '').trim();
  if (!text) return '';
  const zh = text.match(/(\d{4})年(\d{1,2})月(\d{1,2})日[^\d]*(\d{1,2}):(\d{2})/);
  if (zh) return `${zh[1]}-${zh[2].padStart(2, '0')}-${zh[3].padStart(2, '0')} ${zh[4].padStart(2, '0')}:${zh[5]}`;
  const parsed = Date.parse(text);
  if (!Number.isNaN(parsed)) {
    const dt = new Date(parsed);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')} ${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
  }
  return text;
}

function loadChatSettings() {
  const s = loadJson(KEYS.CHAT_SETTINGS, {});
  return {
    groupMode: ['month', 'year', 'none', 'native'].includes(s.groupMode) ? s.groupMode : 'month',
    collapsed: s.collapsed && typeof s.collapsed === 'object' ? s.collapsed : {},
  };
}

function renderChatBlockTitle(block, forceNative) {
  const fileName = block.getAttribute('file_name') || '';
  const filenameEl = block.querySelector('.select_chat_block_filename');
  if (!filenameEl || !fileName) return;

  const settings = loadChatSettings();
  const rawTitle = normalizeName(fileName);
  const meta = loadJson(KEYS.CHAT_META, {})[getChatItemKey(fileName)] || {};

  filenameEl.textContent = '';
  if (!forceNative && settings.groupMode !== 'native' && meta.alias) {
    filenameEl.appendChild(document.createTextNode(meta.alias));
    const sub = document.createElement('span');
    sub.className = 'st-ch-alias-sub';
    sub.textContent = `(${rawTitle})`;
    filenameEl.appendChild(sub);
  } else {
    filenameEl.textContent = fileName;
  }
}

function enhanceChatBlock(block, onRefresh) {
  if (!block) return;
  if (block.dataset.stEnhanced === '1') {
    renderChatBlockTitle(block, false);
    return;
  }
  const fileName = block.getAttribute('file_name') || '';
  if (!fileName) return;

  block.dataset.stEnhanced = '1';
  if (!block.dataset.stOrigIdx) block.dataset.stOrigIdx = String(++chatOrigSeq);

  const key = getChatItemKey(fileName);
  const numEl = block.querySelector('.chat_messages_num');
  const dateEl = block.querySelector('.chat_messages_date');
  const mesEl = block.querySelector('.select_chat_block_mes');

  const numMatch = (numEl?.textContent || '').match(/\d+/);
  const msgCount = numMatch ? parseInt(numMatch[0], 10) : 0;
  const floorRange = msgCount > 0 ? `#0~${msgCount - 1}楼` : '空对话';

  block.dataset.stMsgCount = String(msgCount);
  block.dataset.stRawDate = (dateEl?.textContent || '').trim();
  renderChatBlockTitle(block, false);

  const bar = document.createElement('div');
  bar.className = 'st-ch-badges';

  if (block.getAttribute('highlight') === 'true') {
    const curBadge = document.createElement('span');
    curBadge.className = 'st-ch-badge is-current';
    curBadge.textContent = '★ 当前';
    bar.appendChild(curBadge);
  }

  const floorBadge = document.createElement('span');
  floorBadge.className = 'st-ch-badge is-floor';
  floorBadge.textContent = `💬 ${msgCount} 条 (${floorRange})`;
  bar.appendChild(floorBadge);

  const userBadge = document.createElement('span');
  userBadge.className = 'st-ch-badge is-user is-clickable';
  const renderUser = () => {
    const u = (loadJson(KEYS.CHAT_META, {})[key] || {}).user;
    userBadge.textContent = u ? `👤 ${u}` : '👤 User: 未标注';
  };
  renderUser();
  userBadge.addEventListener('click', (e) => {
    e.stopPropagation();
    e.preventDefault();
    const map = loadJson(KEYS.CHAT_META, {});
    openModal({
      title: '标注 User / 人设名称',
      desc: '记录这条聊天记录使用的是哪个 User 人设。',
      inputMode: true,
      defaultValue: map[key]?.user || getContextSafe()?.name1 || '',
      placeholder: '输入 User 名称',
      onConfirm: (next) => {
        const latest = loadJson(KEYS.CHAT_META, {});
        if (!latest[key]) latest[key] = {};
        if (next.trim()) latest[key].user = next.trim();
        else delete latest[key].user;
        saveJson(KEYS.CHAT_META, latest);
        renderUser();
      },
    });
  });
  bar.appendChild(userBadge);

  const rawDateText = dateEl?.textContent || '';
  const formattedDate = formatRawDate(rawDateText);
  const timeBadge = document.createElement('span');
  timeBadge.className = 'st-ch-badge is-clickable';
  const renderTime = () => {
    const ct = (loadJson(KEYS.CHAT_META, {})[key] || {}).customTime;
    timeBadge.textContent = ct ? `🕒 ${ct}` : `🕒 ${formattedDate || rawDateText}`;
  };
  renderTime();
  timeBadge.addEventListener('click', (e) => {
    e.stopPropagation();
    e.preventDefault();
    const map = loadJson(KEYS.CHAT_META, {});
    openModal({
      title: '自定义显示时间',
      desc: `原始时间：${rawDateText || '无'}。填带年月的格式（如 2025-08-12 20:30）会自动归入对应分类；也可填剧情备注。`,
      inputMode: true,
      defaultValue: map[key]?.customTime || formattedDate || '',
      placeholder: '例如 2026-11-30 20:30',
      onConfirm: (next) => {
        const latest = loadJson(KEYS.CHAT_META, {});
        if (!latest[key]) latest[key] = {};
        if (next.trim()) latest[key].customTime = next.trim();
        else delete latest[key].customTime;
        saveJson(KEYS.CHAT_META, latest);
        renderTime();
        chatLayoutSig = '';
        onRefresh();
      },
    });
  });
  bar.appendChild(timeBadge);

  const rawTitle = normalizeName(fileName);
  const renameBadge = document.createElement('span');
  renameBadge.className = 'st-ch-badge is-clickable';
  renameBadge.textContent = '✏️ 改标题';
  renameBadge.addEventListener('click', (e) => {
    e.stopPropagation();
    e.preventDefault();
    const wrapper = block.closest('.select_chat_block_wrapper') || block;
    const nativeRename = wrapper.querySelector(
      '.rename_chat_button, .rename_chat, [title*="Rename"], [title*="重命名"], .fa-pencil, .fa-pen-to-square'
    );
    const map = loadJson(KEYS.CHAT_META, {});
    openModal({
      title: '快捷改标题（显示别名）',
      desc: '设置显示别名不会修改原文件名，能避免检查点/分支链接断开。',
      inputMode: true,
      defaultValue: map[key]?.alias || rawTitle,
      placeholder: '输入新的展示标题',
      extraBtnText: nativeRename ? '改原文件名' : '',
      onExtraBtn: nativeRename ? () => nativeRename.click() : null,
      onConfirm: (next) => {
        const latest = loadJson(KEYS.CHAT_META, {});
        if (!latest[key]) latest[key] = {};
        if (next.trim() && next.trim() !== rawTitle) latest[key].alias = next.trim();
        else delete latest[key].alias;
        saveJson(KEYS.CHAT_META, latest);
        renderChatBlockTitle(block, false);
      },
    });
  });
  bar.appendChild(renameBadge);

  if (mesEl && mesEl.parentNode) mesEl.parentNode.insertBefore(bar, mesEl);
  else block.appendChild(bar);
}

export function processChatHistory(enabled, onRefresh) {
  const list = document.getElementById('select_chat_div');
  if (!list) return;
  const parent = list.parentElement;

  if (!enabled) {
    if (parent) {
      Array.from(parent.children).forEach((el) => {
        if (el.classList?.contains('aviana-chat-toolbar')) el.remove();
      });
    }
    list.classList.add('st-ch-native-mode');
    Array.from(list.children).forEach((el) => {
      if (el.classList?.contains('aviana-chat-header')) el.remove();
      el.classList.remove('st-ch-group-hidden');
    });
    const blocks = Array.from(list.querySelectorAll('.select_chat_block'));
    blocks.forEach((b) => renderChatBlockTitle(b, true));
    if (chatLayoutSig !== 'DISABLED') {
      const sortedOrig = blocks
        .map((b) => ({ c: getItemContainer(b, list), idx: parseInt(b.dataset.stOrigIdx || '0', 10) || 0 }))
        .sort((a, b) => a.idx - b.idx);
      const frag = document.createDocumentFragment();
      sortedOrig.forEach((x) => frag.appendChild(x.c));
      list.appendChild(frag);
      chatLayoutSig = 'DISABLED';
    }
    return;
  }

  hookSearchAutoExpand('#select_chat_search', list, 'st-ch-searching');
  const settings = loadChatSettings();

  if (parent) {
    let toolbar = Array.from(parent.children).find((el) => el.classList?.contains('aviana-chat-toolbar'));
    if (!toolbar) {
      toolbar = document.createElement('div');
      toolbar.className = 'aviana-toolbar aviana-chat-toolbar';
      parent.insertBefore(toolbar, list);
    }
    if (toolbar.dataset.sig !== settings.groupMode) {
      toolbar.dataset.sig = settings.groupMode;
      toolbar.textContent = '';

      const left = document.createElement('div');
      left.className = 'aviana-toolbar-group';
      const lbl = document.createElement('span');
      lbl.textContent = '视图：';
      lbl.style.opacity = '0.8';
      left.appendChild(lbl);

      [
        { id: 'month', text: '按年月' },
        { id: 'year', text: '按年份' },
        { id: 'none', text: '不分组' },
        { id: 'native', text: '原生' },
      ].forEach((m) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `aviana-btn ${settings.groupMode === m.id ? 'is-active' : ''}`;
        btn.textContent = m.text;
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const s = loadChatSettings();
          s.groupMode = m.id;
          saveJson(KEYS.CHAT_SETTINGS, s);
          chatLayoutSig = '';
          onRefresh();
        });
        left.appendChild(btn);
      });
      toolbar.appendChild(left);

      if (settings.groupMode === 'month' || settings.groupMode === 'year') {
        const right = document.createElement('div');
        right.className = 'aviana-toolbar-group';
        [
          { text: '全部展开', val: false },
          { text: '全部折叠', val: true },
        ].forEach((op) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'aviana-btn';
          btn.textContent = op.text;
          btn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const s = loadChatSettings();
            list.querySelectorAll('.aviana-chat-header').forEach((h) => {
              s.collapsed[h.dataset.groupKey] = op.val;
            });
            saveJson(KEYS.CHAT_SETTINGS, s);
            chatLayoutSig = '';
            onRefresh();
          });
          right.appendChild(btn);
        });
        toolbar.appendChild(right);
      }
    }
  }

  list.classList.toggle('st-ch-native-mode', settings.groupMode === 'native');
  const metaMap = loadJson(KEYS.CHAT_META, {});
  const blocks = Array.from(list.querySelectorAll('.select_chat_block'));
  blocks.forEach((b) => enhanceChatBlock(b, onRefresh));

  const items = blocks
    .map((block) => {
      const fileName = block.getAttribute('file_name') || '';
      if (!fileName) return null;
      const container = getItemContainer(block, list);
      const key = getChatItemKey(fileName);
      const customTime = metaMap[key]?.customTime || '';
      const rawDate = block.dataset.stRawDate || '';
      const msgCount = parseInt(block.dataset.stMsgCount || '0', 10) || 0;
      const origIdx = parseInt(block.dataset.stOrigIdx || '0', 10) || 0;
      const isCurrent = block.getAttribute('highlight') === 'true';

      let g = { groupKey: 'all', label: '全部对话', sortOrder: 0 };
      if (settings.groupMode === 'month' || settings.groupMode === 'year') {
        const info = parseYearMonth(customTime) || parseYearMonth(rawDate) || parseYearMonth(fileName);
        if (!info) {
          g = { groupKey: 'unknown', label: '未识别日期', sortOrder: -1 };
        } else if (settings.groupMode === 'year' || !info.month) {
          g = { groupKey: `y:${info.year}`, label: `${info.year}年`, sortOrder: info.year * 100 };
        } else {
          const mm = String(info.month).padStart(2, '0');
          g = { groupKey: `ym:${info.year}-${mm}`, label: `${info.year}年${mm}月`, sortOrder: info.year * 100 + info.month };
        }
      }
      return { container, block, fileName, msgCount, origIdx, isCurrent, ...g };
    })
    .filter(Boolean);

  const sig =
    `${settings.groupMode}::` +
    items.map((it) => `${it.fileName}@${it.groupKey}@${Boolean(settings.collapsed[it.groupKey])}`).join('|');
  if (sig === chatLayoutSig) return;

  Array.from(list.children).forEach((el) => {
    if (el.classList?.contains('aviana-chat-header')) el.remove();
    else el.classList.remove('st-ch-group-hidden');
  });

  if (settings.groupMode === 'none' || settings.groupMode === 'native' || items.length === 0) {
    const sortedOrig = [...items].sort((a, b) => a.origIdx - b.origIdx);
    const frag = document.createDocumentFragment();
    sortedOrig.forEach((it) => frag.appendChild(it.container));
    list.appendChild(frag);
    chatLayoutSig = sig;
    return;
  }

  const groupMap = new Map();
  items.forEach((it) => {
    if (!groupMap.has(it.groupKey)) {
      groupMap.set(it.groupKey, { groupKey: it.groupKey, label: it.label, sortOrder: it.sortOrder, totalMsgs: 0, hasCurrent: false, items: [] });
    }
    const grp = groupMap.get(it.groupKey);
    grp.items.push(it);
    grp.totalMsgs += it.msgCount;
    if (it.isCurrent) grp.hasCurrent = true;
  });

  const groups = Array.from(groupMap.values()).sort((a, b) => b.sortOrder - a.sortOrder);
  const frag = document.createDocumentFragment();

  groups.forEach((grp, gIdx) => {
    const isCollapsed =
      grp.groupKey in settings.collapsed
        ? Boolean(settings.collapsed[grp.groupKey])
        : !(gIdx === 0 || grp.hasCurrent);

    const header = createFolderHeader({
      headerClass: 'aviana-chat-header',
      groupKey: grp.groupKey,
      label: grp.label,
      isCollapsed,
      pillText: `${grp.items.length} 对话 · ${grp.totalMsgs} 条`,
      hasCurrent: grp.hasCurrent,
      onToggle: () => {
        const s = loadChatSettings();
        s.collapsed[grp.groupKey] = !isCollapsed;
        saveJson(KEYS.CHAT_SETTINGS, s);
        chatLayoutSig = '';
        onRefresh();
      },
    });
    frag.appendChild(header);

    grp.items.forEach((it) => {
      if (isCollapsed) it.container.classList.add('st-ch-group-hidden');
      frag.appendChild(it.container);
    });
  });

  list.appendChild(frag);
  chatLayoutSig =
    `${settings.groupMode}::` +
    items.map((it) => `${it.fileName}@${it.groupKey}@${Boolean(loadChatSettings().collapsed[it.groupKey])}`).join('|');
}