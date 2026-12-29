/* ================= 基础环境 ================= */
const SLUG = 'ST-StatusDock';
const STYLE_ID = 'st-status-dock-style';
const HIDE_STYLE_ID = 'st-status-dock-hide-style';
const LS_KEY = 'st-status-dock:settings:v1';
const LS_DISABLED = 'st-status-dock:disabled:v1';
const LS_TAB = 'st-status-dock:tab:v1';
const LS_MODIFIED = 'st-status-dock:modified:v1';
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

let ctxMemo = null;
function withCtxMemo(fn) {
  ctxMemo = getCtx();
  try { return fn(); } finally { ctxMemo = null; }
}
function getCtx() {
  if (ctxMemo) return ctxMemo;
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

function readModifiedCards() {
  try {
    const raw = hostWin.localStorage.getItem(LS_MODIFIED);
    const o = raw ? JSON.parse(raw) : null;
    if (!o || typeof o !== 'object' || Array.isArray(o)) return {};
    const out = {};
    Object.keys(o).forEach((k) => {
      if (Array.isArray(o[k])) out[String(k)] = o[k].map(String);
    });
    return out;
  } catch (e) {
    return {};
  }
}

function writeModifiedCards(obj) {
  try {
    hostWin.localStorage.setItem(LS_MODIFIED, JSON.stringify(obj && typeof obj === 'object' ? obj : {}));
  } catch (e) {}
}

/* 消息楼层变量里由 MVU 等变量框架维护的键（仅用于旧逻辑兼容引用，不再从聊天变量里剥离） */
const MVU_MIRROR_KEYS = ['stat_data', 'display_data', 'delta_data', 'schema', 'initialized_lorebooks'];
const SNAP_VAR_FLOORS = 4;

function hasVars(o) {
  if (!o || typeof o !== 'object') return false;
  const keys = Object.keys(o);
  for (let i = 0; i < keys.length; i++) {
    if (o[keys[i]] !== undefined) return true;
  }
  return false;
}

/* 取某条消息「指定 swipe」的消息楼层变量（酒馆助手存于 chat[i].variables[swipe_id]；旧格式直接是对象） */
function messageVarsOfMessage(m, swipeOverride) {
  if (!m || typeof m !== 'object') return null;
  const sid = swipeOverride != null ? Number(swipeOverride) : Number(m.swipe_id || 0);
  const v = m.variables;
  if (!v || typeof v !== 'object') return null;
  if (Array.isArray(v)) {
    const x = v[sid];
    return x && typeof x === 'object' ? x : null;
  }
  if (Object.prototype.hasOwnProperty.call(v, sid)) {
    const x = v[sid];
    if (x && typeof x === 'object') return x;
  }
  // 旧式：整个 variables 就是这一楼的变量对象
  return v;
}

/* 与酒馆助手消息 iframe 内 getAllVariables() 的语义保持一致：
   依次浅合并 global → character → chat → 第 0..endId 楼各自的消息变量（后面的楼层覆盖前面的）。
   关键点：不再从聊天变量里剥离 stat_data / display_data 等键，也不再用「当前楼消息变量」去覆盖聊天变量。
   有些变量框架（数据即时更新类）只把最新数据写在聊天变量里，消息楼层变量可能是空的或滞后的；
   以前剥离后会拿到空值/旧值，状态栏就永远显示过时数据。 */
function composeAllVariables(globals, chatVars, chatArr, endId, endSwipe) {
  const g = globals || {};
  const out = Object.assign({}, g.global || {}, g.character || {}, g.script || {}, chatVars || {});
  const arr = Array.isArray(chatArr) ? chatArr : [];
  let end = Number(endId);
  if (!isFinite(end) || end < 0) end = arr.length - 1;
  if (end > arr.length - 1) end = arr.length - 1;
  const sw = (endSwipe === undefined || endSwipe === null || endSwipe === '') ? null : Number(endSwipe);
  for (let i = 0; i <= end; i++) {
    const m = arr[i];
    if (!m) continue;
    const mv = messageVarsOfMessage(m, (i === end && sw != null && isFinite(sw)) ? sw : null);
    if (mv) Object.assign(out, mv);
  }
  return out;
}

/* 这张卡的变量是否按「消息楼层 + swipe」存放（酒馆助手 message 变量 = chat[i].variables[swipe_id]） */
function chatUsesMessageVars(chat) {
  try {
    for (let i = chat.length - 1; i >= 0; i--) {
      const v = chat[i] && chat[i].variables;
      if (!v || typeof v !== 'object') continue;
      if (Array.isArray(v)) {
        for (let k = 0; k < v.length; k++) {
          if (hasVars(v[k])) return true;
        }
      } else if (hasVars(v)) {
        return true;
      }
    }
  } catch (e) {}
  return false;
}

function getCharMessagesSnapshot(currentId, latest) {
  const out = [];
  try {
    const ctx = getCtx();
    const chat = ctx && Array.isArray(ctx.chat) ? ctx.chat : [];
    const start = Math.max(0, chat.length - 40);
    for (let i = start; i < chat.length; i++) {
      const m = chat[i] || {};
      const sid = Number(m.swipe_id || 0);
      const item = {
        message_id: i,
        role: m.is_user ? 'user' : (m.is_system ? 'system' : 'assistant'),
        name: String(m.name || ''),
        is_hidden: !!m.is_system,
        message: String(m.mes != null ? m.mes : (m.message != null ? m.message : '')),
        swipe_id: sid,
        data: {},
      };
      if (i === currentId) {
        const sw = Array.isArray(m.swipes) && m.swipes.length ? m.swipes.map((x) => String(x == null ? '' : x)) : [item.message];
        let sd;
        if (Array.isArray(m.variables)) sd = m.variables.map((v) => (v && typeof v === 'object' ? v : {}));
        else if (m.variables && typeof m.variables === 'object') sd = [m.variables];
        else sd = [];
        for (let k = 0; k < sw.length; k++) if (!sd[k]) sd[k] = {};
        item.swipes = sw;
        item.swipes_data = sd;
        item.data = latest && hasVars(latest) ? latest : (sd[sid] || {});
        if (latest && hasVars(latest)) sd[sid] = latest;
      } else if (i >= chat.length - SNAP_VAR_FLOORS) {
        const v = Array.isArray(m.variables) ? m.variables[sid] : (m.variables && typeof m.variables === 'object' ? m.variables : null);
        item.data = v && typeof v === 'object' ? v : {};
      }
      out.push(item);
    }
  } catch (e) {}
  return out;
}

/* 零拷贝快照：直接读酒馆 ctx.chat / ctx.chatMetadata 里的对象引用，不再逐项调 klona 克隆的 API */
function buildSnapshot() {
  const ctx = getCtx() || {};
  const chatArr = Array.isArray(ctx.chat) ? ctx.chat : [];
  const id = lastAiMessageId();
  const curMsg = id >= 0 && chatArr[id] ? chatArr[id] : null;
  const swipeId = Number((curMsg && curMsg.swipe_id) || 0);
  const usesMsgVars = chatUsesMessageVars(chatArr);

  let latest = {};
  if (curMsg) {
    const mv = messageVarsOfMessage(curMsg, swipeId);
    if (mv && hasVars(mv)) latest = mv;
  }
  if (!hasVars(latest)) {
    try {
      if (typeof Mvu !== 'undefined' && Mvu && typeof Mvu.getMvuData === 'function') {
        const m = Mvu.getMvuData({ type: 'message', message_id: id });
        if (hasVars(m)) latest = m;
      }
    } catch (e) {}
  }
  if (!hasVars(latest)) {
    try {
      const v = getVariables({ type: 'message', message_id: id });
      if (hasVars(v)) latest = v;
    } catch (e) {}
  }
  // 只有完全不用消息楼层变量的旧式卡才回退到聊天/全局变量
  if (!hasVars(latest) && !usesMsgVars) {
    try {
      const g = getAllVariables();
      if (hasVars(g)) latest = g;
    } catch (e) {}
  }

  const globals = { global: {}, character: {}, script: {} };
  try {
    const gv = hostWin.extension_settings && hostWin.extension_settings.variables && hostWin.extension_settings.variables.global;
    globals.global = gv && typeof gv === 'object' ? gv : (getVariables({ type: 'global' }) || {});
  } catch (e) { try { globals.global = getVariables({ type: 'global' }) || {}; } catch (e2) {} }
  try {
    const ch = ctx.characters && ctx.characters[ctx.characterId];
    const th = ch && ch.extensions && ch.extensions.tavern_helper && ch.extensions.tavern_helper.variables;
    globals.character = th && typeof th === 'object' ? th : (getVariables({ type: 'character' }) || {});
  } catch (e) { try { globals.character = getVariables({ type: 'character' }) || {}; } catch (e2) {} }
  try { globals.script = getVariables({ type: 'script' }) || {}; } catch (e) {}

  const metaVars = ctx.chatMetadata && ctx.chatMetadata.variables && typeof ctx.chatMetadata.variables === 'object' ? ctx.chatMetadata.variables : null;
  let chatVars = metaVars;
  if (!chatVars) {
    try { chatVars = getVariables({ type: 'chat' }) || {}; } catch (e) { chatVars = {}; }
  }

  // 合并变量与酒馆助手消息 iframe 的 getAllVariables() 对齐：global → character → chat → 各楼消息变量（不再剥离聊天变量）
  const all = composeAllVariables(globals, chatVars, chatArr, id, swipeId);

  const messages = getCharMessagesSnapshot(id, latest);
  let raw = '';
  if (curMsg) raw = String(curMsg.mes != null ? curMsg.mes : '');
  if (!raw) {
    try {
      const got = getChatMessages(id) || [];
      if (got[0]) raw = String(got[0].message || '');
    } catch (e) {}
  }
  let swipes = [];
  try {
    if (curMsg && Array.isArray(curMsg.swipes) && curMsg.swipes.length) swipes = curMsg.swipes.map((x) => String(x == null ? '' : x));
  } catch (e) { swipes = []; }
  if (!swipes.length && raw) swipes = [raw];

  const lastId = chatArr.length ? chatArr.length - 1 : id;
  let latestId = id;
  for (let i = chatArr.length - 1; i >= 0; i--) {
    if (chatArr[i] && !chatArr[i].is_system) { latestId = i; break; }
  }

  return {
    currentId: id,
    lastId: lastId,
    latestId: latestId,
    chatLen: chatArr.length,
    swipeId: swipeId,
    swipes: swipes,
    usesMsgVars: usesMsgVars,
    latest: latest || {},
    all: all || {},
    chat: chatVars || {},
    globals: globals,
    messages: messages,
    raw: raw,
    charName: String(ctx.name1 || ''),
    userName: String(ctx.name2 || ''),
  };
}

/* 构造「往前某一楼（该楼当前 swipe）」的快照：最新楼正在生成/没有状态栏时回退显示最近一楼的状态栏 */
function makeFloorSnapshot(base, floorId) {
  try {
    const ctx = getCtx();
    const chatArr = ctx && Array.isArray(ctx.chat) ? ctx.chat : [];
    const m = chatArr[floorId];
    if (!m || m.is_user || m.is_system) return null;
    const sid = Number(m.swipe_id || 0);
    const vars = messageVarsOfMessage(m, sid) || {};
    const raw = String(m.mes != null ? m.mes : '');
    const swipes = Array.isArray(m.swipes) && m.swipes.length ? m.swipes.map((x) => String(x == null ? '' : x)) : [raw];
    const all = composeAllVariables(base.globals, base.chat, chatArr, floorId, sid);
    const messages = base.messages.map((x) => {
      if (x.message_id !== floorId) return x;
      const nm = Object.assign({}, x);
      nm.message = raw;
      nm.swipe_id = sid;
      nm.data = vars;
      if (Array.isArray(x.swipes_data)) { const sd = x.swipes_data.slice(); sd[sid] = vars; nm.swipes_data = sd; }
      return nm;
    });
    return Object.assign({}, base, { currentId: floorId, swipeId: sid, raw: raw, swipes: swipes, latest: vars, all: all, messages: messages });
  } catch (e) { return null; }
}

/* 构造「同一楼另一条 swipe」的快照，用于后台预热下一条 swipe 的状态栏 iframe */
function makeSwipeSnapshot(base, k) {
  try {
    if (!base || !Array.isArray(base.swipes) || k < 0 || k >= base.swipes.length) return null;
    if (k === base.swipeId) return base;
    const ctx = getCtx();
    const chatArr = ctx && Array.isArray(ctx.chat) ? ctx.chat : [];
    const cur = chatArr[base.currentId];
    const latest = (cur && messageVarsOfMessage(cur, k)) || {};
    const rawK = String(base.swipes[k] == null ? '' : base.swipes[k]);
    const all = composeAllVariables(base.globals, base.chat, chatArr, base.currentId, k);
    const messages = base.messages.map((m) => {
      if (m.message_id !== base.currentId) return m;
      const nm = Object.assign({}, m);
      nm.message = rawK;
      nm.swipe_id = k;
      nm.data = latest;
      if (Array.isArray(m.swipes_data)) { const sd = m.swipes_data.slice(); sd[k] = latest; nm.swipes_data = sd; }
      return nm;
    });
    return Object.assign({}, base, { swipeId: k, raw: rawK, latest: latest, all: all, messages: messages });
  } catch (e) { return null; }
}

/* ---- 宿主（酒馆助手脚本 iframe）真实 API 直通：面板 iframe 与宿主同源，可以直接同步调用 ---- */
const SD_API_NAMES = ['getVariables','getAllVariables','replaceVariables','updateVariablesWith','insertOrAssignVariables','insertVariables','deleteVariable','getChatMessages','setChatMessages','setChatMessage','createChatMessages','deleteChatMessages','rotateChatMessages','getLorebookEntries','getLorebookEntry','createLorebookEntries','deleteLorebookEntries','setLorebookEntries','updateLorebookEntriesWith','replaceLorebookEntries','getLorebooks','getLorebook','getLorebookSettings','setLorebookSettings','getWorldbook','getWorldbookNames','getCharWorldbookNames','getGlobalWorldbookNames','getChatWorldbookName','getCharLorebooks','getGlobalLorebooks','getCharacterLorebooks','getChatLorebookName','updateWorldbookWith','replaceWorldbook','createWorldbook','deleteWorldbook','getCharacter','getCharacters','getCharacterNames','getCurrentCharacterName','getCurrentCharacterId','getPreset','getPresetNames','getTavernRegexes','formatAsTavernRegexedString','substitudeMacros','substituteParams','triggerSlash','generate','generateRaw','getButtonEvent','injectPrompts','uninjectPrompts','getScriptId','getIframeName','getLastMessageId','eventEmit','eventOn','eventOnce','eventRemoveListener','eventMakeLast','eventMakeFirst','eventClearEvent','eventClearListener','eventClearAll','getLorebookEntries','getWorldbookEntries','setWorldbookEntries','updateWorldbookWith','getChatMessages','getVariables'];
const SD_MUTATING = {replaceVariables:1,updateVariablesWith:1,insertOrAssignVariables:1,insertVariables:1,deleteVariable:1,setChatMessages:1,setChatMessage:1,createChatMessages:1,deleteChatMessages:1,rotateChatMessages:1,replaceMvuData:1,parseMessage:1,createLorebookEntries:1,deleteLorebookEntries:1,setLorebookEntries:1,updateLorebookEntriesWith:1,replaceLorebookEntries:1,updateWorldbookWith:1,replaceWorldbook:1,createWorldbook:1,deleteWorldbook:1,triggerSlash:1,setLorebookSettings:1};
const SD_SOFT_MUTATING = {replaceVariables:1,updateVariablesWith:1,insertOrAssignVariables:1,insertVariables:1,deleteVariable:1,replaceMvuData:1,parseMessage:1};
const hostApiCache = {};
function hostGlobal(name) {
  if (Object.prototype.hasOwnProperty.call(hostApiCache, name)) return hostApiCache[name];
  let fn;
  try {
    fn = (new Function('return typeof ' + name + ' !== "undefined" ? ' + name + ' : undefined;'))();
  } catch (e) { fn = undefined; }
  hostApiCache[name] = fn;
  return fn;
}
/* 直接读宿主真实 getVariables（只读，不触发任何写接口的刷新逻辑）；不可用时返回 null */
function hostGetVariablesRaw(opt) {
  try {
    let fn = hostGlobal('getVariables');
    if (typeof fn !== 'function') {
      try { if (hostWin && typeof hostWin.getVariables === 'function') fn = hostWin.getVariables; } catch (e) {}
    }
    if (typeof fn !== 'function') return null;
    const r = fn(opt);
    return r && typeof r === 'object' ? r : null;
  } catch (e) { return null; }
}

/* 面板当前实际显示的楼层号（宿主权威值）：以渲染记录为准，并校验该楼层仍然存在；
   楼层被删除 / 快照异常时回退到最新 AI 楼，绝不让 iframe 拿着已删除的楼层号去读变量（读不到会退成空/默认值） */
function currentDisplayedFloor() {
  const ctx = getCtx();
  const chatArr = ctx && Array.isArray(ctx.chat) ? ctx.chat : [];
  let fid = dockState.displayedFloorId != null ? Number(dockState.displayedFloorId) : Number((dockState.liveState && dockState.liveState.currentId));
  if (!isFinite(fid) || fid < 0 || fid > chatArr.length - 1 || !chatArr[fid]) {
    fid = lastAiMessageId();
  }
  if (!isFinite(fid) || fid < 0) fid = chatArr.length ? chatArr.length - 1 : 0;
  return fid;
}

/* 消息楼层号越界时（例如楼层刚被删除）把 message_id 夹回合法范围，避免酒馆助手 getVariables 直接抛错 */
function clampMessageOpt(opt) {
  try {
    if (!opt || opt.type !== 'message') return null;
    const id = opt.message_id;
    if (id === undefined || id === null || id === 'latest') return null;
    const ctx = getCtx();
    const arr = ctx && Array.isArray(ctx.chat) ? ctx.chat : [];
    if (!arr.length) return null;
    let n = Number(id);
    if (!isFinite(n)) return null;
    if (n < 0) n = arr.length + n;
    if (n < 0) n = 0;
    if (n > arr.length - 1) n = arr.length - 1;
    if (n === Number(id)) return null;
    return Object.assign({}, opt, { message_id: n });
  } catch (e) { return null; }
}

/* 供面板 iframe 的 getAllVariables() 调用：每次实时按酒馆助手消息 iframe 的语义合并
   （global → character → chat → 第 0..当前显示楼 消息变量，最后一楼取 swipeId 对应的那条），
   楼层号以宿主当前显示为准（不信任 iframe 里可能过期的快照），
   宿主 API 完全不可用时返回 null 让调用方回退快照 */
function computeAllVariablesLive(floorId, swipeId) {
  const ctx = getCtx();
  const chatArr = ctx && Array.isArray(ctx.chat) ? ctx.chat : [];
  const fid = currentDisplayedFloor();
  const out = {};
  let got = false;
  const g = hostGetVariablesRaw({ type: 'global' });
  if (g) { got = true; Object.assign(out, g); }
  const ch = hostGetVariablesRaw({ type: 'character' });
  if (ch) { got = true; Object.assign(out, ch); }
  const cv = hostGetVariablesRaw({ type: 'chat' });
  if (cv) { got = true; Object.assign(out, cv); }
  const end = Math.min(chatArr.length - 1, fid);
  let sw = (swipeId === undefined || swipeId === null || swipeId === '') ? null : Number(swipeId);
  if (sw == null || !isFinite(sw)) {
    sw = Number((dockState.liveState && dockState.liveState.swipeId) || 0);
    if (!isFinite(sw)) sw = 0;
  }
  for (let i = 0; i <= end; i++) {
    const m = chatArr[i];
    if (!m) continue;
    let mv = null;
    if (i === end) mv = messageVarsOfMessage(m, sw);
    if (!mv) mv = messageVarsOfMessage(m, null);
    if (mv) { got = true; Object.assign(out, mv); }
  }
  if (!got && !chatArr.length) return null;
  return out;
}

function callHostApi(name, args) {
  const a = Array.prototype.slice.call(args || []);
  if (name === '__sdState') return dockState.liveState || {};
  if (name === '__sdCurrentFloor') return currentDisplayedFloor();
  if (name === '__sdAllVariables') return computeAllVariablesLive(a[0], a[1]);
  if (name === '__sdJquery') { try { return hostWin.jQuery || hostWin.$ || null; } catch (e) { return null; } }
  if (name === '__sdLodash') { try { const lo = hostGlobal('_'); if (lo) return lo; } catch (e) {} try { return hostWin._ || null; } catch (e) { return null; } }
  if (name === '__stContext') {
    try { return hostWin.SillyTavern.getContext(); } catch (e) { return null; }
  }
  if (SD_API_NAMES.indexOf(name) < 0) throw new Error('unsupported api: ' + name);
  let fn = hostGlobal(name);
  if (typeof fn !== 'function') {
    try { if (hostWin && typeof hostWin[name] === 'function') fn = hostWin[name].bind(hostWin); } catch (e) {}
  }
  if (typeof fn !== 'function') throw new Error(name + ' 不可用');
  let res;
  try {
    res = fn.apply(null, a);
  } catch (err) {
    // 楼层刚被删除时，状态栏里仍可能拿着旧 message_id 调 getVariables：夹回合法楼层再读一次，而不是抛错让状态栏显示默认值
    if (name === 'getVariables') {
      const fixed = clampMessageOpt(a[0]);
      if (fixed) res = fn.apply(null, [fixed]);
      else throw err;
    } else {
      throw err;
    }
  }
  // 只有真正改变数据/触发命令的接口才需要刷新；读接口、eventEmit 等不再误触发整块刷新
  if (SD_MUTATING[name]) {
    const soft = !!SD_SOFT_MUTATING[name];
    const after = () => {
      try {
        // 状态栏/游戏弹层自己改变量：同步把新快照推给现有 iframe（不重建、不闪），
        // 这样紧接着触发的卡片自定义事件（如 ravenwood:stat_ReloadUI）里读 getVariables 就能拿到新值
        if (soft) refreshLiveStateNow();
        else scheduleDockRefresh(250);
      } catch (e) {}
    };
    if (res && typeof res.then === 'function') {
      try { res.then(after, () => {}); } catch (e) {}
    } else {
      after();
    }
  }
  return res;
}
function bindFrameApi(frame, stateOverride) {
  try {
    const w = frame.contentWindow;
    if (!w) return;
    w.__sdCall = callHostApi;
    try { if (typeof w.__sdStopEvents !== 'function') { w.__sdStopEvents = function () {}; } } catch (e) {}

    w.__sdState = stateOverride || dockState.liveState || null;
    // 预热帧（相邻 swipe）需要固定用自己的快照；正常显示帧始终读宿主最新状态，避免 iframe 里留着过期快照
    try { w.__sdPinned = !!stateOverride; } catch (e) {}
    try { if (hostWin.jQuery) { w.jQuery = hostWin.jQuery; w.$ = hostWin.jQuery; } } catch (e) {}
    try { if (hostWin._) w._ = hostWin._; } catch (e) {}
    try { if (!w._) { const lo = hostGlobal('_'); if (lo) w._ = lo; } } catch (e) {}
  } catch (e) {}
}

/* ---- iframe 内桥接 shim ---- */
function buildBridgeShim(flags) {
  const shim = `(function(){
var FLAGS=${JSON.stringify(flags || {})};
var EMPTY={messages:[],latest:{},all:{},chat:{},globals:{global:{},character:{},script:{}},currentId:0,lastId:0,latestId:0,chatLen:0,swipeId:0,swipes:[]};
function live(){if(!window.__sdPinned&&HOST&&HOST.getState){try{var h=HOST.getState();if(h&&typeof h==='object')return h;}catch(e){}}var s=window.__sdState;if(s&&typeof s==='object')return s;if(HOST&&HOST.getState){try{var h2=HOST.getState();if(h2&&typeof h2==='object')return h2;}catch(e){}}return EMPTY;}
var HOST=null;try{HOST=(window.parent&&window.parent.__ST_STATUS_DOCK_HOST__)||null;}catch(e){}
var pending={},seq=0;
window.addEventListener("message",function(ev){var d=ev.data;if(!d||d.__stStatusDock!=="result")return;var p=pending[d.id];if(!p)return;delete pending[d.id];if(d.ok)p.resolve(d.result);else p.reject(new Error(d.error||"call failed"));});
function call(method,args){return new Promise(function(resolve,reject){var id="c"+(++seq);pending[id]={resolve:resolve,reject:reject};try{window.parent.postMessage({__stStatusDock:"call",id:id,method:method,args:args},"*");}catch(e){delete pending[id];reject(e);}});}
window.__stStatusDockSetSnapshot=function(n){window.__sdState=n||EMPTY;};
var SD_API=${JSON.stringify(SD_API_NAMES)};
for(var ai=0;ai<SD_API.length;ai++){(function(n){if(typeof window[n]==='function')return;window[n]=function(){var r=hostCall(n,arguments);if(!r.ok)throw (r.e||new Error('bridge not ready: '+n));return r.v;};})(SD_API[ai]);}
function hostCall(n,args){if(typeof window.__sdCall==='function'){try{return {ok:true,v:window.__sdCall(n,args)};}catch(e){return {ok:false,e:e};}}if(HOST&&HOST.call){try{return {ok:true,v:HOST.call(n,args)};}catch(e){return {ok:false,e:e};}}return {ok:false};}
try{var PJ=window.parent;if(!window.$&&PJ&&PJ.jQuery){window.jQuery=PJ.jQuery;window.$=PJ.jQuery;}}catch(e){}
try{if(!window.$&&HOST&&HOST.getJquery){var hj=HOST.getJquery();if(hj){window.jQuery=hj;window.$=hj;}}}catch(e){}
try{var PL=window.parent;if(!window._&&PL&&PL._){window._=PL._;}}catch(e){}
try{if(!window._&&HOST&&HOST.getLodash){var hl=HOST.getLodash();if(hl)window._=hl;}}catch(e){}
try{if(!window.$){var jr=hostCall('__sdJquery',[]);if(jr.ok&&jr.v){window.jQuery=jr.v;window.$=jr.v;}}}catch(e){}
try{if(!window._){var lr=hostCall('__sdLodash',[]);if(lr.ok&&lr.v){window._=lr.v;}}}catch(e){}
var evStops=[];
function stopEvents(){for(var i=0;i<evStops.length;i++){try{evStops[i]&&evStops[i].stop&&evStops[i].stop();}catch(e){}}evStops=[];}
window.addEventListener('pagehide',stopEvents);
window.__sdStopEvents=stopEvents;
// 和酒馆助手消息 iframe 一样提供事件常量表：卡片脚本会用 tavern_events.XXX / iframe_events.XXX 注册监听
window.tavern_events={APP_READY:"app_ready",EXTRAS_CONNECTED:"extras_connected",MESSAGE_SWIPED:"message_swiped",MESSAGE_SENT:"message_sent",MESSAGE_RECEIVED:"message_received",MESSAGE_EDITED:"message_edited",MESSAGE_DELETED:"message_deleted",MESSAGE_UPDATED:"message_updated",MESSAGE_FILE_EMBEDDED:"message_file_embedded",MESSAGE_REASONING_EDITED:"message_reasoning_edited",MESSAGE_REASONING_DELETED:"message_reasoning_deleted",MESSAGE_SWIPE_DELETED:"message_swipe_deleted",MORE_MESSAGES_LOADED:"more_messages_loaded",IMPERSONATE_READY:"impersonate_ready",CHAT_CHANGED:"chat_id_changed",GENERATION_AFTER_COMMANDS:"GENERATION_AFTER_COMMANDS",GENERATION_STARTED:"generation_started",GENERATION_STOPPED:"generation_stopped",GENERATION_ENDED:"generation_ended",SD_PROMPT_PROCESSING:"sd_prompt_processing",EXTENSIONS_FIRST_LOAD:"extensions_first_load",EXTENSION_SETTINGS_LOADED:"extension_settings_loaded",SETTINGS_LOADED:"settings_loaded",SETTINGS_UPDATED:"settings_updated",MOVABLE_PANELS_RESET:"movable_panels_reset",SETTINGS_LOADED_BEFORE:"settings_loaded_before",SETTINGS_LOADED_AFTER:"settings_loaded_after",CHATCOMPLETION_SOURCE_CHANGED:"chatcompletion_source_changed",CHATCOMPLETION_MODEL_CHANGED:"chatcompletion_model_changed",OAI_PRESET_CHANGED_BEFORE:"oai_preset_changed_before",OAI_PRESET_CHANGED_AFTER:"oai_preset_changed_after",OAI_PRESET_EXPORT_READY:"oai_preset_export_ready",OAI_PRESET_IMPORT_READY:"oai_preset_import_ready",WORLDINFO_SETTINGS_UPDATED:"worldinfo_settings_updated",WORLDINFO_UPDATED:"worldinfo_updated",CHARACTER_EDITOR_OPENED:"character_editor_opened",CHARACTER_EDITED:"character_edited",CHARACTER_PAGE_LOADED:"character_page_loaded",USER_MESSAGE_RENDERED:"user_message_rendered",CHARACTER_MESSAGE_RENDERED:"character_message_rendered",FORCE_SET_BACKGROUND:"force_set_background",CHAT_DELETED:"chat_deleted",CHAT_CREATED:"chat_created",GENERATE_BEFORE_COMBINE_PROMPTS:"generate_before_combine_prompts",GENERATE_AFTER_COMBINE_PROMPTS:"generate_after_combine_prompts",GENERATE_AFTER_DATA:"generate_after_data",WORLD_INFO_ACTIVATED:"world_info_activated",TEXT_COMPLETION_SETTINGS_READY:"text_completion_settings_ready",CHAT_COMPLETION_SETTINGS_READY:"chat_completion_settings_ready",CHAT_COMPLETION_PROMPT_READY:"chat_completion_prompt_ready",CHARACTER_FIRST_MESSAGE_SELECTED:"character_first_message_selected",CHARACTER_DELETED:"characterDeleted",CHARACTER_DUPLICATED:"character_duplicated",CHARACTER_RENAMED:"character_renamed",CHARACTER_RENAMED_IN_PAST_CHAT:"character_renamed_in_past_chat",SMOOTH_STREAM_TOKEN_RECEIVED:"stream_token_received",STREAM_TOKEN_RECEIVED:"stream_token_received",STREAM_REASONING_DONE:"stream_reasoning_done",FILE_ATTACHMENT_DELETED:"file_attachment_deleted",WORLDINFO_FORCE_ACTIVATE:"worldinfo_force_activate",OPEN_CHARACTER_LIBRARY:"open_character_library",ONLINE_STATUS_CHANGED:"online_status_changed",IMAGE_SWIPED:"image_swiped",CONNECTION_PROFILE_LOADED:"connection_profile_loaded",CONNECTION_PROFILE_CREATED:"connection_profile_created",CONNECTION_PROFILE_DELETED:"connection_profile_deleted",CONNECTION_PROFILE_UPDATED:"connection_profile_updated",TOOL_CALLS_PERFORMED:"tool_calls_performed"};
window.iframe_events={MESSAGE_IFRAME_RENDER_STARTED:"message_iframe_render_started",MESSAGE_IFRAME_RENDER_ENDED:"message_iframe_render_ended",GENERATION_REQUESTED:"js_generation_requested",GENERATION_STARTED:"js_generation_started",STREAM_TOKEN_RECEIVED_FULLY:"js_stream_token_received_fully",STREAM_TOKEN_RECEIVED_INCREMENTALLY:"js_stream_token_received_incrementally",GENERATION_ENDED:"js_generation_ended"};
function msgs(){var S=live();return Array.isArray(S.messages)?S.messages:[];}
function chatLen(){var S=live();return Number(S.chatLen||0)||msgs().length;}
function byId(id){var a=msgs();for(var i=0;i<a.length;i++){if(a[i].message_id===id)return a[i];}return null;}
function normId(v){var S=live();var total=chatLen();if(v===undefined||v===null||v===""||v==="latest")return S.latestId;var n=Number(v);if(!isFinite(n))return S.latestId;if(n<0)n=total+n;if(n<0)n=0;if(total>0&&n>total-1)n=total-1;return n;}
function msgVars(id){var S=live();var total=chatLen();if(id===S.currentId)return S.latest||{};var m=byId(id);if(m)return m.data||{};if(total>0&&id===total-1)return S.latest||{};return {};}
window.getVariables=function(opt){var r=hostCall('getVariables',arguments);if(r.ok&&r.v&&typeof r.v==='object')return r.v;var S=live();opt=opt||{};var t=opt.type||"chat";
if(t==="message")return msgVars(normId(opt.message_id));
if(t==="chat")return S.chat||{};
if(t==="global")return (S.globals&&S.globals.global)||{};
if(t==="character")return (S.globals&&S.globals.character)||{};
if(t==="script")return (S.globals&&S.globals.script)||{};
return S.all||{};};
window.getAllVariables=function(){var S=live();var r=hostCall('__sdAllVariables',[S.currentId,S.swipeId]);if(r.ok&&r.v&&typeof r.v==='object')return r.v;return S.all||{};};
window.getCurrentMessageId=function(){var r=hostCall('__sdCurrentFloor',[]);if(r.ok&&typeof r.v==='number'&&isFinite(r.v))return r.v;return live().currentId;};
window.getLastMessageId=function(){var r=hostCall('getLastMessageId',[]);if(r.ok&&typeof r.v==='number'&&isFinite(r.v))return r.v;return live().lastId;};
window.getIframeName=function(){return 'TH-message--'+window.getCurrentMessageId()+'--0';};
window.eventOn=function(t,l){var r=hostCall('eventOn',arguments);if(r.ok){if(r.v&&typeof r.v.stop==='function')evStops.push(r.v);return r.v||{stop:function(){}};}return {stop:function(){}};};
window.eventOnce=function(t,l){var r=hostCall('eventOnce',arguments);if(r.ok){if(r.v&&typeof r.v.stop==='function')evStops.push(r.v);return r.v||{stop:function(){}};}return {stop:function(){}};};
window.eventRemoveListener=function(t,l){var r=hostCall('eventRemoveListener',arguments);return r.ok?r.v:undefined;};
window.eventEmit=function(){var r=hostCall('eventEmit',arguments);if(r.ok)return r.v;return Promise.resolve();};
window.getChatMessages=function(arg,opt){var hr=hostCall('getChatMessages',arguments);if(hr.ok)return hr.v;var S=live();opt=opt||{};
var a=msgs(),total=chatLen();
var role=opt.role||"all",hide=opt.hide_state||"all",inc=!!opt.include_swipes;
var raw=(arg===undefined||arg===null)?"":String(arg).replace(/\\{\\{lastMessageId\\}\\}/gi,String(S.lastId)).replace(/\\{\\{currentMessageId\\}\\}/gi,String(S.currentId)).trim();
var start,end,m;
if(raw===""||raw==="latest"){start=end=S.latestId;}
else if(/^-?\\d+$/.test(raw)){var n=Number(raw);if(n<0)n=total+n;start=end=n;}
else if((m=raw.match(/^(-?\\d+)\\s*-\\s*(-?\\d+)$/))){var x=Number(m[1]),y=Number(m[2]);if(x<0)x=total+x;if(y<0)y=total+y;if(x>y){var t=x;x=y;y=t;}start=x;end=y;}
else{start=end=S.latestId;}
var out=[];
for(var i=0;i<a.length;i++){var it=a[i];
if(it.message_id<start||it.message_id>end)continue;
if(role!=="all"&&it.role!==role)continue;
if(hide!=="all"&&((hide==="hidden")!==!!it.is_hidden))continue;
var data=(it.message_id===S.currentId)?(S.latest||{}):(it.data||{});
var sw=Array.isArray(it.swipes)?it.swipes:[it.message];
var sd=Array.isArray(it.swipes_data)?it.swipes_data:[data];
if(inc){out.push({message_id:it.message_id,name:it.name,role:it.role,is_hidden:!!it.is_hidden,swipe_id:it.swipe_id||0,swipes:sw,swipes_data:sd,swipes_info:sw.map(function(){return {};})});}
else{out.push({message_id:it.message_id,name:it.name,role:it.role,is_hidden:!!it.is_hidden,message:it.message,data:data,extra:{},swipe_id:it.swipe_id||0,swipes:sw,swipes_data:sd});}
}
return out;};
window.setChatMessages=function(list,opt){var r=hostCall('setChatMessages',arguments);if(r.ok)return r.v;return call("setChatMessages",[list||[],opt||{}]).then(function(){return true;});};
window.triggerSlash=function(cmd){var r=hostCall('triggerSlash',arguments);if(r.ok)return r.v;return call("triggerSlash",[String(cmd)]);};
window.waitGlobalInitialized=function(g){return new Promise(function(res){try{if(window[g]===undefined&&window.parent&&window.parent[g]!==undefined)window[g]=window.parent[g];}catch(e){}res(window[g]);});};
window.replaceVariables=function(vars,opt){var r=hostCall('replaceVariables',arguments);if(r.ok)return r.v;return call("replaceVariables",[vars||{},opt||{type:"chat"}]).then(function(){return true;});};
window.insertOrAssignVariables=function(vars,opt){var r=hostCall('insertOrAssignVariables',arguments);if(r.ok)return r.v;return call("insertOrAssignVariables",[vars||{},opt||{type:"chat"}]).then(function(){return true;});};
window.updateVariablesWith=function(updater,opt){var hr=hostCall('updateVariablesWith',arguments);if(hr.ok)return hr.v;opt=opt||{type:"chat"};var cur;try{cur=window.getVariables(opt);}catch(e){cur={};}var res;try{res=updater(cur);}catch(e){return Promise.reject(e);}
if(res&&typeof res.then==="function")return res.then(function(nv){nv=nv||{};return call("replaceVariables",[nv,opt]).then(function(){return nv;});});
res=res||{};return call("replaceVariables",[res,opt]).then(function(){return res;});};
window.deleteVariable=function(key,opt){var r=hostCall('deleteVariable',arguments);if(r.ok)return r.v;return call("deleteVariable",[String(key),opt||{type:"chat"}]).then(function(){return true;});};
window.Mvu=(function(){
var stub={events:{VARIABLE_INITIALIZED:"mag_variable_initialized",VARIABLE_UPDATE_STARTED:"mag_variable_update_started",COMMAND_PARSED:"mag_command_parsed",VARIABLE_UPDATE_ENDED:"mag_variable_update_ended",BEFORE_MESSAGE_UPDATE:"mag_before_message_update"},
getMvuData:function(opt){return window.getVariables(opt||{type:"message",message_id:window.getCurrentMessageId()});},
getCurrentMvuData:function(){return window.getVariables({type:"message",message_id:window.getCurrentMessageId()});},
parseMessage:function(text,old){return call("parseMessage",[String(text),old||window.getVariables({type:"message",message_id:window.getCurrentMessageId()})]);},
replaceMvuData:function(data,opt){return call("replaceMvuData",[data||{},opt||{type:"message",message_id:window.getCurrentMessageId()}]).then(function(){return true;});},
replaceCurrentMvuData:function(data){return window.Mvu.replaceMvuData(data,{type:"message",message_id:window.getCurrentMessageId()});}};
// 宿主页面上挂着 MVU 脚本暴露的真实 Mvu 接口时优先使用（与聊天正文里的状态栏完全一致），读不到再退回内置实现
var PM=null;try{PM=(window.parent&&window.parent.Mvu)||null;}catch(e){}
if(PM&&typeof PM==='object'){
var out={};for(var k in stub){try{out[k]=stub[k];}catch(e){}}
try{for(var k2 in PM){if(typeof PM[k2]==='function')out[k2]=PM[k2];else if(out[k2]===undefined)out[k2]=PM[k2];}}catch(e){}
try{if(PM.events&&typeof PM.events==='object')out.events=PM.events;}catch(e){}
out.getCurrentMvuData=stub.getCurrentMvuData;out.replaceCurrentMvuData=stub.replaceCurrentMvuData;
return out;}
return stub;})();
window.toastr={info:function(m,t){call("toast",["info",String(m||"")]).catch(function(){});},success:function(m,t){call("toast",["success",String(m||"")]).catch(function(){});},warning:function(m,t){call("toast",["warning",String(m||"")]).catch(function(){});},error:function(m,t){call("toast",["error",String(m||"")]).catch(function(){});}};
function autoExpand(){try{
function hiddenOf(el){try{return !el||el.hidden===true||(el.getClientRects&&el.getClientRects().length===0);}catch(e){return false;}}
function nested(el){for(var p=el.parentElement;p&&p!==document.body;p=p.parentElement){if(p.__sdAutoExpanded)return true;}return false;}
var ds=document.querySelectorAll('details:not([open])');
for(var i=0;i<ds.length;i++){var d=ds[i];if(hiddenOf(d)||nested(d))continue;d.__sdAutoExpanded=true;try{d.open=true;}catch(e){}}
var bs=document.querySelectorAll('[aria-expanded="false"]');
for(var j=0;j<bs.length;j++){
var b=bs[j];
if(hiddenOf(b)||nested(b))continue;
// 弹窗/菜单触发器（aria-haspopup）不是折叠面板，点了会弹出对话框
if(b.hasAttribute('aria-haspopup'))continue;
// 必须明确 aria-controls 指向一个当前确实收起的区域，否则不乱点
var cid=b.getAttribute('aria-controls');
var tgt=cid?document.getElementById(cid):null;
if(!tgt||!hiddenOf(tgt))continue;
// 指向弹窗/对话框的不是折叠面板，点了会弹模态，跳过
try{if(tgt.tagName==='DIALOG'||tgt.getAttribute('role')==='dialog'||(tgt.querySelector&&tgt.querySelector('dialog')))continue;}catch(e){}
b.__sdAutoExpanded=true;
try{b.click();}catch(e){}
}
}catch(e){}}
if(FLAGS.expandAll){try{if(document.readyState==='loading'){document.addEventListener('DOMContentLoaded',autoExpand,{once:true});}else{autoExpand();}}catch(e){}}
function unlockHeights(){try{
if(!document.body)return;
var all=document.body.querySelectorAll('*');
for(var i=0;i<all.length;i++){var el=all[i];var tag=el.tagName;
if(tag==='SCRIPT'||tag==='STYLE'||tag==='LINK'||tag==='BR'||tag==='HR'||tag==='CANVAS'||tag==='SVG'||tag==='IMG'||tag==='VIDEO'||tag==='IFRAME'||tag==='INPUT'||tag==='TEXTAREA'||tag==='SELECT'||tag==='OPTION')continue;
var cs=window.getComputedStyle(el);if(!cs)continue;
var oy=cs.overflowY,mh=cs.maxHeight;
var clipped=el.scrollHeight>el.clientHeight+2;
if((mh&&mh!=='none')||oy==='auto'||oy==='scroll'||(oy==='hidden'&&clipped)||clipped){
el.style.setProperty('height','auto','important');el.style.setProperty('max-height','none','important');el.style.setProperty('min-height','0','important');el.style.setProperty('overflow','visible','important');}
}
}catch(e){}}
if(FLAGS.unlockHeight){try{var runUnlock=function(){try{window.requestAnimationFrame(unlockHeights);}catch(e){unlockHeights();}};if(document.readyState==='loading'){document.addEventListener('DOMContentLoaded',runUnlock,{once:true});}else{runUnlock();}setTimeout(unlockHeights,300);}catch(e){}}
// 酒馆助手消息 iframe 里还提供 TavernHelper 全局对象（window.TavernHelper.getVariables(...) 等写法），这里同样暴露
try{if(!window.TavernHelper)window.TavernHelper=window;}catch(e){}
window.SillyTavern={getContext:function(){var r=hostCall('__stContext',[]);if(r.ok&&r.v)return r.v;var S=live();return {name1:S.charName||"",name2:S.userName||"",chat:msgs().map(function(m){return {name:m.name,is_user:m.role==="user",is_system:m.role==="system",mes:m.message};})};}};
})();`;
  return '<script>' + shim + '<\/script>';
}

/* 把宿主桥接挂到酒馆页面 window 上：srcdoc iframe 导航会重置它自己的 window 属性，
   但 parent（酒馆页面）上的对象一直都在，shim 里直接从这里取 __sdCall / 当前状态 / jQuery / lodash */
function publishHostBridge() {
  try {
    hostWin.__ST_STATUS_DOCK_HOST__ = {
      call: callHostApi,
      getState: function () { return dockState.liveState || null; },
      getJquery: function () { try { return hostWin.jQuery || hostWin.$ || null; } catch (e) { return null; } },
      getLodash: function () { try { const lo = hostGlobal('_'); if (lo) return lo; } catch (e) {} try { return hostWin._ || null; } catch (e) { return null; } },
    };
  } catch (e) {}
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
    // 状态栏里改完变量/消息后：尽快用新数据重建面板（新快照 → 签名变化 → iframe 用新变量重新渲染）
    const afterWrite = () => scheduleDockRefresh(200);
    const afterSoftWrite = () => scheduleSoftRefresh(60);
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
          afterWrite();
        }, (err) => reply(false, (err && err.message) || err));
        return;
      }
      if (method === 'replaceVariables' || method === 'insertOrAssignVariables' || method === 'deleteVariable') {
        const fn = method === 'replaceVariables' ? (typeof replaceVariables === 'function' ? replaceVariables : null)
          : method === 'insertOrAssignVariables' ? (typeof insertOrAssignVariables === 'function' ? insertOrAssignVariables : null)
            : (typeof deleteVariable === 'function' ? deleteVariable : null);
        if (!fn) return reply(false, method + ' 不可用');
        const opt = args[1] && typeof args[1] === 'object' ? args[1] : { type: 'chat' };
        Promise.resolve(fn(args[0] || (method === 'deleteVariable' ? '' : {}), opt)).then((res) => {
          reply(true, res === undefined ? true : res);
          afterSoftWrite();
        }, (err) => reply(false, (err && err.message) || err));
        return;
      }
      if (method === 'parseMessage') {
        let fn = null;
        try { if (typeof Mvu !== 'undefined' && Mvu && typeof Mvu.parseMessage === 'function') fn = Mvu.parseMessage; } catch (e) {}
        if (!fn) {
          try { if (hostWin.Mvu && typeof hostWin.Mvu.parseMessage === 'function') fn = hostWin.Mvu.parseMessage; } catch (e) {}
        }
        if (!fn) return reply(false, 'Mvu.parseMessage 不可用');
        Promise.resolve(fn(String(args[0] || ''), args[1] || {})).then((res) => {
          reply(true, res);
          if (res) afterSoftWrite();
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
          afterSoftWrite();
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
