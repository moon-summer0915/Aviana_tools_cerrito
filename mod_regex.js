import { KEYS, loadJson, saveJson, openModal } from './utils.js';

const REGEX_CONFIGS = [
  { id: 'saved_regex_scripts', key: 'global', title: '全局正则' },
  { id: 'saved_preset_scripts', key: 'preset', title: '预设正则' },
  { id: 'saved_scoped_scripts', key: 'scoped', title: '角色 / 局部正则' },
];

const ROW_SELECTOR = '.regex-script-label, .regex_script_item';

const state = {
  enabled: false,
  picking: false,
  startScopeKey: null,
  startId: null,
  startName: '',
  isRendering: false,
  batchToggling: false,
};

function getRegexRowKey(row) {
  if (!row) return '';
  const direct = row.id || row.getAttribute('data-id') || row.getAttribute('data-script-id') || row.getAttribute('for');
  if (direct) return String(direct);
  return `name:${getRegexRowName(row)}`;
}

function getRegexRowName(row) {
  if (!row) return '';
  const el = row.querySelector('.regex_script_name, .regex-script-name, span');
  return el?.textContent?.trim() || '未命名正则';
}

export function isRegexRowEnabled(row) {
  if (!row) return false;
  const disableCb = row.querySelector('input.disable_regex');
  if (disableCb) return !disableCb.checked;
  if (row.querySelector('.regex-toggle-off')) return false;
  if (row.querySelector('.regex-toggle-on')) return true;

  const otherCb = Array.from(row.querySelectorAll('input[type="checkbox"]')).find(
    (cb) => !cb.classList.contains('regex_bulk_checkbox') && !cb.classList.contains('bulk_checkbox'),
  );
  if (otherCb) {
    const nameEl = row.querySelector('.regex_script_name, .regex-script-name, span');
    if (nameEl && (getComputedStyle(nameEl).textDecorationLine || '').includes('line-through')) return false;
    return Boolean(otherCb.checked);
  }

  const nameEl = row.querySelector('.regex_script_name, .regex-script-name');
  if (nameEl) return !(getComputedStyle(nameEl).textDecorationLine || '').includes('line-through');
  return true;
}

function clickRegexRowToggle(row) {
  if (!row) return false;
  const disableCb = row.querySelector('input.disable_regex');
  if (disableCb) {
    disableCb.click();
    return true;
  }
  const toggleIcon = row.querySelector('.regex-toggle-off, .regex-toggle-on');
  if (toggleIcon) {
    toggleIcon.click();
    return true;
  }
  const otherCb = Array.from(row.querySelectorAll('input[type="checkbox"]')).find(
    (cb) => !cb.classList.contains('regex_bulk_checkbox') && !cb.classList.contains('bulk_checkbox'),
  );
  if (otherCb) {
    otherCb.click();
    return true;
  }
  return false;
}

function getAllFoldersData() {
  const d = loadJson(KEYS.REGEX_FOLDERS, {});
  return d && typeof d === 'object' ? d : {};
}

function getScopeFolders(scopeKey) {
  const all = getAllFoldersData();
  return Array.isArray(all[scopeKey]) ? all[scopeKey] : [];
}

function setScopeFolders(scopeKey, folders) {
  const all = getAllFoldersData();
  all[scopeKey] = folders;
  saveJson(KEYS.REGEX_FOLDERS, all);
}

function getRegexRows(containerEl) {
  if (!containerEl) return [];
  return Array.from(containerEl.querySelectorAll(ROW_SELECTOR)).filter(
    (el) => !el.classList.contains('aviana-regex-node'),
  );
}

function getTargets() {
  let targets = REGEX_CONFIGS.map((cfg) => ({ ...cfg, el: document.getElementById(cfg.id) })).filter((t) => Boolean(t.el));
  if (targets.length === 0) {
    const regexRoot = document.getElementById('regex_container') || document.querySelector('.regex_settings');
    if (regexRoot) {
      const lists = Array.from(regexRoot.querySelectorAll('[id*="scripts"]'));
      targets = lists.slice(0, 3).map((el, i) => ({ ...REGEX_CONFIGS[i], el }));
    }
  }
  return targets;
}

