/*! ST-StatusDock v0.2.0 | 通用状态栏侧边栏 | built 2026-12-26T18:39:06.672Z */
(function () {
'use strict';
const VERSION = "0.2.0";

/* ================= 00-base.js ================= */
/* ================= 基础环境 ================= */
const SLUG = 'ST-StatusDock';
const STYLE_ID = 'st-status-dock-style';
const LS_KEY = 'st-status-dock:settings:v1';
const LS_DISABLED = 'st-status-dock:disabled:v1';
const LS_TAB = 'st-status-dock:tab:v1';
const DOCK_PREFIX = 'st-status-dock';

const hostWin = (() => {
  try {
    if (window.parent && window.parent !== window && window.parent.document) return window.parent;
  } catch (e) {}
  return window;
})();
const hostDoc = hostWin.document;

let disposed = false;
const timers = new Set();

function later(fn, ms) {
  const t = hostWin.setTimeout(() => {
    timers.delete(t);
    if (!disposed) fn();
  }, ms);
  timers.add(t);
  return t;
}

function clearLater(t) {
  try {
    hostWin.clearTimeout(t);
  } catch (e) {}
  timers.delete(t);
}

function toast(type, msg) {
  try {
    const bag = hostWin.toastr;
    if (!bag) return;
    const fn = bag[type] || bag.info;
    if (typeof fn === 'function') fn.call(bag, String(msg), '状态栏侧边栏');
  } catch (e) {}
}

function escHtml(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function getCtx() {
  try {
    const st = hostWin.SillyTavern;
    return st && typeof st.getContext === 'function' ? st.getContext() : null;
  } catch (e) {
    return null;
  }
}

function lastAiMessageId() {
  try {
    const ctx = getCtx();
    if (ctx && Array.isArray(ctx.chat)) {
      for (let i = ctx.chat.length - 1; i >= 0; i--) {
        const m = ctx.chat[i];
        if (m && !m.is_user && !m.is_system) return i;
      }
      if (ctx.chat.length) return ctx.chat.length - 1;
    }
  } catch (e) {}
  try {
    return getLastMessageId();
  } catch (e) {
    return -1;
  }
}

function applyMacros(text) {
  const ctx = getCtx();
  let charName = '';
  let userName = '';
  try {
    if (ctx) {
      userName = String(ctx.name2 || '');
      charName = String(ctx.name1 || (ctx.characters && ctx.characters[ctx.characterId] && ctx.characters[ctx.characterId].name) || '');
    }
  } catch (e) {}
  return String(text || '')
    .replace(/\{\{\s*char\s*\}\}/gi, charName)
    .replace(/\{\{\s*user\s*\}\}/gi, userName);
}

/* ---- 角色卡正则读取 / 串行更新 ---- */
function getCharRegexes() {
  try {
    return getTavernRegexes({ type: 'character', name: 'current' }) || [];
  } catch (e) {
    return [];
  }
}

let regexUpdateChain = Promise.resolve();
function enqueueRegexUpdate(fn) {
  const run = regexUpdateChain.then(fn, fn);
  regexUpdateChain = run.catch(() => {});
  return run;
}

function readDisabledSet() {
  try {
    const raw = hostWin.localStorage.getItem(LS_DISABLED);
    const arr = raw ? JSON.parse(raw) : null;
    return Array.isArray(arr) ? arr.map(String) : [];
  } catch (e) {
    return [];
  }
}

function writeDisabledSet(arr) {
  try {
    hostWin.localStorage.setItem(LS_DISABLED, JSON.stringify(Array.from(new Set(arr.map(String)))));
  } catch (e) {}
}

function getCharMessagesSnapshot() {
  const out = [];
  let base = 0;
  try {
    const ctx = getCtx();
    const chat = ctx && Array.isArray(ctx.chat) ? ctx.chat : [];
    const start = Math.max(0, chat.length - 40);
    base = start;
    for (let i = start; i < chat.length; i++) {
      const m = chat[i] || {};
      out.push({
        message_id: i,
        role: m.is_user ? 'user' : (m.is_system ? 'system' : 'assistant'),
        name: String(m.name || ''),
        message: String(m.mes != null ? m.mes : (m.message != null ? m.message : '')),
        swipe_id: Number(m.swipe_id || 0),
      });
    }
  } catch (e) {}
  return { messages: out, base: base };
}

function buildSnapshot() {
  const id = lastAiMessageId();
  const addr = { type: 'message', message_id: id };
  let latest = null;
  try {
    if (typeof Mvu !== 'undefined' && Mvu && typeof Mvu.getMvuData === 'function') latest = Mvu.getMvuData(addr);
  } catch (e) {}
  if (!latest || !latest.stat_data) {
    try {
      latest = getVariables(addr);
    } catch (e) {}
  }
  if (!latest || !latest.stat_data) {
    try {
      latest = getAllVariables();
    } catch (e) {}
  }
  let all = null;
  try {
    all = getAllVariables();
  } catch (e) {}
  if (!all || !all.stat_data) all = latest || {};
  let chat = null;
  try {
    chat = getVariables({ type: 'chat' });
  } catch (e) {}
  const ms = getCharMessagesSnapshot();
  let raw = '';
  try {
    const hit = ms.messages.find((m) => m.message_id === id);
    if (hit) raw = hit.message;
  } catch (e) {}
  if (!raw) {
    try {
      const got = getChatMessages(id) || [];
      if (got[0]) raw = String(got[0].message || '');
    } catch (e) {}
  }
  return {
    currentId: id,
    lastId: id,
    latest: latest || {},
    all: all || {},
    chat: chat || {},
    messages: ms.messages,
    raw: raw,
    charName: (() => { try { const c = getCtx(); return String((c && c.name1) || ''); } catch (e) { return ''; } })(),
    userName: (() => { try { const c = getCtx(); return String((c && c.name2) || ''); } catch (e) { return ''; } })(),
  };
}

/* ---- iframe 内桥接 shim ---- */
function buildBridgeShim(snapshot) {
  const S = JSON.stringify(snapshot).replace(/</g, '\\u003c');
  return '<script>(function(){' +
    'var S=' + S + ';' +
    'var pending={},seq=0;' +
    'window.addEventListener("message",function(ev){var d=ev.data;if(!d||d.__stStatusDock!=="result")return;var p=pending[d.id];if(!p)return;delete pending[d.id];if(d.ok)p.resolve(d.result);else p.reject(new Error(d.error||"call failed"));});' +
    'function call(method,args){return new Promise(function(resolve,reject){var id="c"+(++seq);pending[id]={resolve:resolve,reject:reject};try{window.parent.postMessage({__stStatusDock:"call",id:id,method:method,args:args},"*");}catch(e){delete pending[id];reject(e);}});}' +
    'window.__stStatusDockSetSnapshot=function(n){S=n||{};};' +
    'window.getVariables=function(opt){opt=opt||{};if(opt.type==="chat")return S.chat||{};if(opt.type==="message"){var id=opt.message_id;if(id===undefined||id===null||id===-1||id===S.currentId||id===S.lastId)return S.latest||{};var arr=S.messages||[];for(var i=0;i<arr.length;i++){if(arr[i].message_id===id)return S.latest||{};}return S.latest||{};}return S.all||{};};' +
    'window.getAllVariables=function(){return S.all||{};};' +
    'window.getCurrentMessageId=function(){return S.currentId;};' +
    'window.getLastMessageId=function(){return S.lastId;};' +
    'window.getChatMessages=function(arg,opt){var arr=(S.messages||[]).slice();if(arg===undefined||arg===null||arg===""||arg===-1||arg==="latest")return arr.slice(-1);if(typeof arg==="number"){var hit=arr.filter(function(m){return m.message_id===arg;});return hit.length?hit:[arr[arr.length-1]].filter(Boolean);}var str=String(arg).replace(/\\{\\{lastMessageId\\}\\}/gi,String(S.lastId));var m=str.match(/^(-?\\d+)\\s*-\\s*(-?\\d+)$/);if(m){var a=Number(m[1]),b=Number(m[2]);if(a<0)a=Math.max(0,(S.lastId+1)+a);if(b<0)b=(S.lastId+1)+b;return arr.filter(function(x){return x.message_id>=a&&x.message_id<=b;});}return arr;};' +
    'window.setChatMessages=function(list,opt){return call("setChatMessages",[list||[],opt||{}]).then(function(){return true;});};' +
    'window.triggerSlash=function(cmd){return call("triggerSlash",[String(cmd)]);};' +
    'window.waitGlobalInitialized=function(){return Promise.resolve();};' +
    'window.eventOn=function(){};window.eventRemoveListener=function(){};window.eventOnce=function(){};' +
    'window.Mvu={events:{},getMvuData:function(opt){return window.getVariables(opt);},getCurrentMvuData:function(){return S.latest||{};},replaceMvuData:function(opt,data){return call("replaceMvuData",[opt||{},data||{}]).then(function(){return true;});},replaceCurrentMvuData:function(data){return window.Mvu.replaceMvuData({type:"message",message_id:S.currentId},data);}};' +
    'window.toastr={info:function(m,t){call("toast",["info",String(m||"")]).catch(function(){});},success:function(m,t){call("toast",["success",String(m||"")]).catch(function(){});},warning:function(m,t){call("toast",["warning",String(m||"")]).catch(function(){});},error:function(m,t){call("toast",["error",String(m||"")]).catch(function(){});}};' +
    'window.SillyTavern={getContext:function(){return {name1:S.charName||"",name2:S.userName||"",chat:(S.messages||[]).map(function(m){return {name:m.name,is_user:m.role==="user",is_system:m.role==="system",mes:m.message};})};}};' +
    '})();<\/script>';
}

let callBridgeInstalled = false;
let callBridgeHandler = null;
function installCallBridge() {
  if (callBridgeInstalled) return;
  callBridgeInstalled = true;
  callBridgeHandler = function (ev) {
    const d = ev && ev.data;
    if (!d || d.__stStatusDock !== 'call') return;
    const src = ev.source;
    const id = d.id;
    const method = d.method;
    const args = Array.isArray(d.args) ? d.args : [];
    const reply = (ok, payload) => {
      try {
        if (src && src.postMessage) {
          src.postMessage({ __stStatusDock: 'result', id: id, ok: ok, result: ok ? payload : undefined, error: ok ? undefined : String(payload) }, '*');
        }
      } catch (e) {}
    };
    try {
      if (method === 'triggerSlash') {
        if (typeof triggerSlash !== 'function') return reply(false, 'triggerSlash 不可用');
        Promise.resolve(triggerSlash(String(args[0] || ''))).then((res) => {
          reply(true, res);
          if (/^\s*\/(?:send|sendas|setinput)\b/i.test(String(args[0] || ''))) {
            later(() => closeDock(), 60);
          }
        }, (err) => reply(false, (err && err.message) || err));
        return;
      }
      if (method === 'toast') {
        toast(String(args[0] || 'info'), String(args[1] || ''));
        return reply(true, null);
      }
      if (method === 'setChatMessages') {
        if (typeof setChatMessages !== 'function') return reply(false, 'setChatMessages 不可用');
        Promise.resolve(setChatMessages(args[0] || [], args[1] || {})).then(() => {
          reply(true, true);
          scheduleDockRefresh(500);
        }, (err) => reply(false, (err && err.message) || err));
        return;
      }
      if (method === 'replaceMvuData') {
        const addr = args[0] || {};
        const data = args[1] || {};
        let fn = null;
        try {
          if (typeof Mvu !== 'undefined' && Mvu && typeof Mvu.replaceMvuData === 'function') fn = Mvu.replaceMvuData;
        } catch (e) {}
        if (!fn) {
          try {
            if (hostWin.Mvu && typeof hostWin.Mvu.replaceMvuData === 'function') fn = hostWin.Mvu.replaceMvuData;
          } catch (e) {}
        }
        if (!fn) return reply(false, 'Mvu.replaceMvuData 不可用');
        Promise.resolve(fn(addr, data)).then(() => {
          reply(true, true);
          scheduleDockRefresh(500);
        }, (err) => reply(false, (err && err.message) || err));
        return;
      }
      reply(false, 'unknown method: ' + method);
    } catch (e) {
      reply(false, (e && e.message) || e);
    }
  };
  try {
    hostWin.addEventListener('message', callBridgeHandler);
  } catch (e) {}
}

/* ================= 01-settings.js ================= */
/* ================= 设置存取 ================= */
const DEFAULT_SETTINGS = {
  enabled: true,
  sources: [],
  mode: 'sidebar',      // sidebar | command
  size: 'window',       // window | fullscreen
  panelWidth: '400',
  tabLabel: '状态栏',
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
  if (settings.mode !== 'sidebar' && settings.mode !== 'command') settings.mode = 'sidebar';
  if (settings.size !== 'window' && settings.size !== 'fullscreen') settings.size = 'window';
  if (['panel', 'star', 'diamond', 'menu', 'spark'].indexOf(settings.tabIcon) < 0) settings.tabIcon = 'panel';
  if (['auto', 'starry', 'sunflowers', 'waterlilies', 'blossom', 'qianli', 'ink', 'mucha', 'mona', 'wave'].indexOf(settings.theme) < 0) settings.theme = 'auto';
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

/* ================= 02-sources.js ================= */
/* ================= 正则来源：识别 / 隐藏策略 / 渲染 ================= */
function hashKey(str) {
  let h = 5381;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

function isManagedRegex(r) {
  if (!r) return false;
  const id = String(r.id || '');
  const name = String(r.script_name || '');
  return id.indexOf(DOCK_PREFIX) === 0 || name.indexOf('状态栏侧边栏·') === 0;
}

function parseFindRegex(str) {
  const s = String(str || '').trim();
  const m = s.match(/^\/([\s\S]*)\/([a-z]*)$/);
  if (!m) return null;
  try {
    return new RegExp(m[1], m[2]);
  } catch (e) {
    return null;
  }
}

/* 从 replaceString 里找第一个有 id/class 的顶层元素，作为在正文里隐藏用的选择器 */
function findRootSelector(rep) {
  const s = String(rep || '');
  const skip = { style: 1, script: 1, link: 1, meta: 1, title: 1, br: 1, hr: 1, head: 1, html: 1, body: 1, template: 1, noscript: 1 };
  const re = /<([a-zA-Z][\w-]*)\b([^>]*)>/g;
  let m;
  let guard = 0;
  while ((m = re.exec(s)) && guard++ < 40) {
    const tag = m[1].toLowerCase();
    if (skip[tag]) continue;
    const attrs = m[2] || '';
    const idm = attrs.match(/\bid\s*=\s*["']([^"']+)["']/i);
    if (idm && idm[1]) return '#' + cssEscape(idm[1]);
    const cm = attrs.match(/\bclass\s*=\s*["']([^"']+)["']/i);
    if (cm && cm[1]) {
      const cls = cm[1].trim().split(/\s+/)[0];
      if (cls) return '.' + cssEscape(cls);
    }
  }
  return '';
}

function cssEscape(s) {
  try {
    if (typeof hostWin.CSS !== 'undefined' && hostWin.CSS && typeof hostWin.CSS.escape === 'function') return hostWin.CSS.escape(String(s));
  } catch (e) {}
  return String(s).replace(/([^\w-])/g, '\\$1');
}

function analyzeRegex(r) {
  const name = String(r.script_name || '');
  const rep = String(r.replace_string || '');
  const find = String(r.find_regex || '');
  const fullDoc = /<!DOCTYPE|<html[\s>]/i.test(rep);
  const selector = findRootSelector(rep);
  const usesCaptures = /\$[1-9]/.test(rep);
  let strategy = 'css';
  if (fullDoc || !selector) {
    // 整页 HTML（酒馆助手会渲染成 iframe）或拿不到根选择器：改用「停用原正则 + 隐藏占位符」
    strategy = 'disable';
  }
  // 简单判断：findRegex 是否只是匹配一个占位标签（没有捕获组）
  let hasGroups = false;
  try {
    const re = parseFindRegex(find);
    if (re) hasGroups = re.source.replace(/\\\(/g, '').indexOf('(') >= 0;
  } catch (e) {}
  return {
    name: name,
    find: find,
    replace: rep,
    selector: selector,
    fullDoc: fullDoc,
    usesCaptures: usesCaptures,
    strategy: strategy,
    findHasGroups: hasGroups,
    suggested: false,
  };
}

function suggestRegex(r) {
  const name = String(r.script_name || '');
  const rep = String(r.replace_string || '');
  if (/状态|status|面板|栏|信息|属性|hud|dashboard|面板/i.test(name)) return true;
  if (/StatusPlaceHolder|status[-_]?(bar|panel|impl)/i.test(rep)) return true;
  if (rep.length > 900 && /<style[\s>]/i.test(rep) && /<(script|div|section|aside)[\s>]/i.test(rep)) return true;
  return false;
}

function getCandidates() {
  const list = getCharRegexes();
  const out = [];
  list.forEach((r) => {
    if (!r || isManagedRegex(r)) return;
    const dest = r.destination;
    if (dest && dest.display === false) return;
    const rep = String(r.replace_string || '');
    if (!rep || rep.length < 10) return;
    const info = analyzeRegex(r);
    info.enabled = r.enabled !== false;
    info.id = String(r.id || '');
    info.suggested = suggestRegex(r);
    info.len = rep.length;
    out.push(info);
  });
  out.sort((a, b) => {
    if (a.suggested !== b.suggested) return a.suggested ? -1 : 1;
    return a.name.localeCompare(b.name, 'zh-Hans-CN');
  });
  return out;
}

function selectedCandidates() {
  const names = settings.sources || [];
  return getCandidates().filter((c) => names.indexOf(c.name) >= 0);
}

/* ---- 隐藏正文里的原状态栏：按策略停用原正则 / 维护隐藏占位符正则 ---- */
function hideRegexName(name) {
  return '状态栏侧边栏·隐藏·' + name;
}
function hideRegexId(name) {
  return DOCK_PREFIX + '-hide-' + hashKey(name);
}

function makeHideRegex(cand) {
  return {
    id: hideRegexId(cand.name),
    script_name: hideRegexName(cand.name),
    enabled: true,
    find_regex: cand.find,
    replace_string: '',
    trim_strings: [],
    source: { user_input: false, ai_output: true, slash_command: false, world_info: false, reasoning: false },
    destination: { display: true, prompt: false },
    run_on_edit: true,
    min_depth: null,
    max_depth: null,
  };
}

let sourceRetry = 0;
async function syncSourceRegexes() {
  try {
    if (typeof updateTavernRegexesWith !== 'function' || typeof getTavernRegexes !== 'function') {
      if (sourceRetry < 12) {
        sourceRetry += 1;
        later(() => syncSourceRegexes(), 700);
      }
      return;
    }
    sourceRetry = 0;
    const list = getCharRegexes();
    const cands = getCandidates();
    const byName = {};
    cands.forEach((c) => { byName[c.name] = c; });
    const selected = settings.enabled ? (settings.sources || []).filter((n) => byName[n]) : [];
    const disabled = readDisabledSet();
    const needDisable = {};
    const needRestore = {};
    selected.forEach((n) => {
      const c = byName[n];
      if (!c) return;
      if (settings.hideInChat && c.strategy === 'disable') needDisable[n] = c;
      else needRestore[n] = true;
    });
    // 之前被我们停用、现在不需要停用的，恢复
    disabled.forEach((n) => {
      if (!needDisable[n]) needRestore[n] = true;
    });
    const wantHide = {};
    Object.keys(needDisable).forEach((n) => { wantHide[hideRegexId(n)] = makeHideRegex(needDisable[n]); });
    let changed = false;
    const updater = (l) => {
      const next = l.slice();
      // 1) 原正则启用/停用
      Object.keys(needDisable).forEach((n) => {
        const i = next.findIndex((r) => r && !isManagedRegex(r) && r.script_name === n);
        if (i >= 0 && next[i].enabled !== false) {
          next[i] = Object.assign({}, next[i], { enabled: false });
          changed = true;
        }
      });
      Object.keys(needRestore).forEach((n) => {
        const i = next.findIndex((r) => r && !isManagedRegex(r) && r.script_name === n);
        if (i >= 0 && next[i].enabled === false) {
          next[i] = Object.assign({}, next[i], { enabled: true });
          changed = true;
        }
      });
      // 2) 隐藏占位符正则：增/改/删
      for (let i = next.length - 1; i >= 0; i--) {
        const r = next[i];
        if (!r || !isManagedRegex(r)) continue;
        const id = String(r.id || '');
        if (!wantHide[id]) {
          next.splice(i, 1);
          changed = true;
        } else {
          const w = wantHide[id];
          if (r.find_regex !== w.find_regex || r.replace_string !== '' || r.enabled !== true) {
            next[i] = Object.assign({}, r, { find_regex: w.find_regex, replace_string: '', enabled: true });
            changed = true;
          }
          delete wantHide[id];
        }
      }
      Object.keys(wantHide).forEach((id) => {
        next.push(wantHide[id]);
        changed = true;
      });
      return next;
    };
    await enqueueRegexUpdate(() => updateTavernRegexesWith(updater, { type: 'character', name: 'current' }));
    // 记录我们停用过哪些原正则
    const nextDisabled = Object.keys(needDisable);
    const prev = disabled.slice().sort().join('|');
    if (prev !== nextDisabled.slice().sort().join('|')) writeDisabledSet(nextDisabled);
    if (changed) later(() => scheduleDockRefresh(120), 120);
  } catch (e) {
    console.warn('[ST-StatusDock] 状态栏来源同步失败', e);
  }
}

/* ---- 对最新一楼跑状态栏正则 ---- */
function renderSourceHtml(cand, snapshot) {
  const raw = String(snapshot.raw || '');
  const re = parseFindRegex(cand.find);
  let out = '';
  if (re) {
    try {
      const replaced = raw.replace(re, cand.replace);
      if (replaced !== raw) out = replaced;
    } catch (e) {}
  }
  if (!out) {
    // 本楼没匹配到占位符：若模板不依赖捕获组，直接按原模板渲染（纯变量驱动的状态栏）
    if (!/\$[1-9]/.test(cand.replace)) out = cand.replace;
  }
  if (!out) return '';
  out = applyMacros(out);
  return out;
}

function buildSourceDoc(html, snapshot) {
  const shim = buildBridgeShim(snapshot);
  const baseCss = '<style>html,body{margin:0!important;padding:0!important;background:transparent!important;}html{overflow-x:hidden!important;}body{padding:0 2px 4px!important;box-sizing:border-box!important;}</style>';
  if (/<html[\s>]/i.test(html)) {
    let doc = html;
    if (/<head[^>]*>/i.test(doc)) doc = doc.replace(/<head[^>]*>/i, (m) => m + baseCss + shim);
    else doc = baseCss + shim + doc;
    return doc;
  }
  return '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' + baseCss + shim + '</head><body>' + html + '</body></html>';
}

function buildHideCss() {
  if (!settings.enabled || !settings.hideInChat) return '';
  const list = selectedCandidates();
  let css = '';
  list.forEach((c) => {
    if (c.strategy === 'css' && c.selector) {
      const sel = c.selector;
      css += '#chat .mes_text ' + sel + ' { display: none !important; }\n';
    }
  });
  return css;
}

/* ================= 03-panel.js ================= */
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
  if (labelInp && hostDoc.activeElement !== labelInp) labelInp.value = settings.tabLabel || '';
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
            '<div style="flex:1 1 50%;min-width:0"><div class="st-sd-hint" style="margin:0 0 4px">标签文字</div><input type="text" id="st-sd-tab-label" maxlength="10" placeholder="状态栏"></div>' +
            '<div style="flex:1 1 50%;min-width:0"><div class="st-sd-hint" style="margin:0 0 4px">标签图标</div><select id="st-sd-tab-icon" class="st-sd-select">' +
              '<option value="panel">面板 ▤</option>' +
              '<option value="star">星芒 ✦</option>' +
              '<option value="diamond">菱形 ◈</option>' +
              '<option value="menu">三条 ☰</option>' +
              '<option value="spark">火花 ❖</option>' +
            '</select></div>' +
          '</div>' +
          '<div class="st-sd-label" style="margin-top:10px">标签主题</div>' +
          '<select id="st-sd-theme" class="st-sd-select">' +
            '<option value="auto">跟随酒馆主题</option>' +
            '<option value="starry">星月夜 · 梵高</option>' +
            '<option value="sunflowers">向日葵 · 梵高</option>' +
            '<option value="waterlilies">睡莲 · 莫奈</option>' +
            '<option value="blossom">春日杏花 · 莫奈</option>' +
            '<option value="qianli">千里江山 · 青绿山水</option>' +
            '<option value="ink">水墨 · 宣纸朱印</option>' +
            '<option value="mucha">穆夏 · 新艺术</option>' +
            '<option value="mona">蒙娜丽莎 · 晕涂</option>' +
            '<option value="wave">神奈川冲浪 · 浮世绘</option>' +
          '</select>' +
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
        applyAll();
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
      applyAll();
      return;
    }
    if (t.id === 'st-sd-theme') {
      settings.theme = t.value;
      saveSettings();
      applyAll();
      return;
    }
    if (t.id === 'st-sd-tab-label') {
      settings.tabLabel = String(t.value || '').slice(0, 10) || '状态栏';
      saveSettings();
      applyAll();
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
      saveSettings();
      applyAll();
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

/* ================= 04-dock.js ================= */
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

/* ================= 05-main.js ================= */
/* ================= 启动 / 销毁 ================= */
let apiRef = null;

function ensureHostStyle() {
  let el = hostDoc.getElementById(STYLE_ID);
  if (!el) {
    el = hostDoc.createElement('style');
    el.id = STYLE_ID;
    (hostDoc.head || hostDoc.documentElement).appendChild(el);
  }
  el.textContent = PANEL_CSS + DOCK_CSS;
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
  try {
    if (menuObserver) menuObserver.disconnect();
  } catch (e) {}
  unhookTavernEvents();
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
    unregisterDockCommand();
  } catch (e) {}
  Object.keys(dockState.items).forEach((n) => removeItem(n));
  try {
    [STYLE_ID, 'st-status-dock-panel', 'st-status-dock-tab', 'st-status-dock-scrim', 'st-status-dock-pane']
      .concat(MENU_IDS)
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
  if (settingsFirstRun) {
    try {
      const sug = getCandidates().filter((c) => c.suggested).map((c) => c.name);
      if (sug.length) {
        settings.sources = sug;
        saveSettings();
      }
    } catch (e) {}
  }
  ensureHostStyle();
  installCallBridge();
  initDock();
  mountMenuEntry();
  ensurePanel();
  applyAll();
  apiRef = exposeApi();
  try {
    hostWin.__ST_STATUS_DOCK_DISPOSE__ = dispose;
  } catch (e) {}
  console.info('[ST-StatusDock] v' + VERSION + ' 已启动');
})();

})();
