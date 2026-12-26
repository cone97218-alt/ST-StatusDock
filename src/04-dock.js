/* ================= 侧边栏 Dock：标签 / 面板 / 双缓冲渲染 ================= */
const DOCK_SLASH = '状态栏';
const TAB_ICONS = {
  panel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/><path d="M7 9h4M7 13h4"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l2.6 5.6 6.1.8-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6L3.3 9.4l6.1-.8z"/></svg>',
  diamond: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l9 9-9 9-9-9z"/><path d="M12 8l4 4-4 4-4-4z"/></svg>',
  menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" aria-hidden="true"><path d="M5 7h14M5 12h14M5 17h14"/></svg>',
  spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M18.5 15.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/></svg>',
};

const DOCK_CSS = `
#st-status-dock-tab { position: fixed; left: 0; top: 50%; transform: translateY(-50%); z-index: 2147483200; display: none; flex-direction: column; align-items: center; justify-content: center; gap: 7px; width: 32px; padding: 11px 0 13px; box-sizing: border-box; border: 1px solid var(--sd-border, rgba(255,255,255,.28)); border-left: 0; border-radius: 0 12px 12px 0; background: var(--sd-bg, rgba(28,30,34,.92)); color: var(--sd-fg, #ececec); font-family: "Noto Serif SC","Songti SC",serif; cursor: grab; box-shadow: var(--sd-shadow, 2px 4px 16px rgba(0,0,0,.38)), inset 0 1px 0 var(--sd-inner, rgba(255,255,255,.16)); user-select: none; touch-action: none; -webkit-tap-highlight-color: transparent; transition: filter .15s ease, transform .15s ease; }
#st-status-dock-tab.show { display: flex; }
#st-status-dock-tab.dragging { cursor: grabbing; opacity: .92; }
#st-status-dock-tab:hover { filter: brightness(1.07) saturate(1.05); }
#st-status-dock-tab.right { border-left: 1px solid var(--sd-border, rgba(255,255,255,.28)); border-right: 0; border-radius: 12px 0 0 12px; box-shadow: var(--sd-shadow-right, -2px 4px 16px rgba(0,0,0,.38)), inset 0 1px 0 var(--sd-inner, rgba(255,255,255,.16)); }
#st-status-dock-tab .st-sd-tab-ico { display: flex; align-items: center; justify-content: center; width: 16px; height: 16px; color: var(--sd-accent, #e6c07b); filter: drop-shadow(0 1px 1px rgba(0,0,0,.25)); }
#st-status-dock-tab .st-sd-tab-ico svg { width: 16px; height: 16px; display: block; }
#st-status-dock-tab .st-sd-tab-label { display: block; writing-mode: vertical-rl; text-orientation: upright; font-size: 12px; line-height: 1; letter-spacing: 2.5px; text-align: center; font-weight: 600; text-shadow: var(--sd-text-shadow, 0 1px 2px rgba(0,0,0,.25)); }
#st-status-dock-tab[data-theme="auto"], #st-status-dock-pane[data-theme="auto"] { --sd-bg: var(--SmartThemeBlurTintColor, rgba(28,30,34,.92)); --sd-fg: var(--SmartThemeBodyColor, #ececec); --sd-border: var(--SmartThemeBorderColor, rgba(255,255,255,.28)); --sd-accent: var(--SmartThemeQuoteColor, #e6c07b); --sd-shadow: 2px 4px 16px rgba(0,0,0,.38); --sd-shadow-right: -2px 4px 16px rgba(0,0,0,.38); --sd-close-bg: rgba(20,20,22,.72); }
/* 星月夜：深群青夜空 + 铬黄星光 + 漩涡青 */
#st-status-dock-tab[data-theme="starry"], #st-status-dock-pane[data-theme="starry"] { --sd-bg: linear-gradient(165deg, #14264d 0%, #1f3d76 46%, #0d1a38 100%); --sd-fg: #e9effc; --sd-border: rgba(244,206,102,.55); --sd-accent: #f4ce66; --sd-inner: rgba(160,196,255,.28); --sd-shadow: 2px 4px 18px rgba(4,10,28,.55); --sd-shadow-right: -2px 4px 18px rgba(4,10,28,.55); --sd-close-bg: rgba(12,22,46,.9); }
/* 向日葵：赭金花瓣 + 橄榄叶 + 深棕 */
#st-status-dock-tab[data-theme="sunflowers"], #st-status-dock-pane[data-theme="sunflowers"] { --sd-bg: linear-gradient(165deg, #e3aa3d 0%, #c9852b 52%, #8c561c 100%); --sd-fg: #fff8e7; --sd-border: rgba(255,238,196,.62); --sd-accent: #fff2c0; --sd-inner: rgba(255,245,210,.4); --sd-shadow: 2px 4px 16px rgba(60,30,6,.45); --sd-shadow-right: -2px 4px 16px rgba(60,30,6,.45); --sd-close-bg: rgba(96,60,18,.92); }
/* 睡莲：池水青绿 + 花瓣粉 + 薄雾蓝 */
#st-status-dock-tab[data-theme="waterlilies"], #st-status-dock-pane[data-theme="waterlilies"] { --sd-bg: linear-gradient(165deg, #3f6f6a 0%, #5b8f88 46%, #2c5156 100%); --sd-fg: #f3f8f5; --sd-border: rgba(236,196,210,.58); --sd-accent: #f3c9d6; --sd-inner: rgba(220,244,238,.3); --sd-shadow: 2px 4px 16px rgba(10,32,32,.45); --sd-shadow-right: -2px 4px 16px rgba(10,32,32,.45); --sd-close-bg: rgba(30,58,60,.9); }
/* 春日杏花：淡天蓝 + 杏花粉白 + 枝褐 */
#st-status-dock-tab[data-theme="blossom"], #st-status-dock-pane[data-theme="blossom"] { --sd-bg: linear-gradient(165deg, #f7f3ec 0%, #f4d6dd 48%, #cfe3f1 100%); --sd-fg: #4a3b44; --sd-border: rgba(154,110,124,.5); --sd-accent: #c96f86; --sd-inner: rgba(255,255,255,.75); --sd-shadow: 2px 4px 14px rgba(86,62,74,.28); --sd-shadow-right: -2px 4px 14px rgba(86,62,74,.28); --sd-close-bg: rgba(251,246,242,.96); --sd-close-fg: #4a3b44; --sd-text-shadow: none; }
/* 千里江山：石青 + 石绿 + 泥金 + 绢底 */
#st-status-dock-tab[data-theme="qianli"], #st-status-dock-pane[data-theme="qianli"] { --sd-bg: linear-gradient(165deg, #1f5f7a 0%, #2f8a7c 50%, #1a464c 100%); --sd-fg: #f6f1e2; --sd-border: rgba(216,180,108,.68); --sd-accent: #e8c77e; --sd-inner: rgba(200,236,222,.26); --sd-shadow: 2px 4px 16px rgba(8,30,34,.5); --sd-shadow-right: -2px 4px 16px rgba(8,30,34,.5); --sd-close-bg: rgba(18,48,52,.92); }
/* 水墨：宣纸 + 焦墨 + 朱印 */
#st-status-dock-tab[data-theme="ink"], #st-status-dock-pane[data-theme="ink"] { --sd-bg: linear-gradient(165deg, #f8f5ee 0%, #ebe5d9 100%); --sd-fg: #232323; --sd-border: rgba(40,40,40,.5); --sd-accent: #b23a2e; --sd-inner: rgba(255,255,255,.85); --sd-shadow: 2px 4px 12px rgba(30,28,24,.3); --sd-shadow-right: -2px 4px 12px rgba(30,28,24,.3); --sd-close-bg: rgba(251,249,244,.97); --sd-close-fg: #232323; --sd-text-shadow: none; }
/* 穆夏：新艺术金线 + 鼠尾草绿 + 干玫瑰 + 奶油 */
#st-status-dock-tab[data-theme="mucha"], #st-status-dock-pane[data-theme="mucha"] { --sd-bg: linear-gradient(165deg, #f4e8d2 0%, #e8d4b4 55%, #cdb08a 100%); --sd-fg: #4b3526; --sd-border: rgba(166,124,60,.7); --sd-accent: #a8772e; --sd-inner: rgba(255,250,238,.8); --sd-shadow: 2px 4px 14px rgba(96,68,34,.32); --sd-shadow-right: -2px 4px 14px rgba(96,68,34,.32); --sd-close-bg: rgba(251,242,225,.97); --sd-close-fg: #4b3526; --sd-text-shadow: none; }
/* 蒙娜丽莎：晕涂赭褐 + 橄榄 + 烟青 + 古金 */
#st-status-dock-tab[data-theme="mona"], #st-status-dock-pane[data-theme="mona"] { --sd-bg: linear-gradient(165deg, #4a3a2a 0%, #5f5a3f 50%, #384740 100%); --sd-fg: #f0e6cf; --sd-border: rgba(198,166,104,.58); --sd-accent: #d4b46a; --sd-inner: rgba(232,214,176,.22); --sd-shadow: 2px 4px 16px rgba(16,12,6,.5); --sd-shadow-right: -2px 4px 16px rgba(16,12,6,.5); --sd-close-bg: rgba(40,36,26,.92); }
/* 神奈川冲浪：普鲁士蓝 + 浪沫白 + 沙米 */
#st-status-dock-tab[data-theme="wave"], #st-status-dock-pane[data-theme="wave"] { --sd-bg: linear-gradient(165deg, #1d3b5c 0%, #2f5f86 48%, #16304a 100%); --sd-fg: #f2f7f7; --sd-border: rgba(232,222,196,.55); --sd-accent: #f0f4f2; --sd-inner: rgba(206,230,244,.26); --sd-shadow: 2px 4px 16px rgba(8,20,34,.5); --sd-shadow-right: -2px 4px 16px rgba(8,20,34,.5); --sd-close-bg: rgba(20,40,60,.92); }
#st-status-dock-scrim { position: fixed; inset: 0; z-index: 2147483250; background: rgba(8,6,4,.5); display: none; }
#st-status-dock-scrim.show { display: block; }
#st-status-dock-pane { position: fixed; z-index: 2147483260; display: none; flex-direction: column; background: transparent; overflow: hidden; font-family: "Noto Serif SC","Songti SC",serif; }
#st-status-dock-pane.st-sd-off { display: none !important; }
#st-status-dock-pane.st-sd-dock { display: flex; left: 0; top: 0; bottom: 0; width: min(var(--sd-width, 400px), 92vw); transform: translateX(-104%); transition: transform .22s ease; }
#st-status-dock-pane.st-sd-dock.show { transform: translateX(0); }
#st-status-dock-pane.st-sd-dock.st-sd-right { left: auto; right: 0; transform: translateX(104%); }
#st-status-dock-pane.st-sd-dock.st-sd-right.show { transform: translateX(0); }
#st-status-dock-pane.st-sd-float { left: 50%; top: 50%; transform: translate(-50%, -50%); width: min(var(--sd-width, 400px), 95vw); height: min(88vh, 900px); }
#st-status-dock-pane.st-sd-float.show { display: flex; }
#st-status-dock-pane.st-sd-float.st-sd-full { left: 0; top: 0; transform: none; width: 100vw; height: 100vh; height: 100dvh; max-width: none; }
#st-status-dock-pane.st-sd-dock.st-sd-full { width: 100vw; max-width: none; }
#st-status-dock-pane .st-sd-close { position: absolute; top: 8px; right: 8px; z-index: 8; width: 30px; height: 30px; padding: 0; border-radius: 50%; border: 1px solid var(--sd-border, rgba(214,190,140,.55)); background: var(--sd-close-bg, rgba(20,16,11,.72)); color: var(--sd-close-fg, var(--sd-fg, #f4ebd6)); font: 14px/1 system-ui,sans-serif; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; box-shadow: 0 2px 8px rgba(0,0,0,.35); }
#st-status-dock-pane .st-sd-close:hover { filter: brightness(1.12); }
#st-status-dock-pane .st-sd-stack { flex: 1 1 auto; min-height: 0; overflow-y: auto; overflow-x: hidden; padding: 8px 4px 14px; box-sizing: border-box; display: flex; flex-direction: column; gap: 10px; }
#st-status-dock-pane .st-sd-item { position: relative; width: 100%; min-width: 0; flex: 0 0 auto; }
#st-status-dock-pane .st-sd-frame { display: block; width: 100%; border: 0; background: transparent; }
#st-status-dock-pane .st-sd-empty-hint { padding: 16px 14px; font-size: 13px; line-height: 1.7; color: var(--sd-fg, #ddd); opacity: .9; }
`;

