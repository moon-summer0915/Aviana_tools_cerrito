import { KEYS, loadJson, saveJson, openModal } from './utils.js';

const LEGACY_KEY = 'st_preset_folders_v1';
const SELECTORS = {
  managerContainer: '#completion_prompt_manager',
  promptList: '#completion_prompt_manager_list',
  promptItem: 'li.completion_prompt_manager_prompt[data-pm-identifier], li[data-pm-identifier]',
  promptName: '.completion_prompt_manager_prompt_name',
  presetSelect: '#settings_preset_openai, #settings_perset_openai, select[data-preset-manager-for="openai"]',
};

const state = {
  enabled: false,
  picking: false,
  startId: null,
  startName: '',
  isRendering: false,
  batchToggling: false,
  migrated: false,
  autoRenderTimes: [],
  circuitPausedUntil: 0,
  recoveryTimer: null,
  followUpTimer: null,
  presetListenerBound: false,
  managerObserver: null,
  observedManager: null,
};

function migrateLegacyIfNeeded() {
  if (state.migrated) return;
  state.migrated = true;
  try {
    const cur = window.localStorage.getItem(KEYS.PRESET_FOLDERS);
    const legacy = window.localStorage.getItem(LEGACY_KEY);
    if (!cur && legacy) {
      window.localStorage.setItem(KEYS.PRESET_FOLDERS, legacy);
    }
  } catch (_) {}
}

function getCurrentPresetName() {
  try {
    const sel = document.querySelector(SELECTORS.presetSelect);
    if (sel) {
      const opt = sel.options?.[sel.selectedIndex];
      const txt = opt?.textContent?.trim() || sel.value?.trim();
      if (txt) return txt;
    }
    const ctxPreset = window.SillyTavern?.getContext?.()?.getPresetManager?.('openai')?.getSelectedPresetName?.();
    if (ctxPreset) return String(ctxPreset);
  } catch (_) {}
  return '__default_preset__';
}

function getPresetGroups(presetName = getCurrentPresetName()) {
  migrateLegacyIfNeeded();
  const all = loadJson(KEYS.PRESET_FOLDERS, {});
  return Array.isArray(all?.[presetName]) ? all[presetName] : [];
}

function setPresetGroups(groups, presetName = getCurrentPresetName()) {
  migrateLegacyIfNeeded();
  const all = loadJson(KEYS.PRESET_FOLDERS, {});
  all[presetName] = groups;
  saveJson(KEYS.PRESET_FOLDERS, all);
}

function getPromptItems(list) {
  if (!list) return [];
  return Array.from(list.children).filter(
    (el) => el.tagName === 'LI' && el.hasAttribute('data-pm-identifier') && !el.classList.contains('aviana-preset-node'),
  );
}

function getPromptName(li) {
  if (!li) return '';
  const byAttr = li.querySelector('[data-pm-name]')?.getAttribute('data-pm-name');
  if (byAttr) return byAttr.trim();
  const byCls = li.querySelector(SELECTORS.promptName)?.textContent?.trim();
  return byCls || li.getAttribute('data-pm-identifier') || '未命名条目';
}

function getPromptToggleEl(li) {
  return li?.querySelector('.prompt-manager-toggle-action, .fa-toggle-on, .fa-toggle-off, input[type="checkbox"]') || null;
}

function isPromptEnabled(li) {
  if (!li) return false;
  if (li.classList.contains('completion_prompt_manager_prompt_disabled')) return false;
  if (li.querySelector('.fa-toggle-off')) return false;
  if (li.querySelector('.fa-toggle-on')) return true;
  const cb = li.querySelector('input[type="checkbox"]');
  if (cb) return Boolean(cb.checked);
  const toggleEl = li.querySelector('.prompt-manager-toggle-action, [aria-checked], [data-pm-enabled]');
  if (toggleEl) {
    const aria = toggleEl.getAttribute('aria-checked');
    if (aria === 'false') return false;
    if (aria === 'true') return true;
    const dataEn = toggleEl.getAttribute('data-pm-enabled');
    if (dataEn === 'false' || dataEn === '0') return false;
    if (dataEn === 'true' || dataEn === '1') return true;
  }
  return true;
}

