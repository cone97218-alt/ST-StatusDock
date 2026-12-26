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
  theme: 'auto',        // auto | dark | parchment | teal
  hideInChat: true,
};
const BOOL_KEYS = ['enabled', 'hideInChat'];
const TEXT_KEYS = ['panelWidth', 'tabLabel', 'tabIcon', 'theme'];
let settings = Object.assign({}, DEFAULT_SETTINGS);

let settingsFirstRun = false;
function loadSettings() {
  let obj = null;
  try {
    const raw = hostWin.localStorage.getItem(LS_KEY);
    settingsFirstRun = !raw;
    obj = raw ? JSON.parse(raw) : null;
  } catch (e) {
    obj = null;
  }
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
  if (['panel', 'book', 'feather', 'star', 'spark', 'moon', 'lotus', 'leaf', 'wave', 'compass', 'diamond', 'menu'].indexOf(settings.tabIcon) < 0) settings.tabIcon = 'panel';
  if (['auto', 'starry', 'sunflowers', 'waterlilies', 'waterlilypond', 'blossom', 'poppy', 'wheat', 'cliffwalk', 'parliament', 'qianli', 'mucha', 'wave'].indexOf(settings.theme) < 0) settings.theme = 'auto';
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