const dockState = {
  open: false,
  tab: null,
  scrim: null,
  pane: null,
  stack: null,
  tabPos: null,
  lastDockSide: 'left',
  dragSuppressClick: false,
  refreshTimer: 0,
  slashRegistered: false,
  slashParser: null,
  keyHandler: null,
  resizeHandler: null,
  items: {},
  hideCss: '',
};

function dockTheme() {
  return settings.theme || 'auto';
}

function dockTabIcon() {
  return TAB_ICONS[settings.tabIcon] || TAB_ICONS.panel;
}

function dockWidthPx() {
  const n = parseInt(settings.panelWidth, 10);
  return isFinite(n) ? Math.max(300, Math.min(620, n)) : 400;
}

/* ---- 标签位置与拖拽 ---- */
function loadTabPos() {
  try {
    const raw = hostWin.localStorage.getItem(LS_TAB);
    const o = raw ? JSON.parse(raw) : null;
    if (o && typeof o.x === 'number' && typeof o.y === 'number' && isFinite(o.x) && isFinite(o.y)) return { x: o.x, y: o.y };
  } catch (e) {}
  return null;
}

function saveTabPos() {
  try {
    if (dockState.tabPos) hostWin.localStorage.setItem(LS_TAB, JSON.stringify(dockState.tabPos));
    else hostWin.localStorage.removeItem(LS_TAB);
  } catch (e) {}
}

