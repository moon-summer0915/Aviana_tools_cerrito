import {
  KEYS,
  loadJson,
  saveJson,
  loadToolSettings,
  saveToolSettings,
  applyNarrowSettings,
  getContextSafe,
} from './utils.js';
import { recordCurrentChatState, processChatHistory, resetChatSig } from './mod_chat.js';
import { processCharacterList, resetCharSig } from './mod_chars.js';
import {
  processPersonaList,
  resetPersonaSig,
  processQuickPersona,
  syncQuickPersonaBtn,
} from './mod_persona.js';
import { processWorldInfo } from './mod_worldinfo.js';
import {
  processMaskTool,
  onMaskMessageRendered,
  onMaskChatChanged,
  toggleGlobalMask,
  openMaskSettingsModal,
  syncMaskButtonsState,
} from './mod_mask.js';
import { syncSplashCache, openSplashConfiguratorModal } from './mod_splash.js';
import {
  processAvatarTuner,
  openAvatarTunerPanel,
  onAvatarThemeChanged,
  onAvatarMagicMenuOpened,
} from './mod_avatar.js';

function isRegexRowEnabled(row) {
  const disableCb = row.querySelector('input.disable_regex');
  if (disableCb) return !disableCb.checked;
  if (row.querySelector('.regex-toggle-off')) return false;
  if (row.querySelector('.regex-toggle-on')) return true;

  const otherCb = Array.from(row.querySelectorAll('input[type="checkbox"]')).find(
    (cb) => !cb.classList.contains('regex_bulk_checkbox') && !cb.classList.contains('bulk_checkbox')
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

function processRegexPanel(enabled) {
  const knownConfigs = [
    { id: 'saved_regex_scripts', key: 'global', title: '全局正则' },
    { id: 'saved_preset_scripts', key: 'preset', title: '预设正则' },
    { id: 'saved_scoped_scripts', key: 'scoped', title: '角色 / 局部正则' },
  ];

  let targets = knownConfigs.map((cfg) => ({ ...cfg, el: document.getElementById(cfg.id) })).filter((t) => Boolean(t.el));

  if (targets.length === 0) {
    const regexRoot = document.getElementById('regex_container') || document.querySelector('.regex_settings');
    if (regexRoot) {
      const lists = Array.from(regexRoot.querySelectorAll('[id*="scripts"]'));
      const fallbackMeta = [
        { key: 'global', title: '全局正则' },
        { key: 'preset', title: '预设正则' },
        { key: 'scoped', title: '角色 / 局部正则' },
      ];
      targets = lists.slice(0, 3).map((el, i) => ({ ...fallbackMeta[i], el }));
    }
  }

  if (targets.length === 0) return;

  if (!enabled) {
    document.querySelectorAll('.aviana-regex-bar').forEach((bar) => bar.remove());
    targets.forEach((t) => t.el.classList.remove('aviana-regex-hidden'));
    return;
  }

  const state = loadJson(KEYS.REGEX_STATE, {});

  targets.forEach((t) => {
    const parent = t.el.parentElement;
    if (!parent) return;

    if (t.el.dataset.avianaRegexHooked !== '1') {
      t.el.dataset.avianaRegexHooked = '1';
      ['change', 'click'].forEach((evt) => {
        t.el.addEventListener(evt, () => requestAnimationFrame(() => processRegexPanel(true)));
      });
    }

    const rows = Array.from(t.el.querySelectorAll('.regex-script-label, .regex_script_item'));
    const total = rows.length;
    const activeCount = rows.filter(isRegexRowEnabled).length;
    const isCollapsed = Boolean(state[t.key]);
    t.el.classList.toggle('aviana-regex-hidden', isCollapsed);

    let bar = t.el.previousElementSibling;
    if (!bar || !bar.classList?.contains('aviana-regex-bar') || bar.dataset.regexKey !== t.key) {
      bar = document.createElement('div');
      bar.className = 'aviana-regex-bar';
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

    const nextText = `${isCollapsed ? '▶' : '▼'} ${t.title}`;
    const statText = `${total} 条 · 启用 ${activeCount}`;
    if (bar.dataset.sig !== `${nextText}|${statText}`) {
      bar.dataset.sig = `${nextText}|${statText}`;
      bar.textContent = '';
      const left = document.createElement('span');
      left.textContent = nextText;
      const right = document.createElement('span');
      right.className = 'aviana-folder-pill';
      right.textContent = statText;
      bar.appendChild(left);
      bar.appendChild(right);
    }
  });
}

async function mountExtensionPanel() {
  const container = document.getElementById('extensions_settings2') || document.getElementById('extensions_settings');
  if (!container || document.getElementById('aviana-ext-drawer')) return;

  try {
    const htmlUrl = new URL('./settings.html', import.meta.url).href;
    const html = await fetch(htmlUrl).then((r) => r.text());
    if (document.getElementById('aviana-ext-drawer')) return;
    container.insertAdjacentHTML('beforeend', html);
  } catch (err) {
    console.error('[AvianaTools] 加载 settings.html 失败:', err);
    return;
  }

  const settings = loadToolSettings();
  const bindCb = (id, key, onChangeExtra = null) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.checked = Boolean(settings[key]);
    el.addEventListener('change', () => {
      const s = loadToolSettings();
      s[key] = el.checked;
      saveToolSettings(s);
      if (onChangeExtra) onChangeExtra(el.checked, s);
      resetChatSig();
      resetCharSig();
      resetPersonaSig();
      refreshAll();
    });
  };

  bindCb('aviana_cb_chat', 'enableChatHistory');
  bindCb('aviana_cb_char', 'enableCharGrouping');
  bindCb('aviana_cb_persona', 'enablePersonaGrouping');
  bindCb('aviana_cb_quick_persona', 'enableQuickPersona');
  bindCb('aviana_cb_regex', 'enableRegexCollapse');
  bindCb('aviana_cb_wi', 'enableWorldInfoFold');

  const maskSubPanel = document.getElementById('aviana_mask_subpanel');
  if (maskSubPanel) maskSubPanel.classList.toggle('is-hidden', !settings.enableMaskTool);
  document.getElementById('aviana_mask_panel_toggle')?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    toggleGlobalMask();
  });
  document.getElementById('aviana_mask_panel_settings')?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    openMaskSettingsModal();
  });
  bindCb('aviana_cb_mask', 'enableMaskTool', (checked) => {
    maskSubPanel?.classList.toggle('is-hidden', !checked);
  });
  syncMaskButtonsState();

  const avtSubPanel = document.getElementById('aviana_avatar_subpanel');
  if (avtSubPanel) avtSubPanel.classList.toggle('is-hidden', !settings.enableAvatarTuner);
  document.getElementById('aviana_btn_open_avatar')?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    openAvatarTunerPanel('', '', 'chat');
  });
  bindCb('aviana_cb_avatar', 'enableAvatarTuner', (checked) => {
    avtSubPanel?.classList.toggle('is-hidden', !checked);
  });

  const subPanel = document.getElementById('aviana_narrow_subpanel');
  const range = document.getElementById('aviana_narrow_range');
  const valBadge = document.getElementById('aviana_narrow_val');
  const revCb = document.getElementById('aviana_cb_regex_rev');

  if (subPanel) subPanel.classList.toggle('is-hidden', !settings.enableNarrowLists);
  if (range) range.value = String(settings.narrowWidth);
  if (valBadge) valBadge.textContent = `${settings.narrowWidth}%`;

  const updateWidth = (w) => {
    const clamped = Math.min(100, Math.max(60, Math.round(Number(w) || 90)));
    if (range) range.value = String(clamped);
    if (valBadge) valBadge.textContent = `${clamped}%`;
    const s = loadToolSettings();
    s.narrowWidth = clamped;
    saveToolSettings(s);
    applyNarrowSettings(s);
  };

  range?.addEventListener('input', () => updateWidth(range.value));
  document.querySelectorAll('.aviana-narrow-preset').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      updateWidth(btn.dataset.w);
    });
  });

  if (revCb) {
    revCb.checked = Boolean(settings.regexRowReverse);
    revCb.addEventListener('change', () => {
      const s = loadToolSettings();
      s.regexRowReverse = revCb.checked;
      saveToolSettings(s);
      applyNarrowSettings(s);
    });
  }

  bindCb('aviana_cb_narrow', 'enableNarrowLists', (checked, s) => {
    subPanel?.classList.toggle('is-hidden', !checked);
    applyNarrowSettings(s);
  });

  document.getElementById('aviana_btn_open_splash')?.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    syncSplashCache();
    openSplashConfiguratorModal();
  });
}

