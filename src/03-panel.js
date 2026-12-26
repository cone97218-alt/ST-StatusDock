/* ================= 设置面板（魔法棒菜单单入口） ================= */
const PANEL_CSS = `
#st-status-dock-panel { position: fixed; inset: 0; z-index: 2147483600; display: none; align-items: center; justify-content: center; padding: 14px; background: rgba(10,8,6,.55); backdrop-filter: blur(3px); font-family: "Noto Serif SC","Songti SC","PingFang SC","Microsoft YaHei",serif; }
#st-status-dock-panel.show { display: flex; }
#st-status-dock-panel .st-sd-card { width: min(100%, 440px); max-height: 88vh; overflow: auto; background: #f4ecd9; color: #3c3224; border: 1px solid #a78a57; border-radius: 6px; box-shadow: 0 18px 50px rgba(0,0,0,.5), inset 0 0 0 3px rgba(255,255,255,.35); }
#st-status-dock-panel .st-sd-head { position: sticky; top: 0; z-index: 2; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 11px 14px; background: linear-gradient(90deg,#30473a,#47634f 52%,#334a3c); color: #f4ebd6; border-bottom: 1px solid #9b8458; }
#st-status-dock-panel .st-sd-title { font-size: 14px; font-weight: 700; letter-spacing: 1px; display: flex; align-items: baseline; gap: 8px; }
#st-status-dock-panel .st-sd-ver { font-size: 11px; font-weight: 400; opacity: .75; font-family: ui-monospace,Consolas,monospace; letter-spacing: 0; }
#st-status-dock-panel .st-sd-x { border: 0; background: transparent; color: #f4ebd6; font-size: 20px; line-height: 1; cursor: pointer; padding: 0 4px; }
#st-status-dock-panel .st-sd-body { padding: 4px 14px 2px; }
#st-status-dock-panel .st-sd-row { display: flex; align-items: center; gap: 12px; padding: 10px 0; border-bottom: 1px dashed #cfba8f; }
#st-status-dock-panel .st-sd-info { flex: 1 1 auto; min-width: 0; }
#st-status-dock-panel .st-sd-name { font-size: 13.5px; font-weight: 700; color: #33463a; }
#st-status-dock-panel .st-sd-desc { margin-top: 3px; font-size: 11.5px; line-height: 1.55; color: #746348; }
#st-status-dock-panel .st-sd-sw { position: relative; flex: 0 0 42px; width: 42px; height: 24px; border-radius: 999px; border: 1px solid #b39a6b; background: #d8c8a6; cursor: pointer; transition: background .16s ease, border-color .16s ease; padding: 0; }
#st-status-dock-panel .st-sd-sw::after { content: ""; position: absolute; top: 2px; left: 2px; width: 18px; height: 18px; border-radius: 50%; background: #faf4e6; box-shadow: 0 1px 3px rgba(0,0,0,.35); transition: transform .16s ease; }
#st-status-dock-panel .st-sd-sw.on { background: #3d5a48; border-color: #2e4536; }
#st-status-dock-panel .st-sd-sw.on::after { transform: translateX(18px); }
#st-status-dock-panel .st-sd-block { padding: 10px 0; border-bottom: 1px dashed #cfba8f; }
#st-status-dock-panel .st-sd-block:last-child { border-bottom: 0; }
#st-status-dock-panel .st-sd-label { display: block; font-size: 12.5px; font-weight: 700; color: #33463a; margin-bottom: 5px; }
#st-status-dock-panel .st-sd-hint { font-size: 11px; line-height: 1.65; color: #746348; margin-top: 4px; }
#st-status-dock-panel .st-sd-hint b { color: #33463a; }
#st-status-dock-panel .st-sd-seg { display: inline-flex; margin-top: 2px; border: 1px solid #b39a6b; border-radius: 5px; overflow: hidden; background: #faf4e6; }
#st-status-dock-panel .st-sd-seg button { border: 0; border-right: 1px solid #d4c19a; background: transparent; color: #4d4130; font: inherit; font-size: 12.5px; padding: 6px 14px; cursor: pointer; }
#st-status-dock-panel .st-sd-seg button:last-child { border-right: 0; }
#st-status-dock-panel .st-sd-seg button.on { background: #3d5a48; color: #f4ebd6; }
#st-status-dock-panel select, #st-status-dock-panel textarea, #st-status-dock-panel input[type=text] { width: 100%; box-sizing: border-box; border: 1px solid #b39a6b; border-radius: 4px; background-color: #faf4e6; color: #3c3224; font: inherit; font-size: 12.5px; padding: 6px 8px; }
#st-status-dock-panel select.st-sd-select { appearance: none; -webkit-appearance: none; -moz-appearance: none; height: 34px; padding: 0 32px 0 11px; border: 1px solid #b39a6b; border-radius: 5px; background-color: #faf4e6; background-image: url("data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 8' fill='none' stroke='%233d5a48' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M1 1.5l5 5 5-5'/%3E%3C/svg%3E"); background-repeat: no-repeat; background-position: right 11px center; background-size: 11px 8px; color: #33463a; font: inherit; font-size: 13px; font-weight: 700; letter-spacing: .3px; cursor: pointer; box-shadow: inset 0 1px 0 rgba(255,255,255,.65), 0 1px 2px rgba(80,60,30,.08); }
#st-status-dock-panel select.st-sd-select:hover { border-color: #8a7040; background-color: #f6eedb; }
#st-status-dock-panel select.st-sd-select:focus { outline: none; border-color: #3d5a48; box-shadow: 0 0 0 2px rgba(61,90,72,.22); }
#st-status-dock-panel .st-sd-src-list { display: flex; flex-direction: column; gap: 5px; margin-top: 6px; max-height: 190px; overflow: auto; }
#st-status-dock-panel .st-sd-src { display: flex; align-items: flex-start; gap: 8px; padding: 7px 9px; border: 1px solid #d4c19a; border-radius: 5px; background: #faf4e6; cursor: pointer; }
#st-status-dock-panel .st-sd-src:hover { border-color: #b39a6b; }
#st-status-dock-panel .st-sd-src input { margin: 2px 0 0; accent-color: #3d5a48; flex: 0 0 auto; }
#st-status-dock-panel .st-sd-src-main { flex: 1 1 auto; min-width: 0; }
#st-status-dock-panel .st-sd-src-name { font-size: 12.5px; font-weight: 700; color: #33463a; word-break: break-all; }
#st-status-dock-panel .st-sd-src-meta { margin-top: 2px; font-size: 11px; color: #746348; line-height: 1.5; word-break: break-all; }
#st-status-dock-panel .st-sd-tag { display: inline-block; margin-left: 5px; padding: 0 5px; border-radius: 999px; font-size: 10px; font-weight: 400; border: 1px solid #b39a6b; color: #6b5a3e; vertical-align: 1px; }
#st-status-dock-panel .st-sd-tag.auto { border-color: #3d5a48; color: #2e4536; background: rgba(61,90,72,.1); }
#st-status-dock-panel .st-sd-empty { padding: 9px 2px; font-size: 12px; color: #746348; line-height: 1.6; }
#st-status-dock-panel .st-sd-foot { display: flex; justify-content: flex-end; gap: 8px; padding: 10px 14px 13px; }
#st-status-dock-panel .st-sd-btn { border: 1px solid #b39a6b; background: #faf4e6; color: #3c3224; border-radius: 4px; padding: 6px 14px; font: inherit; font-size: 12.5px; cursor: pointer; }
#st-status-dock-panel .st-sd-btn.primary { background: #3d5a48; border-color: #2e4536; color: #f4ebd6; }
#st-status-dock-panel .st-sd-btn:disabled { opacity: .6; cursor: default; }
#st-status-dock-panel .st-sd-btn.small { padding: 4px 9px; font-size: 11.5px; }
`;