function tabDockSide() {
  const tab = dockState.tab;
  const w = tab ? (tab.offsetWidth || 32) : 32;
  const vw = hostWin.innerWidth || 375;
  const x = dockState.tabPos ? dockState.tabPos.x : 0;
  return (x + w / 2) >= vw / 2 ? 'right' : 'left';
}

function updateTabSide() {
  const tab = dockState.tab;
  if (!tab) return;
  tab.classList.toggle('right', tabDockSide() === 'right');
}

function applyTabPosition() {
  const tab = dockState.tab;
  if (!tab) return;
  const pos = dockState.tabPos;
  if (!pos) {
    tab.style.left = '0px';
    tab.style.top = '50%';
    tab.style.right = 'auto';
    tab.style.transform = 'translateY(-50%)';
  } else {
    const w = tab.offsetWidth || 32;
    const h = tab.offsetHeight || 96;
    const vw = hostWin.innerWidth || 375;
    const vh = hostWin.innerHeight || 667;
    const x = Math.max(0, Math.min(vw - w, pos.x));
    const y = Math.max(4, Math.min(vh - h - 4, pos.y));
    tab.style.left = x + 'px';
    tab.style.top = y + 'px';
    tab.style.right = 'auto';
    tab.style.transform = 'none';
  }
  updateTabSide();
}