const observedNodes = new WeakSet();
const activeObservers = [];
let rafPending = false;

function scheduleRefresh() {
  if (rafPending) return;
  rafPending = true;
  requestAnimationFrame(() => {
    rafPending = false;
    refreshAll();
  });
}

function attachDirectObserver(el, options = { childList: true }) {
  if (!el || observedNodes.has(el)) return;
  observedNodes.add(el);
  const obs = new MutationObserver(() => scheduleRefresh());
  obs.observe(el, options);
  activeObservers.push(obs);
}

function bindTargetObservers() {
  attachDirectObserver(document.getElementById('select_chat_div'));
  attachDirectObserver(document.getElementById('rm_print_characters_block'));
  attachDirectObserver(document.getElementById('user_avatar_block'));
  attachDirectObserver(document.getElementById('world_popup_entries_list'));
  attachDirectObserver(document.getElementById('chat'));
  attachDirectObserver(document.getElementById('avatar_load_preview'), { attributes: true, attributeFilter: ['src'] });
  ['saved_regex_scripts', 'saved_preset_scripts', 'saved_scoped_scripts'].forEach((id) => {
    attachDirectObserver(document.getElementById(id));
  });
}

async function refreshAll() {
  const s = loadToolSettings();
  applyNarrowSettings(s);
  recordCurrentChatState();
  bindTargetObservers();
  processChatHistory(s.enableChatHistory, refreshAll);
  processCharacterList(s.enableCharGrouping, refreshAll);
  processPersonaList(s.enablePersonaGrouping, refreshAll);
  processQuickPersona(s.enableQuickPersona);
  processRegexPanel(s.enableRegexCollapse);
  processMaskTool(s.enableMaskTool);
  processAvatarTuner(s.enableAvatarTuner);
  await processWorldInfo(s.enableWorldInfoFold);
  activeObservers.forEach((o) => o.takeRecords());
}