function createSwitchBtn(total, enabledCount, onClick) {
  const isOn = enabledCount > 0;
  const isPartial = enabledCount > 0 && enabledCount < total;
  const sw = document.createElement('button');
  sw.type = 'button';
  sw.className = `aviana-switch${isOn ? ' is-on' : ''}${isPartial ? ' is-partial' : ''}`;
  sw.setAttribute('aria-pressed', String(isOn));
  sw.title = isPartial
    ? `部分开启 (${enabledCount}/${total})，点击一键全关`
    : isOn
      ? '已全开，点击一键全关'
      : '已全关，点击一键全开';
  sw.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    onClick();
  });
  return sw;
}

async function batchToggleRegexKeys(containerEl, targetKeys, nextEnable, labelName) {
  if (state.batchToggling || !containerEl || !targetKeys.length) return;
  state.batchToggling = true;
  let changed = 0;
  try {
    for (let i = 0; i < targetKeys.length; i++) {
      const key = targetKeys[i];
      const rows = getRegexRows(containerEl);
      const row = rows.find((r) => getRegexRowKey(r) === key);
      if (row && isRegexRowEnabled(row) !== nextEnable) {
        if (clickRegexRowToggle(row)) changed++;
      }
      if (i % 4 === 3) {
        await new Promise((r) => setTimeout(r, 0));
      }
    }
    window.toastr?.success?.(`已一键${nextEnable ? '开启' : '关闭'}「${labelName}」(${changed} 条)`, '正则管理');
  } finally {
    state.batchToggling = false;
    setTimeout(() => {
      if (state.enabled) processRegexPanel(true);
    }, 50);
  }
}

function updatePickingUI() {
  const pickBtn = document.getElementById('aviana_regex_pick_btn');
  if (pickBtn) {
    pickBtn.classList.toggle('is-active', state.picking);
    pickBtn.textContent = !state.picking ? '📦 划区折叠' : state.startId ? '📦 点终点' : '📦 点起点';
  }

  let bar = document.getElementById('aviana-regex-pickbar');
  if (!state.picking || !state.enabled) {
    bar?.remove();
    return;
  }

  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'aviana-regex-pickbar';
    bar.className = 'aviana-preset-pickbar aviana-regex-node';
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
      ? '📦 正则划区：请点击【起点】条目'
      : `📌 起点：${state.startName} → 请点击同分类【终点】条目`;
  }
}

function startPickingMode() {
  state.picking = true;
  state.startScopeKey = null;
  state.startId = null;
  state.startName = '';
  updatePickingUI();
  processRegexPanel(true);
}

function startPickingFrom(scopeKey, id, name) {
  state.picking = true;
  state.startScopeKey = scopeKey;
  state.startId = id;
  state.startName = name;
  updatePickingUI();
  processRegexPanel(true);
}

function cancelPicking() {
  state.picking = false;
  state.startScopeKey = null;
  state.startId = null;
  state.startName = '';
  updatePickingUI();
  processRegexPanel(true);
}