const MENU_SETTINGS_ID = 'st-status-dock-menu';
const MENU_IDS = [MENU_SETTINGS_ID];

let panelEl = null;
let menuObserver = null;
let menuRetry = 0;

function onPanelKey(e) {
  if (e && e.key === 'Escape' && panelEl && panelEl.classList.contains('show')) closePanel();
}

function sourceMetaText(c) {
  const bits = [];
  bits.push('长度 ' + c.len);
  bits.push(c.fullDoc ? '整页 HTML' : (c.selector ? '内联 HTML（' + c.selector + '）' : '无根选择器'));
  if (c.strategy === 'disable') bits.push(c.findHasGroups ? '隐藏方式：停用原正则 + 隐藏占位符（匹配含捕获组，注意）' : '隐藏方式：停用原正则 + 隐藏占位符');
  else bits.push('隐藏方式：正文 CSS 隐藏');
  return bits.join(' · ');
}

function renderSourceList() {
  if (!panelEl) return;
  const box = panelEl.querySelector('#st-sd-src-list');
  if (!box) return;
  const cands = getCandidates();
  if (!cands.length) {
    box.innerHTML = '<div class="st-sd-empty">当前角色卡没有找到可用的显示层正则。请确认已经导入角色卡，并且状态栏正则处于启用状态。</div>';
    return;
  }
  const sel = settings.sources || [];
  let html = '';
  cands.forEach((c) => {
    const checked = sel.indexOf(c.name) >= 0;
    html += '<label class="st-sd-src">' +
      '<input type="checkbox" data-src="' + escHtml(c.name) + '"' + (checked ? ' checked' : '') + '>' +
      '<span class="st-sd-src-main">' +
        '<span class="st-sd-src-name">' + escHtml(c.name) + (c.suggested ? '<span class="st-sd-tag auto">推荐</span>' : '') + (!c.enabled && !checked ? '<span class="st-sd-tag">当前停用</span>' : '') + '</span>' +
        '<span class="st-sd-src-meta">' + escHtml(sourceMetaText(c)) + '</span>' +
      '</span>' +
    '</label>';
  });
  box.innerHTML = html;
}

