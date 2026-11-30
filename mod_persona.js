import {
  KEYS,
  compareName,
  getInitialLetter,
  loadJson,
  saveJson,
  getContextSafe,
  normalizeName,
  hookSearchAutoExpand,
  openModal,
  createFolderHeader,
} from './utils.js';

let personaLayoutSig = '';
let personaOrigSeq = 0;
let savedNativePersonaPageSize = null;

export function resetPersonaSig() {
  personaLayoutSig = '';
}

function loadPersonaState() {
  const s = loadJson(KEYS.PERSONA_STATE, {});
  const allowed = [5, 10, 15, 20, 0];
  const per = Number(s.groupsPerPage);
  return {
    mode: s.mode === 'native' ? 'native' : 'auto',
    onlyCurrent: Boolean(s.onlyCurrent),
    groupsPerPage: allowed.includes(per) ? per : 5,
    groupPage: Number.isFinite(Number(s.groupPage)) ? Math.max(0, parseInt(s.groupPage, 10)) : 0,
    order: Array.isArray(s.order) ? s.order : [],
    collapsed: s.collapsed && typeof s.collapsed === 'object' ? s.collapsed : {},
    custom: s.custom && typeof s.custom === 'object' ? s.custom : {},
  };
}

function findNativePersonaPager(list) {
  const scopes = [list.parentElement, list.parentElement?.parentElement].filter(Boolean);
  for (const sc of scopes) {
    const pager = sc.querySelector('#persona_pagination, .paginationjs');
    if (pager && !list.contains(pager)) return pager;
  }
  return document.getElementById('persona_pagination');
}

function syncNativePersonaPager(list, takeOver) {
  const pager = findNativePersonaPager(list);
  if (!pager) return;
  const sizeSelect = pager.querySelector('.paginationjs-size-changer select, select.J-paginationjs-size-select, select');

  if (takeOver) {
    if (sizeSelect) {
      const opts = Array.from(sizeSelect.options)
        .map((o) => ({ val: o.value, num: parseInt(o.value, 10) || 0 }))
        .filter((o) => o.num > 0)
        .sort((a, b) => b.num - a.num);
      const maxOpt = opts[0];
      if (maxOpt) {
        const curNum = parseInt(sizeSelect.value, 10) || 0;
        if (curNum < maxOpt.num && sizeSelect.dataset.avianaSized !== maxOpt.val) {
          if (savedNativePersonaPageSize === null) savedNativePersonaPageSize = sizeSelect.value;
          sizeSelect.dataset.avianaSized = maxOpt.val;
          sizeSelect.value = maxOpt.val;
          sizeSelect.dispatchEvent(new Event('change', { bubbles: true }));
        }
      }
    }
    pager.classList.add('aviana-hidden-native-pager');
  } else {
    pager.classList.remove('aviana-hidden-native-pager');
    if (sizeSelect) {
      delete sizeSelect.dataset.avianaSized;
      if (savedNativePersonaPageSize !== null && sizeSelect.value !== savedNativePersonaPageSize) {
        sizeSelect.value = savedNativePersonaPageSize;
        savedNativePersonaPageSize = null;
        sizeSelect.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }
  }
}

function getPersonaGroups(cardEl, ctx, customMap) {
  const avatarId = cardEl.getAttribute('data-avatar-id') || cardEl.querySelector('.ch_name')?.textContent?.trim() || '';
  const customLabel = (customMap[avatarId] || '').trim();
  if (customLabel) {
    return { avatarId, customLabel, groups: [{ key: `c:${customLabel}`, label: customLabel }] };
  }

  const displayName = cardEl.querySelector('.ch_name')?.textContent?.trim() || '';
  const prefixMatch = displayName.match(/^[【\[]([^\]】]{1,16})[】\]]/);
  if (prefixMatch) {
    const pLabel = prefixMatch[1].trim();
    return { avatarId, customLabel: '', groups: [{ key: `c:${pLabel}`, label: pLabel }] };
  }

  const descObj = ctx?.powerUserSettings?.persona_descriptions?.[avatarId];
  const conns = Array.isArray(descObj?.connections) ? descObj.connections : [];
  const seen = new Map();

  conns.forEach((conn) => {
    if (!conn || !conn.id) return;
    if (conn.type === 'group') {
      const grp = ctx?.groups?.find((g) => String(g.id) === String(conn.id));
      if (!grp) return;
      seen.set(`g:${grp.id}`, grp.name || String(grp.id));
    } else {
      const ch = ctx?.characters?.find((c) => c.avatar === conn.id);
      if (!ch) return;
      seen.set(`ch:${ch.avatar}`, ch.name || normalizeName(ch.avatar));
    }
  });

  if (seen.size > 0) {
    return {
      avatarId,
      customLabel: '',
      groups: Array.from(seen.entries()).map(([key, label]) => ({ key, label })),
    };
  }

  return { avatarId, customLabel: '', groups: [{ key: 'unbound', label: '无绑定' }] };
}