function installTabDrag(tab) {
  let dragging = false;
  let startX = 0, startY = 0, origX = 0, origY = 0, moved = false;
  const point = (e) => {
    if (e.touches && e.touches[0]) return { x: e.touches[0].clientX, y: e.touches[0].clientY };
    return { x: e.clientX, y: e.clientY };
  };
  const down = (e) => {
    if (e.button !== undefined && e.button !== 0 && !(e.touches)) return;
    const p = point(e);
    const r = tab.getBoundingClientRect();
    dragging = true;
    moved = false;
    startX = p.x;
    startY = p.y;
    origX = r.left;
    origY = r.top;
    tab.classList.add('dragging');
    try {
      if (tab.setPointerCapture && e.pointerId !== undefined) tab.setPointerCapture(e.pointerId);
    } catch (err) {}
    try {
      e.preventDefault();
    } catch (err) {}
  };
  const move = (e) => {
    if (!dragging) return;
    const p = point(e);
    const dx = p.x - startX;
    const dy = p.y - startY;
    if (!moved && Math.abs(dx) + Math.abs(dy) < 6) return;
    moved = true;
    const w = tab.offsetWidth || 32;
    const h = tab.offsetHeight || 96;
    const vw = hostWin.innerWidth || 375;
    const vh = hostWin.innerHeight || 667;
    const nx = Math.max(0, Math.min(vw - w, origX + dx));
    const ny = Math.max(4, Math.min(vh - h - 4, origY + dy));
    dockState.tabPos = { x: Math.round(nx), y: Math.round(ny) };
    applyTabPosition();
    try {
      e.preventDefault();
    } catch (err) {}
  };
  const up = () => {
    if (!dragging) return;
    dragging = false;
    tab.classList.remove('dragging');
    dockState.dragSuppressClick = true;
    later(() => {
      dockState.dragSuppressClick = false;
    }, 400);
    if (!moved) {
      openDock();
      return;
    }
    const pos = dockState.tabPos;
    if (pos) {
      const w = tab.offsetWidth || 32;
      const h = tab.offsetHeight || 96;
      const vw = hostWin.innerWidth || 375;
      const vh = hostWin.innerHeight || 667;
      const centerX = pos.x + w / 2;
      const x = centerX <= vw / 2 ? 0 : vw - w;
      const y = Math.max(4, Math.min(vh - h - 4, pos.y));
      dockState.tabPos = { x: Math.round(x), y: Math.round(y) };
      applyTabPosition();
      saveTabPos();
      syncDockUi();
    }
  };
  tab.addEventListener('pointerdown', down);
  tab.addEventListener('pointermove', move);
  tab.addEventListener('pointerup', up);
  tab.addEventListener('pointercancel', up);
  tab.addEventListener('pointerleave', (e) => {
    if (dragging && e.buttons === 0) up();
  });
}