/* ==================== 滚动位置锚定（防止列表重建时页面乱跳） ==================== */
function getScrollParent(el) {
  let cur = el?.parentElement;
  while (cur && cur !== document.body && cur !== document.documentElement) {
    const oy = getComputedStyle(cur).overflowY;
    if ((oy === 'auto' || oy === 'scroll' || oy === 'overlay') && cur.scrollHeight > cur.clientHeight + 2) {
      return cur;
    }
    cur = cur.parentElement;
  }
  return document.scrollingElement || document.documentElement;
}

function captureScrollAnchor(list, anchorType, anchorVal) {
  if (!list) return null;
  const sp = getScrollParent(list);
  const prevScrollTop = sp ? sp.scrollTop : 0;
  let anchorEl = null;
  if (anchorType === 'item' && anchorVal) {
    anchorEl = getPromptItems(list).find((el) => el.getAttribute('data-pm-identifier') === anchorVal) || null;
  } else if (anchorType === 'group' && anchorVal) {
    anchorEl = list.querySelector(`.aviana-preset-header[data-group-key="${CSS.escape(anchorVal)}"]`);
  }
  const prevTop = anchorEl && anchorEl.offsetParent !== null ? anchorEl.getBoundingClientRect().top : null;
  return { sp, prevScrollTop, anchorType, anchorVal, prevTop };
}

function restoreScrollAnchor(anchor) {
  if (!anchor || !anchor.sp) return;
  const { sp, prevScrollTop, anchorType, anchorVal, prevTop } = anchor;
  const list = document.querySelector(SELECTORS.promptList);
  if (list && prevTop !== null && anchorVal) {
    let newEl = null;
    if (anchorType === 'item') {
      newEl = getPromptItems(list).find((el) => el.getAttribute('data-pm-identifier') === anchorVal) || null;
    } else if (anchorType === 'group') {
      newEl = list.querySelector(`.aviana-preset-header[data-group-key="${CSS.escape(anchorVal)}"]`);
    }
    if (newEl && newEl.offsetParent !== null) {
      const diff = newEl.getBoundingClientRect().top - prevTop;
      if (Math.abs(diff) > 1) {
        sp.scrollTop = Math.max(0, prevScrollTop + diff);
        return;
      }
    }
  }
  if (Math.abs(sp.scrollTop - prevScrollTop) > 2) {
    sp.scrollTop = prevScrollTop;
  }
}

function lockListMinHeight(list) {
  if (!list) return () => {};
  const h = list.offsetHeight;
  if (h > 40) {
    list.style.minHeight = `${h}px`;
  }
  return () => {
    const curList = document.querySelector(SELECTORS.promptList);
    if (curList) curList.style.minHeight = '';
  };
}

function calcGroupStats(slice) {
  const toggleable = [];
  let enabledAll = 0;
  let enabledToggleable = 0;
  for (const li of slice) {
    const en = isPromptEnabled(li);
    if (en) enabledAll++;
    if (getPromptToggleEl(li)) {
      toggleable.push(li);
      if (en) enabledToggleable++;
    }
  }
  return {
    total: slice.length,
    enabledAll,
    toggleable,
    enabledToggleable,
    badgeText: `共${slice.length}条 · 已开${enabledAll}条`,
  };
}

function syncSwitchVisual(sw, total, enabledCount, title) {
  if (!sw) return;
  const isOn = enabledCount > 0;
  const isPartial = enabledCount > 0 && enabledCount < total;
  sw.classList.toggle('is-on', isOn);
  sw.classList.toggle('is-partial', isPartial);
  sw.setAttribute('aria-pressed', String(isOn));
  sw.title = isPartial
    ? `部分开启 (${enabledCount}/${total})，点击一键全关「${title}」`
    : isOn
      ? `已全开，点击一键全关「${title}」`
      : `已全关，点击一键全开「${title}」`;
}

function updateAllBadgeCounts() {
  const list = document.querySelector(SELECTORS.promptList);
  if (!list) return;
  const items = getPromptItems(list);
  const groups = getPresetGroups();
  for (const g of groups) {
    const idx1 = items.findIndex((el) => el.getAttribute('data-pm-identifier') === g.startId);
    const idx2 = items.findIndex((el) => el.getAttribute('data-pm-identifier') === g.endId);
    if (idx1 === -1 || idx2 === -1) continue;
    const slice = items.slice(Math.min(idx1, idx2), Math.max(idx1, idx2) + 1);
    const st = calcGroupStats(slice);
    const header = list.querySelector(`.aviana-preset-header[data-group-key="${CSS.escape(g.id)}"]`);
    if (!header) continue;
    const badge = header.querySelector('.aviana-preset-stat-pill');
    if (badge) badge.textContent = st.badgeText;
    const sw = header.querySelector('.aviana-switch');
    if (sw) syncSwitchVisual(sw, st.toggleable.length, st.enabledToggleable, g.title);
  }
}

