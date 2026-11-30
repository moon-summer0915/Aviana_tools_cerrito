import { createFolderHeader } from './utils.js';

const expandedGroups = new Set(['未分组']);
let groupingEnabled = true;

async function getActiveUidTitleMap() {
  const map = new Map();
  try {
    const selectEl = document.getElementById('world_editor_select');
    const selectedOption = selectEl?.options?.[selectEl.selectedIndex];
    const bookName = selectedOption?.textContent?.trim();
    if (bookName && typeof window.getWorldbook === 'function') {
      const entries = await window.getWorldbook(bookName);
      for (const e of entries) {
        if (e && e.uid !== undefined) map.set(String(e.uid), e.name || '');
      }
    }
  } catch (_) {}
  return map;
}

function extractGroupName(entryEl, uidTitleMap) {
  let title = '';
  const commentInput = entryEl.querySelector('[name="comment"]');
  if (commentInput && typeof commentInput.value === 'string') {
    title = commentInput.value.trim();
  }
  if (!title) {
    const uid = entryEl.getAttribute('uid');
    if (uid && uidTitleMap.has(uid)) title = uidTitleMap.get(uid);
  }
  const match = title.match(/^[\[【]([^\]】]+)[\]】]/);
  return match ? `[${match[1].trim()}]` : '未分组';
}

function renderToolbar(toolbar, allGroupNames, onRerender) {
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
    onRerender();
  });
  left.appendChild(toggleBtn);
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
      onRerender();
    });

    right.appendChild(expandBtn);
    right.appendChild(collapseBtn);
    toolbar.appendChild(right);
  }
}

export async function processWorldInfo(enabled) {
  const listEl = document.getElementById('world_popup_entries_list');
  if (!listEl) return;

  const entries = Array.from(listEl.querySelectorAll(':scope > .world_entry'));

  if (!enabled) {
    document.getElementById('aviana-wi-toolbar')?.remove();
    listEl.querySelectorAll(':scope > .aviana-wi-header').forEach((el) => el.remove());
    listEl.classList.remove('aviana-wi-grouped');
    entries.forEach((el) => {
      el.classList.remove('aviana-wi-hidden');
      el.style.order = '';
    });
    return;
  }

  // 挂接搜索框和条目标题修改监听
  const searchInput = document.getElementById('world_info_search');
  if (searchInput && searchInput.dataset.avianaWiSearch !== '1') {
    searchInput.dataset.avianaWiSearch = '1';
    searchInput.addEventListener('input', () => processWorldInfo(true));
  }
  if (listEl.dataset.avianaWiChange !== '1') {
    listEl.dataset.avianaWiChange = '1';
    listEl.addEventListener('change', (e) => {
      if (e.target?.name === 'comment') processWorldInfo(true);
    });
  }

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
    return;
  }

  const isSearching = Boolean(searchInput && searchInput.value.trim() !== '');
  listEl.classList.add('aviana-wi-grouped');

  const uidTitleMap = await getActiveUidTitleMap();
  const groupMap = new Map();

  for (const entryEl of entries) {
    const groupName = extractGroupName(entryEl, uidTitleMap);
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

    const header = createFolderHeader({
      headerClass: 'aviana-wi-header',
      groupKey: groupName,
      label: groupName,
      isCollapsed: !isExpanded,
      pillText: `${groupEntries.length} 条`,
      onToggle: () => {
        if (expandedGroups.has(groupName)) expandedGroups.delete(groupName);
        else expandedGroups.add(groupName);
        processWorldInfo(true);
      },
    });
    header.style.order = String(orderIdx++);
    frag.appendChild(header);

    const entryOrder = String(orderIdx++);
    for (const el of groupEntries) {
      el.style.order = entryOrder;
      el.classList.toggle('aviana-wi-hidden', !isExpanded);
    }
  }

  listEl.appendChild(frag);
}