function ensureDockDom() {
  if (!dockState.tab) {
    dockState.tabPos = loadTabPos();
    const tab = hostDoc.createElement('button');
    tab.id = 'st-status-dock-tab';
    tab.type = 'button';
    tab.title = '展开状态栏（可拖动到左/右边缘）';
    tab.innerHTML = '<span class="st-sd-tab-ico" data-icon=""></span><span class="st-sd-tab-label"></span>';
    tab.addEventListener('click', (e) => {
      if (e.detail && e.detail !== 0) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (dockState.dragSuppressClick) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      openDock();
    });
    (hostDoc.body || hostDoc.documentElement).appendChild(tab);
    dockState.tab = tab;
    installTabDrag(tab);
    applyTabPosition();
  }
  if (!dockState.scrim) {
    const scrim = hostDoc.createElement('div');
    scrim.id = 'st-status-dock-scrim';
    scrim.addEventListener('click', () => closeDock());
    (hostDoc.body || hostDoc.documentElement).appendChild(scrim);
    dockState.scrim = scrim;
  }
  if (!dockState.pane) {
    const pane = hostDoc.createElement('div');
    pane.id = 'st-status-dock-pane';
    pane.innerHTML = '<div class="st-sd-stack"></div><button type="button" class="st-sd-close" title="关闭" aria-label="关闭">✕</button>';
    pane.querySelector('.st-sd-close').addEventListener('click', () => closeDock());
    (hostDoc.body || hostDoc.documentElement).appendChild(pane);
    dockState.pane = pane;
    dockState.stack = pane.querySelector('.st-sd-stack');
  }
  if (!dockState.keyHandler) {
    dockState.keyHandler = (e) => {
      if (e && e.key === 'Escape' && dockState.open) closeDock();
    };
    try {
      hostDoc.addEventListener('keydown', dockState.keyHandler, true);
    } catch (e) {}
  }
  if (!dockState.resizeHandler) {
    dockState.resizeHandler = () => {
      if (dockState.tabPos) {
        const w = dockState.tab ? (dockState.tab.offsetWidth || 32) : 32;
        const h = dockState.tab ? (dockState.tab.offsetHeight || 96) : 96;
        const vw = hostWin.innerWidth || 375;
        const vh = hostWin.innerHeight || 667;
        const centerX = dockState.tabPos.x + w / 2;
        dockState.tabPos = {
          x: Math.round(centerX <= vw / 2 ? 0 : vw - w),
          y: Math.max(4, Math.min(vh - h - 4, dockState.tabPos.y)),
        };
        applyTabPosition();
        saveTabPos();
        syncDockUi();
      }
    };
    try {
      hostWin.addEventListener('resize', dockState.resizeHandler);
    } catch (e) {}
  }
}

