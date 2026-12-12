import { createFolderHeader } from './utils.js';

const expandedGroups = new Set(['未分组']);
let groupingEnabled = true;
let wiModule = null;
let lastDeletedBackup = null;
let lastTagBackup = null;
let lastRecBackup = null;
let lastWiSig = '';
let wiRunning = false;
let wiBatchToggling = false;

async function getWiModule() {
  if (wiModule) return wiModule;
  const candidates = [
    new URL('../../../world-info.js', import.meta.url).href,
    new URL('/scripts/world-info.js', location.origin).href,
  ];
  for (const url of candidates) {
    try {
      const m = await import(url);
      if (m && typeof m.loadWorldInfo === 'function' && typeof m.saveWorldInfo === 'function') {
        wiModule = m;
        return m;
      }
    } catch (_) {}
  }
  return null;
}

function getCurrentBookName() {
  const selectEl = document.getElementById('world_editor_select');
  if (!selectEl || selectEl.selectedIndex < 0) return '';
  const opt = selectEl.options[selectEl.selectedIndex];
  if (!opt || opt.disabled || !selectEl.value) return '';
  return opt.textContent?.trim() || '';
}

async function getActiveUidMetaMap() {
  const map = new Map();
  try {
    const bookName = getCurrentBookName();
    if (!bookName) return map;
    if (typeof window.getWorldbook === 'function') {
      const entries = await window.getWorldbook(bookName);
      for (const e of entries) {
        if (e && e.uid !== undefined) {
          map.set(String(e.uid), {
            title: e.name || '',
            enabled: e.enabled !== undefined ? Boolean(e.enabled) : !e.disable,
          });
        }
      }
      return map;
    }
    const wi = await getWiModule();
    if (wi) {
      const data = await wi.loadWorldInfo(bookName);
      if (data?.entries && typeof data.entries === 'object') {
        for (const [uid, entry] of Object.entries(data.entries)) {
          map.set(String(uid), {
            title: String(entry?.comment || '').trim(),
            enabled: !entry?.disable,
          });
        }
      }
    }
  } catch (_) {}
  return map;
}

function getPrefixFromTitle(title) {
  const match = String(title || '').trim().match(/^[\[【]([^\]】]+)[\]】]/);
  return match ? `[${match[1].trim()}]` : '未分组';
}

function stripPrefixFromTitle(title) {
  return String(title || '').trim().replace(/^[\[【][^\]】]+[\]】]\s*/, '').trim();
}

function normalizeTagName(raw) {
  return String(raw || '').trim().replace(/^[\[【]+|[\]】]+$/g, '').trim();
}

function buildTaggedTitle(oldTitle, cleanTagName) {
  const rest = stripPrefixFromTitle(oldTitle);
  if (!cleanTagName) return rest;
  return rest ? `[${cleanTagName}] ${rest}` : `[${cleanTagName}]`;
}

function extractGroupName(entryEl, uidMetaMap) {
  let title = '';
  const commentInput = entryEl.querySelector('[name="comment"]');
  if (commentInput && typeof commentInput.value === 'string') {
    title = commentInput.value.trim();
  }
  if (!title && uidMetaMap) {
    const uid = entryEl.getAttribute('uid');
    if (uid && uidMetaMap.has(uid)) title = uidMetaMap.get(uid).title;
  }
  return getPrefixFromTitle(title);
}

function hasDomToggleControl(entryEl) {
  return Boolean(entryEl.querySelector('.killSwitch, .fa-toggle-on, .fa-toggle-off, input[name="disable"]'));
}

function isWiEntryEnabled(entryEl, uidMetaMap = null) {
  if (!entryEl) return false;
  if (entryEl.classList.contains('disabled')) return false;
  const ks = entryEl.querySelector('.killSwitch');
  if (ks) {
    if (ks.classList.contains('fa-toggle-off') || ks.classList.contains('disabled')) return false;
    if (ks.classList.contains('fa-toggle-on')) return true;
  }
  if (entryEl.querySelector('.fa-toggle-off')) return false;
  if (entryEl.querySelector('.fa-toggle-on')) return true;
  const disCb = entryEl.querySelector('input[name="disable"]');
  if (disCb) return !disCb.checked;

  if (uidMetaMap) {
    const uid = entryEl.getAttribute('uid');
    if (uid && uidMetaMap.has(uid)) return Boolean(uidMetaMap.get(uid).enabled);
  }
  return true;
}

function shieldDialogEvents(dialog, closeFn) {
  dialog.addEventListener('cancel', (e) => {
    e.preventDefault();
    e.stopPropagation();
    closeFn();
  });
  ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'focusin'].forEach((evt) => {
    dialog.addEventListener(evt, (e) => e.stopPropagation());
  });
  dialog.addEventListener('click', (e) => {
    e.stopPropagation();
    if (e.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
        closeFn();
      }
    }
  });
}

async function saveAndRefreshBook(wi, bookName, data) {
  lastWiSig = '';
  await wi.saveWorldInfo(bookName, data, true, { refreshEditor: true });
  setTimeout(() => {
    const sel = document.getElementById('world_editor_select');
    if (sel) sel.dispatchEvent(new Event('change', { bubbles: true }));
    lastWiSig = '';
    processWorldInfo(true);
  }, 150);
}

async function toggleWiGroupEntries(groupName, groupEntries, nextEnable) {
  if (wiBatchToggling) return;
  const bookName = getCurrentBookName();
  if (!bookName) {
    window.toastr?.warning?.('请先选择一本世界书');
    return;
  }
  const wi = await getWiModule();
  if (!wi) {
    window.toastr?.error?.('未获取到酒馆 world-info 模块，请刷新页面后重试');
    return;
  }

  wiBatchToggling = true;
  try {
    const data = await wi.loadWorldInfo(bookName);
    if (!data?.entries) return;

    let changed = 0;
    for (const el of groupEntries) {
      const uid = el.getAttribute('uid');
      if (uid && data.entries[uid]) {
        data.entries[uid].disable = !nextEnable;
        changed++;
      }
    }
    await saveAndRefreshBook(wi, bookName, data);
    window.toastr?.success?.(`已一键${nextEnable ? '开启' : '关闭'}「${groupName}」(${changed} 条)`);
  } finally {
    wiBatchToggling = false;
  }
}

function docEl(tag, cls = '', text = '') {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  if (text) el.textContent = text;
  return el;
}