function syncPanel() {
  if (!panelEl) return;
  panelEl.querySelectorAll('.st-sd-sw').forEach((sw) => {
    const k = sw.getAttribute('data-key');
    const on = !!settings[k];
    sw.classList.toggle('on', on);
    sw.setAttribute('aria-checked', on ? 'true' : 'false');
  });
  panelEl.querySelectorAll('.st-sd-seg button').forEach((btn) => {
    const opt = btn.getAttribute('data-opt');
    const val = btn.getAttribute('data-val');
    btn.classList.toggle('on', settings[opt] === val);
  });
  const labelInp = panelEl.querySelector('#st-sd-tab-label');
  if (labelInp && hostDoc.activeElement !== labelInp) labelInp.value = currentTabLabel();
  const widthInp = panelEl.querySelector('#st-sd-panel-width');
  const widthVal = panelEl.querySelector('#st-sd-panel-width-val');
  if (widthVal) widthVal.textContent = settings.panelWidth + 'px';
  if (widthInp && hostDoc.activeElement !== widthInp) widthInp.value = settings.panelWidth;
  const iconSel = panelEl.querySelector('#st-sd-tab-icon');
  if (iconSel) iconSel.value = settings.tabIcon;
  const themeSel = panelEl.querySelector('#st-sd-theme');
  if (themeSel) themeSel.value = settings.theme;
}