function syncTabAppearance() {
  const tab = dockState.tab;
  if (!tab) return;
  tab.setAttribute('data-theme', dockTheme());
  const icon = tab.querySelector('.st-sd-tab-ico');
  const label = tab.querySelector('.st-sd-tab-label');
  if (icon && icon.getAttribute('data-icon') !== settings.tabIcon) {
    icon.setAttribute('data-icon', settings.tabIcon);
    icon.innerHTML = dockTabIcon();
  }
  if (label) label.textContent = settings.tabLabel || '状态栏';
  if (dockState.pane) {
    dockState.pane.setAttribute('data-theme', dockTheme());
    dockState.pane.style.setProperty('--sd-width', dockWidthPx() + 'px');
  }
}

function syncDockUi() {
  ensureDockDom();
  const enabled = !!settings.enabled;
  const dock = settings.mode === 'sidebar';
  const full = settings.size === 'fullscreen';
  const open = enabled && dockState.open;
  const pane = dockState.pane;
  const side = tabDockSide();
  syncTabAppearance();
  if (pane) {
    pane.classList.toggle('st-sd-off', !enabled);
    pane.classList.toggle('st-sd-dock', dock);
    pane.classList.toggle('st-sd-float', !dock);
    pane.classList.toggle('st-sd-full', full);
    const sideChanged = dock && dockState.lastDockSide !== side;
    if (sideChanged && !open) {
      const prevT = pane.style.transition;
      pane.style.transition = 'none';
      pane.classList.toggle('st-sd-right', side === 'right');
      void pane.offsetWidth;
      pane.style.transition = prevT;
    } else {
      pane.classList.toggle('st-sd-right', dock && side === 'right');
    }
    if (dock) dockState.lastDockSide = side;
    pane.classList.toggle('show', open);
  }
  if (dockState.scrim) {
    dockState.scrim.classList.toggle('show', open && !dock && !full);
  }
  if (dockState.tab) {
    dockState.tab.classList.toggle('show', enabled && dock && !open);
  }
  updateTabSide();
}

/* ---- 隐藏正文原状态栏的 CSS ---- */
function updateHideCss() {
  const el = hostDoc.getElementById(STYLE_ID);
  if (!el) return;
  const css = buildHideCss();
  if (dockState.hideCss === css) return;
  dockState.hideCss = css;
  el.textContent = PANEL_CSS + DOCK_CSS + css;
}

/* ---- 渲染（双缓冲 iframe，避免闪烁） ---- */
function fitFrame(frame, item) {
  try {
    const d = frame.contentDocument;
    if (!d || !d.body) return;
    const h = Math.max(24, Math.ceil(d.body.scrollHeight + 2));
    frame.style.height = h + 'px';
  } catch (e) {}
}

function watchFrameResize(frame, item) {
  try {
    if (item.ro) {
      try { item.ro.disconnect(); } catch (e) {}
      item.ro = null;
    }
    const d = frame.contentDocument;
    if (!d || !d.body) return;
    const RO = hostWin.ResizeObserver || (typeof ResizeObserver !== 'undefined' ? ResizeObserver : null);
    if (!RO) return;
    item.ro = new RO(() => {
      const run = () => {
        if (dockState.items[item.name] === item) fitFrame(frame, item);
      };
      try {
        if (typeof hostWin.requestAnimationFrame === 'function') hostWin.requestAnimationFrame(run);
        else later(run, 30);
      } catch (e) {
        later(run, 30);
      }
    });
    item.ro.observe(d.body);
  } catch (e) {}
}