/* ==================== 🔒 世界书批量开关：不可递归 / 不可进一步递归 ==================== */
async function openBatchRecursionDialog() {
  const bookName = getCurrentBookName();
  if (!bookName) {
    window.toastr?.warning?.('请先在世界书下拉框里选一本世界书！');
    return;
  }
  const wi = await getWiModule();
  if (!wi) {
    window.toastr?.error?.('未获取到酒馆 world-info 模块，请刷新页面后重试');
    return;
  }
  const data = await wi.loadWorldInfo(bookName);
  if (!data || !data.entries || typeof data.entries !== 'object') {
    window.toastr?.warning?.('当前世界书没有条目或读取失败');
    return;
  }

  document.getElementById('aviana-wi-rec-dialog')?.remove();

  let entriesArr = [];
  let prefixes = [];
  const selectedUids = new Set();
  let filterPrefix = '__ALL__';
  let onlyGreenUnlocked = false;
  let searchText = '';
  let rangePicking = false;
  let rangeStartUid = null;
  let isBusy = false;

  const dialog = document.createElement('dialog');
  dialog.id = 'aviana-wi-rec-dialog';
  dialog.className = 'aviana-modal-dialog aviana-wi-batch-dialog';

  const closeDlg = () => {
    try { if (dialog.open && typeof dialog.close === 'function') dialog.close(); } catch (_) {}
    dialog.remove();
  };

  const head = docEl('div', 'aviana-qp-head');
  const titleEl = docEl('div', 'aviana-modal-title', `🔒 批量递归设置：${bookName}`);
  titleEl.style.marginBottom = '0';
  titleEl.style.fontSize = '14px';
  const closeBtn = docEl('button', 'aviana-btn', '✕');
  closeBtn.type = 'button';
  closeBtn.onclick = closeDlg;
  head.append(titleEl, closeBtn);
  dialog.appendChild(head);

  const filterRow = docEl('div', 'aviana-qp-ctrl');
  const searchInp = document.createElement('input');
  searchInp.type = 'text';
  searchInp.className = 'aviana-modal-input aviana-qp-search';
  searchInp.placeholder = '搜索标题或内容关键词…';

  const prefixSel = document.createElement('select');
  prefixSel.className = 'aviana-select';
  prefixSel.style.maxWidth = '135px';
  filterRow.append(searchInp, prefixSel);
  dialog.appendChild(filterRow);

  const quickRow = docEl('div', 'aviana-toolbar-group');
  const onlyGreenBtn = docEl('button', 'aviana-btn aviana-btn-mini', '只看绿灯未锁');
  const selGreenBtn = docEl('button', 'aviana-btn aviana-btn-mini', '勾选绿灯');
  const rangeBtn = docEl('button', 'aviana-btn aviana-btn-mini', '📌 区间连选');
  const selectAllBtn = docEl('button', 'aviana-btn aviana-btn-mini', '全选当前');
  const clearSelBtn = docEl('button', 'aviana-btn aviana-btn-mini', '取消全选');
  const undoRecBtn = docEl('button', 'aviana-btn aviana-btn-mini', '↩️ 撤销改递归');
  [onlyGreenBtn, selGreenBtn, rangeBtn, selectAllBtn, clearSelBtn, undoRecBtn].forEach((b) => { b.type = 'button'; });
  quickRow.append(onlyGreenBtn, selGreenBtn, rangeBtn, selectAllBtn, clearSelBtn, undoRecBtn);
  dialog.appendChild(quickRow);

  const listWrap = docEl('div', 'aviana-wi-batch-list');
  dialog.appendChild(listWrap);

  const recFoot = docEl('div', '');
  recFoot.style.cssText = 'display:flex;flex-direction:column;gap:6px;padding-top:6px;border-top:1px dashed var(--SmartThemeBorderColor,rgba(128,128,128,0.25));';

  const statRow = docEl('div', 'aviana-modal-actions');
  const statSpan = docEl('span', 'aviana-page-info', '');
  const pairBtns = docEl('div', 'aviana-modal-actions-group');
  const bothOnBtn = docEl('button', 'aviana-btn is-active', '🔒 一键双开');
  const bothOffBtn = docEl('button', 'aviana-btn', '🔓 一键双关');
  bothOnBtn.type = 'button';
  bothOffBtn.type = 'button';
  pairBtns.append(bothOffBtn, bothOnBtn);
  statRow.append(statSpan, pairBtns);

  const singleRow = docEl('div', 'aviana-toolbar-group');
  singleRow.style.justifyContent = 'flex-end';
  const exclOnBtn = docEl('button', 'aviana-btn aviana-btn-mini', '开·不可递归');
  const exclOffBtn = docEl('button', 'aviana-btn aviana-btn-mini', '关·不可递归');
  const prevOnBtn = docEl('button', 'aviana-btn aviana-btn-mini', '开·不可进一步');
  const prevOffBtn = docEl('button', 'aviana-btn aviana-btn-mini', '关·不可进一步');
  [exclOnBtn, exclOffBtn, prevOnBtn, prevOffBtn].forEach((b) => { b.type = 'button'; });
  singleRow.append(exclOnBtn, exclOffBtn, prevOnBtn, prevOffBtn);

  recFoot.append(statRow, singleRow);
  dialog.appendChild(recFoot);

  function rebuildDataFromBook(bookData) {
    entriesArr = Object.entries(bookData?.entries || {})
      .map(([uid, entry]) => {
        const rawComment = String(entry?.comment || '').trim();
        return {
          uid: String(uid),
          numUid: parseInt(uid, 10) || 0,
          title: rawComment || `(无标题 #${uid})`,
          prefix: getPrefixFromTitle(rawComment),
          content: String(entry?.content || '').replace(/\s+/g, ' ').trim(),
          disabled: Boolean(entry?.disable),
          constant: Boolean(entry?.constant),
          excludeRecursion: Boolean(entry?.excludeRecursion),
          preventRecursion: Boolean(entry?.preventRecursion),
        };
      })
      .sort((a, b) => a.numUid - b.numUid);

    prefixes = Array.from(new Set(entriesArr.map((e) => e.prefix))).sort((a, b) => {
      if (a === '未分组') return -1;
      if (b === '未分组') return 1;
      if (a === '[通用]') return -1;
      if (b === '[通用]') return 1;
      return a.localeCompare(b, 'zh-CN');
    });

    if (filterPrefix !== '__ALL__' && !prefixes.includes(filterPrefix)) {
      filterPrefix = '__ALL__';
    }

    prefixSel.textContent = '';
    [{ v: '__ALL__', t: `全部分类 (${entriesArr.length})` }]
      .concat(prefixes.map((p) => ({ v: p, t: `${p} (${entriesArr.filter((e) => e.prefix === p).length})` })))
      .forEach((o) => {
        const opt = document.createElement('option');
        opt.value = o.v;
        opt.textContent = o.t;
        prefixSel.appendChild(opt);
      });
    prefixSel.value = filterPrefix;

    undoRecBtn.style.display = lastRecBackup && lastRecBackup.bookName === bookName ? 'inline-flex' : 'none';
  }

  function getFiltered() {
    const q = searchText.trim().toLowerCase();
    return entriesArr.filter((it) => {
      if (filterPrefix !== '__ALL__' && it.prefix !== filterPrefix) return false;
      if (onlyGreenUnlocked && (it.constant || (it.excludeRecursion && it.preventRecursion))) return false;
      if (q && !it.title.toLowerCase().includes(q) && !it.content.toLowerCase().includes(q)) return false;
      return true;
    });
  }

  function syncUiState() {
    const filtered = getFiltered();
    if (rangePicking) {
      statSpan.textContent = rangeStartUid ? '📌 请点选区间【终点】条目' : '📌 请点选区间【起点】条目';
      rangeBtn.classList.add('is-active');
      rangeBtn.textContent = rangeStartUid ? '📌 请点终点' : '📌 请点起点';
    } else {
      statSpan.textContent = `显示 ${filtered.length} 条 · 已选 ${selectedUids.size} 条`;
      rangeBtn.classList.remove('is-active');
      rangeBtn.textContent = '📌 区间连选';
    }
    onlyGreenBtn.classList.toggle('is-active', onlyGreenUnlocked);
    bothOnBtn.textContent = isBusy ? '保存中…' : `🔒 一键双开 (${selectedUids.size})`;
    const noSel = isBusy || selectedUids.size === 0;
    [bothOnBtn, bothOffBtn, exclOnBtn, exclOffBtn, prevOnBtn, prevOffBtn].forEach((b) => { b.disabled = noSel; });
    undoRecBtn.disabled = isBusy;
  }

  function handleRangePick(uid) {
    const filtered = getFiltered();
    if (!rangeStartUid) {
      rangeStartUid = uid;
      renderList();
      return;
    }
    const idx1 = filtered.findIndex((it) => it.uid === rangeStartUid);
    const idx2 = filtered.findIndex((it) => it.uid === uid);
    if (idx1 !== -1 && idx2 !== -1) {
      const min = Math.min(idx1, idx2);
      const max = Math.max(idx1, idx2);
      for (let i = min; i <= max; i++) {
        selectedUids.add(filtered[i].uid);
      }
      window.toastr?.info?.(`已连续勾选 ${max - min + 1} 条条目`);
    }
    rangePicking = false;
    rangeStartUid = null;
    renderList();
  }

  function renderList(keepScroll = false) {
    const prevScroll = keepScroll ? listWrap.scrollTop : 0;
    listWrap.textContent = '';
    const filtered = getFiltered();
    if (filtered.length === 0) {
      listWrap.appendChild(docEl('div', 'aviana-empty-tip', '没有符合条件的条目'));
      syncUiState();
      return;
    }

    const frag = document.createDocumentFragment();
    filtered.forEach((it) => {
      const row = docEl('label', 'aviana-wi-batch-row');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = selectedUids.has(it.uid);
      cb.addEventListener('change', () => {
        if (cb.checked) selectedUids.add(it.uid);
        else selectedUids.delete(it.uid);
        row.classList.toggle('is-selected', cb.checked);
        syncUiState();
      });
      if (cb.checked) row.classList.add('is-selected');
      if (rangePicking && rangeStartUid === it.uid) row.classList.add('is-range-start');

      row.addEventListener('click', (e) => {
        if (!rangePicking) return;
        e.preventDefault();
        e.stopPropagation();
        handleRangePick(it.uid);
      });

      const lightIcon = it.disabled ? '⚫' : it.constant ? '🔵' : '🟢';
      const info = docEl('div', 'aviana-wi-batch-info');
      const top = docEl('div', 'aviana-wi-batch-title');
      top.textContent = `${lightIcon} #${it.uid} ${it.title}`;
      const sub = docEl('div', 'aviana-wi-batch-sub');
      const recStatus = `不可递归:${it.excludeRecursion ? '✅' : '❌'} · 不可进一步:${it.preventRecursion ? '✅' : '❌'}`;
      const snippet = it.content ? ` ｜ ${it.content.slice(0, 22)}${it.content.length > 22 ? '…' : ''}` : '';
      sub.textContent = `${recStatus}${snippet}`;
      info.append(top, sub);

      row.append(cb, info);
      frag.appendChild(row);
    });
    listWrap.appendChild(frag);
    if (keepScroll) {
      listWrap.scrollTop = Math.min(prevScroll, listWrap.scrollHeight);
    }
    syncUiState();
  }

  async function applyRecursionPatch(patchObj, actionDesc) {
    if (isBusy || selectedUids.size === 0) return;
    isBusy = true;
    syncUiState();
    try {
      const latestData = await wi.loadWorldInfo(bookName);
      if (!latestData?.entries) return;
      lastRecBackup = { bookName, dataJson: JSON.stringify(latestData) };

      let changed = 0;
      selectedUids.forEach((uid) => {
        const entry = latestData.entries[uid];
        if (!entry) return;
        let dirty = false;
        if (patchObj.excludeRecursion !== undefined && Boolean(entry.excludeRecursion) !== patchObj.excludeRecursion) {
          entry.excludeRecursion = patchObj.excludeRecursion;
          dirty = true;
        }
        if (patchObj.preventRecursion !== undefined && Boolean(entry.preventRecursion) !== patchObj.preventRecursion) {
          entry.preventRecursion = patchObj.preventRecursion;
          dirty = true;
        }
        if (dirty) changed++;
      });

      if (changed === 0) {
        window.toastr?.info?.('所选条目原本就已是目标状态');
        return;
      }

      await saveAndRefreshBook(wi, bookName, latestData);
      selectedUids.clear();
      rangePicking = false;
      rangeStartUid = null;
      rebuildDataFromBook(latestData);
      renderList(true);
      window.toastr?.success?.(`已为 ${changed} 条条目${actionDesc}`);
    } finally {
      isBusy = false;
      syncUiState();
    }
  }

  searchInp.addEventListener('input', () => { searchText = searchInp.value; rangeStartUid = null; renderList(); });
  prefixSel.addEventListener('change', () => { filterPrefix = prefixSel.value; rangeStartUid = null; renderList(); });

  onlyGreenBtn.onclick = () => { onlyGreenUnlocked = !onlyGreenUnlocked; rangeStartUid = null; renderList(); };
  selGreenBtn.onclick = () => {
    getFiltered().forEach((it) => { if (!it.constant) selectedUids.add(it.uid); });
    renderList(true);
  };
  rangeBtn.onclick = () => { rangePicking = !rangePicking; rangeStartUid = null; renderList(); };
  selectAllBtn.onclick = () => { getFiltered().forEach((it) => selectedUids.add(it.uid)); renderList(true); };
  clearSelBtn.onclick = () => { selectedUids.clear(); renderList(true); };

  bothOnBtn.onclick = () => applyRecursionPatch({ excludeRecursion: true, preventRecursion: true }, '开启「不可递归 + 不可进一步递归」');
  bothOffBtn.onclick = () => applyRecursionPatch({ excludeRecursion: false, preventRecursion: false }, '关闭「不可递归 + 不可进一步递归」');
  exclOnBtn.onclick = () => applyRecursionPatch({ excludeRecursion: true }, '开启「不可递归」');
  exclOffBtn.onclick = () => applyRecursionPatch({ excludeRecursion: false }, '关闭「不可递归」');
  prevOnBtn.onclick = () => applyRecursionPatch({ preventRecursion: true }, '开启「不可进一步递归」');
  prevOffBtn.onclick = () => applyRecursionPatch({ preventRecursion: false }, '关闭「不可进一步递归」');

  undoRecBtn.onclick = async () => {
    if (isBusy || !lastRecBackup || lastRecBackup.bookName !== bookName) return;
    if (!window.confirm(`确定恢复「${bookName}」上次批量修改递归前的状态吗？`)) return;
    isBusy = true;
    syncUiState();
    try {
      const backupData = JSON.parse(lastRecBackup.dataJson);
      lastRecBackup = null;
      await saveAndRefreshBook(wi, bookName, backupData);
      selectedUids.clear();
      rangePicking = false;
      rangeStartUid = null;
      rebuildDataFromBook(backupData);
      renderList(true);
      window.toastr?.success?.('已撤销上次递归批量修改！');
    } finally {
      isBusy = false;
      syncUiState();
    }
  };

  shieldDialogEvents(dialog, closeDlg);
  rebuildDataFromBook(data);
  renderList();
  document.body.appendChild(dialog);
  if (typeof dialog.showModal === 'function') {
    try { dialog.showModal(); } catch (_) { dialog.setAttribute('open', ''); }
  } else {
    dialog.setAttribute('open', '');
  }
}