(async function init() {
  applyNarrowSettings(loadToolSettings());
  await mountExtensionPanel();
  await refreshAll();
  syncSplashCache();

  const bodyObserver = new MutationObserver((mutations) => {
    for (const m of mutations) {
      for (const n of m.addedNodes) {
        if (n.nodeType === 1 && (n.tagName === 'DIALOG' || n.querySelector?.('#select_chat_div'))) {
          scheduleRefresh();
          return;
        }
      }
    }
  });
  bodyObserver.observe(document.body, { childList: true, subtree: false });

  document.getElementById('top-settings-holder')?.addEventListener('click', () => {
    setTimeout(() => {
      mountExtensionPanel();
      refreshAll();
    }, 80);
  });

  document.getElementById('extensionsMenuButton')?.addEventListener('click', () => {
    setTimeout(() => {
      const s = loadToolSettings();
      processMaskTool(s.enableMaskTool);
      if (s.enableAvatarTuner) onAvatarMagicMenuOpened();
    }, 30);
  });

  document.getElementById('themes')?.addEventListener('change', () => {
    setTimeout(() => {
      onAvatarThemeChanged();
      syncQuickPersonaBtn();
    }, 80);
  });

  const ctx = getContextSafe();
  if (ctx?.eventSource && ctx?.eventTypes) {
    if (ctx.eventTypes.CHAT_CHANGED) {
      ctx.eventSource.on(ctx.eventTypes.CHAT_CHANGED, () => {
        onMaskChatChanged();
        mountExtensionPanel();
        syncSplashCache();
        syncQuickPersonaBtn();
        scheduleRefresh();
      });
    }
    if (ctx.eventTypes.MESSAGE_SENT) {
      ctx.eventSource.on(ctx.eventTypes.MESSAGE_SENT, () => scheduleRefresh());
    }
    if (ctx.eventTypes.APP_READY) {
      ctx.eventSource.on(ctx.eventTypes.APP_READY, () => {
        mountExtensionPanel();
        syncSplashCache();
        syncQuickPersonaBtn();
        scheduleRefresh();
      });
    }
    if (ctx.eventTypes.SETTINGS_UPDATED) {
      ctx.eventSource.on(ctx.eventTypes.SETTINGS_UPDATED, () => {
        setTimeout(() => {
          onAvatarThemeChanged();
          syncQuickPersonaBtn();
        }, 80);
      });
    }
    if (ctx.eventTypes.CHARACTER_MESSAGE_RENDERED) {
      ctx.eventSource.on(ctx.eventTypes.CHARACTER_MESSAGE_RENDERED, (mesId) => {
        if (mesId !== undefined) onMaskMessageRendered(mesId);
      });
    }
    if (ctx.eventTypes.USER_MESSAGE_RENDERED) {
      ctx.eventSource.on(ctx.eventTypes.USER_MESSAGE_RENDERED, (mesId) => {
        if (mesId !== undefined) onMaskMessageRendered(mesId);
      });
    }
  }

  setTimeout(() => {
    mountExtensionPanel();
    syncSplashCache();
    syncQuickPersonaBtn();
    refreshAll();
  }, 1000);
})();