function createFrame(item, doc, isSwap) {
  const frame = hostDoc.createElement('iframe');
  frame.className = 'st-sd-frame';
  frame.setAttribute('allowtransparency', 'true');
  if (isSwap) {
    frame.style.position = 'absolute';
    frame.style.left = '0';
    frame.style.top = '0';
    frame.style.width = '100%';
    frame.style.visibility = 'hidden';
  }
  let done = false;
  frame.addEventListener('load', () => {
    if (done) return;
    done = true;
    fitFrame(frame, item);
    if (isSwap) {
      const old = item.frame;
      item.frame = frame;
      frame.style.position = '';
      frame.style.left = '';
      frame.style.top = '';
      frame.style.width = '';
      frame.style.visibility = '';
      if (old && old.parentNode === item.wrap) {
        try { old.parentNode.removeChild(old); } catch (e) {}
      }
    } else {
      item.frame = frame;
    }
    watchFrameResize(frame, item);
    later(() => {
      if (dockState.items[item.name] === item) fitFrame(frame, item);
    }, 450);
  });
  item.wrap.appendChild(frame);
  frame.srcdoc = doc;
}

function removeItem(name) {
  const item = dockState.items[name];
  if (!item) return;
  try { if (item.ro) item.ro.disconnect(); } catch (e) {}
  try { if (item.wrap && item.wrap.parentNode) item.wrap.parentNode.removeChild(item.wrap); } catch (e) {}
  delete dockState.items[name];
}

function renderDock() {
  ensureDockDom();
  const stack = dockState.stack;
  if (!stack) return;
  const selected = settings.enabled ? selectedCandidates() : [];
  const names = selected.map((c) => c.name);
  Object.keys(dockState.items).forEach((n) => {
    if (names.indexOf(n) < 0) removeItem(n);
  });
  if (!selected.length) {
    Object.keys(dockState.items).forEach((n) => removeItem(n));
    let hint = stack.querySelector('.st-sd-empty-hint');
    if (!hint) {
      hint = hostDoc.createElement('div');
      hint.className = 'st-sd-empty-hint';
      stack.appendChild(hint);
    }
    hint.textContent = settings.enabled
      ? '还没有选择状态栏来源：打开魔法棒菜单 →「状态栏侧边栏」，在设置面板里勾选角色卡的状态栏正则。'
      : '状态栏侧边栏已关闭。';
    return;
  }
  const oldHint = stack.querySelector('.st-sd-empty-hint');
  if (oldHint) oldHint.remove();
  const snapshot = buildSnapshot();
  selected.forEach((cand) => {
    const html = renderSourceHtml(cand, snapshot);
    let item = dockState.items[cand.name];
    if (!item) {
      const wrap = hostDoc.createElement('div');
      wrap.className = 'st-sd-item';
      wrap.setAttribute('data-src', cand.name);
      stack.appendChild(wrap);
      item = { name: cand.name, wrap: wrap, frame: null, html: '', ro: null };
      dockState.items[cand.name] = item;
    }
    if (!html) {
      if (item.html === '__empty__') return;
      item.html = '__empty__';
      if (item.frame) {
        try { item.frame.remove(); } catch (e) {}
        item.frame = null;
      }
      let hint = item.wrap.querySelector('.st-sd-empty-hint');
      if (!hint) {
        hint = hostDoc.createElement('div');
        hint.className = 'st-sd-empty-hint';
        item.wrap.appendChild(hint);
      }
      hint.textContent = '「' + cand.name + '」在本楼没有匹配到占位符（且模板依赖捕获组），暂时无法显示。';
      return;
    }
    if (item.html === html && item.frame) return;
    const prevHint = item.wrap.querySelector('.st-sd-empty-hint');
    if (prevHint) prevHint.remove();
    item.html = html;
    const doc = buildSourceDoc(html, snapshot);
    if (!item.frame) createFrame(item, doc, false);
    else createFrame(item, doc, true);
  });
}

