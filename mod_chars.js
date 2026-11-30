import {
  KEYS,
  compareName,
  loadJson,
  saveJson,
  getContextSafe,
  hookSearchAutoExpand,
  openModal,
  createFolderHeader,
} from './utils.js';

let charLayoutSig = '';
let charOrigSeq = 0;
let wiModule = null;
let wiLoadStarted = false;

function ensureWorldInfoLoaded(onLoaded) {
  if (wiModule || wiLoadStarted) return;
  wiLoadStarted = true;
  (async () => {
    const candidates = [
      new URL('../../../world-info.js', import.meta.url).href,
      new URL('/scripts/world-info.js', location.origin).href,
    ];
    for (const url of candidates) {
      try {
        wiModule = await import(url);
        if (wiModule) {
          onLoaded?.();
          return;
        }
      } catch (_) {}
    }
  })();
}

export function resetCharSig() {
  charLayoutSig = '';
}

function loadCharState() {
  const s = loadJson(KEYS.CHAR_STATE, {});
  return {
    mode: s.mode === 'native' ? 'native' : 'tag',
    order: Array.isArray(s.order) ? s.order : [],
    collapsed: s.collapsed && typeof s.collapsed === 'object' ? s.collapsed : {},
  };
}

function getCharLoreInfo(ctx, chid, isGroup, gridId) {
  if (isGroup) {
    const grp = ctx?.groups?.find((g) => String(g.id) === String(gridId));
    const members = Array.isArray(grp?.members) ? grp.members : [];
    const books = new Set();
    members.forEach((avatar) => {
      const ch = ctx?.characters?.find((c) => c.avatar === avatar);
      const w = ch?.data?.extensions?.world || ch?.extensions?.world || ch?.world;
      if (w) books.add(w);
    });
    return { primary: '', extras: Array.from(books), chatBook: '', isGroup: true };
  }

  const ch = ctx?.characters?.[chid];
  if (!ch) return { primary: '', extras: [], chatBook: '', isGroup: false };

  const primary = ch.data?.extensions?.world || ch.extensions?.world || ch.world || '';
  const charLoreArr =
    wiModule?.world_info?.charLore ||
    ctx?.worldInfo?.charLore ||
    ctx?.extensionSettings?.world_info?.charLore ||
    window.world_info?.charLore ||
    [];
  const bareName = String(ch.avatar || '').replace(/\.[^.]+$/, '');
  const loreEntry = Array.isArray(charLoreArr)
    ? charLoreArr.find((e) => e && (e.name === bareName || e.name === ch.avatar))
    : null;
  const extras = Array.isArray(loreEntry?.extraBooks) ? loreEntry.extraBooks.filter(Boolean) : [];

  let chatBook = '';
  if (String(ctx?.characterId) === String(chid)) {
    chatBook = ctx?.chatMetadata?.world_info || '';
  } else {
    const wCache = loadJson(KEYS.CHAR_WORLD_CACHE, {});
    chatBook = wCache[ch.avatar] || '';
  }

  return { primary, extras, chatBook, isGroup: false };
}

function attachWorldBadgeToCard(cardEl, ctx) {
  const isGroup = cardEl.classList.contains('group_select');
  const chid = cardEl.getAttribute('chid');
  const gridId = cardEl.getAttribute('grid');
  const info = getCharLoreInfo(ctx, chid, isGroup, gridId);
  const hasAny = Boolean(info.primary || info.extras.length > 0 || info.chatBook);

  let pill = cardEl.querySelector('.aviana-wb-pill');
  if (!hasAny) {
    if (pill) pill.remove();
    return;
  }

  const firstBook = info.primary || info.extras[0] || info.chatBook;
  const prefix = info.primary ? '主:' : info.extras.length ? (info.isGroup ? '成员:' : '附:') : '聊:';
  const extraCnt = (info.primary ? 1 : 0) + info.extras.length + (info.chatBook ? 1 : 0) - 1;
  const labelText = `📚 ${prefix}${firstBook}${extraCnt > 0 ? ` (+${extraCnt})` : ''}`;

  if (!pill) {
    pill = document.createElement('div');
    pill.className = 'aviana-wb-pill';
    // 放到 .character_select_container 末尾（Tags 下面），避免被 .character_name_block 网格遮挡
    const anchor =
      cardEl.querySelector('.character_select_container') ||
      cardEl.querySelector('.ch_name')?.parentElement ||
      cardEl;
    anchor.appendChild(pill);
  }

  if (pill.textContent !== labelText) pill.textContent = labelText;

  pill.onclick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const charName = cardEl.querySelector('.ch_name')?.textContent?.trim() || '角色世界书';
    openModal({
      title: `📚 ${charName}`,
      desc: '点击“关闭”返回。注：聊天世界书仅在打开过对应对话时可读取。',
      sections: [
        { title: '主世界书', items: info.primary ? [info.primary] : [] },
        { title: info.isGroup ? '群成员绑定的世界书' : '附加世界书', items: info.extras },
        { title: '当前 / 最近聊天世界书', items: info.chatBook ? [info.chatBook] : [] },
      ],
    });
  };
}