/* ==================== 🏷️ 世界书批量打标 / 移动分组弹窗 ==================== */
async function openBatchTagDialog() {
  const bookName = getCurrentBookName();
  if (!bookName) {
    window.toastr?.warning?.('请先在世界书下拉框里选一本世界书！');
    return;
  }
  const wi = await getWiModule();
  if (!wi) {
    window.toastr?.error?.('未获取到酒馆 world-info 模块，请刷新页面后重试');
    return;
  }
  const data = await wi.loadWorldInfo(bookName);
  if (!data || !data.entries || typeof data.entries !== 'object') {
    window.toastr?.warning?.('当前世界书没有条目或读取失败');
    return;
  }

  document.getElementById('aviana-wi-tag-dialog')?.remove();

  let entriesArr = [];
  let prefixes = [];
  const selectedUids = new Set();
  let filterPrefix = '__ALL__';
  let searchText = '';
  let rangePicking = false;
  let rangeStartUid = null;
  let isBusy = false;

  const dialog = document.createElement('dialog');
  dialog.id = 'aviana-wi-tag-dialog';
  dialog.className = 'aviana-modal-dialog aviana-wi-batch-dialog';

  const closeDlg = () => {
    try { if (dialog.open && typeof dialog.close === 'function') dialog.close(); } catch (_) {}
    dialog.remove();
  };

  const head = docEl('div', 'aviana-qp-head');
  const titleEl = docEl('div', 'aviana-modal-title', `🏷️ 批量打标 / 移组：${bookName}`);
  titleEl.style.marginBottom = '0';
  titleEl.style.fontSize = '14px';
  const closeBtn = docEl('button', 'aviana-btn', '✕');
  closeBtn.type = 'button';
  closeBtn.onclick = closeDlg;
  head.append(titleEl, closeBtn);
  dialog.appendChild(head);

  const filterRow = docEl('div', 'aviana-qp-ctrl');
  const searchInp = document.createElement('input');
  searchInp.type = 'text';
  searchInp.className = 'aviana-modal-input aviana-qp-search';
  searchInp.placeholder = '搜索标题或内容关键词…';

  const prefixSel = document.createElement('select');
  prefixSel.className = 'aviana-select';
  prefixSel.style.maxWidth = '135px';
  filterRow.append(searchInp, prefixSel);
  dialog.appendChild(filterRow);

  const quickRow = docEl('div', 'aviana-toolbar-group');
  const onlyUngroupedBtn = docEl('button', 'aviana-btn aviana-btn-mini', '只看未分组');
  const rangeBtn = docEl('button', 'aviana-btn aviana-btn-mini', '📌 区间连选');
  const selectAllBtn = docEl('button', 'aviana-btn aviana-btn-mini', '全选当前');
  const clearSelBtn = docEl('button', 'aviana-btn aviana-btn-mini', '取消全选');
  const undoTagBtn = docEl('button', 'aviana-btn aviana-btn-mini', '↩️ 撤销改标');
  [onlyUngroupedBtn, rangeBtn, selectAllBtn, clearSelBtn, undoTagBtn].forEach((b) => { b.type = 'button'; });
  quickRow.append(onlyUngroupedBtn, rangeBtn, selectAllBtn, clearSelBtn, undoTagBtn);
  dialog.appendChild(quickRow);

  const listWrap = docEl('div', 'aviana-wi-batch-list');
  dialog.appendChild(listWrap);

  const tagPanel = docEl('div', 'aviana-wi-tag-panel');
  const chipsWrap = docEl('div', 'aviana-wi-tag-chips');
  const tagInput = document.createElement('input');
  tagInput.type = 'text';
  tagInput.className = 'aviana-modal-input aviana-wi-tag-input';
  tagInput.placeholder = '点上方已有标签，或输入新标签（如：剧情、文风）';
  tagPanel.append(chipsWrap, tagInput);
  dialog.appendChild(tagPanel);

  tagInput.addEventListener('input', () => {
    const cur = normalizeTagName(tagInput.value);
    chipsWrap.querySelectorAll('.aviana-wi-tag-chip').forEach((c) => {
      c.classList.toggle('is-active', c.dataset.tag === cur);
    });
  });

  const foot = docEl('div', 'aviana-modal-actions');
  const statSpan = docEl('span', 'aviana-page-info', '');
  const actBtns = docEl('div', 'aviana-modal-actions-group');
  const clearTagBtn = docEl('button', 'aviana-btn', '移出/清标签');
  const applyTagBtn = docEl('button', 'aviana-btn is-active', '应用标签 (0)');
  clearTagBtn.type = 'button';
  applyTagBtn.type = 'button';
  actBtns.append(clearTagBtn, applyTagBtn);
  foot.append(statSpan, actBtns);
  dialog.appendChild(foot);

  function rebuildDataFromBook(bookData) {
    entriesArr = Object.entries(bookData?.entries || {})
      .map(([uid, entry]) => {
        const rawComment = String(entry?.comment || '').trim();
        return {
          uid: String(uid),
          numUid: parseInt(uid, 10) || 0,
          rawComment,
          title: rawComment || `(无标题 #${uid})`,
          prefix: getPrefixFromTitle(rawComment),
          content: String(entry?.content || '').replace(/\s+/g, ' ').trim(),
          disabled: Boolean(entry?.disable),
        };
      })
      .sort((a, b) => a.numUid - b.numUid);

    prefixes = Array.from(new Set(entriesArr.map((e) => e.prefix))).sort((a, b) => {
      if (a === '未分组') return -1;
      if (b === '未分组') return 1;
      if (a === '[通用]') return -1;
      if (b === '[通用]') return 1;
      return a.localeCompare(b, 'zh-CN');
    });

    if (filterPrefix !== '__ALL__' && !prefixes.includes(filterPrefix)) {
      filterPrefix = '__ALL__';
    }

    prefixSel.textContent = '';
    [{ v: '__ALL__', t: `全部分类 (${entriesArr.length})` }]
      .concat(prefixes.map((p) => ({ v: p, t: `${p} (${entriesArr.filter((e) => e.prefix === p).length})` })))
      .forEach((o) => {
        const opt = document.createElement('option');
        opt.value = o.v;
        opt.textContent = o.t;
        prefixSel.appendChild(opt);
      });
    prefixSel.value = filterPrefix;

    const existingTags = prefixes.filter((p) => p !== '未分组');
    chipsWrap.textContent = '';
    chipsWrap.style.display = existingTags.length > 0 ? 'flex' : 'none';
    const curTag = normalizeTagName(tagInput.value);
    existingTags.forEach((tag) => {
      const clean = normalizeTagName(tag);
      const chip = docEl('button', 'aviana-btn aviana-btn-mini aviana-wi-tag-chip', tag);
      chip.type = 'button';
      chip.dataset.tag = clean;
      if (clean === curTag) chip.classList.add('is-active');
      chip.onclick = () => {
        tagInput.value = clean;
        chipsWrap.querySelectorAll('.aviana-wi-tag-chip').forEach((c) => {
          c.classList.toggle('is-active', c === chip);
        });
      };
      chipsWrap.appendChild(chip);
    });

    undoTagBtn.style.display = lastTagBackup && lastTagBackup.bookName === bookName ? 'inline-flex' : 'none';
  }

  function getFiltered() {
    const q = searchText.trim().toLowerCase();
    return entriesArr.filter((it) => {
      if (filterPrefix !== '__ALL__' && it.prefix !== filterPrefix) return false;
      if (q && !it.title.toLowerCase().includes(q) && !it.content.toLowerCase().includes(q)) return false;
      return true;
    });
  }

  function syncUiState() {
    const filtered = getFiltered();
    if (rangePicking) {
      statSpan.textContent = rangeStartUid ? '📌 请点选区间【终点】条目' : '📌 请点选区间【起点】条目';
      rangeBtn.classList.add('is-active');
      rangeBtn.textContent = rangeStartUid ? '📌 请点终点' : '📌 请点起点';
    } else {
      statSpan.textContent = `显示 ${filtered.length} 条 · 已选 ${selectedUids.size} 条`;
      rangeBtn.classList.remove('is-active');
      rangeBtn.textContent = '📌 区间连选';
    }
    onlyUngroupedBtn.classList.toggle('is-active', filterPrefix === '未分组');
    applyTagBtn.textContent = isBusy ? '处理中…' : `应用标签 (${selectedUids.size})`;
    applyTagBtn.disabled = isBusy || selectedUids.size === 0;
    clearTagBtn.disabled = isBusy || selectedUids.size === 0;
    undoTagBtn.disabled = isBusy;
  }

  function handleRangePick(uid) {
    const filtered = getFiltered();
    if (!rangeStartUid) {
      rangeStartUid = uid;
      renderList();
      return;
    }
    const idx1 = filtered.findIndex((it) => it.uid === rangeStartUid);
    const idx2 = filtered.findIndex((it) => it.uid === uid);
    if (idx1 !== -1 && idx2 !== -1) {
      const min = Math.min(idx1, idx2);
      const max = Math.max(idx1, idx2);
      for (let i = min; i <= max; i++) {
        selectedUids.add(filtered[i].uid);
      }
      window.toastr?.info?.(`已连续勾选 ${max - min + 1} 条条目`);
    }
    rangePicking = false;
    rangeStartUid = null;
    renderList();
  }

  function renderList(keepScroll = false) {
    const prevScroll = keepScroll ? listWrap.scrollTop : 0;
    listWrap.textContent = '';
    const filtered = getFiltered();
    if (filtered.length === 0) {
      listWrap.appendChild(docEl('div', 'aviana-empty-tip', '没有符合条件的条目'));
      syncUiState();
      return;
    }

    const frag = document.createDocumentFragment();
    filtered.forEach((it) => {
      const row = docEl('label', 'aviana-wi-batch-row');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = selectedUids.has(it.uid);
      cb.addEventListener('change', () => {
        if (cb.checked) selectedUids.add(it.uid);
        else selectedUids.delete(it.uid);
        row.classList.toggle('is-selected', cb.checked);
        syncUiState();
      });
      if (cb.checked) row.classList.add('is-selected');
      if (rangePicking && rangeStartUid === it.uid) row.classList.add('is-range-start');

      row.addEventListener('click', (e) => {
        if (!rangePicking) return;
        e.preventDefault();
        e.stopPropagation();
        handleRangePick(it.uid);
      });

      const info = docEl('div', 'aviana-wi-batch-info');
      const top = docEl('div', 'aviana-wi-batch-title');
      top.textContent = `${it.disabled ? '⚫' : '🟢'} #${it.uid} ${it.title}`;
      const sub = docEl('div', 'aviana-wi-batch-sub');
      sub.textContent = it.content ? `${it.content.slice(0, 42)}${it.content.length > 42 ? '…' : ''} (${it.content.length}字)` : '(空内容)';
      info.append(top, sub);

      row.append(cb, info);
      frag.appendChild(row);
    });
    listWrap.appendChild(frag);
    if (keepScroll) {
      listWrap.scrollTop = Math.min(prevScroll, listWrap.scrollHeight);
    }
    syncUiState();
  }

  searchInp.addEventListener('input', () => {
    searchText = searchInp.value;
    rangeStartUid = null;
    renderList();
  });
  prefixSel.addEventListener('change', () => {
    filterPrefix = prefixSel.value;
    rangeStartUid = null;
    renderList();
  });

  onlyUngroupedBtn.onclick = () => {
    const hasUngrouped = prefixes.includes('未分组');
    if (filterPrefix === '未分组') {
      filterPrefix = '__ALL__';
      prefixSel.value = '__ALL__';
    } else if (hasUngrouped) {
      filterPrefix = '未分组';
      prefixSel.value = '未分组';
    } else {
      window.toastr?.info?.('当前世界书里已经没有“未分组”条目啦');
      return;
    }
    rangeStartUid = null;
    renderList();
  };

  rangeBtn.onclick = () => {
    rangePicking = !rangePicking;
    rangeStartUid = null;
    renderList();
  };

  selectAllBtn.onclick = () => { getFiltered().forEach((it) => selectedUids.add(it.uid)); renderList(true); };
  clearSelBtn.onclick = () => { selectedUids.clear(); renderList(true); };

  applyTagBtn.onclick = async () => {
    if (isBusy || selectedUids.size === 0) return;
    const cleanTag = normalizeTagName(tagInput.value);
    if (!cleanTag) {
      window.toastr?.warning?.('请先点击一个已有标签，或输入新标签名称！');
      tagInput.focus();
      return;
    }

    isBusy = true;
    syncUiState();
    try {
      const latestData = await wi.loadWorldInfo(bookName);
      if (!latestData?.entries) return;
      lastTagBackup = { bookName, dataJson: JSON.stringify(latestData) };

      let changed = 0;
      selectedUids.forEach((uid) => {
        const entry = latestData.entries[uid];
        if (!entry) return;
        const nextComment = buildTaggedTitle(entry.comment || '', cleanTag);
        if (String(entry.comment || '').trim() !== nextComment) {
          entry.comment = nextComment;
          changed++;
        }
      });

      if (changed === 0) {
        window.toastr?.info?.(`选中的条目本来就已经在 [${cleanTag}] 分组中`);
        return;
      }

      await saveAndRefreshBook(wi, bookName, latestData);
      selectedUids.clear();
      rangePicking = false;
      rangeStartUid = null;
      rebuildDataFromBook(latestData);
      renderList(true);
      window.toastr?.success?.(`已将 ${changed} 条条目归入 [${cleanTag}]，可继续勾选下一批`);
    } finally {
      isBusy = false;
      syncUiState();
    }
  };

  clearTagBtn.onclick = async () => {
    if (isBusy || selectedUids.size === 0) return;
    isBusy = true;
    syncUiState();
    try {
      const latestData = await wi.loadWorldInfo(bookName);
      if (!latestData?.entries) return;
      lastTagBackup = { bookName, dataJson: JSON.stringify(latestData) };

      let changed = 0;
      selectedUids.forEach((uid) => {
        const entry = latestData.entries[uid];
        if (!entry) return;
        const stripped = stripPrefixFromTitle(entry.comment || '');
        if (String(entry.comment || '').trim() !== stripped) {
          entry.comment = stripped;
          changed++;
        }
      });

      if (changed === 0) {
        window.toastr?.info?.('选中的条目本来就没有 [标签] 前缀');
        return;
      }

      await saveAndRefreshBook(wi, bookName, latestData);
      selectedUids.clear();
      rangePicking = false;
      rangeStartUid = null;
      rebuildDataFromBook(latestData);
      renderList(true);
      window.toastr?.success?.(`已清除 ${changed} 条条目的标签，移回“未分组”`);
    } finally {
      isBusy = false;
      syncUiState();
    }
  };

  undoTagBtn.onclick = async () => {
    if (isBusy || !lastTagBackup || lastTagBackup.bookName !== bookName) return;
    if (!window.confirm(`确定恢复「${bookName}」上次批量改标前的条目标题吗？`)) return;
    isBusy = true;
    syncUiState();
    try {
      const backupData = JSON.parse(lastTagBackup.dataJson);
      lastTagBackup = null;
      await saveAndRefreshBook(wi, bookName, backupData);
      selectedUids.clear();
      rangePicking = false;
      rangeStartUid = null;
      rebuildDataFromBook(backupData);
      renderList(true);
      window.toastr?.success?.('已撤销上次批量改标！');
    } finally {
      isBusy = false;
      syncUiState();
    }
  };

  shieldDialogEvents(dialog, closeDlg);
  rebuildDataFromBook(data);
  renderList();
  document.body.appendChild(dialog);
  if (typeof dialog.showModal === 'function') {
    try { dialog.showModal(); } catch (_) { dialog.setAttribute('open', ''); }
  } else {
    dialog.setAttribute('open', '');
  }
}