function finishPickingAt(scopeKey, containerEl, endId) {
  if (scopeKey !== state.startScopeKey) {
    window.toastr?.warning?.('请在同一个正则大类（全局 / 预设 / 角色）内选择终点', '正则折叠');
    return;
  }

  const rows = getRegexRows(containerEl);
  const idx1 = rows.findIndex((r) => getRegexRowKey(r) === state.startId);
  const idx2 = rows.findIndex((r) => getRegexRowKey(r) === endId);
  if (idx1 === -1 || idx2 === -1) {
    window.toastr?.warning?.('未能定位起点或终点条目，请重试', '正则折叠');
    cancelPicking();
    return;
  }

  const minIdx = Math.min(idx1, idx2);
  const maxIdx = Math.max(idx1, idx2);
  const normalizedStartId = getRegexRowKey(rows[minIdx]);
  const normalizedEndId = getRegexRowKey(rows[maxIdx]);

  const existing = getScopeFolders(scopeKey);
  for (const g of existing) {
    const gStart = rows.findIndex((r) => getRegexRowKey(r) === g.startId);
    const gEnd = rows.findIndex((r) => getRegexRowKey(r) === g.endId);
    if (gStart === -1 || gEnd === -1) continue;
    const gMin = Math.min(gStart, gEnd);
    const gMax = Math.max(gStart, gEnd);
    if (Math.max(minIdx, gMin) <= Math.min(maxIdx, gMax)) {
      window.toastr?.warning?.(`所选范围与已有分组「${g.title}」重叠，请先解散原分组或避开该区间`, '正则折叠');
      return;
    }
  }

  const count = maxIdx - minIdx + 1;
  const defaultTitle = state.startName ? state.startName.slice(0, 12) : '正则分组';
  cancelPicking();

  openModal({
    title: '创建正则折叠分组',
    desc: `将折叠所选的 ${count} 条正则（不修改正则原名称，不影响脚本调用）`,
    inputMode: true,
    defaultValue: defaultTitle,
    placeholder: '输入分组名称（如：状态栏、美化替换）',
    onConfirm: (val) => {
      const title = String(val || '').trim() || '未命名分组';
      const latest = getScopeFolders(scopeKey);
      latest.push({
        id: `rg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title,
        startId: normalizedStartId,
        endId: normalizedEndId,
        collapsed: true,
      });
      setScopeFolders(scopeKey, latest);
      window.toastr?.success?.(`已创建正则分组「${title}」（共 ${count} 条）`, '正则折叠');
      processRegexPanel(true);
    },
  });
}

function setAllSubfoldersCollapsed(collapsed) {
  const all = getAllFoldersData();
  let totalCnt = 0;
  REGEX_CONFIGS.forEach((c) => {
    const arr = Array.isArray(all[c.key]) ? all[c.key] : [];
    arr.forEach((g) => {
      g.collapsed = collapsed;
      totalCnt++;
    });
    if (arr.length) all[c.key] = arr;
  });
  if (totalCnt === 0) {
    window.toastr?.info?.('还没有创建任何正则子分组（可点「📦 划区折叠」创建）', '正则折叠');
    return;
  }
  saveJson(KEYS.REGEX_FOLDERS, all);
  processRegexPanel(true);
}

function toggleSubfolder(scopeKey, groupId) {
  const folders = getScopeFolders(scopeKey);
  const g = folders.find((x) => x.id === groupId);
  if (!g) return;
  g.collapsed = !g.collapsed;
  setScopeFolders(scopeKey, folders);
  processRegexPanel(true);
}

function renameSubfolder(scopeKey, groupId) {
  const folders = getScopeFolders(scopeKey);
  const g = folders.find((x) => x.id === groupId);
  if (!g) return;
  openModal({
    title: '重命名正则分组',
    inputMode: true,
    defaultValue: g.title,
    placeholder: '输入新的分组名称',
    onConfirm: (val) => {
      const next = String(val || '').trim();
      if (!next) return;
      const latest = getScopeFolders(scopeKey);
      const item = latest.find((x) => x.id === groupId);
      if (!item) return;
      item.title = next;
      setScopeFolders(scopeKey, latest);
      processRegexPanel(true);
    },
  });
}

function disbandSubfolder(scopeKey, groupId) {
  const folders = getScopeFolders(scopeKey);
  const target = folders.find((x) => x.id === groupId);
  setScopeFolders(scopeKey, folders.filter((x) => x.id !== groupId));
  processRegexPanel(true);
  if (target) {
    window.toastr?.info?.(`已解散正则分组「${target.title}」（原正则不受影响）`, '正则折叠');
  }
}

function ensureRegexToolbar(firstBar) {
  if (!firstBar || !firstBar.parentElement) return;
  let tb = document.getElementById('aviana-regex-toolbar');
  if (!tb) {
    tb = document.createElement('div');
    tb.id = 'aviana-regex-toolbar';
    tb.className = 'aviana-toolbar aviana-regex-node';

    const left = document.createElement('div');
    left.className = 'aviana-toolbar-group';

    const pickBtn = document.createElement('button');
    pickBtn.type = 'button';
    pickBtn.id = 'aviana_regex_pick_btn';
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
    expBtn.textContent = '展开子组';
    expBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      setAllSubfoldersCollapsed(false);
    });

    const colBtn = document.createElement('button');
    colBtn.type = 'button';
    colBtn.className = 'aviana-btn';
    colBtn.textContent = '收起子组';
    colBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      setAllSubfoldersCollapsed(true);
    });

    left.append(pickBtn, expBtn, colBtn);
    tb.appendChild(left);
    firstBar.parentElement.insertBefore(tb, firstBar);
  }
}

function createSubfolderHeaderEl(scopeKey, containerEl, g, slice) {
  let enabledCount = 0;
  for (const r of slice) {
    if (isRegexRowEnabled(r)) enabledCount++;
  }

  const header = document.createElement('div');
  header.className = 'aviana-folder-header aviana-regex-subfolder aviana-regex-node';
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
  pill.className = 'aviana-folder-pill';
  pill.textContent = `共${slice.length}条 · 已开${enabledCount}条`;

  const sw = createSwitchBtn(slice.length, enabledCount, () => {
    const nextEnable = enabledCount === 0;
    const keys = slice.filter((r) => isRegexRowEnabled(r) !== nextEnable).map(getRegexRowKey);
    batchToggleRegexKeys(containerEl, keys, nextEnable, g.title);
  });

  const renameBtn = document.createElement('button');
  renameBtn.type = 'button';
  renameBtn.className = 'aviana-btn aviana-btn-mini';
  renameBtn.title = '重命名分组';
  renameBtn.textContent = '✎';
  renameBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    renameSubfolder(scopeKey, g.id);
  });

  const disbandBtn = document.createElement('button');
  disbandBtn.type = 'button';
  disbandBtn.className = 'aviana-btn aviana-btn-mini';
  disbandBtn.title = '解散分组';
  disbandBtn.textContent = '×';
  disbandBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    disbandSubfolder(scopeKey, g.id);
  });

  stats.append(pill, sw, renameBtn, disbandBtn);
  header.append(left, stats);

  header.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    toggleSubfolder(scopeKey, g.id);
  });

  return header;
}

function attachScopeEvents(t) {
  if (t.el.dataset.avianaRegexHooked === '1') return;
  t.el.dataset.avianaRegexHooked = '1';

  t.el.addEventListener(
    'click',
    (e) => {
      if (!state.enabled || !state.picking) return;
      if (e.target.closest('.aviana-regex-node') || e.target.closest('.drag-handle, .fa-bars, .regex_drag_handle')) return;
      const row = e.target.closest(ROW_SELECTOR);
      if (!row || row.classList.contains('aviana-regex-node')) return;

      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();

      const key = getRegexRowKey(row);
      const name = getRegexRowName(row);
      if (!state.startId) startPickingFrom(t.key, key, name);
      else finishPickingAt(t.key, t.el, key);
    },
    true,
  );

  ['change', 'click'].forEach((evt) => {
    t.el.addEventListener(evt, () => {
      if (!state.batchToggling && !state.picking) {
        requestAnimationFrame(() => processRegexPanel(true));
      }
    });
  });
}

export function resetRegexSig() {
  document.querySelectorAll('.aviana-regex-bar').forEach((b) => { delete b.dataset.sig; });
}

export function processRegexPanel(enabled) {
  state.enabled = Boolean(enabled);
  const targets = getTargets();

  if (!state.enabled) {
    state.picking = false;
    state.startScopeKey = null;
    state.startId = null;
    document.getElementById('aviana-regex-pickbar')?.remove();
    document.getElementById('aviana-regex-toolbar')?.remove();
    document.querySelectorAll('.aviana-regex-bar, .aviana-regex-subfolder').forEach((el) => el.remove());
    targets.forEach((t) => {
      t.el.classList.remove('aviana-regex-hidden');
      getRegexRows(t.el).forEach((r) => {
        r.classList.remove('aviana-regex-sub-hidden', 'aviana-regex-in-group', 'aviana-regex-start');
      });
    });
    return;
  }

  if (targets.length === 0 || state.isRendering || state.batchToggling) return;
  state.isRendering = true;

  try {
    const catState = loadJson(KEYS.REGEX_STATE, {});
    let firstBar = null;

    targets.forEach((t) => {
      const parent = t.el.parentElement;
      if (!parent) return;

      attachScopeEvents(t);

      const rows = getRegexRows(t.el);
      const total = rows.length;
      const activeCount = rows.filter(isRegexRowEnabled).length;
      const isCollapsed = Boolean(catState[t.key]);
      t.el.classList.toggle('aviana-regex-hidden', isCollapsed);

      let bar = t.el.previousElementSibling;
      if (!bar || !bar.classList?.contains('aviana-regex-bar') || bar.dataset.regexKey !== t.key) {
        bar = document.createElement('div');
        bar.className = 'aviana-regex-bar aviana-regex-node';
        bar.dataset.regexKey = t.key;
        parent.insertBefore(bar, t.el);

        bar.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const cur = loadJson(KEYS.REGEX_STATE, {});
          cur[t.key] = !Boolean(cur[t.key]);
          saveJson(KEYS.REGEX_STATE, cur);
          processRegexPanel(true);
        });
      }
      if (!firstBar) firstBar = bar;

      const folders = getScopeFolders(t.key);
      const folderSig = folders.map((g) => `${g.id}:${g.title}:${g.collapsed ? 1 : 0}:${g.startId}:${g.endId}`).join(';');
      const rowSig = rows.map((r) => `${getRegexRowKey(r)}:${isRegexRowEnabled(r) ? 1 : 0}`).join(',');
      const nextSig = `${isCollapsed}|${total}|${activeCount}|${state.picking ? state.startId : ''}|${folderSig}|${rowSig}`;

      if (bar.dataset.sig !== nextSig) {
        bar.dataset.sig = nextSig;
        bar.textContent = '';

        const left = document.createElement('span');
        left.textContent = `${isCollapsed ? '▶' : '▼'} ${t.title}`;

        const right = document.createElement('div');
        right.className = 'aviana-regex-bar-right';

        const stat = document.createElement('span');
        stat.className = 'aviana-folder-pill';
        stat.textContent = `共${total}条 · 已开${activeCount}`;
        right.appendChild(stat);

        if (total > 0) {
          right.appendChild(
            createSwitchBtn(total, activeCount, () => {
              const nextEnable = activeCount === 0;
              const keys = rows.filter((r) => isRegexRowEnabled(r) !== nextEnable).map(getRegexRowKey);
              batchToggleRegexKeys(t.el, keys, nextEnable, t.title);
            }),
          );
        }

        bar.append(left, right);

        t.el.querySelectorAll('.aviana-regex-subfolder').forEach((el) => el.remove());
        rows.forEach((r) => {
          r.classList.remove('aviana-regex-sub-hidden', 'aviana-regex-in-group', 'aviana-regex-start');
          if (state.picking && state.startScopeKey === t.key && state.startId === getRegexRowKey(r)) {
            r.classList.add('aviana-regex-start');
          }
        });

        for (const g of folders) {
          const idx1 = rows.findIndex((r) => getRegexRowKey(r) === g.startId);
          const idx2 = rows.findIndex((r) => getRegexRowKey(r) === g.endId);
          if (idx1 === -1 || idx2 === -1) continue;

          const slice = rows.slice(Math.min(idx1, idx2), Math.max(idx1, idx2) + 1);
          if (!slice.length) continue;

          const subHeader = createSubfolderHeaderEl(t.key, t.el, g, slice);
          slice[0].parentElement.insertBefore(subHeader, slice[0]);

          slice.forEach((r) => {
            r.classList.add('aviana-regex-in-group');
            if (g.collapsed) r.classList.add('aviana-regex-sub-hidden');
          });
        }
      }
    });

    ensureRegexToolbar(firstBar);
    updatePickingUI();
  } finally {
    state.isRendering = false;
  }
}