function scheduleDockRefresh(delay) {
  if (disposed) return;
  if (dockState.refreshTimer) clearLater(dockState.refreshTimer);
  dockState.refreshTimer = later(() => {
    dockState.refreshTimer = 0;
    if (!settings.enabled) return;
    updateHideCss();
    if (dockState.open) renderDock();
    if (panelEl && panelEl.classList.contains('show')) renderSourceList();
  }, typeof delay === 'number' ? delay : 450);
}

function openDock() {
  if (!settings.enabled) {
    toast('info', '状态栏侧边栏未启用');
    return;
  }
  ensureDockDom();
  dockState.open = true;
  syncDockUi();
  renderDock();
}

function closeDock() {
  if (!dockState.open) return;
  dockState.open = false;
  syncDockUi();
}

function toggleDock() {
  if (dockState.open) closeDock();
  else openDock();
}

/* ---- 斜杠命令 /状态栏 ---- */
function registerDockCommand() {
  if (dockState.slashRegistered) return;
  const ctx = getCtx();
  const parser = ctx && ctx.SlashCommandParser;
  const Cmd = ctx && ctx.SlashCommand;
  if (!parser || !Cmd) return;
  try {
    const callback = async () => {
      if (!settings.enabled) {
        toast('info', '状态栏侧边栏未启用');
        return '';
      }
      toggleDock();
      return '';
    };
    let cmd = null;
    if (typeof Cmd.fromProps === 'function') {
      cmd = Cmd.fromProps({
        name: DOCK_SLASH,
        callback: callback,
        unnamedArgumentList: [],
        namedArgumentList: [],
        helpString: '调出/收起状态栏侧边栏面板',
        returns: 'nothing',
      });
    } else {
      cmd = new Cmd(DOCK_SLASH, callback, [], [], '调出/收起状态栏侧边栏面板', 'nothing');
    }
    if (typeof parser.addCommandObject === 'function') parser.addCommandObject(cmd);
    dockState.slashRegistered = true;
    dockState.slashParser = parser;
  } catch (e) {
    console.warn('[ST-StatusDock] 注册斜杠命令失败', e);
  }
}

function unregisterDockCommand() {
  const parser = dockState.slashParser || (getCtx() && getCtx().SlashCommandParser);
  if (!dockState.slashRegistered || !parser) return;
  try {
    if (typeof parser.removeCommandObject === 'function') parser.removeCommandObject(DOCK_SLASH);
    else if (parser.commands && typeof parser.commands.delete === 'function') parser.commands.delete(DOCK_SLASH);
  } catch (e) {}
  dockState.slashRegistered = false;
}

/* ---- 酒馆事件 ---- */
const tavernHandlers = [];
function hookTavernEvent(name, fn) {
  try {
    if (typeof eventOn !== 'function') return;
    let ev = name;
    if (typeof tavern_events !== 'undefined' && tavern_events && tavern_events[name]) ev = tavern_events[name];
    const wrapped = function () {
      if (disposed) return;
      try {
        return fn.apply(null, arguments);
      } catch (e) {}
    };
    eventOn(ev, wrapped);
    tavernHandlers.push([ev, wrapped]);
  } catch (e) {}
}

function unhookTavernEvents() {
  try {
    if (typeof eventRemoveListener !== 'function') return;
    tavernHandlers.forEach(([ev, fn]) => eventRemoveListener(ev, fn));
  } catch (e) {}
  tavernHandlers.length = 0;
}

function initDock() {
  const refresh = () => scheduleDockRefresh(450);
  hookTavernEvent('MESSAGE_RECEIVED', refresh);
  hookTavernEvent('MESSAGE_EDITED', refresh);
  hookTavernEvent('MESSAGE_SWIPED', refresh);
  hookTavernEvent('MESSAGE_DELETED', refresh);
  hookTavernEvent('mag_variable_update_ended', refresh);
  hookTavernEvent('CHAT_CHANGED', () => {
    closeDock();
    scheduleDockRefresh(600);
    syncSourceRegexes();
  });
}

function applyDockSetting() {
  ensureDockDom();
  updateHideCss();
  if (settings.enabled) {
    registerDockCommand();
  } else {
    closeDock();
    unregisterDockCommand();
  }
  syncDockUi();
  if (settings.enabled && dockState.open) renderDock();
}