function resolveCardTags(el, ctx, tagById, tagMap) {
  const isGroup = el.classList.contains('group_select');
  let entityId = '';
  if (isGroup) {
    const grid = el.getAttribute('grid');
    entityId = ctx?.groups?.find((g) => String(g.id) === String(grid))?.id || grid || '';
  } else {
    const chid = el.getAttribute('chid');
    entityId = ctx?.characters?.[chid]?.avatar || '';
  }

  const result = [];
  const seenKeys = new Set();

  const rawIds = tagMap && entityId && Array.isArray(tagMap[entityId]) ? tagMap[entityId] : [];
  rawIds.forEach((id) => {
    const t = tagById.get(String(id));
    if (t) {
      const key = `tag:${t.id}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        result.push({ key, name: t.name, color: t.color || '' });
      }
    }
  });

  if (result.length === 0) {
    const domTags = el.querySelectorAll('.tags .tag, .tag_container .tag');
    domTags.forEach((tagEl) => {
      const nameEl = tagEl.querySelector('.tag_name');
      const tName = (nameEl ? nameEl.textContent : tagEl.textContent || '').replace(/[×✕✖]/g, '').trim();
      if (!tName) return;
      const tid = tagEl.getAttribute('data-tag-id') || tagEl.getAttribute('tagid') || tagEl.getAttribute('id') || '';
      const matched = tid ? tagById.get(String(tid)) : Array.from(tagById.values()).find((x) => x.name === tName);
      const key = matched ? `tag:${matched.id}` : `tagname:${tName}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        result.push({
          key,
          name: matched?.name || tName,
          color: matched?.color || tagEl.style?.backgroundColor || '',
        });
      }
    });
  }

  if (result.length === 0) {
    result.push({ key: 'untagged', name: '未打标签', color: '' });
  }
  return { entityId: entityId || el.getAttribute('chid') || el.getAttribute('grid') || '', tags: result };
}

