import {
  KEYS,
  compareName,
  loadJson,
  saveJson,
  getContextSafe,
  hookSearchAutoExpand,
  createFolderHeader,
} from './utils.js';

let charLayoutSig = '';
let charOrigSeq = 0;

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

export function processCharacterList(enableGrouping, onRefresh) {
  const list = document.getElementById('rm_print_characters_block');
  if (!list) return;

  const hasBogusFolder = Boolean(list.querySelector('.bogus_folder_select'));
  const ctx = getContextSafe();

  const realCards = Array.from(
    list.querySelectorAll(':scope > .character_select, :scope > .group_select')
  ).filter((el) => el.dataset.avianaClone !== '1');

  realCards.forEach((el) => {
    if (!el.dataset.avianaOrigIdx) el.dataset.avianaOrigIdx = String(++charOrigSeq);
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
          e.preventDefault();
          e.stopPropagation();
          c.el.click();
        });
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