/* ==================== 🗑️ 原有批量清理弹窗 ==================== */
async function openBatchManagerDialog() {
  const bookName = getCurrentBookName();
  if (!bookName) {
    window.toastr?.warning?.('请先在世界书下拉框里选一本世界书！');
    return;
  }
  const wi = await getWiModule();
  if (!wi) {
    window.toastr?.error?.('未获取到酒馆 world-info 模块，请刷新页面后重试');
    return;
  }
  const data = await wi.loadWorldInfo(bookName);
  if (!data || !data.entries || typeof data.entries !== 'object') {
    window.toastr?.warning?.('当前世界书没有条目或读取失败');
    return;
  }

  document.getElementById('aviana-wi-batch-dialog')?.remove();

  const entriesArr = Object.entries(data.entries)
    .map(([uid, entry]) => ({
      uid: String(uid),
      numUid: parseInt(uid, 10) || 0,
      title: String(entry?.comment || '').trim() || `(无标题 #${uid})`,
      prefix: getPrefixFromTitle(entry?.comment || ''),
      content: String(entry?.content || '').replace(/\s+/g, ' ').trim(),
      disabled: Boolean(entry?.disable),
    }))
    .sort((a, b) => a.numUid - b.numUid);

  const selectedUids = new Set();
  let filterPrefix = '__ALL__';
  let searchText = '';

  const dialog = document.createElement('dialog');
  dialog.id = 'aviana-wi-batch-dialog';
  dialog.className = 'aviana-modal-dialog aviana-wi-batch-dialog';

  const closeDlg = () => {
    try { if (dialog.open && typeof dialog.close === 'function') dialog.close(); } catch (_) {}
    dialog.remove();
  };

  const head = docEl('div', 'aviana-qp-head');
  const titleEl = docEl('div', 'aviana-modal-title', `🗑️ 批量管理：${bookName}`);
  titleEl.style.marginBottom = '0';
  titleEl.style.fontSize = '14px';
  const closeBtn = docEl('button', 'aviana-btn', '✕');
  closeBtn.type = 'button';
  closeBtn.onclick = closeDlg;
  head.append(titleEl, closeBtn);
  dialog.appendChild(head);

  const filterRow = docEl('div', 'aviana-qp-ctrl');
  const searchInp = document.createElement('input');
  searchInp.type = 'text';
  searchInp.className = 'aviana-modal-input aviana-qp-search';
  searchInp.placeholder = '搜索标题或内容关键词…';

  const prefixSel = document.createElement('select');
  prefixSel.className = 'aviana-select';
  prefixSel.style.maxWidth = '135px';
  const prefixes = Array.from(new Set(entriesArr.map((e) => e.prefix)));
  [{ v: '__ALL__', t: `全部分类 (${entriesArr.length})` }].concat(
    prefixes.map((p) => ({ v: p, t: `${p} (${entriesArr.filter((e) => e.prefix === p).length})` }))
  ).forEach((o) => {
    const opt = document.createElement('option');
    opt.value = o.v;
    opt.textContent = o.t;
    prefixSel.appendChild(opt);
  });
  filterRow.append(searchInp, prefixSel);
  dialog.appendChild(filterRow);

  const quickRow = docEl('div', 'aviana-toolbar-group');
  const selectAllBtn = docEl('button', 'aviana-btn aviana-btn-mini', '全选当前');
  const clearSelBtn = docEl('button', 'aviana-btn aviana-btn-mini', '取消全选');
  const selDisabledBtn = docEl('button', 'aviana-btn aviana-btn-mini', '勾选已禁用');
  const keepRecentBtn = docEl('button', 'aviana-btn aviana-btn-mini', '留新勾旧');
  keepRecentBtn.title = '保留当前筛选列表最后 N 条新条目，自动勾选前面的旧条目';
  const undoDelBtn = docEl('button', 'aviana-btn aviana-btn-mini', '↩️ 恢复上次删除');
  undoDelBtn.style.display = lastDeletedBackup && lastDeletedBackup.bookName === bookName ? 'inline-flex' : 'none';

  quickRow.append(selectAllBtn, clearSelBtn, selDisabledBtn, keepRecentBtn, undoDelBtn);
  dialog.appendChild(quickRow);

  const listWrap = docEl('div', 'aviana-wi-batch-list');
  dialog.appendChild(listWrap);

  const foot = docEl('div', 'aviana-modal-actions');
  const statSpan = docEl('span', 'aviana-page-info', '');
  const actBtns = docEl('div', 'aviana-modal-actions-group');
  const disableBtn = docEl('button', 'aviana-btn', '批量关灯');
  const delBtn = docEl('button', 'aviana-btn aviana-btn-danger', '删除选中 (0)');
  actBtns.append(disableBtn, delBtn);
  foot.append(statSpan, actBtns);
  dialog.appendChild(foot);

  function getFiltered() {
    const q = searchText.trim().toLowerCase();
    return entriesArr.filter((it) => {
      if (filterPrefix !== '__ALL__' && it.prefix !== filterPrefix) return false;
      if (q && !it.title.toLowerCase().includes(q) && !it.content.toLowerCase().includes(q)) return false;
      return true;
    });
  }

  function syncCounts() {
    const filtered = getFiltered();
    statSpan.textContent = `显示 ${filtered.length} 条 · 已勾 ${selectedUids.size} 条`;
    delBtn.textContent = `删除选中 (${selectedUids.size})`;
    delBtn.disabled = selectedUids.size === 0;
    disableBtn.disabled = selectedUids.size === 0;
  }

  function renderList() {
    listWrap.textContent = '';
    const filtered = getFiltered();
    if (filtered.length === 0) {
      listWrap.appendChild(docEl('div', 'aviana-empty-tip', '没有符合条件的条目'));
      syncCounts();
      return;
    }

    const frag = document.createDocumentFragment();
    filtered.forEach((it) => {
      const row = docEl('label', 'aviana-wi-batch-row');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = selectedUids.has(it.uid);
      cb.addEventListener('change', () => {
        if (cb.checked) selectedUids.add(it.uid);
        else selectedUids.delete(it.uid);
        row.classList.toggle('is-selected', cb.checked);
        syncCounts();
      });
      if (cb.checked) row.classList.add('is-selected');

      const info = docEl('div', 'aviana-wi-batch-info');
      const top = docEl('div', 'aviana-wi-batch-title');
      top.textContent = `${it.disabled ? '⚫' : '🟢'} #${it.uid} ${it.title}`;
      const sub = docEl('div', 'aviana-wi-batch-sub');
      sub.textContent = it.content ? `${it.content.slice(0, 42)}${it.content.length > 42 ? '…' : ''} (${it.content.length}字)` : '(空内容)';
      info.append(top, sub);

      row.append(cb, info);
      frag.appendChild(row);
    });
    listWrap.appendChild(frag);
    syncCounts();
  }

  searchInp.addEventListener('input', () => { searchText = searchInp.value; renderList(); });
  prefixSel.addEventListener('change', () => { filterPrefix = prefixSel.value; renderList(); });

  selectAllBtn.onclick = () => { getFiltered().forEach((it) => selectedUids.add(it.uid)); renderList(); };
  clearSelBtn.onclick = () => { selectedUids.clear(); renderList(); };
  selDisabledBtn.onclick = () => { getFiltered().forEach((it) => { if (it.disabled) selectedUids.add(it.uid); }); renderList(); };
  keepRecentBtn.onclick = () => {
    const filtered = getFiltered();
    if (filtered.length <= 1) {
      window.toastr?.info?.('当前筛选结果不足 2 条');
      return;
    }
    const raw = window.prompt(`当前共有 ${filtered.length} 条（按旧→新排序），要保留末尾最新的几条？`, '5');
    if (raw === null) return;
    const keepN = Math.max(0, parseInt(raw, 10) || 0);
    const cutoff = Math.max(0, filtered.length - keepN);
    filtered.forEach((it, idx) => {
      if (idx < cutoff) selectedUids.add(it.uid);
      else selectedUids.delete(it.uid);
    });
    renderList();
  };

  disableBtn.onclick = async () => {
    if (selectedUids.size === 0) return;
    const latestData = await wi.loadWorldInfo(bookName);
    if (!latestData?.entries) return;
    let changed = 0;
    selectedUids.forEach((uid) => {
      if (latestData.entries[uid]) { latestData.entries[uid].disable = true; changed++; }
    });
    await saveAndRefreshBook(wi, bookName, latestData);
    window.toastr?.success?.(`已关闭(禁用) ${changed} 条条目`);
    closeDlg();
  };

  delBtn.onclick = async () => {
    if (selectedUids.size === 0) return;
    const cnt = selectedUids.size;
    if (!window.confirm(`确定从「${bookName}」删除这 ${cnt} 条条目吗？\n（删除前会自动暂存一份备份，支持撤销恢复）`)) return;
    const latestData = await wi.loadWorldInfo(bookName);
    if (!latestData?.entries) return;
    lastDeletedBackup = { bookName, dataJson: JSON.stringify(latestData) };
    let removed = 0;
    selectedUids.forEach((uid) => {
      if (uid in latestData.entries) { delete latestData.entries[uid]; removed++; }
    });
    await saveAndRefreshBook(wi, bookName, latestData);
    window.toastr?.success?.(`已删除 ${removed} 条条目（如误删可点“批量清理 -> 恢复上次删除”）`);
    closeDlg();
  };

  undoDelBtn.onclick = async () => {
    if (!lastDeletedBackup || lastDeletedBackup.bookName !== bookName) return;
    if (!window.confirm(`确定恢复「${bookName}」删除前的全部条目吗？`)) return;
    const backupData = JSON.parse(lastDeletedBackup.dataJson);
    lastDeletedBackup = null;
    await saveAndRefreshBook(wi, bookName, backupData);
    window.toastr?.success?.('已恢复删除前的世界书条目！');
    closeDlg();
  };

  shieldDialogEvents(dialog, closeDlg);
  renderList();
  document.body.appendChild(dialog);
  if (typeof dialog.showModal === 'function') {
    try { dialog.showModal(); } catch (_) { dialog.setAttribute('open', ''); }
  } else {
    dialog.setAttribute('open', '');
  }
}

