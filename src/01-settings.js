/* ================= 设置存取 ================= */
const DEFAULT_SETTINGS = {
  enabled: true,
  sources: [],
  mode: 'sidebar',      // sidebar | command
  size: 'window',       // window | fullscreen
  panelWidth: '400',
  tabLabel: '状态栏',
  tabLabels: {},
  tabIcon: 'panel',     // panel | star | diamond | menu | spark
  theme: 'auto',        // auto | starry | sunflowers | ...
  hideInChat: true,
  expandAll: false,    // 状态栏里默认折叠的内容自动展开
  unlockHeight: false, // 解除状态栏固定高度限制，让它自然撑开、由侧边栏滚动
  panelTheme: 'dark',   // dark | light（设置面板自身的日/夜外观）
  folds: { sources: true, display: false, look: false }, // 设置面板各分区展开状态（true = 展开）；默认只展开「状态栏来源」
};
const TAB_ICON_LIST = [
  { id: 'panel', name: '面板' },
  { id: 'book', name: '书页' },
  { id: 'feather', name: '羽毛笔' },
  { id: 'star', name: '星芒' },
  { id: 'spark', name: '火花' },
  { id: 'moon', name: '月牙' },
  { id: 'lotus', name: '莲花' },
  { id: 'leaf', name: '叶片' },
  { id: 'wave', name: '浪花' },
  { id: 'compass', name: '罗盘' },
  { id: 'diamond', name: '菱形' },
  { id: 'menu', name: '三条' },
];
const THEME_LIST = [
  { id: 'auto', name: '跟随酒馆主题', sub: '随酒馆配色自动适配' },
  { id: 'starry', name: '星月夜', sub: '梵高' },
  { id: 'sunflowers', name: '向日葵', sub: '梵高' },
  { id: 'waterlilies', name: '睡莲', sub: '莫奈' },
  { id: 'waterlilypond', name: '睡莲池', sub: '莫奈' },
  { id: 'blossom', name: '春日杏花', sub: '莫奈' },
  { id: 'poppy', name: '罂粟花田', sub: '莫奈' },
  { id: 'wheat', name: '干草堆·夏末', sub: '莫奈' },
  { id: 'cliffwalk', name: '普尔维尔悬崖', sub: '莫奈' },
  { id: 'parliament', name: '国会大厦·雾', sub: '莫奈' },
  { id: 'qianli', name: '千里江山', sub: '青绿山水' },
  { id: 'mucha', name: '穆夏', sub: '新艺术' },
  { id: 'wave', name: '神奈川冲浪', sub: '浮世绘' },
];
const BOOL_KEYS = ['enabled', 'hideInChat', 'expandAll', 'unlockHeight'];
const TEXT_KEYS = ['panelWidth', 'tabLabel', 'tabIcon', 'theme', 'panelTheme'];
const FOLD_KEYS = ['sources', 'display', 'look'];
let settings = Object.assign({}, DEFAULT_SETTINGS);

let settingsFirstRun = false;
let sourcesAutoV = 0; // 本地记录里「自动推荐」规则版本；<3 表示旧版自动推荐（曾把大段 HTML 正则全当状态栏，或曾被误清空），进入角色卡拿到正则后重选一次
const SOURCES_AUTO_V = 3;
function loadSettings() {
  let obj = null;
  try {
    const raw = hostWin.localStorage.getItem(LS_KEY);
    settingsFirstRun = !raw;
    obj = raw ? JSON.parse(raw) : null;
  } catch (e) {
    obj = null;
  }
  sourcesAutoV = obj && typeof obj.sourcesAutoV === 'number' ? obj.sourcesAutoV : 0;
  settings = Object.assign({}, DEFAULT_SETTINGS, obj && typeof obj === 'object' ? obj : {});
  BOOL_KEYS.forEach((k) => {
    settings[k] = settings[k] !== false;
  });
  TEXT_KEYS.forEach((k) => {
    settings[k] = typeof settings[k] === 'string' ? settings[k] : String(DEFAULT_SETTINGS[k] || '');
  });
  settings.sources = Array.isArray(settings.sources) ? settings.sources.map(String) : [];
  if (!settings.tabLabels || typeof settings.tabLabels !== 'object' || Array.isArray(settings.tabLabels)) settings.tabLabels = {};
  const cleanLabels = {};
  Object.keys(settings.tabLabels).forEach((k) => {
    const v = settings.tabLabels[k];
    if (typeof v === 'string' && v.trim()) cleanLabels[String(k)] = v.trim().slice(0, 10);
  });
  settings.tabLabels = cleanLabels;
  if (settings.mode !== 'sidebar' && settings.mode !== 'command') settings.mode = 'sidebar';
  if (settings.size !== 'window' && settings.size !== 'fullscreen') settings.size = 'window';
  if (!TAB_ICON_LIST.some((t) => t.id === settings.tabIcon)) settings.tabIcon = 'panel';
  if (!THEME_LIST.some((t) => t.id === settings.theme)) settings.theme = 'auto';
  if (settings.panelTheme !== 'light' && settings.panelTheme !== 'dark') settings.panelTheme = 'dark';
  {
    const src = obj && obj.folds && typeof obj.folds === 'object' && !Array.isArray(obj.folds) ? obj.folds : {};
    const folds = {};
    FOLD_KEYS.forEach((k) => {
      folds[k] = typeof src[k] === 'boolean' ? src[k] : DEFAULT_SETTINGS.folds[k];
    });
    settings.folds = folds;
  }
  const w = parseInt(settings.panelWidth, 10);
  if (!isFinite(w)) settings.panelWidth = '400';
  else settings.panelWidth = String(Math.max(300, Math.min(620, w)));
  if (!settings.tabLabel) settings.tabLabel = '状态栏';
  settings.tabLabel = String(settings.tabLabel).slice(0, 10);
  return settings;
}

function saveSettings() {
  try {
    const out = {};
    BOOL_KEYS.concat(TEXT_KEYS).forEach((k) => {
      out[k] = settings[k];
    });
    out.sources = settings.sources.slice();
    out.tabLabels = Object.assign({}, settings.tabLabels || {});
    out.folds = Object.assign({}, settings.folds || {});
    out.sourcesAutoV = sourcesAutoV;
    out.mode = settings.mode;
    out.size = settings.size;
    hostWin.localStorage.setItem(LS_KEY, JSON.stringify(out));
  } catch (e) {}
}

function setSetting(key, value) {
  if (!(key in DEFAULT_SETTINGS)) return;
  settings[key] = !!value;
  saveSettings();
  applyAll();
}

function setSettingValue(key, value) {
  if (!(key in DEFAULT_SETTINGS)) return;
  settings[key] = String(value == null ? '' : value);
  saveSettings();
  applyAll();
}
