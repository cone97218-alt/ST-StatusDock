/* ================= 启动 / 销毁 ================= */
let apiRef = null;

function ensureHostStyle() {
  let el = hostDoc.getElementById(STYLE_ID);
  if (!el) {
    el = hostCreate('style');
    el.id = STYLE_ID;
    (hostDoc.head || hostDoc.documentElement).appendChild(el);
    el.textContent = PANEL_CSS + dockCssFull();
  }
  // 动态的「隐藏正文原状态栏」CSS 单独放一个小 style 里，改它时不用重新解析整份主题样式（几十 KB + 内嵌底纹图）
  if (!hostDoc.getElementById(HIDE_STYLE_ID)) {
    const hs = hostCreate('style');
    hs.id = HIDE_STYLE_ID;
    (hostDoc.head || hostDoc.documentElement).appendChild(hs);
  }
  dockState.hideCss = '';
  updateHideCss();
}

function applyAll() {
  updateHideCss();
  syncSourceRegexes();
  applyDockSetting();
  if (panelEl && panelEl.classList.contains('show')) {
    renderSourceList();
    syncPanel();
  }
}

function exposeApi() {
  const api = {
    version: VERSION,
    slug: SLUG,
    get settings() {
      return Object.assign({}, settings, { sources: settings.sources.slice() });
    },
    setSetting,
    setSettingValue,
    getCandidates,
    syncSourceRegexes,
    openPanel,
    closePanel,
    openDock,
    closeDock,
    toggleDock,
    refresh: () => {
      renderDock();
      syncSourceRegexes();
    },
  };
  hostWin.__ST_STATUS_DOCK__ = api;
  return api;
}

function dispose() {
  if (disposed) return;
  disposed = true;
  timers.forEach((t) => {
    try {
      hostWin.clearTimeout(t);
    } catch (e) {}
  });
  timers.clear();
  if (menuRetry) {
    try {
      hostWin.clearInterval(menuRetry);
    } catch (e) {}
    menuRetry = 0;
  }
  if (dockState.fitTimer) {
    try {
      hostWin.clearInterval(dockState.fitTimer);
    } catch (e) {}
    dockState.fitTimer = 0;
  }
  try {
    stopMenuGuard();
    if (menuObserver) menuObserver.disconnect();
    if (menuParentObserver) menuParentObserver.disconnect();
    if (menuBodyObserver) menuBodyObserver.disconnect();
  } catch (e) {}
  menuObserver = null;
  menuParentObserver = null;
  menuBodyObserver = null;
  menuWatchedEl = null;
  try {
    // 只移除本实例自己创建的菜单入口：旧实例延迟清理时不能把新实例刚注入的入口误删
    if (menuItemEl) {
      menuItemEl.__sdAlive = false;
      if (menuItemEl.__sdOwner === INSTANCE_ID) {
        const parent = menuItemEl.parentNode;
        if (parent) parent.removeChild(menuItemEl);
      }
    }
  } catch (e) {}
  menuItemEl = null;
  unhookTavernEvents();
  dockState.inited = false;
  try {
    if (callBridgeHandler) hostWin.removeEventListener('message', callBridgeHandler);
  } catch (e) {}
  callBridgeInstalled = false;
  callBridgeHandler = null;
  try {
    if (dockState.keyHandler) hostDoc.removeEventListener('keydown', dockState.keyHandler, true);
  } catch (e) {}
  try {
    if (dockState.resizeHandler) hostWin.removeEventListener('resize', dockState.resizeHandler);
  } catch (e) {}
  try {
    if (panelEl) hostDoc.removeEventListener('keydown', onPanelKey, true);
  } catch (e) {}
  try {
    stopLifecycle();
  } catch (e) {}
  try {
    restoreAllModifiedCards();
  } catch (e) {}
  try {
    unmountDockApp();
  } catch (e) {}
  try {
    unregisterDockCommand();
  } catch (e) {}
  try {
    [STYLE_ID, HIDE_STYLE_ID, 'st-status-dock-panel', 'st-status-dock-tab', 'st-status-dock-scrim', 'st-status-dock-pane']
      .forEach((id) => {
        const n = hostDoc.getElementById(id);
        if (n) n.remove();
      });
  } catch (e) {}
  try {
    if (hostWin.__ST_STATUS_DOCK_DISPOSE__ === dispose) delete hostWin.__ST_STATUS_DOCK_DISPOSE__;
  } catch (e) {}
  try {
    if (hostWin.__ST_STATUS_DOCK__ === apiRef) delete hostWin.__ST_STATUS_DOCK__;
  } catch (e) {}
}

(function boot() {
  try {
    const prev = hostWin.__ST_STATUS_DOCK_DISPOSE__;
    if (typeof prev === 'function') {
      try {
        prev();
      } catch (e) {}
    }
  } catch (e) {}
  loadSettings();
  // 不在角色卡内（主界面）时不挂载任何界面；进入角色卡后再按需挂载
  startLifecycle();
  apiRef = exposeApi();
  try {
    hostWin.__ST_STATUS_DOCK_DISPOSE__ = dispose;
  } catch (e) {}
  console.info('[ST-StatusDock] v' + VERSION + ' 已启动');
})();