function ensurePanel() {
  if (panelEl && panelEl.isConnected) return panelEl;
  const el = hostDoc.createElement('div');
  el.id = 'st-status-dock-panel';
  el.innerHTML =
    '<div class="st-sd-card" role="dialog" aria-modal="true" aria-label="状态栏侧边栏设置">' +
      '<div class="st-sd-head">' +
        '<div class="st-sd-title">状态栏侧边栏 <span class="st-sd-ver">v' + VERSION + '</span></div>' +
        '<button type="button" class="st-sd-x" data-act="close" aria-label="关闭">×</button>' +
      '</div>' +
      '<div class="st-sd-body">' +
        '<div class="st-sd-row">' +
          '<div class="st-sd-info"><div class="st-sd-name">启用状态栏侧边栏</div><div class="st-sd-desc">把角色卡里的正则型状态栏从正文楼层抽出来，收进可拖拽的侧边栏/面板里显示。</div></div>' +
          '<button type="button" class="st-sd-sw" data-key="enabled" role="switch" aria-label="启用"></button>' +
        '</div>' +
        '<div class="st-sd-block">' +
          '<div class="st-sd-label">状态栏来源（勾选当前角色卡里的显示层正则）</div>' +
          '<div class="st-sd-src-list" id="st-sd-src-list"></div>' +
          '<div style="display:flex;justify-content:flex-end;margin-top:6px"><button type="button" class="st-sd-btn small" data-act="refresh-src">刷新列表</button></div>' +
          '<div class="st-sd-hint">会自动推荐名字/内容像状态栏的正则；勾选多个时在面板里纵向堆叠显示。整页 HTML 状态栏会停用原正则并加一条隐藏占位符正则；内联 HTML 状态栏保留原正则，只在正文里用 CSS 隐藏。</div>' +
        '</div>' +
        '<div class="st-sd-row">' +
          '<div class="st-sd-info"><div class="st-sd-name">隐藏正文里的原状态栏</div><div class="st-sd-desc">关闭后正文里原来的状态栏会照常显示（侧边栏仍会渲染）。</div></div>' +
          '<button type="button" class="st-sd-sw" data-key="hideInChat" role="switch" aria-label="隐藏正文里的原状态栏"></button>' +
        '</div>' +
        '<div class="st-sd-block">' +
          '<div class="st-sd-label">调出方式</div>' +
          '<div class="st-sd-seg">' +
            '<button type="button" data-opt="mode" data-val="sidebar">侧边栏</button>' +
            '<button type="button" data-opt="mode" data-val="command">斜杠命令</button>' +
          '</div>' +
          '<div class="st-sd-hint">侧边栏：屏幕边缘的可拖拽小标签（默认贴左隐藏，点一下展开，可拖到左/右边缘，松手自动吸附）。<br>斜杠命令：输入框发 <b>/状态栏</b> 调出/收起面板。</div>' +
          '<div class="st-sd-label" style="margin-top:10px">面板尺寸</div>' +
          '<div class="st-sd-seg">' +
            '<button type="button" data-opt="size" data-val="window">窗口</button>' +
            '<button type="button" data-opt="size" data-val="fullscreen">全屏</button>' +
          '</div>' +
          '<div class="st-sd-label" style="margin-top:10px">面板宽度 <span id="st-sd-panel-width-val">400px</span></div>' +
          '<input type="range" id="st-sd-panel-width" min="300" max="620" step="10" value="400" style="width:100%;accent-color:#3d5a48">' +
        '</div>' +
        '<div class="st-sd-block">' +
          '<div class="st-sd-label">侧边标签外观</div>' +
          '<div style="display:flex;gap:10px">' +
            '<div style="flex:1 1 50%;min-width:0"><div class="st-sd-hint" style="margin:0 0 4px">标签文字（按当前角色卡单独保存）</div><input type="text" id="st-sd-tab-label" maxlength="10" placeholder="状态栏"></div>' +
            '<div style="flex:1 1 50%;min-width:0"><div class="st-sd-hint" style="margin:0 0 4px">标签图标</div><select id="st-sd-tab-icon" class="st-sd-select">' +
              '<option value="panel">面板</option>' +
              '<option value="book">书页</option>' +
              '<option value="feather">羽毛笔</option>' +
              '<option value="star">星芒</option>' +
              '<option value="spark">火花</option>' +
              '<option value="moon">月牙</option>' +
              '<option value="lotus">莲花</option>' +
              '<option value="leaf">叶片</option>' +
              '<option value="wave">浪花</option>' +
              '<option value="compass">罗盘</option>' +
              '<option value="diamond">菱形</option>' +
              '<option value="menu">三条</option>' +
            '</select></div>' +
          '</div>' +
          '<div class="st-sd-label" style="margin-top:10px">标签主题</div>' +
          '<select id="st-sd-theme" class="st-sd-select">' +
            '<option value="auto">跟随酒馆主题</option>' +
            '<option value="starry">星月夜 · 梵高</option>' +
            '<option value="sunflowers">向日葵 · 梵高</option>' +
            '<option value="waterlilies">睡莲 · 莫奈</option>' +
            '<option value="waterlilypond">睡莲池 · 莫奈</option>' +
            '<option value="blossom">春日杏花 · 莫奈</option>' +
            '<option value="poppy">罂粟花田 · 莫奈</option>' +
            '<option value="wheat">干草堆·夏末 · 莫奈</option>' +
            '<option value="cliffwalk">普尔维尔悬崖 · 莫奈</option>' +
            '<option value="parliament">国会大厦·雾 · 莫奈</option>' +
            '<option value="qianli">千里江山 · 青绿山水</option>' +
            '<option value="mucha">穆夏 · 新艺术</option>' +
            '<option value="wave">神奈川冲浪 · 浮世绘</option>' +
          '</select>' +
          '<div class="st-sd-hint" style="margin-top:4px">标签文字按角色卡分别记住：给某张卡改名后，切到别的卡自动用它自己的名字，切回来再恢复。</div>' +
        '</div>' +
      '</div>' +
      '<div class="st-sd-foot">' +
        '<button type="button" class="st-sd-btn" data-act="update">检查更新</button>' +
        '<button type="button" class="st-sd-btn primary" data-act="close">完成</button>' +
      '</div>' +
    '</div>';

  el.addEventListener('click', (e) => {
    const t = e.target;
    if (t === el) {
      closePanel();
      return;
    }
    const sw = t && t.closest ? t.closest('.st-sd-sw') : null;
    if (sw) {
      const k = sw.getAttribute('data-key');
      setSetting(k, !settings[k]);
      syncPanel();
      return;
    }
    const seg = t && t.closest ? t.closest('.st-sd-seg button') : null;
    if (seg) {
      const opt = seg.getAttribute('data-opt');
      const val = seg.getAttribute('data-val');
      if (opt && val && settings[opt] !== val) {
        settings[opt] = val;
        saveSettings();
        applyDockSetting();
        syncPanel();
      }
      return;
    }
    const btn = t && t.closest ? t.closest('[data-act]') : null;
    if (!btn) return;
    const act = btn.getAttribute('data-act');
    if (act === 'close') closePanel();
    else if (act === 'update') doCheckUpdate(btn);
    else if (act === 'refresh-src') {
      renderSourceList();
      syncSourceRegexes();
      toast('info', '已刷新正则列表');
    }
  });

  el.addEventListener('change', (e) => {
    const t = e.target;
    if (!t) return;
    if (t.matches && t.matches('input[type=checkbox][data-src]')) {
      const name = t.getAttribute('data-src');
      const set = (settings.sources || []).slice();
      const i = set.indexOf(name);
      if (t.checked && i < 0) set.push(name);
      if (!t.checked && i >= 0) set.splice(i, 1);
      settings.sources = set;
      saveSettings();
      applyAll();
      renderSourceList();
      return;
    }
    if (t.id === 'st-sd-tab-icon') {
      settings.tabIcon = t.value;
      saveSettings();
      applyLook();
      return;
    }
    if (t.id === 'st-sd-theme') {
      settings.theme = t.value;
      saveSettings();
      applyLook();
      return;
    }
    if (t.id === 'st-sd-tab-label') {
      setCurrentTabLabel(t.value);
      applyLook();
      return;
    }
    if (t.id === 'st-sd-panel-width') {
      saveSettings();
      return;
    }
  });

  el.addEventListener('input', (e) => {
    const t = e.target;
    if (!t) return;
    if (t.id === 'st-sd-panel-width') {
      const v = el.querySelector('#st-sd-panel-width-val');
      if (v) v.textContent = t.value + 'px';
      settings.panelWidth = String(t.value);
      // 拖动时只改 CSS 变量，不触发正则同步/整页重排，保证跟手流畅
      if (dockState.pane) dockState.pane.style.setProperty('--sd-width', dockWidthPx() + 'px');
    }
  });

  (hostDoc.body || hostDoc.documentElement).appendChild(el);
  panelEl = el;
  try {
    hostDoc.addEventListener('keydown', onPanelKey, true);
  } catch (e) {}
  return el;
}