export function processCharacterList(enableGrouping, enableWorldBadge, onRefresh) {
  document.body.classList.toggle('aviana-hide-wb-badges', !enableWorldBadge);

  if (enableWorldBadge) {
    ensureWorldInfoLoaded(() => {
      charLayoutSig = '';
      onRefresh();
    });
  }

  const list = document.getElementById('rm_print_characters_block');
  if (!list) return;

  const hasBogusFolder = Boolean(list.querySelector('.bogus_folder_select'));
  const ctx = getContextSafe();

  const realCards = Array.from(
    list.querySelectorAll(':scope > .character_select, :scope > .group_select')
  ).filter((el) => el.dataset.avianaClone !== '1');

  realCards.forEach((el) => {
    if (!el.dataset.avianaOrigIdx) el.dataset.avianaOrigIdx = String(++charOrigSeq);
    if (enableWorldBadge) attachWorldBadgeToCard(el, ctx);
  });

  const parent = list.parentElement;

  if (!enableGrouping || hasBogusFolder) {
    list.classList.add('aviana-char-native');
    if (parent) {
      Array.from(parent.children).forEach((el) => {
        if (el.classList?.contains('aviana-char-toolbar')) el.remove();
      });
    }
    Array.from(list.children).forEach((el) => {
      if (el.dataset?.avianaClone === '1' || el.classList?.contains('aviana-char-header')) el.remove();
      else el.classList.remove('aviana-char-hidden');
    });
    if (charLayoutSig !== 'DISABLED') {
      const sortedOrig = [...realCards].sort(
        (a, b) => (parseInt(a.dataset.avianaOrigIdx || '0', 10) || 0) - (parseInt(b.dataset.avianaOrigIdx || '0', 10) || 0)
      );
      const frag = document.createDocumentFragment();
      sortedOrig.forEach((el) => frag.appendChild(el));
      list.appendChild(frag);
      charLayoutSig = 'DISABLED';
    }
    return;
  }

  hookSearchAutoExpand('#character_search_bar', list, 'aviana-char-searching');
  const state = loadCharState();
  list.classList.toggle('aviana-char-native', state.mode === 'native');

  if (parent) {
    let toolbar = Array.from(parent.children).find((el) => el.classList?.contains('aviana-char-toolbar'));
    if (!toolbar) {
      toolbar = document.createElement('div');
      toolbar.className = 'aviana-toolbar aviana-char-toolbar';
      parent.insertBefore(toolbar, list);
    }
    if (toolbar.dataset.sig !== state.mode) {
      toolbar.dataset.sig = state.mode;
      toolbar.textContent = '';

      const left = document.createElement('div');
      left.className = 'aviana-toolbar-group';
      [
        { id: 'tag', text: '按Tag折叠' },
        { id: 'native', text: '原生' },
      ].forEach((m) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `aviana-btn ${state.mode === m.id ? 'is-active' : ''}`;
        btn.textContent = m.text;
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const s = loadCharState();
          s.mode = m.id;
          saveJson(KEYS.CHAR_STATE, s);
          charLayoutSig = '';
          onRefresh();
        });
        left.appendChild(btn);
      });
      toolbar.appendChild(left);

      if (state.mode === 'tag') {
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
            const s = loadCharState();
            list.querySelectorAll('.aviana-char-header').forEach((h) => {
              s.collapsed[h.dataset.groupKey] = op.val;
            });
            saveJson(KEYS.CHAR_STATE, s);
            charLayoutSig = '';
            onRefresh();
          });
          right.appendChild(btn);
        });
        toolbar.appendChild(right);
      }
    }
  }

  const tagsArr = Array.isArray(ctx?.tags) ? ctx.tags : Array.isArray(window.tags) ? window.tags : [];
  const tagById = new Map(tagsArr.map((t) => [String(t.id), t]));
  const tagMap = ctx?.tagMap || ctx?.tag_map || window.tag_map || {};

  const cardInfos = realCards.map((el) => {
    const resolved = resolveCardTags(el, ctx, tagById, tagMap);
    return {
      el,
      entityId: resolved.entityId,
      tags: resolved.tags,
      origIdx: parseInt(el.dataset.avianaOrigIdx || '0', 10) || 0,
      isCurrent: el.classList.contains('character_selected') || el.classList.contains('selected'),
    };
  });

  const sig =
    `${state.mode}::${state.order.join(',')}::` +
    cardInfos.map((c) => `${c.entityId}[${c.tags.map((t) => t.key).join(',')}]${c.isCurrent ? '*' : ''}`).join('|') +
    '::' +
    Object.entries(state.collapsed).map(([k, v]) => `${k}=${v}`).join(',');

  if (sig === charLayoutSig) return;

  Array.from(list.children).forEach((el) => {
    if (el.dataset?.avianaClone === '1' || el.classList?.contains('aviana-char-header')) el.remove();
    else el.classList.remove('aviana-char-hidden');
  });

  if (state.mode === 'native' || cardInfos.length === 0) {
    const sortedOrig = [...cardInfos].sort((a, b) => a.origIdx - b.origIdx);
    const frag = document.createDocumentFragment();
    sortedOrig.forEach((c) => frag.appendChild(c.el));
    list.appendChild(frag);
    charLayoutSig = sig;
    return;
  }

  const groupsMap = new Map();
  const usedOrig = new Set();

  cardInfos.forEach((c) => {
    c.tags.forEach((t) => {
      if (!groupsMap.has(t.key)) {
        groupsMap.set(t.key, { groupKey: t.key, label: t.name, dotColor: t.color, items: [], hasCurrent: false });
      }
      const grp = groupsMap.get(t.key);
      let nodeToPlace = c.el;
      if (usedOrig.has(c.el)) {
        const clone = c.el.cloneNode(true);
        clone.dataset.avianaClone = '1';
        clone.addEventListener('click', (e) => {
          if (e.target.closest('.aviana-wb-pill')) return;
          e.preventDefault();
          e.stopPropagation();
          c.el.click();
        });
        if (enableWorldBadge) attachWorldBadgeToCard(clone, ctx);
        nodeToPlace = clone;
      } else {
        usedOrig.add(c.el);
      }
      grp.items.push(nodeToPlace);
      if (c.isCurrent) grp.hasCurrent = true;
    });
  });

  const orderIdx = new Map(state.order.map((k, i) => [k, i]));
  const groups = Array.from(groupsMap.values()).sort((a, b) => {
    const ia = orderIdx.has(a.groupKey) ? orderIdx.get(a.groupKey) : 99999;
    const ib = orderIdx.has(b.groupKey) ? orderIdx.get(b.groupKey) : 99999;
    if (ia !== ib) return ia - ib;
    if (a.groupKey === 'untagged') return 1;
    if (b.groupKey === 'untagged') return -1;
    return compareName(a.label, b.label);
  });

  const frag = document.createDocumentFragment();
  groups.forEach((grp, gIdx) => {
    const isCollapsed =
      grp.groupKey in state.collapsed ? Boolean(state.collapsed[grp.groupKey]) : !(gIdx === 0 || grp.hasCurrent);

    const header = createFolderHeader({
      headerClass: 'aviana-char-header',
      groupKey: grp.groupKey,
      label: grp.label,
      isCollapsed,
      dotColor: grp.dotColor,
      pillText: `${grp.items.length} 张`,
      hasCurrent: grp.hasCurrent,
      draggable: true,
      containerEl: list,
      onToggle: () => {
        const s = loadCharState();
        s.collapsed[grp.groupKey] = !isCollapsed;
        saveJson(KEYS.CHAR_STATE, s);
        charLayoutSig = '';
        onRefresh();
      },
      onReorder: (newOrder) => {
        const s = loadCharState();
        s.order = newOrder;
        saveJson(KEYS.CHAR_STATE, s);
        charLayoutSig = '';
        onRefresh();
      },
    });
    frag.appendChild(header);

    grp.items.forEach((itemNode) => {
      if (isCollapsed) itemNode.classList.add('aviana-char-hidden');
      frag.appendChild(itemNode);
    });
  });

  list.appendChild(frag);
  charLayoutSig = sig;
}