function batchTogglePresetGroup(g) {
  if (state.batchToggling) return;
  const list = document.querySelector(SELECTORS.promptList);
  if (!list) return;

  const items = getPromptItems(list);
  const idx1 = items.findIndex((el) => el.getAttribute('data-pm-identifier') === g.startId);
  const idx2 = items.findIndex((el) => el.getAttribute('data-pm-identifier') === g.endId);
  if (idx1 === -1 || idx2 === -1) return;

  const slice = items.slice(Math.min(idx1, idx2), Math.max(idx1, idx2) + 1);
  const st = calcGroupStats(slice);
  if (st.toggleable.length === 0) return;

  const nextEnable = st.enabledToggleable === 0;
  const targetIds = st.toggleable
    .filter((li) => isPromptEnabled(li) !== nextEnable)
    .map((li) => li.getAttribute('data-pm-identifier'))
    .filter(Boolean);

  if (targetIds.length === 0) return;

  const anchor = captureScrollAnchor(list, 'group', g.id);
  const unlockHeight = lockListMinHeight(list);

  state.batchToggling = true;
  let changed = 0;
  try {
    // 单帧同步完成全部点击，避免中途多次重绘造成屏幕上下剧烈跳动
    for (let i = 0; i < targetIds.length; i++) {
      const id = targetIds[i];
      const curList = document.querySelector(SELECTORS.promptList);
      const curLi = getPromptItems(curList).find((el) => el.getAttribute('data-pm-identifier') === id);
      if (curLi && isPromptEnabled(curLi) !== nextEnable) {
        const btn = getPromptToggleEl(curLi);
        if (btn) {
          btn.click();
          changed++;
        }
      }
    }
    renderPresetFolders(true);
    restoreScrollAnchor(anchor);
    window.toastr?.success?.(`已一键${nextEnable ? '开启' : '关闭'}「${g.title}」(${changed} 条)`, '预设折叠');
  } finally {
    state.batchToggling = false;
    // 兜底：防止酒馆异步算 Token 后再次重刷列表
    if (state.followUpTimer) clearTimeout(state.followUpTimer);
    state.followUpTimer = setTimeout(() => {
      state.followUpTimer = null;
      if (state.enabled) {
        renderPresetFolders(true);
        restoreScrollAnchor(anchor);
      }
      unlockHeight();
    }, 120);
  }
}

function updatePickingUI() {
  const pickBtn = document.getElementById('aviana_preset_pick_btn');
  if (pickBtn) {
    pickBtn.classList.toggle('is-active', state.picking);
    pickBtn.textContent = !state.picking ? '📦 划区折叠' : state.startId ? '📦 点终点' : '📦 点起点';
  }

  let bar = document.getElementById('aviana-preset-pickbar');
  if (!state.picking || !state.enabled) {
    bar?.remove();
    return;
  }

  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'aviana-preset-pickbar';
    bar.className = 'aviana-preset-pickbar aviana-preset-node';
    ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'click'].forEach((evt) => {
      bar.addEventListener(evt, (e) => e.stopPropagation());
    });

    const textSpan = document.createElement('span');
    textSpan.className = 'aviana-preset-pickbar-text';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'aviana-btn aviana-btn-mini aviana-btn-danger';
    cancelBtn.textContent = '取消';
    cancelBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      cancelPicking();
    });

    bar.append(textSpan, cancelBtn);
    document.body.appendChild(bar);
  }

  const textEl = bar.querySelector('.aviana-preset-pickbar-text');
  if (textEl) {
    textEl.textContent = !state.startId
      ? '📦 划区模式：请点击【起点】条目'
      : `📌 起点：${state.startName} → 请点击【终点】条目`;
  }
}

function startPickingMode() {
  state.picking = true;
  state.startId = null;
  state.startName = '';
  updatePickingUI();
  renderPresetFolders(true);
}