function renderToolbar(toolbar, allGroupNames, onRerender) {
  const sig = `${groupingEnabled}|${allGroupNames.join(',')}`;
  if (toolbar.dataset.sig === sig) return;
  toolbar.dataset.sig = sig;
  toolbar.textContent = '';

  const left = document.createElement('div');
  left.className = 'aviana-toolbar-group';

  const toggleBtn = document.createElement('button');
  toggleBtn.type = 'button';
  toggleBtn.className = `aviana-btn ${groupingEnabled ? 'is-active' : ''}`;
  toggleBtn.textContent = groupingEnabled ? '📁 分组折叠：开' : '📄 分组折叠：关';
  toggleBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    groupingEnabled = !groupingEnabled;
    lastWiSig = '';
    onRerender();
  });

  const tagBatchBtn = document.createElement('button');
  tagBatchBtn.type = 'button';
  tagBatchBtn.className = 'aviana-btn';
  tagBatchBtn.textContent = '🏷️ 批量分组';
  tagBatchBtn.title = '批量添加 [标签] 或移动条目到其他分组';
  tagBatchBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    openBatchTagDialog();
  });

  const recBatchBtn = document.createElement('button');
  recBatchBtn.type = 'button';
  recBatchBtn.className = 'aviana-btn';
  recBatchBtn.textContent = '🔒 批量递归';
  recBatchBtn.title = '批量开启或关闭所选条目的「不可递归」「不可进一步递归」';
  recBatchBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    openBatchRecursionDialog();
  });

  const batchBtn = document.createElement('button');
  batchBtn.type = 'button';
  batchBtn.className = 'aviana-btn';
  batchBtn.textContent = '🗑️ 批量清理';
  batchBtn.title = '批量删除或关闭世界书条目（适合清理旧总结）';
  batchBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    openBatchManagerDialog();
  });

  left.appendChild(toggleBtn);
  left.appendChild(tagBatchBtn);
  left.appendChild(recBatchBtn);
  left.appendChild(batchBtn);
  toolbar.appendChild(left);

  if (groupingEnabled && allGroupNames.length > 0) {
    const right = document.createElement('div');
    right.className = 'aviana-toolbar-group';

    const expandBtn = document.createElement('button');
    expandBtn.type = 'button';
    expandBtn.className = 'aviana-btn';
    expandBtn.textContent = '全部展开';
    expandBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      allGroupNames.forEach((g) => expandedGroups.add(g));
      lastWiSig = '';
      onRerender();
    });

    const collapseBtn = document.createElement('button');
    collapseBtn.type = 'button';
    collapseBtn.className = 'aviana-btn';
    collapseBtn.textContent = '全部折叠';
    collapseBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      expandedGroups.clear();
      lastWiSig = '';
      onRerender();
    });

    right.appendChild(expandBtn);
    right.appendChild(collapseBtn);
    toolbar.appendChild(right);
  }
}