function openPanel() {
  ensurePanel();
  renderSourceList();
  syncPanel();
  panelEl.classList.add('show');
}

function closePanel() {
  if (panelEl) panelEl.classList.remove('show');
}

async function doCheckUpdate(btn) {
  const loader = hostWin.__ST_STATUS_DOCK_LOADER__;
  const fn = loader && typeof loader.forceUpdate === 'function' ? loader.forceUpdate : null;
  if (!fn) {
    toast('warning', '未通过热更新 Loader 加载，无法刷新');
    return;
  }
  try {
    if (btn) btn.disabled = true;
    toast('info', '正在检查更新…');
    const changed = await fn(true);
    toast(changed ? 'success' : 'info', changed ? '已更新到最新版' : '已是最新版本');
  } catch (e) {
    toast('error', '更新失败：' + ((e && e.message) || e));
  } finally {
    if (btn) btn.disabled = false;
  }
}

function mountMenuEntry() {
  const ensure = () => {
    const menu = hostDoc.getElementById('extensionsMenu');
    if (!menu) return false;
    if (hostDoc.getElementById(MENU_SETTINGS_ID)) return true;
    const item = hostDoc.createElement('div');
    item.id = MENU_SETTINGS_ID;
    item.className = 'list-group-item flex-container flexGap5 interactable';
    item.tabIndex = 0;
    item.setAttribute('role', 'button');
    item.title = '状态栏侧边栏设置';
    item.innerHTML = '<i class="fa-solid fa-table-columns extensionsMenuExtensionButton"></i><span>状态栏侧边栏</span>';
    const open = (e) => {
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }
      try {
        menu.style.display = 'none';
      } catch (err) {}
      openPanel();
    };
    item.addEventListener('click', open);
    item.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') open(e);
    });
    menu.insertBefore(item, menu.firstChild);
    return true;
  };
  ensure();
  try {
    const Obs = hostWin.MutationObserver || MutationObserver;
    if (Obs && hostDoc.body) {
      menuObserver = new Obs(() => {
        if (!hostDoc.getElementById(MENU_SETTINGS_ID) && hostDoc.getElementById('extensionsMenu')) ensure();
      });
      menuObserver.observe(hostDoc.body, { childList: true, subtree: true });
    }
  } catch (e) {}
  menuRetry = hostWin.setInterval(() => {
    if (disposed || ensure()) {
      try {
        hostWin.clearInterval(menuRetry);
      } catch (e) {}
      menuRetry = 0;
    }
  }, 900);
}