function startPickingFrom(id, name) {
  state.picking = true;
  state.startId = id;
  state.startName = name;
  updatePickingUI();
  renderPresetFolders(true);
}

function cancelPicking() {
  state.picking = false;
  state.startId = null;
  state.startName = '';
  updatePickingUI();
  renderPresetFolders(true);
}

function finishPickingAt(endId) {
  const list = document.querySelector(SELECTORS.promptList);
  if (!list || !state.startId) {
    cancelPicking();
    return;
  }

  const items = getPromptItems(list);
  const idx1 = items.findIndex((el) => el.getAttribute('data-pm-identifier') === state.startId);
  const idx2 = items.findIndex((el) => el.getAttribute('data-pm-identifier') === endId);
  if (idx1 === -1 || idx2 === -1) {
    window.toastr?.warning?.('未能定位起点或终点条目，请重试', '预设折叠');
    cancelPicking();
    return;
  }

  const minIdx = Math.min(idx1, idx2);
  const maxIdx = Math.max(idx1, idx2);
  const normalizedStartId = items[minIdx].getAttribute('data-pm-identifier');
  const normalizedEndId = items[maxIdx].getAttribute('data-pm-identifier');

  const existing = getPresetGroups();
  for (const g of existing) {
    const gStart = items.findIndex((el) => el.getAttribute('data-pm-identifier') === g.startId);
    const gEnd = items.findIndex((el) => el.getAttribute('data-pm-identifier') === g.endId);
    if (gStart === -1 || gEnd === -1) continue;
    const gMin = Math.min(gStart, gEnd);
    const gMax = Math.max(gStart, gEnd);
    if (Math.max(minIdx, gMin) <= Math.min(maxIdx, gMax)) {
      window.toastr?.warning?.(`所选范围与已有分组「${g.title}」重叠，请先解散原分组或避开该区间`, '预设折叠');
      return;
    }
  }

  const count = maxIdx - minIdx + 1;
  const defaultTitle = state.startName ? state.startName.slice(0, 12) : '分组';
  cancelPicking();

  openModal({
    title: '创建预设折叠分组',
    desc: `将折叠所选的 ${count} 个预设条目（不改变原条目排序与内容）`,
    inputMode: true,
    defaultValue: defaultTitle,
    placeholder: '输入折叠分组标题（如：文风、破限）',
    onConfirm: (val) => {
      const title = String(val || '').trim() || '未命名分组';
      const latest = getPresetGroups();
      latest.push({
        id: `g_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title,
        startId: normalizedStartId,
        endId: normalizedEndId,
        collapsed: true,
      });
      setPresetGroups(latest);
      window.toastr?.success?.(`已创建折叠分组「${title}」（共 ${count} 条）`, '预设折叠');
      renderPresetFolders(true);
    },
  });
}

function toggleGroup(groupId) {
  const list = document.querySelector(SELECTORS.promptList);
  const anchor = captureScrollAnchor(list, 'group', groupId);
  const groups = getPresetGroups();
  const target = groups.find((g) => g.id === groupId);
  if (!target) return;
  target.collapsed = !target.collapsed;
  setPresetGroups(groups);
  renderPresetFolders(true);
  restoreScrollAnchor(anchor);
}

function setAllCollapsed(collapsed) {
  const groups = getPresetGroups();
  if (!groups.length) {
    window.toastr?.info?.('当前预设还没有任何折叠分组', '预设折叠');
    return;
  }
  groups.forEach((g) => {
    g.collapsed = collapsed;
  });
  setPresetGroups(groups);
  renderPresetFolders(true);
}

function renameGroup(groupId) {
  const groups = getPresetGroups();
  const target = groups.find((g) => g.id === groupId);
  if (!target) return;
  openModal({
    title: '重命名折叠分组',
    inputMode: true,
    defaultValue: target.title,
    placeholder: '输入新的分组标题',
    onConfirm: (val) => {
      const next = String(val || '').trim();
      if (!next) return;
      const latest = getPresetGroups();
      const item = latest.find((g) => g.id === groupId);
      if (!item) return;
      item.title = next;
      setPresetGroups(latest);
      renderPresetFolders(true);
    },
  });
}

function disbandGroup(groupId) {
  const groups = getPresetGroups();
  const target = groups.find((g) => g.id === groupId);
  const next = groups.filter((g) => g.id !== groupId);
  setPresetGroups(next);
  renderPresetFolders(true);
  if (target) {
    window.toastr?.info?.(`已解散分组「${target.title}」（原预设条目不受影响）`, '预设折叠');
  }
}

function ensureToolbar(list) {
  const manager = list.closest(SELECTORS.managerContainer) || list.parentElement;
  if (!manager) return;

  let tb = document.getElementById('aviana-preset-toolbar');
  if (!tb) {
    tb = document.createElement('div');
    tb.id = 'aviana-preset-toolbar';
    tb.className = 'aviana-toolbar aviana-preset-toolbar aviana-preset-node';

    const left = document.createElement('div');
    left.className = 'aviana-toolbar-group';

    const pickBtn = document.createElement('button');
    pickBtn.type = 'button';
    pickBtn.id = 'aviana_preset_pick_btn';
    pickBtn.className = 'aviana-btn';
    pickBtn.textContent = '📦 划区折叠';
    pickBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (state.picking) cancelPicking();
      else startPickingMode();
    });

    const expBtn = document.createElement('button');
    expBtn.type = 'button';
    expBtn.className = 'aviana-btn';
    expBtn.textContent = '全部展开';
    expBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      setAllCollapsed(false);
    });

    const colBtn = document.createElement('button');
    colBtn.type = 'button';
    colBtn.className = 'aviana-btn';
    colBtn.textContent = '全部折叠';
    colBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      setAllCollapsed(true);
    });

    left.append(pickBtn, expBtn, colBtn);

    const right = document.createElement('div');
    right.className = 'aviana-toolbar-group';
    const countSpan = document.createElement('span');
    countSpan.id = 'aviana-preset-group-count';
    countSpan.className = 'aviana-page-info';
    right.appendChild(countSpan);

    tb.append(left, right);
    list.parentElement.insertBefore(tb, list);
  }

  const countEl = document.getElementById('aviana-preset-group-count');
  if (countEl) {
    const cnt = getPresetGroups().length;
    countEl.textContent = cnt > 0 ? `${cnt} 组` : '';
  }
}

function attachListEvents(list) {
  if (list.dataset.avianaPresetBound === '1') return;
  list.dataset.avianaPresetBound = '1';

  // 1. 捕获阶段：划区模式拦截选点；非划区模式点单条开关时提前锁住高度与滚动锚点
  list.addEventListener(
    'click',
    (e) => {
      if (!state.enabled) return;

      if (state.picking) {
        if (e.target.closest('.aviana-preset-node') || e.target.closest('.drag-handle')) return;
        const li = e.target.closest(SELECTORS.promptItem);
        if (!li || li.classList.contains('aviana-preset-node')) return;

        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();

        const id = li.getAttribute('data-pm-identifier');
        const name = getPromptName(li);
        if (!state.startId) startPickingFrom(id, name);
        else finishPickingAt(id);
        return;
      }

      if (state.batchToggling) return;
      if (e.target.closest('.aviana-preset-node')) return;

      const toggleHit = e.target.closest('.prompt-manager-toggle-action, .fa-toggle-on, .fa-toggle-off, input[type="checkbox"]');
      if (toggleHit) {
        const li = toggleHit.closest(SELECTORS.promptItem);
        const itemId = li?.getAttribute('data-pm-identifier');
        if (!itemId) return;

        const anchor = captureScrollAnchor(list, 'item', itemId);
        const unlockHeight = lockListMinHeight(list);

        // 微任务阶段（下一帧绘制前）立即恢复折叠并复位滚动条，杜绝页面往上跳
        Promise.resolve().then(() => {
          if (!state.enabled || state.batchToggling) return;
          renderPresetFolders(true);
          restoreScrollAnchor(anchor);
        });

        if (state.followUpTimer) clearTimeout(state.followUpTimer);
        state.followUpTimer = setTimeout(() => {
          state.followUpTimer = null;
          if (state.enabled && !state.batchToggling) {
            renderPresetFolders(true);
            restoreScrollAnchor(anchor);
          }
          unlockHeight();
        }, 90);
      }
    },
    true,
  );
}

// 监听预设外层容器：若酒馆或美化插件整体换掉了列表/顶栏，自动重新挂回工具栏
function ensureManagerWatcher(list) {
  const manager = list?.closest(SELECTORS.managerContainer) || list?.parentElement;
  if (!manager || state.observedManager === manager) return;

  state.managerObserver?.disconnect();
  state.observedManager = manager;
  state.managerObserver = new MutationObserver(() => {
    if (!state.enabled || state.isRendering || state.batchToggling) return;
    const curList = document.querySelector(SELECTORS.promptList);
    if (!curList) return;
    if (!document.getElementById('aviana-preset-toolbar') || curList.dataset.avianaPresetBound !== '1') {
      requestAnimationFrame(() => {
        if (state.enabled) renderPresetFolders(true);
      });
    }
  });
  state.managerObserver.observe(manager, { childList: true });
}

function needsRepair(list) {
  if (!list) return false;
  if (!document.getElementById('aviana-preset-toolbar')) return true;

  const items = getPromptItems(list);
  const groups = getPresetGroups();

  if (state.picking && state.startId) {
    const startEl = items.find((el) => el.getAttribute('data-pm-identifier') === state.startId);
    if (startEl && !startEl.classList.contains('aviana-preset-start')) return true;
  }

  let expectedHeaders = 0;
  for (const g of groups) {
    const idx1 = items.findIndex((el) => el.getAttribute('data-pm-identifier') === g.startId);
    const idx2 = items.findIndex((el) => el.getAttribute('data-pm-identifier') === g.endId);
    if (idx1 === -1 || idx2 === -1) continue;
    expectedHeaders++;
    const minIdx = Math.min(idx1, idx2);
    const maxIdx = Math.max(idx1, idx2);
    for (let i = minIdx; i <= maxIdx; i++) {
      const li = items[i];
      if (!li.classList.contains('aviana-preset-in-group')) return true;
      if (g.collapsed && !li.classList.contains('aviana-preset-hidden')) return true;
      if (!g.collapsed && li.classList.contains('aviana-preset-hidden')) return true;
    }
  }
  const actualHeaders = list.querySelectorAll(':scope > .aviana-preset-header').length;
  return actualHeaders !== expectedHeaders;
}

function createPresetHeaderEl(g, slice) {
  const st = calcGroupStats(slice);

  const header = document.createElement('li');
  header.className = `aviana-folder-header aviana-preset-header aviana-preset-node${g.collapsed ? ' is-collapsed' : ''}`;
  header.dataset.groupKey = g.id;

  const left = document.createElement('div');
  left.className = 'aviana-folder-left';

  const arrow = document.createElement('span');
  arrow.className = 'aviana-folder-arrow';
  arrow.textContent = g.collapsed ? '▶' : '▼';

  const title = document.createElement('span');
  title.className = 'aviana-folder-title';
  title.textContent = g.title;

  left.append(arrow, title);

  const stats = document.createElement('div');
  stats.className = 'aviana-folder-stats';

  const pill = document.createElement('span');
  pill.className = 'aviana-folder-pill aviana-preset-stat-pill';
  pill.textContent = st.badgeText;
  stats.appendChild(pill);

  if (st.toggleable.length > 0) {
    const sw = document.createElement('button');
    sw.type = 'button';
    sw.className = 'aviana-switch';
    syncSwitchVisual(sw, st.toggleable.length, st.enabledToggleable, g.title);
    sw.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      batchTogglePresetGroup(g);
    });
    stats.appendChild(sw);
  }

  const renameBtn = document.createElement('button');
  renameBtn.type = 'button';
  renameBtn.className = 'aviana-btn aviana-btn-mini';
  renameBtn.title = '重命名分组';
  renameBtn.textContent = '✎';
  renameBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    renameGroup(g.id);
  });

  const disbandBtn = document.createElement('button');
  disbandBtn.type = 'button';
  disbandBtn.className = 'aviana-btn aviana-btn-mini';
  disbandBtn.title = '解散分组（不删原条目）';
  disbandBtn.textContent = '×';
  disbandBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    disbandGroup(g.id);
  });

  stats.append(renameBtn, disbandBtn);
  header.append(left, stats);

  header.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    toggleGroup(g.id);
  });

  return header;
}

function scheduleCircuitRecovery() {
  if (state.recoveryTimer) return;
  const waitMs = Math.max(120, state.circuitPausedUntil - Date.now() + 60);
  state.recoveryTimer = setTimeout(() => {
    state.recoveryTimer = null;
    if (!state.enabled) return;
    const list = document.querySelector(SELECTORS.promptList);
    if (list && needsRepair(list)) {
      renderPresetFolders(true);
    }
  }, waitMs);
}

function renderPresetFolders(force = false) {
  if (state.isRendering || !state.enabled || (state.batchToggling && !force)) return;
  const list = document.querySelector(SELECTORS.promptList);
  if (!list) return;

  ensureManagerWatcher(list);

  if (!force && !needsRepair(list)) {
    updateAllBadgeCounts();
    return;
  }

  if (!force) {
    const now = Date.now();
    if (now < state.circuitPausedUntil) {
      scheduleCircuitRecovery();
      return;
    }
    state.autoRenderTimes = state.autoRenderTimes.filter((ts) => now - ts < 1200);
    state.autoRenderTimes.push(now);
    if (state.autoRenderTimes.length > 8) {
      state.circuitPausedUntil = now + 800;
      scheduleCircuitRecovery();
      return;
    }
  }

  const sp = getScrollParent(list);
  const prevScrollTop = sp ? sp.scrollTop : 0;

  state.isRendering = true;
  try {
    ensureToolbar(list);
    attachListEvents(list);

    list.querySelectorAll(':scope > .aviana-preset-header').forEach((el) => el.remove());
    const items = getPromptItems(list);
    items.forEach((li) => {
      li.classList.remove('aviana-preset-hidden', 'aviana-preset-in-group', 'aviana-preset-start');
      if (state.picking && state.startId && li.getAttribute('data-pm-identifier') === state.startId) {
        li.classList.add('aviana-preset-start');
      }
    });

    const groups = getPresetGroups();
    for (const g of groups) {
      const idx1 = items.findIndex((el) => el.getAttribute('data-pm-identifier') === g.startId);
      const idx2 = items.findIndex((el) => el.getAttribute('data-pm-identifier') === g.endId);
      if (idx1 === -1 || idx2 === -1) continue;

      const slice = items.slice(Math.min(idx1, idx2), Math.max(idx1, idx2) + 1);
      if (!slice.length) continue;

      const header = createPresetHeaderEl(g, slice);
      list.insertBefore(header, slice[0]);

      slice.forEach((li) => {
        li.classList.add('aviana-preset-in-group');
        if (g.collapsed) li.classList.add('aviana-preset-hidden');
      });
    }

    updatePickingUI();
    if (sp && Math.abs(sp.scrollTop - prevScrollTop) > 2) {
      sp.scrollTop = prevScrollTop;
    }
  } finally {
    state.isRendering = false;
  }
}

export function resetPresetSig() {
  state.circuitPausedUntil = 0;
  state.autoRenderTimes = [];
  if (state.recoveryTimer) {
    clearTimeout(state.recoveryTimer);
    state.recoveryTimer = null;
  }
}

export function processPresetManager(enabled) {
  state.enabled = Boolean(enabled);

  if (!state.presetListenerBound) {
    state.presetListenerBound = true;
    document.addEventListener('change', (e) => {
      if (e.target && e.target.matches(SELECTORS.presetSelect)) {
        state.picking = false;
        state.startId = null;
        state.startName = '';
        updatePickingUI();
        setTimeout(() => {
          if (state.enabled) renderPresetFolders(true);
        }, 60);
      }
    });
  }

  const list = document.querySelector(SELECTORS.promptList);
  if (!state.enabled) {
    state.picking = false;
    state.startId = null;
    state.startName = '';
    if (state.recoveryTimer) {
      clearTimeout(state.recoveryTimer);
      state.recoveryTimer = null;
    }
    if (state.followUpTimer) {
      clearTimeout(state.followUpTimer);
      state.followUpTimer = null;
    }
    state.managerObserver?.disconnect();
    state.observedManager = null;
    document.getElementById('aviana-preset-pickbar')?.remove();
    document.getElementById('aviana-preset-toolbar')?.remove();
    if (list) {
      list.style.minHeight = '';
      list.querySelectorAll(':scope > .aviana-preset-header').forEach((el) => el.remove());
      list.querySelectorAll('.aviana-preset-hidden, .aviana-preset-in-group, .aviana-preset-start').forEach((el) => {
        el.classList.remove('aviana-preset-hidden', 'aviana-preset-in-group', 'aviana-preset-start');
      });
    }
    return;
  }

  if (!list) return;
  renderPresetFolders(false);
}