export async function processWorldInfo(enabled) {
  const listEl = document.getElementById('world_popup_entries_list');
  if (!listEl || wiRunning) return;

  const entries = Array.from(listEl.querySelectorAll(':scope > .world_entry'));

  if (!enabled) {
    lastWiSig = '';
    document.getElementById('aviana-wi-toolbar')?.remove();
    listEl.querySelectorAll(':scope > .aviana-wi-header').forEach((el) => el.remove());
    listEl.classList.remove('aviana-wi-grouped');
    entries.forEach((el) => {
      el.classList.remove('aviana-wi-hidden');
      el.style.order = '';
    });
    return;
  }

  const searchInput = document.getElementById('world_info_search');
  if (searchInput && searchInput.dataset.avianaWiSearch !== '1') {
    searchInput.dataset.avianaWiSearch = '1';
    searchInput.addEventListener('input', () => { lastWiSig = ''; processWorldInfo(true); });
  }
  if (listEl.dataset.avianaWiChange !== '1') {
    listEl.dataset.avianaWiChange = '1';
    listEl.addEventListener('change', (e) => {
      if (e.target?.name === 'comment' || e.target?.name === 'disable') {
        lastWiSig = '';
        processWorldInfo(true);
      }
    });
    listEl.addEventListener('click', (e) => {
      if (e.target?.closest?.('.killSwitch, .fa-toggle-on, .fa-toggle-off, [name="disable"]')) {
        setTimeout(() => {
          lastWiSig = '';
          processWorldInfo(true);
        }, 60);
      }
    });
  }

  const isSearching = Boolean(searchInput && searchInput.value.trim() !== '');
  const sig =
    `${groupingEnabled}|${isSearching}|${Array.from(expandedGroups).sort().join(',')}|` +
    entries.map((el) => `${el.getAttribute('uid') || ''}:${el.querySelector('[name="comment"]')?.value || ''}:${isWiEntryEnabled(el) ? 1 : 0}`).join('|');

  if (sig === lastWiSig) return;

  wiRunning = true;
  try {
    let toolbar = document.getElementById('aviana-wi-toolbar');
    if (!toolbar && listEl.parentNode) {
      toolbar = document.createElement('div');
      toolbar.id = 'aviana-wi-toolbar';
      toolbar.className = 'aviana-toolbar';
      listEl.parentNode.insertBefore(toolbar, listEl);
    }

    listEl.querySelectorAll(':scope > .aviana-wi-header').forEach((el) => el.remove());

    if (!groupingEnabled || entries.length === 0) {
      listEl.classList.remove('aviana-wi-grouped');
      entries.forEach((el) => {
        el.classList.remove('aviana-wi-hidden');
        el.style.order = '';
      });
      if (toolbar) renderToolbar(toolbar, [], () => processWorldInfo(true));
      lastWiSig = sig;
      return;
    }

    listEl.classList.add('aviana-wi-grouped');

    const needFallback = entries.some(
      (el) => !el.querySelector('[name="comment"]')?.value?.trim() || !hasDomToggleControl(el),
    );
    const uidMetaMap = needFallback ? await getActiveUidMetaMap() : null;

    const groupMap = new Map();
    for (const entryEl of entries) {
      const groupName = extractGroupName(entryEl, uidMetaMap);
      if (!groupMap.has(groupName)) groupMap.set(groupName, []);
      groupMap.get(groupName).push(entryEl);
    }

    const groupNames = Array.from(groupMap.keys()).sort((a, b) => {
      if (a === '[通用]') return -1;
      if (b === '[通用]') return 1;
      if (a === '未分组') return 1;
      if (b === '未分组') return -1;
      return 0;
    });

    if (toolbar) renderToolbar(toolbar, groupNames, () => processWorldInfo(true));

    const frag = document.createDocumentFragment();
    let orderIdx = 0;

    for (const groupName of groupNames) {
      const groupEntries = groupMap.get(groupName);
      const isExpanded = isSearching || expandedGroups.has(groupName);
      let enabledCount = 0;
      for (const el of groupEntries) {
        if (isWiEntryEnabled(el, uidMetaMap)) enabledCount++;
      }

      const header = createFolderHeader({
        headerClass: 'aviana-wi-header',
        groupKey: groupName,
        label: groupName,
        isCollapsed: !isExpanded,
        pillText: `共计${groupEntries.length} · 已开启${enabledCount}`,
        onToggle: () => {
          if (expandedGroups.has(groupName)) expandedGroups.delete(groupName);
          else expandedGroups.add(groupName);
          lastWiSig = '';
          processWorldInfo(true);
        },
      });

      const statsEl = header.querySelector('.aviana-folder-stats');
      if (statsEl && groupEntries.length > 0) {
        const isOn = enabledCount > 0;
        const isPartial = enabledCount > 0 && enabledCount < groupEntries.length;
        const sw = document.createElement('button');
        sw.type = 'button';
        sw.className = `aviana-switch${isOn ? ' is-on' : ''}${isPartial ? ' is-partial' : ''}`;
        sw.setAttribute('aria-pressed', String(isOn));
        sw.title = isPartial
          ? `部分开启 (${enabledCount}/${groupEntries.length})，点击一键全关`
          : isOn
            ? '已全开，点击一键全关'
            : '已全关，点击一键全开';
        sw.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          toggleWiGroupEntries(groupName, groupEntries, enabledCount === 0);
        });
        statsEl.appendChild(sw);
      }

      header.style.order = String(orderIdx++);
      frag.appendChild(header);

      const entryOrder = String(orderIdx++);
      for (const el of groupEntries) {
        el.style.order = entryOrder;
        el.classList.toggle('aviana-wi-hidden', !isExpanded);
      }
    }

    listEl.appendChild(frag);
    lastWiSig = sig;
  } finally {
    wiRunning = false;
  }
}