function attachPersonaTagPill(cardEl, avatarId, customLabel, onRefresh) {
  let pill = cardEl.querySelector('.aviana-persona-tag-pill');
  if (!pill) {
    pill = document.createElement('div');
    pill.className = 'aviana-persona-tag-pill';
    const anchor = cardEl.querySelector('.ch_name')?.parentElement || cardEl;
    anchor.appendChild(pill);
  }
  const text = customLabel ? `🏷️ ${customLabel}` : '🏷️ 设分组';
  if (pill.textContent !== text) pill.textContent = text;

  pill.onclick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const s = loadPersonaState();
    openModal({
      title: '设置人设自定义分组',
      desc: '留空（或点“清空”）则恢复自动按绑定角色卡分组（绑几个角色就在几个抽屉里显示）。',
      inputMode: true,
      defaultValue: s.custom[avatarId] || '',
      placeholder: '例如：自设、通用',
      onConfirm: (next) => {
        const latest = loadPersonaState();
        if (next.trim()) latest.custom[avatarId] = next.trim();
        else delete latest.custom[avatarId];
        saveJson(KEYS.PERSONA_STATE, latest);
        personaLayoutSig = '';
        onRefresh();
      },
    });
  };
}

export function processPersonaList(enabled, onRefresh) {
  const list = document.getElementById('user_avatar_block');
  if (!list) return;

  if (list.dataset.avianaClickHooked !== '1') {
    list.dataset.avianaClickHooked = '1';
    list.addEventListener('click', () => setTimeout(onRefresh, 100));
  }

  const realCards = Array.from(list.querySelectorAll(':scope > .avatar-container')).filter(
    (el) => el.dataset.avianaClone !== '1'
  );
  realCards.forEach((el) => {
    if (!el.dataset.avianaOrigIdx) el.dataset.avianaOrigIdx = String(++personaOrigSeq);
  });

  const parent = list.parentElement;

  if (!enabled) {
    syncNativePersonaPager(list, false);
    list.classList.add('aviana-persona-native');
    if (parent) {
      Array.from(parent.children).forEach((el) => {
        if (el.classList?.contains('aviana-persona-toolbar')) el.remove();
      });
    }
    Array.from(list.children).forEach((el) => {
      if (el.dataset?.avianaClone === '1' || el.classList?.contains('aviana-persona-header') || el.classList?.contains('aviana-empty-tip')) {
        el.remove();
      } else {
        el.classList.remove('aviana-persona-hidden');
        el.querySelector('.aviana-persona-tag-pill')?.remove();
      }
    });
    if (personaLayoutSig !== 'DISABLED') {
      const sortedOrig = [...realCards].sort(
        (a, b) => (parseInt(a.dataset.avianaOrigIdx || '0', 10) || 0) - (parseInt(b.dataset.avianaOrigIdx || '0', 10) || 0)
      );
      const frag = document.createDocumentFragment();
      sortedOrig.forEach((el) => frag.appendChild(el));
      list.appendChild(frag);
      personaLayoutSig = 'DISABLED';
    }
    return;
  }

  hookSearchAutoExpand(
    '#persona_search, #personas_search, input[id*="persona"][type="search"]',
    list,
    'aviana-persona-searching',
    () => {
      personaLayoutSig = '';
      onRefresh();
    }
  );

  const state = loadPersonaState();
  list.classList.toggle('aviana-persona-native', state.mode === 'native');
  syncNativePersonaPager(list, state.mode === 'auto');

  const ctx = getContextSafe();
  const currentUserAvatar = ctx?.userAvatar || window.user_avatar || '';
  const currentOpenCharKey = (() => {
    if (!ctx) return '';
    if (ctx.groupId) return `g:${ctx.groupId}`;
    const av = ctx.characters?.[ctx.characterId]?.avatar;
    return av ? `ch:${av}` : '';
  })();

  const infos = realCards.map((el) => {
    const gInfo = getPersonaGroups(el, ctx, state.custom);
    if (state.mode !== 'native') attachPersonaTagPill(el, gInfo.avatarId, gInfo.customLabel, onRefresh);
    else el.querySelector('.aviana-persona-tag-pill')?.remove();
    const isCurrent =
      el.classList.contains('selected') ||
      el.classList.contains('persona_selected') ||
      Boolean(currentUserAvatar && gInfo.avatarId === currentUserAvatar);
    return {
      el,
      ...gInfo,
      origIdx: parseInt(el.dataset.avianaOrigIdx || '0', 10) || 0,
      isCurrent,
    };
  });

  const orderIdx = new Map(state.order.map((k, i) => [k, i]));
  const countGroupsMap = new Map();
  if (state.mode === 'auto') {
    infos.forEach((info) => {
      info.groups.forEach((g) => {
        if (!countGroupsMap.has(g.key)) countGroupsMap.set(g.key, { groupKey: g.key, hasCurrent: false });
        if (info.isCurrent) countGroupsMap.get(g.key).hasCurrent = true;
      });
    });
  }

  const pagedTotalCount = Array.from(countGroupsMap.values()).filter((g) => !g.hasCurrent).length;
  const perPage = state.groupsPerPage;
  const totalPages = perPage > 0 ? Math.max(1, Math.ceil(pagedTotalCount / perPage)) : 1;
  const safePage = Math.min(state.groupPage, totalPages - 1);

  if (parent) {
    let toolbar = Array.from(parent.children).find((el) => el.classList?.contains('aviana-persona-toolbar'));
    if (!toolbar) {
      toolbar = document.createElement('div');
      toolbar.className = 'aviana-toolbar aviana-persona-toolbar';
      parent.insertBefore(toolbar, list);
    }
    const tbSig = `${state.mode}|${state.onlyCurrent}|${perPage}|${safePage}|${totalPages}|${pagedTotalCount}`;
    if (toolbar.dataset.sig !== tbSig) {
      toolbar.dataset.sig = tbSig;
      toolbar.textContent = '';

      const row1 = document.createElement('div');
      row1.className = 'aviana-toolbar-row';

      const left = document.createElement('div');
      left.className = 'aviana-toolbar-group';
      [
        { id: 'auto', text: '分组分页' },
        { id: 'native', text: '原生' },
      ].forEach((m) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `aviana-btn ${state.mode === m.id ? 'is-active' : ''}`;
        btn.textContent = m.text;
        btn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const s = loadPersonaState();
          s.mode = m.id;
          saveJson(KEYS.PERSONA_STATE, s);
          personaLayoutSig = '';
          onRefresh();
        });
        left.appendChild(btn);
      });

      if (state.mode === 'auto') {
        const onlyBtn = document.createElement('button');
        onlyBtn.type = 'button';
        onlyBtn.className = `aviana-btn ${state.onlyCurrent ? 'is-active' : ''}`;
        onlyBtn.textContent = state.onlyCurrent ? '✓ 只看当前卡' : '只看当前卡';
        onlyBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const s = loadPersonaState();
          s.onlyCurrent = !s.onlyCurrent;
          saveJson(KEYS.PERSONA_STATE, s);
          personaLayoutSig = '';
          onRefresh();
        });
        left.appendChild(onlyBtn);
      }
      row1.appendChild(left);

      if (state.mode === 'auto') {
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
            const s = loadPersonaState();
            list.querySelectorAll('.aviana-persona-header').forEach((h) => {
              s.collapsed[h.dataset.groupKey] = op.val;
            });
            saveJson(KEYS.PERSONA_STATE, s);
            personaLayoutSig = '';
            onRefresh();
          });
          right.appendChild(btn);
        });
        row1.appendChild(right);
      }
      toolbar.appendChild(row1);

      if (state.mode === 'auto' && !state.onlyCurrent && pagedTotalCount > 0) {
        const row2 = document.createElement('div');
        row2.className = 'aviana-toolbar-row';
        const pagerLeft = document.createElement('div');
        pagerLeft.className = 'aviana-toolbar-group';

        const mkBtn = (txt, disabled, targetPage) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'aviana-btn';
          b.textContent = txt;
          b.disabled = disabled;
          b.style.opacity = disabled ? '0.45' : '1';
          b.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (disabled) return;
            const s = loadPersonaState();
            s.groupPage = targetPage;
            saveJson(KEYS.PERSONA_STATE, s);
            personaLayoutSig = '';
            onRefresh();
          });
          return b;
        };

        const pageTxt = document.createElement('span');
        pageTxt.className = 'aviana-page-info';
        pageTxt.textContent = `${safePage + 1} / ${totalPages} 页`;

        pagerLeft.appendChild(mkBtn('«', safePage <= 0, 0));
        pagerLeft.appendChild(mkBtn('‹ 上页', safePage <= 0, safePage - 1));
        pagerLeft.appendChild(pageTxt);
        pagerLeft.appendChild(mkBtn('下页 ›', safePage >= totalPages - 1, safePage + 1));
        pagerLeft.appendChild(mkBtn('»', safePage >= totalPages - 1, totalPages - 1));

        const pagerRight = document.createElement('div');
        pagerRight.className = 'aviana-toolbar-group';
        const sizeSelect = document.createElement('select');
        sizeSelect.className = 'aviana-select';
        [
          { val: 5, label: '5 组/页' },
          { val: 10, label: '10 组/页' },
          { val: 15, label: '15 组/页' },
          { val: 20, label: '20 组/页' },
          { val: 0, label: '全部显示' },
        ].forEach((opt) => {
          const o = document.createElement('option');
          o.value = String(opt.val);
          o.textContent = opt.label;
          if (perPage === opt.val) o.selected = true;
          sizeSelect.appendChild(o);
        });
        sizeSelect.addEventListener('change', (e) => {
          e.stopPropagation();
          const s = loadPersonaState();
          s.groupsPerPage = parseInt(sizeSelect.value, 10) || 0;
          s.groupPage = 0;
          saveJson(KEYS.PERSONA_STATE, s);
          personaLayoutSig = '';
          onRefresh();
        });
        pagerRight.appendChild(sizeSelect);

        row2.appendChild(pagerLeft);
        row2.appendChild(pagerRight);
        toolbar.appendChild(row2);
      }
    }
  }

  const isSearching = list.classList.contains('aviana-persona-searching');
  const sig =
    `${state.mode}::${state.onlyCurrent}::${perPage}::${safePage}::${isSearching}::${currentOpenCharKey}::${state.order.join(',')}::` +
    infos.map((i) => `${i.avatarId}[${i.groups.map((g) => g.key).join(',')}]${i.isCurrent ? '*' : ''}`).join('|') +
    '::' +
    Object.entries(state.collapsed).map(([k, v]) => `${k}=${v}`).join(',');

  if (sig === personaLayoutSig) return;

  Array.from(list.children).forEach((el) => {
    if (el.dataset?.avianaClone === '1' || el.classList?.contains('aviana-persona-header') || el.classList?.contains('aviana-empty-tip')) {
      el.remove();
    } else {
      el.classList.remove('aviana-persona-hidden');
    }
  });

  if (state.mode === 'native' || infos.length === 0) {
    const sortedOrig = [...infos].sort((a, b) => a.origIdx - b.origIdx);
    const frag = document.createDocumentFragment();
    sortedOrig.forEach((i) => frag.appendChild(i.el));
    list.appendChild(frag);
    personaLayoutSig = sig;
    return;
  }

  const groupsMap = new Map();
  const usedOrig = new Set();

  infos.forEach((info) => {
    info.groups.forEach((g) => {
      if (!groupsMap.has(g.key)) {
        groupsMap.set(g.key, {
          groupKey: g.key,
          label: g.label,
          letter: g.key === 'unbound' ? '无' : getInitialLetter(g.label),
          items: [],
          hasCurrent: false,
          isCurrentChar: g.key === currentOpenCharKey,
        });
      }
      const grp = groupsMap.get(g.key);
      let nodeToPlace = info.el;
      if (usedOrig.has(info.el)) {
        const clone = info.el.cloneNode(true);
        clone.dataset.avianaClone = '1';
        clone.addEventListener('click', (e) => {
          if (e.target.closest('.aviana-persona-tag-pill')) return;
          e.preventDefault();
          e.stopPropagation();
          info.el.click();
        });
        attachPersonaTagPill(clone, info.avatarId, info.customLabel, onRefresh);
        nodeToPlace = clone;
      } else {
        usedOrig.add(info.el);
      }
      grp.items.push(nodeToPlace);
      if (info.isCurrent) grp.hasCurrent = true;
    });
  });

  const groups = Array.from(groupsMap.values()).sort((a, b) => {
    if (a.hasCurrent !== b.hasCurrent) return a.hasCurrent ? -1 : 1;
    if (a.isCurrentChar !== b.isCurrentChar) return a.isCurrentChar ? -1 : 1;
    if (a.groupKey === 'unbound') return 1;
    if (b.groupKey === 'unbound') return -1;
    const ia = orderIdx.has(a.groupKey) ? orderIdx.get(a.groupKey) : 99999;
    const ib = orderIdx.has(b.groupKey) ? orderIdx.get(b.groupKey) : 99999;
    if (ia !== ib) return ia - ib;
    if (a.letter !== b.letter) {
      if (a.letter === '#') return 1;
      if (b.letter === '#') return -1;
      return a.letter.localeCompare(b.letter);
    }
    return compareName(a.label, b.label);
  });

  const frag = document.createDocumentFragment();
  let visibleGroupCount = 0;
  let pagedIdx = 0;
  const pageStart = perPage > 0 ? safePage * perPage : 0;
  const pageEnd = perPage > 0 ? pageStart + perPage : Infinity;

  groups.forEach((grp) => {
    let hideEntireGroup = false;
    if (!isSearching) {
      if (state.onlyCurrent) hideEntireGroup = !(grp.hasCurrent || grp.isCurrentChar);
      else if (!grp.hasCurrent) {
        hideEntireGroup = pagedIdx < pageStart || pagedIdx >= pageEnd;
        pagedIdx += 1;
      }
    }

    if (hideEntireGroup) {
      grp.items.forEach((itemNode) => {
        itemNode.classList.add('aviana-persona-hidden');
        frag.appendChild(itemNode);
      });
      return;
    }

    visibleGroupCount += 1;
    const isCollapsed =
      grp.groupKey in state.collapsed
        ? Boolean(state.collapsed[grp.groupKey])
        : !(grp.hasCurrent || grp.isCurrentChar);

    const header = createFolderHeader({
      headerClass: 'aviana-persona-header',
      groupKey: grp.groupKey,
      label: grp.label,
      isCollapsed,
      pillText: `${grp.items.length} 个`,
      hasCurrent: grp.hasCurrent,
      draggable: true,
      containerEl: list,
      onToggle: () => {
        const s = loadPersonaState();
        s.collapsed[grp.groupKey] = !isCollapsed;
        saveJson(KEYS.PERSONA_STATE, s);
        personaLayoutSig = '';
        onRefresh();
      },
      onReorder: (newOrder) => {
        const s = loadPersonaState();
        s.order = newOrder;
        saveJson(KEYS.PERSONA_STATE, s);
        personaLayoutSig = '';
        onRefresh();
      },
    });
    frag.appendChild(header);

    grp.items.forEach((itemNode) => {
      if (isCollapsed) itemNode.classList.add('aviana-persona-hidden');
      frag.appendChild(itemNode);
    });
  });

  if (visibleGroupCount === 0 && state.onlyCurrent) {
    const tip = document.createElement('div');
    tip.className = 'aviana-empty-tip';
    tip.textContent = '当前未打开角色卡或未绑定专属 User（可点上方“只看当前卡”恢复显示全部）';
    frag.appendChild(tip);
  }

  list.appendChild(frag);
  personaLayoutSig = sig;
}
