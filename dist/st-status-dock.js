/*! ST-StatusDock v0.10.41 | 通用状态栏侧边栏 | built 2026-12-31T08:48:42.243Z */
(function () {
'use strict';
const VERSION = "0.10.41";

/* ================= 00-base.js ================= */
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


/* 酒馆助手脚本 iframe 重载时注入的「清理保护器」会给 window.parent.document.createElement 创建的元素打上
   data-th-iframe-id 标记，并在 iframe 卸载时把所有带同一标记的元素删掉。同一脚本重载时新旧 iframe 的 id 相同，
   旧 iframe 的延迟清理会把新实例刚注入的菜单入口 / 样式 / 界面一并删掉。这里创建后立刻摘掉标记，
   本脚本创建的元素只由自己的 dispose 管理。 */
function hostCreate(tag) {
  const el = hostDoc.createElement(tag);
  try { if (el && el.removeAttribute) el.removeAttribute('data-th-iframe-id'); } catch (e) {}
  return el;
}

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

/* 深层常量：单个变量值超长（比如存档暴走写出几十 MB 的 stat_data）时，时间戳/签名计算直接降级到哈希/计数，
   绝不让 JSON.stringify 把主线程卡死 */
const SD_DEEP_MAX = 120000;

function sdDeepCopy(v, depth) {
  if (v == null || typeof v !== 'object') return v;
  const d = depth || 0;
  if (Array.isArray(v)) {
    const out = new Array(v.length);
    for (let i = 0; i < v.length; i++) out[i] = sdDeepCopy(v[i], d + 1);
    return out;
  }
  const out = {};
  const keys = Object.keys(v);
  for (let i = 0; i < keys.length; i++) out[keys[i]] = sdDeepCopy(v[keys[i]], d + 1);
  return out;
}

/* 去掉 MVU 的 schema / initialized_lorebooks（体积大、状态栏不读）：给「状态无关」的实时推送用 */
function stripMvuMeta(o) {
  if (!o || typeof o !== 'object') return o;
  if (o.schema === undefined && o.initialized_lorebooks === undefined) return o;
  const out = {};
  for (const k in o) {
    if (k === 'schema' || k === 'initialized_lorebooks') continue;
    out[k] = o[k];
  }
  return out;
}

function jsonSize(obj) {
  try {
    const s = JSON.stringify(obj);
    return s ? s.length : 0;
  } catch (e) {
    return 1e12;
  }
}

/* 时间戳 + 内容签名（精确）：同一毫秒内被写入两次也不会漏；极长变量改用长度+哈希，避免 stringify 卡顿 */
function makeStampVal(v) {
  const t = Date.now();
  const base = stripMvuMeta(v) || {};
  let h = '';
  try {
    const json = JSON.stringify(base);
    h = hashKey(json.length > SD_DEEP_MAX ? json.slice(0, SD_DEEP_MAX) + '\u0001' + json.length : json);
  } catch (e) {
    h = 'e';
  }
  return t + ':' + h;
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

/* 去掉「思维链 / 推理过程」块（<thinking>…</thinking>、<think>…</think>、<reasoning>…</reasoning>、
   <Interleaving>…</Interleaving> 等成对标签，以及 summary 写着思维链/思考/推理的 <details> 折叠块）和
   MVU 变量更新指令块（<UpdateVariable>…</UpdateVariable>）。只处理「成对」块，不截断未闭合标签
   （输出是状态栏 HTML，脚本字符串里可能就写着 '<thinking>'，绝不能从那截断）；
   <script>/<style> 内部内容原样保留，不参与匹配。 */
const SD_REASON_TAGS = 'think|thinking|thought|thoughts|reasoning|reason|analysis|interleaving|cot|scratchpad|chain[-_]?of[-_]?thought';
const SD_HIDDEN_BLOCK_TAGS = 'updatetvariable|updatevariable|updatevariables|update_variable|update_variables|updatevar';
const SD_PAIR_RE = new RegExp('<(' + SD_REASON_TAGS + ')\\b[^>]*>[\\s\\S]*?<\\/\\1\\s*>', 'gi');
const SD_HIDDEN_PAIR_RE = new RegExp('<(' + SD_HIDDEN_BLOCK_TAGS + ')\\b[^>]*>[\\s\\S]*?<\\/\\1\\s*>', 'gi');
function sdStripReasoning(text) {
  let s = String(text == null ? '' : text);
  if (!s) return s;
  try {
    // 按 <script>/<style> 切段：只处理普通 HTML/文本段，脚本与样式原样保留
    const parts = s.split(/(<script\b[^>]*>[\s\S]*?<\/script\s*>|<style\b[^>]*>[\s\S]*?<\/style\s*>)/gi);
    for (let pi = 0; pi < parts.length; pi++) {
      const part = parts[pi];
      if (!part) continue;
      if (/^<(?:script|style)\b/i.test(part)) continue;
      let seg = part;
      for (let i = 0; i < 8; i++) {
        const next = seg.replace(SD_PAIR_RE, '').replace(SD_HIDDEN_PAIR_RE, '');
        if (next === seg) break;
        seg = next;
      }
      // 折叠块 <details><summary>思维链/思考过程/Reasoning…</summary>…</details>
      seg = seg.replace(/<details\b[^>]*>[\s\S]*?<\/details\s*>/gi, (all) => {
        const sm = all.match(/<summary\b[^>]*>([\s\S]*?)<\/summary\s*>/i);
        const title = sm ? sm[1].replace(/<[^>]*>/g, '') : '';
        return /思维链|思维过程|思考过程|思考|推理过程|推理|内心独白|reasoning|thinking|\bcot\b|chain[-_ ]?of[-_ ]?thought/i.test(title) ? '' : all;
      });
      parts[pi] = seg;
    }
    s = parts.join('');
  } catch (e) {}
  return s;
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
  // 直接取对象引用（不克隆）：模型回复刚生成完、变量还没落盘时，状态栏里 getVariables/getMvuData 立刻能读到最新值
  let mvuMsg = {};
  try {
    const mm = hostMvuGet({ type: 'message', message_id: id });
    if (mm && typeof mm === 'object' && hasVars(mm)) mvuMsg = mm;
  } catch (e) {}
  return {
    currentId: id,
    lastId: lastId,
    latestId: latestId,
    chatLen: chatArr.length,
    swipeId: swipeId,
    swipes: swipes,
    usesMsgVars: usesMsgVars,
    latest: latest || {},
    mvu: mvuMsg,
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
    return Object.assign({}, base, { currentId: floorId, swipeId: sid, raw: raw, swipes: swipes, latest: vars, mvu: vars, all: all, messages: messages });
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
    return Object.assign({}, base, { swipeId: k, raw: rawK, latest: latest, mvu: latest, all: all, messages: messages });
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
/* 直接读宿主真实 getVariables（只读）；不可用时返回 null */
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

/* MVU 脚本挂在酒馆页面上的真实接口（Mvu.getMvuData / Mvu.replaceMvuData） */
function hostMvuObj() {
  try { if (typeof Mvu !== 'undefined' && Mvu && typeof Mvu.getMvuData === 'function') return Mvu; } catch (e) {}
  try { const m = hostWin.Mvu; if (m && typeof m.getMvuData === 'function') return m; } catch (e) {}
  return null;
}
function hostMvuGet(opt) {
  try {
    const m = hostMvuObj();
    if (m) return m.getMvuData(opt);
  } catch (e) {}
  return hostGetVariablesRaw(opt);
}

/* ============ 实时变量链路（核心） ============
   问题：MVU 把变量写在「酒馆页面」的 chat[i].variables[swipe_id] 里（replaceVariables 每次都会换掉整个对象引用、
   getVariables 返回 klona 克隆），状态栏 iframe 缓存了引用 / 只在自己事件里重读，就永远看到旧数据。
   做法：
   ① 每个变量作用域（message/chat/global/character）维护一份「活对象」ref：shim 的 getVariables /
      getAllVariables / Mvu.getMvuData 都返回它，引用永不过期；
   ② 宿主真实存储里的对象若被整体换掉（replaceVariables / updateVariablesWith 换引用）或原地改写（MVU 直接改
      stat_data、聊天变量面板直接编辑），把新内容原地灌进活对象（不换引用），调用方手里的引用立刻看到最新值；
   ③ 每次变化记入总线日志：面板 iframe 每 300ms 拉一次，在自己的 iframe 里派发 'mag_variable_update_ended'、
      'mag_before_message_update'、'mag_variable_updated' 等事件，只缓存引用的状态栏也能按新数据重渲染；
      面板自己写变量同样会收到（它看不到宿主侧这次写入的真实事件） */
const SD_EVT_UPDATE_ENDED = 'mag_variable_update_ended';
const SD_EVT_BEFORE_UPDATE = 'mag_before_message_update';
const SD_EVT_SINGLE_UPDATED = 'mag_variable_updated';
const SD_EVT_MVU_INIT = 'global_Mvu_initialized';

/* 所有面板 iframe 共享的「活对象」表：key → { opt, ref(对象引用), sig(上次同步时宿主对象的签名), keep(用户改过) } */
const sdLive = { card: '', scopes: Object.create(null) };

/* 总线日志：每次同步发现变化就推一条；面板带着 since 来取，取到的就是「还没派发过的」 */
const sdLogBag = { seq: 0, items: [] };
function sdLogPush(evt) {
  if (!evt) return;
  sdLogBag.seq++;
  evt.seq = sdLogBag.seq;
  sdLogBag.items.push(evt);
  if (sdLogBag.items.length > 96) sdLogBag.items.splice(0, sdLogBag.items.length - 96);
}
function sdLogSince(since) {
  const s = Number(since);
  if (!isFinite(s) || s < 0 || s > sdLogBag.seq) return { seq: sdLogBag.seq, events: [] };
  const out = [];
  for (let i = 0; i < sdLogBag.items.length; i++) {
    const e = sdLogBag.items[i];
    if (e && e.seq > s) out.push(e);
  }
  return { seq: sdLogBag.seq, events: out };
}

/* 变量对象签名：JSON 化后取 hashKey；超大对象取头尾+长度，避免每次轮询做全量字符串化。
   stripMeta=true 时忽略 MVU 的 schema / initialized_lorebooks（体积大、状态栏不读、几乎不变） */
function sdHashOf(v, stripMeta) {
  let src = v;
  if (stripMeta) { try { src = stripMvuMeta(v); } catch (e) { src = v; } }
  let json = '';
  try { json = JSON.stringify(src); } catch (e) { return 'e'; }
  if (json === undefined || json === null) return 'e';
  try {
    if (json.length > SD_DEEP_MAX) {
      // 首尾各取 8KB：状态栏改的常是末尾楼层数组里的字段；中段变动在大对象里概率低，且换引用路径会被 swap 捕获
      const head = json.slice(0, 8192), tail = json.slice(-8192);
      return 'L' + json.length + ':' + hashKey(head + '\u0001' + tail + '\u0001' + json.length);
    }
    return hashKey(json);
  } catch (e) { return 'e'; }
}

/* 给事件日志留一份「更新前」快照（变量更新事件的第二个参数）：太大就放弃，避免日志常驻几 MB 数据 */
function sdLogSnapshot(v) {
  try {
    const json = JSON.stringify(v);
    if (!json || json.length > 80000) return null;
    return JSON.parse(json);
  } catch (e) { return null; }
}

/* 和宿主 get_variables_without_clone 一致的楼层解析：undefined / 'latest' → 最后一个非 system 楼层；数字越界夹回合法范围 */
function sdResolveMessageId(id) {
  let chatArr = [];
  try { const ctx = getCtx(); chatArr = ctx && Array.isArray(ctx.chat) ? ctx.chat : []; } catch (e) {}
  const total = chatArr.length;
  if (id === undefined || id === null || id === '' || id === 'latest') {
    for (let i = total - 1; i >= 0; i--) {
      const m = chatArr[i];
      if (m && m.is_system !== true) return i;
    }
    return total > 0 ? total - 1 : -1;
  }
  let n = Number(id);
  if (!isFinite(n)) return total > 0 ? total - 1 : -1;
  n = Math.trunc(n);
  if (n < 0) n = total + n;
  if (n < 0) n = 0;
  if (total > 0 && n > total - 1) n = total - 1;
  return n;
}

function sdSwipeOfId(id) {
  const ctx = getCtx();
  const arr = ctx && Array.isArray(ctx.chat) ? ctx.chat : [];
  const m = arr[id];
  return m ? Number(m.swipe_id || 0) : 0;
}
function sdCardKey() {
  const ctx = getCtx() || {};
  return String(ctx.characterId == null ? '' : ctx.characterId) + '|' + String(ctx.chatId == null ? '' : ctx.chatId);
}
/* 角色/聊天标识是否有效（切换瞬间 characterId / chatId 可能短暂为空，不能因此把活对象表清空） */
function sdCardKeyUsable(key) {
  const s = String(key || '');
  const i = s.indexOf('|');
  if (i < 0) return false;
  return s.slice(0, i) !== '' && s.slice(i + 1) !== '';
}
/* 检查角色/聊天是否真的换了：只有「旧的有效、新的也有效且不同」才重置活对象表 */
function sdCheckCardChange() {
  let card = '';
  try { card = sdCardKey(); } catch (e) {}
  if (card === sdLive.card) return false;
  if (!sdCardKeyUsable(card)) return false;
  if (sdLive.card && sdCardKeyUsable(sdLive.card)) {
    sdLive.card = card;
    sdLive.scopes = Object.create(null);
    return true;
  }
  sdLive.card = card;
  return false;
}

/* 作用域归一化：type 缺省 → chat；message → 楼层 + 该楼当前 swipe（同一楼不同 swipe 是不同的变量对象） */
function sdNormOpt(opt) {
  const o = opt && typeof opt === 'object' ? Object.assign({}, opt) : {};
  const t = String(o.type || 'chat');
  o.type = t;
  if (t === 'message') {
    const id = sdResolveMessageId(o.message_id);
    o.message_id = id;
    o.swipe_id = (o.swipe_id != null && isFinite(Number(o.swipe_id))) ? Number(o.swipe_id) : sdSwipeOfId(id);
  }
  return o;
}
function sdScopeKey(o) {
  const t = o.type;
  if (t === 'message') return 'm:' + o.message_id + ':' + o.swipe_id;
  if (t === 'chat') return 'chat';
  if (t === 'global') return 'g';
  if (t === 'character') return 'c';
  if (t === 'script') return 's:' + String(o.script_id || 'self');
  if (t === 'extension') return 'e:' + String(o.extension_id || '');
  if (t === 'preset') return 'p';
  return 'chat';
}

/* 宿主真实存储里这个作用域的「对象身份」：拿到它就是拿到了酒馆页面实际在用的那个对象 */
function sdRawSlot(o) {
  try {
    const ctx = getCtx() || {};
    const t = o.type;
    if (t === 'message') {
      const arr = Array.isArray(ctx.chat) ? ctx.chat : [];
      const m = arr[o.message_id];
      if (!m) return null;
      if (Array.isArray(m.variables)) {
        const cur = m.variables[o.swipe_id];
        return cur && typeof cur === 'object' ? cur : null;
      }
      return m.variables && typeof m.variables === 'object' ? m.variables : null;
    }
    if (t === 'chat') {
      const md = ctx.chatMetadata;
      return md && md.variables && typeof md.variables === 'object' ? md.variables : null;
    }
    if (t === 'global') {
      try {
        const es = hostWin.extension_settings;
        if (es && es.variables && es.variables.global && typeof es.variables.global === 'object') return es.variables.global;
      } catch (e) {}
      return null;
    }
    if (t === 'character') {
      try {
        const ch = ctx.characters && ctx.characters[ctx.characterId];
        const th = ch && ch.extensions && ch.extensions.tavern_helper;
        if (th && th.variables && typeof th.variables === 'object') return th.variables;
      } catch (e) {}
      return null;
    }
  } catch (e) {}
  return null;
}

/* 作用域当前值的「真值」：message/chat/global/character 直接读宿主存储里的对象（不克隆），其它走宿主 API */
function sdReadScope(o) {
  if (o.type === 'script' || o.type === 'extension' || o.type === 'preset') {
    try {
      const fn = hostGlobal('getVariables');
      const r = typeof fn === 'function' ? fn(o) : null;
      return r && typeof r === 'object' ? r : null;
    } catch (e) { return null; }
  }
  return sdRawSlot(o);
}

/* 把 src 的内容原地灌进 dst（保持 dst 引用不变）：删掉多余键、覆盖/新增，递归对象与数组 */
function sdReplaceInPlace(dst, src) {
  if (dst === src) return dst;
  if (!dst || typeof dst !== 'object') return sdDeepCopy(src);
  if (!src || typeof src !== 'object') {
    if (Array.isArray(dst)) dst.length = 0;
    return dst;
  }
  const sk = Object.keys(src);
  if (Array.isArray(dst)) {
    dst.length = sk.length;
    for (let i = 0; i < sk.length; i++) {
      const k = sk[i];
      const sv = src[k];
      const dv = dst[k];
      const both = sv && typeof sv === 'object' && dv && typeof dv === 'object' && (Array.isArray(sv) === Array.isArray(dv));
      if (both) sdReplaceInPlace(dv, sv);
      else if (dv !== sv) { try { dst[k] = sdDeepCopy(sv); } catch (e) { dst[k] = sv; } }
    }
    return dst;
  }
  for (const dk of Object.keys(dst)) {
    if (!Object.prototype.hasOwnProperty.call(src, dk)) { try { delete dst[dk]; } catch (e) {} }
  }
  for (let i = 0; i < sk.length; i++) {
    const k = sk[i];
    const sv = src[k];
    const dv = dst[k];
    const both = sv && typeof sv === 'object' && dv && typeof dv === 'object' && (Array.isArray(sv) === Array.isArray(dv));
    if (both) sdReplaceInPlace(dv, sv);
    else if (dv !== sv) { try { dst[k] = sdDeepCopy(sv); } catch (e) { dst[k] = sv; } }
  }
  return dst;
}

/* 直接调用宿主真实函数（不经过 callHostApi 的写后处理，避免递归） */
function hostCallDirect(name, args) {
  let fn = hostGlobal(name);
  if (typeof fn !== 'function') {
    try { if (hostWin && typeof hostWin[name] === 'function') fn = hostWin[name].bind(hostWin); } catch (e) {}
  }
  if (typeof fn !== 'function') throw new Error(name + ' 不可用');
  return fn.apply(null, args || []);
}

/* 变化后通知所有面板 iframe：让它们拉一次日志、把活对象变化映射成自己的事件 */
function sdNotifyFrames(key) {
  try {
    if (typeof dockState === 'undefined' || !dockState || !dockState.items) return;
    Object.keys(dockState.items).forEach((n) => {
      try {
        const it = dockState.items[n];
        const w = it && it.frame && it.frame.contentWindow;
        if (w && typeof w.__sdNotify === 'function') w.__sdNotify(key || '');
      } catch (e) {}
    });
  } catch (e) {}
}

/* ---- 宿主事件转发：状态栏在面板里 eventOn 监听了某个事件名时，宿主把同名事件转发进变化日志，
   面板拉到后在本地事件表里派发（与酒馆页面里状态栏 iframe 收到的事件一致；同名事件只向宿主订阅一次） ---- */
const sdWatchedEvents = Object.create(null); // name -> true（同名事件只订阅一次，幂等）
/* 最近一次「真实 MVU 变量事件」被转发的时间：MVU 自己的更新会发真实事件，变量日志那边就不用再合成一遍 */
let sdHostMvuEvtAt = 0;
const SD_MVU_UPDATE_EVENTS = { mag_variable_update_ended: 1, mag_before_message_update: 1, mag_variable_updated: 1, mag_variable_update_started: 1, mag_command_parsed: 1 };
function sdWatchHostEvent(name) {
  name = String(name || '');
  if (!name || sdWatchedEvents[name]) return;
  if (typeof eventOn !== 'function') return;
  const fn = function () {
    if (SD_MVU_UPDATE_EVENTS[name]) sdHostMvuEvtAt = Date.now();
    const args = [];
    for (let i = 0; i < arguments.length; i++) {
      const v = arguments[i];
      args.push(typeof v === 'function' ? undefined : v);
    }
    sdLogPush({ type: 'evt', name: name, args: args });
    sdNotifyFrames('');
  };
  try {
    eventOn(name, fn);
    sdWatchedEvents[name] = true;
  } catch (e) {}
}
/* 保留接口：宿主事件订阅是一次性的（面板重建/销毁不影响，新面板照常能收到） */
function sdUnwatchHostEvent() {}

/* ---- 头像路径：与酒馆助手消息 iframe 的 .char_avatar / .user_avatar 类名和 getCharAvatarPath() 对齐 ---- */
function sdAvatarPath(kind, arg) {
  try {
    if (kind === 'char') {
      const fn = hostGlobal('getCharAvatarPath');
      if (typeof fn === 'function') {
        const p = fn(arg || 'current');
        if (typeof p === 'string' && p) return p;
      }
      const ctx = getCtx() || {};
      const ch = ctx.characters && ctx.characters[ctx.characterId];
      const av = ch && ch.avatar ? String(ch.avatar) : '';
      if (av && av !== 'none') return '/characters/' + encodeURIComponent(av);
      return null;
    }
    const fn2 = hostGlobal('getPersonaAvatarPath');
    if (typeof fn2 === 'function') {
      const p = fn2(arg || 'current');
      if (typeof p === 'string' && p) return p;
    }
  } catch (e) {}
  return null;
}
function sdAvatarCss() {
  let css = '';
  try {
    const c = sdAvatarPath('char', 'current');
    if (c) css += '.char_avatar,.char-avatar{background-image:url("' + c + '");}';
    const u = sdAvatarPath('user', 'current');
    if (u) css += '.user_avatar,.user-avatar{background-image:url("' + u + '");}';
  } catch (e) {}
  return css;
}

/* 登记一个作用域；已登记的直接返回。
   ent.ref = 交给面板的「永久活对象」（引用永不变）；ent.hostRef = 宿主当前真实对象；ent.sig = 上次同步时活对象内容的签名 */
function sdEnsureScope(o) {
  const norm = sdNormOpt(o);
  const key = sdScopeKey(norm);
  try { sdCheckCardChange(); } catch (e) {}
  let ent = sdLive.scopes[key];
  if (!ent) {
    ent = { key: key, opt: norm, ref: null, hostRef: null, sig: '', hashAt: 0, keep: false };
    sdLive.scopes[key] = ent;
  }
  return ent;
}

/* 同步一个作用域（从宿主读真实值，变化则原地灌进活对象并记日志）；返回 ent。
   换引用（replaceVariables / updateVariablesWith / setChatMessages data）每个 tick 都能靠对象身份立刻发现；
   同一对象上的原地改写（变量管理器直接改字段）要算签名，签名较重，限制到每 1.2s 最多算一次 */
const SD_HASH_THROTTLE = 1200;
function sdSyncScope(key, o) {
  const ent = sdLive.scopes[key];
  if (!ent) return null;
  const opt = o || ent.opt;
  let latest = null;
  try { latest = sdReadScope(opt); } catch (e) {}
  if (!latest || typeof latest !== 'object') {
    /* 存储还没建：保留活对象（可能是还没挂上去的空对象），下次再跟 */
    return ent;
  }
  const isMsg = opt.type === 'message';
  if (!ent.ref || typeof ent.ref !== 'object') {
    // 第一次拿到真实对象：直接把宿主对象交给面板，之后它被替换时原对象仍作为活对象继续保留
    ent.ref = latest;
    ent.hostRef = latest;
    ent.sig = sdHashOf(latest, isMsg);
    ent.hashAt = Date.now();
    return ent;
  }
  if (latest !== ent.hostRef) {
    /* 宿主换了引用（replaceVariables / updateVariablesWith / 存档恢复）：把新内容原地灌进活对象，再跟随新引用 */
    const before = sdLogSnapshot(ent.ref);
    ent.hostRef = latest;
    try { sdReplaceInPlace(ent.ref, latest); } catch (e) {}
    ent.sig = sdHashOf(latest, isMsg);
    ent.hashAt = Date.now();
    sdLogPush({ type: 'var', key: key, opt: ent.opt, reason: 'swap', before: before, quiet: (Date.now() - sdHostMvuEvtAt) < 2500 });
    return ent;
  }
  const now = Date.now();
  if (now - (ent.hashAt || 0) < SD_HASH_THROTTLE) return ent;
  let sig = 'e';
  try { sig = sdHashOf(latest, isMsg); } catch (e) {}
  ent.hashAt = now;
  /* 同一个宿主对象：宿主原地改写了它（MVU 直接字段赋值 / 聊天变量面板编辑）→ 把新内容原地灌进活对象，再记日志 */
  if (sig !== ent.sig && sig !== 'e') {
    const before = sdLogSnapshot(ent.ref);
    try { sdReplaceInPlace(ent.ref, latest); } catch (e) {}
    ent.sig = sig;
    sdLogPush({ type: 'var', key: key, opt: ent.opt, reason: 'host', before: before, quiet: (Date.now() - sdHostMvuEvtAt) < 2500 });
  }
  return ent;
}

/* 全量同步：所有已登记作用域。改了任何东西就记日志（日志由面板自己来取） */
function sdSyncAll() {
  if (disposed) return false;
  try { if (sdCheckCardChange()) return false; } catch (e) {}
  let changed = false;
  const keys = Object.keys(sdLive.scopes);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    const before = sdLogBag.seq;
    try { sdSyncScope(k, null); } catch (e) {}
    if (sdLogBag.seq > before) changed = true;
  }
  return changed;
}

/* ---- 返回给面板的读取接口 ---- */
function sdGetVariablesLive(opt) {
  const o = sdNormOpt(opt);
  let ent = sdEnsureScope(o);
  ent = sdSyncScope(ent.key, ent.opt) || ent;
  if (!ent.ref || typeof ent.ref !== 'object') {
    /* 存储里还没有：用宿主 replaceVariables 在存储上建一个空对象，之后状态栏读到的和宿主写入的是同一个它。
       楼层必须存在（replaceVariables 对越界楼层会抛错）；建不了就退回一个内存对象 */
    let ok = true;
    if (o.type === 'message') {
      const ctx = getCtx() || {};
      const arr = Array.isArray(ctx.chat) ? ctx.chat : [];
      ok = !!arr[o.message_id];
    }
    if (ok) {
      try {
        const r = hostCallDirect('replaceVariables', [{}, o]);
        if (r && typeof r.then === 'function') r.catch(() => {});
      } catch (e) {}
    }
    ent = sdEnsureScope(o);
    ent = sdSyncScope(ent.key, ent.opt) || ent;
    if (!ent.ref || typeof ent.ref !== 'object') { ent.ref = {}; ent.hostRef = null; ent.sig = sdHashOf(ent.ref); }
  }
  return ent.ref;
}

/* 面板 iframe 自己改了活对象的内部字段（例如 const d = Mvu.getMvuData(); d.stat_data.金币 = 100）：
   把活对象的内容原地灌回宿主当前的真实对象（不换宿主对象引用），再记日志、通知所有面板 */
function sdFlushScopeEdits(o) {
  const ent = sdEnsureScope(o);
  if (!ent.ref || typeof ent.ref !== 'object') return;
  const isMsg = ent.opt && ent.opt.type === 'message';
  let cur = null;
  try { cur = sdReadScope(ent.opt); } catch (e) {}
  if (cur && typeof cur === 'object') {
    if (cur !== ent.ref) { try { sdReplaceInPlace(cur, ent.ref); } catch (e) {} }
    ent.hostRef = cur;
    ent.sig = sdHashOf(cur, isMsg);
    ent.hashAt = Date.now();
  } else {
    // 宿主存储里还没有：用 replaceVariables 把活对象内容写进去，再看宿主后续怎么存
    try { hostCallDirect('replaceVariables', [sdDeepCopy(ent.ref), ent.opt]); } catch (e) {}
    try { sdSyncScope(ent.key, ent.opt); } catch (e) {}
  }
  ent.keep = false;
  sdLogPush({ type: 'var', key: ent.key, opt: ent.opt, reason: 'panel-edit', before: null, quiet: true });
  sdNotifyFrames(ent.key);
}

/* 与面板里的 getAllVariables 语义对齐：global → character → (script) → chat → 第 0..floor 楼消息变量（末楼用给定 swipe），
   每层都是活对象，面板拿到的合并结果里的嵌套值仍是活引用 */
function computeAllVariablesLive(floorId, swipeId) {
  const ctx = getCtx() || {};
  const chatArr = Array.isArray(ctx.chat) ? ctx.chat : [];
  let end = Number(floorId);
  if (floorId === undefined || floorId === null || !isFinite(end)) end = currentDisplayedFloor();
  end = Math.min(chatArr.length - 1, end);
  if (end < 0) end = chatArr.length - 1;
  const out = {};
  const merge = (obj) => {
    if (!obj || typeof obj !== 'object') return;
    const ks = Object.keys(obj);
    for (let i = 0; i < ks.length; i++) out[ks[i]] = obj[ks[i]];
  };
  try { merge(sdGetVariablesLive({ type: 'global' })); } catch (e) {}
  try { merge(sdGetVariablesLive({ type: 'character' })); } catch (e) {}
  try { merge(sdGetVariablesLive({ type: 'script' })); } catch (e) {}
  try { merge(sdGetVariablesLive({ type: 'chat' })); } catch (e) {}
  let sw = (swipeId === undefined || swipeId === null || swipeId === '') ? null : Number(swipeId);
  if (sw == null || !isFinite(sw)) {
    sw = Number((dockState.liveState && dockState.liveState.swipeId) || 0);
    if (!isFinite(sw)) sw = 0;
  }
  for (let i = 0; i <= end; i++) {
    if (!chatArr[i]) continue;
    try {
      const o = { type: 'message', message_id: i };
      if (i === end) o.swipe_id = sw;
      merge(sdGetVariablesLive(o));
    } catch (e) {}
  }
  return out;
}

/* ---- 写入后的回读：面板通过桥接写入变量后（宿主已写完），把宿主最新内容原地灌回活对象（活对象引用永不变）并记日志 ---- */
function sdAfterPanelWrite(o, reason) {
  const ent = sdEnsureScope(o);
  const isMsg = ent.opt && ent.opt.type === 'message';
  let cur = null;
  try { cur = sdReadScope(ent.opt); } catch (e) {}
  const before = sdLogSnapshot(ent.ref);
  if (cur && typeof cur === 'object') {
    if (ent.ref && typeof ent.ref === 'object' && cur !== ent.ref) { try { sdReplaceInPlace(ent.ref, cur); } catch (e) {} }
    ent.hostRef = cur;
    if (!ent.ref || typeof ent.ref !== 'object') ent.ref = cur;
    ent.sig = sdHashOf(ent.ref, isMsg);
    ent.hashAt = Date.now();
  }
  ent.keep = false;
  sdLogPush({ type: 'var', key: ent.key, opt: ent.opt, reason: reason || 'panel', before: before, quiet: true });
  sdNotifyFrames(ent.key);
  try { if (typeof refreshLiveStateNow === 'function') refreshLiveStateNow(); } catch (e) {}
  return ent.ref;
}

/* ---- 显示楼层 / 参数夹取等辅助 ---- */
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

/* ---- 面板 iframe 内桥接 shim ---- */
function buildBridgeShim(flags) {
  /* 事件常量表：卡片脚本会用 tavern_events.XXX / iframe_events.XXX 注册监听 */
  const tavernEvents = JSON.stringify({
    APP_READY: 'app_ready', EXTRAS_CONNECTED: 'extras_connected', MESSAGE_SWIPED: 'message_swiped',
    MESSAGE_SENT: 'message_sent', MESSAGE_RECEIVED: 'message_received', MESSAGE_EDITED: 'message_edited',
    MESSAGE_DELETED: 'message_deleted', MESSAGE_UPDATED: 'message_updated', MESSAGE_FILE_EMBEDDED: 'message_file_embedded',
    MESSAGE_REASONING_EDITED: 'message_reasoning_edited', MESSAGE_REASONING_DELETED: 'message_reasoning_deleted',
    MESSAGE_SWIPE_DELETED: 'message_swipe_deleted', MORE_MESSAGES_LOADED: 'more_messages_loaded',
    IMPERSONATE_READY: 'impersonate_ready', CHAT_CHANGED: 'chat_id_changed',
    GENERATION_AFTER_COMMANDS: 'GENERATION_AFTER_COMMANDS', GENERATION_STARTED: 'generation_started',
    GENERATION_STOPPED: 'generation_stopped', GENERATION_ENDED: 'generation_ended',
    SD_PROMPT_PROCESSING: 'sd_prompt_processing', EXTENSIONS_FIRST_LOAD: 'extensions_first_load',
    EXTENSION_SETTINGS_LOADED: 'extension_settings_loaded', SETTINGS_LOADED: 'settings_loaded',
    SETTINGS_UPDATED: 'settings_updated', MOVABLE_PANELS_RESET: 'movable_panels_reset',
    SETTINGS_LOADED_BEFORE: 'settings_loaded_before', SETTINGS_LOADED_AFTER: 'settings_loaded_after',
    CHATCOMPLETION_SOURCE_CHANGED: 'chatcompletion_source_changed', CHATCOMPLETION_MODEL_CHANGED: 'chatcompletion_model_changed',
    OAI_PRESET_CHANGED_BEFORE: 'oai_preset_changed_before', OAI_PRESET_CHANGED_AFTER: 'oai_preset_changed_after',
    OAI_PRESET_EXPORT_READY: 'oai_preset_export_ready', OAI_PRESET_IMPORT_READY: 'oai_preset_import_ready',
    WORLDINFO_SETTINGS_UPDATED: 'worldinfo_settings_updated', WORLDINFO_UPDATED: 'worldinfo_updated',
    CHARACTER_EDITOR_OPENED: 'character_editor_opened', CHARACTER_EDITED: 'character_edited',
    CHARACTER_PAGE_LOADED: 'character_page_loaded', USER_MESSAGE_RENDERED: 'user_message_rendered',
    CHARACTER_MESSAGE_RENDERED: 'character_message_rendered', FORCE_SET_BACKGROUND: 'force_set_background',
    CHAT_DELETED: 'chat_deleted', CHAT_CREATED: 'chat_created',
    GENERATE_BEFORE_COMBINE_PROMPTS: 'generate_before_combine_prompts', GENERATE_AFTER_COMBINE_PROMPTS: 'generate_after_combine_prompts',
    GENERATE_AFTER_DATA: 'generate_after_data', GENERATE_AFTER_FETCH: 'generate_after_fetch',
    CHARACTER_EDITOR_CLOSED: 'character_editor_closed',
    // MVU 变量引擎事件（与 Mvu.events 同名，状态栏用 eventOn(tavern_events.XXX) 也能拿到）
    mag_variable_initialized: 'mag_variable_initialized', mag_variable_update_started: 'mag_variable_update_started',
    mag_command_parsed: 'mag_command_parsed', mag_variable_update_ended: 'mag_variable_update_ended',
    mag_before_message_update: 'mag_before_message_update', mag_variable_updated: 'mag_variable_updated',
  });
  const iframeEvents = JSON.stringify({
    MESSAGE_IFRAME_RENDER_STARTED: 'message_iframe_render_started', MESSAGE_IFRAME_RENDER_ENDED: 'message_iframe_render_ended',
    GENERATION_REQUESTED: 'js_generation_requested', GENERATION_STARTED: 'js_generation_started',
    STREAM_TOKEN_RECEIVED_FULLY: 'js_stream_token_received_fully',
    STREAM_TOKEN_RECEIVED_INCREMENTALLY: 'js_stream_token_received_incrementally',
    GENERATION_ENDED: 'js_generation_ended',
  });
  const shim = `(function(){
var FLAGS=${JSON.stringify(flags || {})};
var EMPTY={messages:[],latest:{},all:{},chat:{},globals:{global:{},character:{},script:{}},currentId:0,lastId:0,latestId:0,chatLen:0,swipeId:0,swipes:[]};
function live(){if(!window.__sdPinned&&HOST&&HOST.getState){try{var h=HOST.getState();if(h&&typeof h==='object')return h;}catch(e){}}var s=window.__sdState;if(s&&typeof s==='object')return s;if(HOST&&HOST.getState){try{var h2=HOST.getState();if(h2&&typeof h2==='object')return h2;}catch(e){}}return EMPTY;}
var HOST=null;try{HOST=(window.parent&&window.parent.__ST_STATUS_DOCK_HOST__)||null;}catch(e){}
if(!HOST){try{HOST=(window.top&&window.top.__ST_STATUS_DOCK_HOST__)||null;}catch(e){}}
var pending={},seq=0;
window.addEventListener("message",function(ev){var d=ev.data;if(!d||d.__stStatusDock!=="result")return;var p=pending[d.id];if(!p)return;delete pending[d.id];if(d.ok)p.resolve(d.result);else p.reject(new Error(d.error||"call failed"));});
function call(method,args){return new Promise(function(resolve,reject){var id="c"+(++seq);pending[id]={resolve:resolve,reject:reject};try{window.parent.postMessage({__stStatusDock:"call",id:id,method:method,args:args},"*");}catch(e){delete pending[id];reject(e);}});}
window.__stStatusDockSetSnapshot=function(n){window.__sdState=n||EMPTY;};
function hostCall(n,args){if(typeof window.__sdCall==='function'){try{return {ok:true,v:window.__sdCall(n,args)};}catch(e){return {ok:false,e:e};}}if(HOST&&HOST.call){try{return {ok:true,v:HOST.call(n,args)};}catch(e){return {ok:false,e:e};}}return {ok:false};}
try{var PJ=window.parent;if(!window.$&&PJ&&PJ.jQuery){window.jQuery=PJ.jQuery;window.$=PJ.jQuery;}}catch(e){}
try{if(!window.$&&HOST&&HOST.getJquery){var hj=HOST.getJquery();if(hj){window.jQuery=hj;window.$=hj;}}}catch(e){}
try{var PL=window.parent;if(!window._&&PL&&PL._){window._=PL._;}}catch(e){}
try{if(!window._&&HOST&&HOST.getLodash){var hl=HOST.getLodash();if(hl)window._=hl;}}catch(e){}
try{if(!window.$){var jr=hostCall('__sdJquery',[]);if(jr.ok&&jr.v){window.jQuery=jr.v;window.$=jr.v;}}}catch(e){}
try{if(!window._){var lr=hostCall('__sdLodash',[]);if(lr.ok&&lr.v){window._=lr.v;}}}catch(e){}
// 状态栏用到 FontAwesome 图标类名时异步补上同一份 CDN 样式（酒馆助手消息 iframe 本来就带）；JS 插入不阻塞渲染
if(FLAGS.fa){try{var faLk=document.createElement('link');faLk.rel='stylesheet';faLk.href='https://testingcf.jsdelivr.net/npm/@fortawesome/fontawesome-free/css/all.min.css';var faHd=document.head||document.documentElement;if(faHd)faHd.appendChild(faLk);}catch(e){}}
// ================= 事件（面板内本地派发 + 宿主事件转发） =================
// 状态栏 iframe 里 eventOn 登记的监听放在本 iframe 自己的事件表里：
//   · 面板收到变量日志（宿主/MVU 改了变量）后在本地派发 mag_variable_update_ended / mag_variable_updated /
//     mag_variable_update_started 等事件 → 只缓存引用的状态栏立刻按被原地灌值的活对象重渲染；
//   · 不把监听注册到宿主 eventSource 上，避免「面板自己发的事件又绕回自己」以及重复触发；
//   · 状态栏监听了别的酒馆事件（MESSAGE_RECEIVED / MESSAGE_UPDATED / GENERATION_ENDED / 卡片自定义事件……）时，
//     通知宿主把同名事件转发进变化日志（每个事件名只订阅一次），面板拉到后照常在本地派发。
var evMap={};
var evWanted={};
var evConfirmed={};
function evWatch(t){if(!t||evWanted[t])return;evWanted[t]=1;try{var wr=hostCall('__sdWatchEvent',[t]);if(wr&&wr.ok)evConfirmed[t]=1;}catch(e){}}
function evAdd(t,l,once){var rec={t:t,l:l,once:!!once,stop:function(){evRemove(t,l);}};var arr=evMap[t];if(!arr){arr=[];evMap[t]=arr;}arr.push(rec);return rec;}
function evRemove(t,l){var arr=evMap[t];if(!arr)return;for(var i=0;i<arr.length;i++){if(arr[i].l===l){arr.splice(i,1);break;}}}
function evDispatch(t,args){var arr=evMap[t];if(!arr||!arr.length)return;var copy=arr.slice();for(var i=0;i<copy.length;i++){var rec=copy[i];if(rec.once)evRemove(t,rec.l);try{rec.l.apply(window,args||[]);}catch(e){try{console.error('[ST-StatusDock] 状态栏事件监听出错',t,e);}catch(e2){}}}}
function stopEvents(){evMap={};evWanted={};evConfirmed={};}
window.addEventListener('pagehide',stopEvents);
window.__sdStopEvents=stopEvents;
window.tavern_events=${tavernEvents};
window.iframe_events=${iframeEvents};
// ================= 变量（活对象） =================
// getVariables / getAllVariables / Mvu.getMvuData 返回宿主存储里的「活对象」：引用不过期，宿主改写后原地灌值
function flushEdits(opt){try{hostCall('__sdFlushEdits',[opt&&typeof opt==='object'?opt:{type:'chat'}]);}catch(e){}}
function msgs(){var S=live();return Array.isArray(S.messages)?S.messages:[];}
function chatLen(){var S=live();return Number(S.chatLen||0)||msgs().length;}
function byId(id){var a=msgs();for(var i=0;i<a.length;i++){if(a[i].message_id===id)return a[i];}return null;}
function normId(v){var S=live();var total=chatLen();if(v===undefined||v===null||v===""||v==="latest")return S.latestId;var n=Number(v);if(!isFinite(n))return S.latestId;if(n<0)n=total+n;if(n<0)n=0;if(total>0&&n>total-1)n=total-1;return n;}
function msgVars(id){var S=live();var total=chatLen();if(id===S.currentId)return S.latest||{};var m=byId(id);if(m)return m.data||{};if(total>0&&id===total-1)return S.latest||{};return {};}
window.getVariables=function(opt){opt=opt||{type:'chat'};
var r=hostCall('getVariables',[opt]);
if(r.ok&&r.v&&typeof r.v==='object')return r.v;
// 宿主桥接不可用：退回快照
var S=live();var t=opt.type||'chat';
if(t==='message')return msgVars(normId(opt.message_id));
if(t==='chat')return S.chat||{};
if(t==='global')return (S.globals&&S.globals.global)||{};
if(t==='character')return (S.globals&&S.globals.character)||{};
if(t==='script')return (S.globals&&S.globals.script)||{};
return S.all||{};};
window.getAllVariables=function(){var S=live();var r=hostCall('__sdAllVariables',[S.currentId,S.swipeId]);if(r.ok&&r.v&&typeof r.v==='object')return r.v;return S.all||{};};
window.getCurrentMessageId=function(){var r=hostCall('__sdCurrentFloor',[]);if(r.ok&&typeof r.v==='number'&&isFinite(r.v))return r.v;return live().currentId;};
window.getLastMessageId=function(){var r=hostCall('getLastMessageId',[]);if(r.ok&&typeof r.v==='number'&&isFinite(r.v))return r.v;return live().lastId;};
window.getIframeName=function(){return 'TH-message--'+window.getCurrentMessageId()+'--0';};
// 头像路径（与酒馆助手消息 iframe 一致：状态栏/面板里用 <img src=getCharAvatarPath()> 或 .char_avatar / .user_avatar 类名显示头像）
window.getCharAvatarPath=function(name){var r=hostCall('__sdAvatarPath',['char',name==null?'current':String(name)]);return (r.ok&&typeof r.v==='string'&&r.v)?r.v:null;};
window.getPersonaAvatarPath=function(id){var r=hostCall('__sdAvatarPath',['user',id==null?'current':String(id)]);return (r.ok&&typeof r.v==='string'&&r.v)?r.v:null;};
window.getUserAvatarPath=function(){return window.getPersonaAvatarPath('current');};
// 事件登记：登记在面板本地事件表；同时让宿主把同名事件转发进变化日志（只对真正有人监听的事件名订阅）
window.eventOn=function(t,l){t=String(t);evWatch(t);return evAdd(t,l,false);};
window.eventOnce=function(t,l){t=String(t);evWatch(t);return evAdd(t,l,true);};
window.eventRemoveListener=function(t,l){evRemove(String(t),l);};
var selfEmit={};
function argsKey(a){try{return JSON.stringify(a);}catch(e){return '';}}
window.eventEmit=function(t){var nm=String(t);var args=Array.prototype.slice.call(arguments,1);
try{selfEmit[nm]={k:argsKey(args),at:Date.now()};}catch(e){}
evDispatch(nm,args);
try{hostCall('__sdEmitHost',[nm,args]);}catch(e){}
return Promise.resolve();};
// 酒馆助手消息 iframe 里常用的其它接口也挂成全局（统一经桥接转发到宿主真实 API）
['getTavernRegexes','getScriptId','getButtonEvent','substitudeMacros','substituteParams','formatAsTavernRegexedString','getLorebookEntries','getLorebookEntry','getLorebooks','getLorebook','getWorldbook','getWorldbookNames','getCharWorldbookNames','getGlobalWorldbookNames','getChatWorldbookName','getCharLorebooks','getGlobalLorebooks','getCharacterLorebooks','getChatLorebookName','getCharacter','getCharacters','getCharacterNames','getCurrentCharacterName','getCurrentCharacterId','getPreset','getPresetNames','injectPrompts','uninjectPrompts','setChatMessage','createChatMessages','deleteChatMessages','rotateChatMessages','getLorebookSettings','setLorebookSettings','createLorebookEntries','deleteLorebookEntries','setLorebookEntries','updateLorebookEntriesWith','replaceLorebookEntries','updateWorldbookWith','replaceWorldbook','createWorldbook','deleteWorldbook','generate','generateRaw'].forEach(function(n){
if(typeof window[n]!=='function'){window[n]=function(){var r=hostCall(n,Array.prototype.slice.call(arguments));if(r.ok)return r.v;return undefined;};}
});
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
window.setChatMessages=function(list,opt){var r=hostCall('setChatMessages',arguments);if(r.ok){try{hostCall('__sdPoll',[sdLiveSeq,0]);}catch(e){}return r.v;}return call("setChatMessages",[list||[],opt||{}]).then(function(){return true;});};
window.triggerSlash=function(cmd){var r=hostCall('triggerSlash',arguments);if(r.ok)return r.v;return call("triggerSlash",[String(cmd)]);};
window.waitGlobalInitialized=function(g){return new Promise(function(res){try{if(window[g]===undefined&&window.parent&&window.parent[g]!==undefined)window[g]=window.parent[g];}catch(e){}res(window[g]);});};
// 写变量：面板自己改的是活对象本身，宿主 replaceVariables 会换成引用 → 主脚本在写完回读时原地灌回活对象并通知全部面板
window.replaceVariables=function(vars,opt){opt=opt||{type:"chat"};var r=hostCall('replaceVariables',[vars||{},opt]);if(r.ok)return r.v;return call("replaceVariables",[vars||{},opt]).then(function(){return true;});};
window.insertOrAssignVariables=function(vars,opt){opt=opt||{type:"chat"};var r=hostCall('insertOrAssignVariables',[vars||{},opt]);if(r.ok)return r.v;return call("insertOrAssignVariables",[vars||{},opt]).then(function(){return true;});};
window.insertVariables=function(vars,opt){opt=opt||{type:"chat"};var r=hostCall('insertVariables',[vars||{},opt]);if(r.ok)return r.v;return call("insertVariables",[vars||{},opt]).then(function(){return true;});};
window.updateVariablesWith=function(updater,opt){opt=opt||{type:"chat"};
// 宿主 updateVariablesWith 把 updater 作用在 klona 副本上再 replaceVariables；面板里直接作用在活对象上
var cur;try{cur=window.getVariables(opt);}catch(e){cur={};}
var res;try{res=updater(cur);}catch(e){return Promise.reject(e);}
var finish=function(nv){nv=nv||{};var r=hostCall('replaceVariables',[nv,opt]);if(r.ok)return nv;return call("replaceVariables",[nv,opt]).then(function(){return nv;});};
if(res&&typeof res.then==='function')return res.then(finish);return finish(res);};
window.deleteVariable=function(key,opt){opt=opt||{type:"chat"};var r=hostCall('deleteVariable',[String(key),opt]);if(r.ok)return r.v;return call("deleteVariable",[String(key),opt]).then(function(){return true;});};
window.Mvu=(function(){
var stub={events:{VARIABLE_INITIALIZED:"mag_variable_initialized",VARIABLE_UPDATE_STARTED:"mag_variable_update_started",COMMAND_PARSED:"mag_command_parsed",VARIABLE_UPDATE_ENDED:"mag_variable_update_ended",BEFORE_MESSAGE_UPDATE:"mag_before_message_update",SINGLE_VARIABLE_UPDATED:"mag_variable_updated"},
getMvuData:function(opt){return window.getVariables(opt||{type:"message",message_id:window.getCurrentMessageId()});},
getCurrentMvuData:function(){return window.getVariables({type:"message",message_id:window.getCurrentMessageId()});},
parseMessage:function(text,old){return call("parseMessage",[String(text),old||window.getVariables({type:"message",message_id:window.getCurrentMessageId()})]);},
replaceMvuData:function(data,opt){var o=opt||{type:"message",message_id:window.getCurrentMessageId()};var r=hostCall('__sdReplaceMvu',[data||{},o]);if(r.ok)return Promise.resolve(true);return call("replaceMvuData",[data||{},o]).then(function(){return true;});},
replaceCurrentMvuData:function(data){return window.Mvu.replaceMvuData(data,{type:"message",message_id:window.getCurrentMessageId()});}};
// 宿主页面上挂着 MVU 脚本暴露的真实 Mvu 接口时优先使用；getMvuData / replaceMvuData 必须走活对象
var PM=null;try{PM=(window.parent&&window.parent.Mvu)||null;}catch(e){}
if(PM&&typeof PM==='object'){
var out={};for(var k in PM){try{if(typeof PM[k]==='function')out[k]=PM[k].bind(PM);else out[k]=PM[k];}catch(e){}}
try{if(PM.events&&typeof PM.events==='object')out.events=PM.events;}catch(e){}
if(!out.events)out.events=stub.events;
out.getMvuData=stub.getMvuData;out.getCurrentMvuData=stub.getCurrentMvuData;out.replaceMvuData=stub.replaceMvuData;out.replaceCurrentMvuData=stub.replaceCurrentMvuData;
return out;}
return stub;})();
window.toastr={info:function(m,t){call("toast",["info",String(m||"")]).catch(function(){});},success:function(m,t){call("toast",["success",String(m||"")]).catch(function(){});},warning:function(m,t){call("toast",["warning",String(m||"")]).catch(function(){});},error:function(m,t){call("toast",["error",String(m||"")]).catch(function(){});}};
function sdRepeat(fn){try{
var passes=[0,60,160,360,700,1200,2000,3200];
for(var i=0;i<passes.length;i++){(function(ms,late){try{setTimeout(function(){try{fn(late);}catch(e){}},ms);}catch(e){}})(passes[i],i>=6);}
try{
if(typeof MutationObserver==='function'&&document.documentElement){
var pending=0;
var mo=new MutationObserver(function(){if(pending)return;pending=1;try{setTimeout(function(){pending=0;try{fn(true);}catch(e){}},90);}catch(e){}});
mo.observe(document.documentElement,{childList:true,subtree:true});
try{setTimeout(function(){try{mo.disconnect();}catch(e){}},4200);}catch(e){}
}
}catch(e){}
}catch(e){}}
// 诊断：手机上看不到控制台——点面板里的按钮后如果脚本报错，或点了按钮既没提示也没弹出任何界面，用 toast 把原因提示出来
var __sdErrs=[];
try{window.addEventListener('error',function(e){try{__sdErrs.push(String((e&&(e.message||e.error))||'error'));if(__sdErrs.length>4)__sdErrs.shift();}catch(x){}});window.addEventListener('unhandledrejection',function(e){try{var r=e&&e.reason;__sdErrs.push('reject:'+String((r&&r.message)||r));if(__sdErrs.length>4)__sdErrs.shift();}catch(x){}});}catch(e){}
function __sdToast(m){try{var t=(window.parent&&window.parent.toastr)||window.toastr;if(t&&t.warning)t.warning(String(m),'状态栏诊断');else if(t&&t.info)t.info(String(m),'状态栏诊断');}catch(e){}}
try{document.addEventListener('click',function(ev){
  try{
    var el=ev&&ev.target;if(!el||!el.closest)return;
    var btn=el.closest('#rw-room-key');
    var errN=__sdErrs.length;
    setTimeout(function(){
      try{
        if(__sdErrs.length>errN){__sdToast(('按钮点击后脚本报错：'+__sdErrs.slice(errN).join(' | ')).slice(0,260));return;}
        if(!btn)return;
        var doc=(window.frameElement&&window.frameElement.ownerDocument)||document;
        if(doc.getElementById('rw-safehouse-modal-holder')||doc.getElementById('rw-safehouse-dialog'))return;
        var note=(document.getElementById('rw-key-note')||{}).textContent||'';
        __sdToast(('点了没打开：disabled='+btn.disabled+'；note='+JSON.stringify(note)+'；报错=无').slice(0,260));
      }catch(e){}
    },1500);
  }catch(e){}
},true);}catch(e){}
function autoExpand(){try{
function hiddenOf(el){try{return !el||el.hidden===true||(el.getClientRects&&el.getClientRects().length===0);}catch(e){return false;}}
function nested(el){for(var p=el.parentElement;p&&p!==document.body;p=p.parentElement){if(p.__sdAutoExpanded)return true;}return false;}
var autoClicking=0;
if(!document.__sdExpandHooked){
document.__sdExpandHooked=1;
try{document.addEventListener('click',function(ev){if(autoClicking)return;try{var t=ev.target;while(t&&t!==document.body){if(t.tagName==='SUMMARY'||t.tagName==='DETAILS'||(t.getAttribute&&t.getAttribute('aria-expanded')!==null)){t.__sdUserToggle=true;}t=t.parentElement;}}catch(e){}},true);}catch(e){}
}
function pass(late){
try{
var ds=document.querySelectorAll('details:not([open])');
for(var i=0;i<ds.length;i++){var d=ds[i];if(hiddenOf(d)||nested(d)||d.__sdUserToggle)continue;d.__sdAutoExpanded=true;try{d.open=true;}catch(e){}}
// 只在前几轮（内容刚渲染出来时）点 aria-expanded 折叠头：后期出现的按钮多半是二级界面自己的开关，
// 替用户点会把它提前打开/关掉，导致用户自己点的时候反而打不开
if(late)return;
var bs=document.querySelectorAll('[aria-expanded="false"]');
for(var j=0;j<bs.length;j++){
var b=bs[j];
if(hiddenOf(b)||nested(b)||b.__sdUserToggle)continue;
if(b.hasAttribute('aria-haspopup'))continue;
var cid=b.getAttribute('aria-controls');
var tgt=cid?document.getElementById(cid):null;
if(!tgt||!hiddenOf(tgt))continue;
try{if(tgt.tagName==='DIALOG'||tgt.getAttribute('role')==='dialog'||(tgt.querySelector&&tgt.querySelector('dialog')))continue;}catch(e){}
b.__sdAutoExpanded=true;
autoClicking++;
try{b.click();}catch(e){}
autoClicking--;
}
}catch(e){}
}
pass(false);
sdRepeat(pass);
}catch(e){}}
if(FLAGS.expandAll){try{if(document.readyState==='loading'){document.addEventListener('DOMContentLoaded',autoExpand,{once:true});}else{autoExpand();}}catch(e){}}
function unlockHeights(){try{
var skip={SCRIPT:1,STYLE:1,LINK:1,BR:1,HR:1,CANVAS:1,SVG:1,IMG:1,VIDEO:1,IFRAME:1,INPUT:1,TEXTAREA:1,SELECT:1,OPTION:1,META:1,HEAD:1,TITLE:1,NOSCRIPT:1,TEMPLATE:1};
var dm=document.documentElement;
if(dm&&dm.style){dm.style.setProperty('height','auto','important');dm.style.setProperty('max-height','none','important');dm.style.setProperty('overflow','visible','important');}
var bd=document.body;if(!bd||!bd.style)return;
bd.style.setProperty('height','auto','important');bd.style.setProperty('max-height','none','important');bd.style.setProperty('min-height','0','important');bd.style.setProperty('overflow','visible','important');
var all=bd.querySelectorAll('*');
for(var i=0;i<all.length;i++){
var el=all[i];if(skip[el.tagName])continue;
var cs=null;try{cs=window.getComputedStyle(el);}catch(e){}
if(!cs)continue;
var oy=cs.overflowY,mh=cs.maxHeight;
var clipped=false;try{clipped=el.scrollHeight>el.clientHeight+2;}catch(e){}
if((mh&&mh!=='none')||oy==='auto'||oy==='scroll'||(oy==='hidden'&&clipped)||clipped){
try{el.style.setProperty('height','auto','important');el.style.setProperty('max-height','none','important');el.style.setProperty('min-height','0','important');el.style.setProperty('overflow','visible','important');}catch(e){}
}
}
}catch(e){}}
if(FLAGS.unlockHeight){try{var runUnlock=function(){try{window.requestAnimationFrame(unlockHeights);}catch(e){unlockHeights();}};if(document.readyState==='loading'){document.addEventListener('DOMContentLoaded',runUnlock,{once:true});}else{runUnlock();}sdRepeat(unlockHeights);}catch(e){}}
// 酒馆助手消息 iframe 里还提供 TavernHelper 全局对象（window.TavernHelper.getVariables(...) 等写法），这里同样暴露
try{if(!window.TavernHelper)window.TavernHelper=window;}catch(e){}
window.SillyTavern={getContext:function(){var r=hostCall('__stContext',[]);if(r.ok&&r.v)return r.v;var S=live();return {name1:S.charName||"",name2:S.userName||"",chat:msgs().map(function(m){return {name:m.name,is_user:m.role==="user",is_system:m.role==="system",mes:m.message};})};}};
// ================= 实时变量：总线拉取 / 事件派发 =================
// 从「当前日志序号」开始拉：新加载的面板只收到加载之后发生的变化/事件，不会把历史日志里的事件重放一遍
var sdLiveSeq=0,sdRefreshing=false,sdLastPoll=0;
try{var sq0=hostCall('__sdSeq',[]);if(sq0.ok&&typeof sq0.v==='number'&&isFinite(sq0.v))sdLiveSeq=sq0.v;}catch(e){}
// 面板把宿主变化映射成状态栏熟悉的事件（与酒馆页面里 MVU 触发的事件同名、同参数）
function sdPublishVarEvents(list){
for(var i=0;i<list.length;i++){
var e=list[i];if(!e)continue;
if(e.type==='evt'){
try{var se=selfEmit[e.name];if(se&&(Date.now()-se.at)<400&&argsKey(e.args)===se.k){delete selfEmit[e.name];continue;}}catch(e1){}
try{evDispatch(String(e.name||''),Array.isArray(e.args)?e.args:[]);}catch(err0){}
continue;}
if(e.type!=='var')continue;
// quiet：面板自己写变量（酒馆页面里 replaceVariables/updateVariablesWith 本来就不发 MVU 事件），
// 或宿主真实 MVU 事件刚刚已经转发过——不再合成一遍，避免把状态栏刚打开的二级界面重渲染掉
if(e.quiet)continue;
var o=e.opt||{};var t=o.type||'chat';
if(t==='message'){
var mid=(o.message_id===undefined||o.message_id===null||o.message_id==='latest')?window.getCurrentMessageId():Number(o.message_id);
if(!isFinite(mid))mid=window.getCurrentMessageId();
try{
var chatMsg={message_id:mid};var S=live();var a=S&&Array.isArray(S.messages)?S.messages:[];for(var j=0;j<a.length;j++){if(a[j]&&a[j].message_id===mid){chatMsg=a[j];break;}}
var message_content=String(chatMsg.message||'');
var vars;try{vars=window.getVariables({type:'message',message_id:mid});}catch(err2){vars={};}
var sw=(o.swipe_id!==undefined&&o.swipe_id!==null&&isFinite(Number(o.swipe_id)))?Number(o.swipe_id):Number(chatMsg.swipe_id||0);
var before=e.before;
var ctx={variables:vars,before:before,message_id:mid,swipe_id:sw,message_content:message_content};
evDispatch('mag_before_message_update',[ctx]);
evDispatch('mag_variable_update_ended',[vars,before]);
try{evDispatch('mag_variable_updated',[vars&&vars.stat_data,before&&before.stat_data]);}catch(err3){}
}catch(err4){}
}else{
try{var v2=window.getVariables({type:t});evDispatch('mag_variable_update_ended',[v2]);}catch(err5){}
}
}}
function sdPull(){
if(sdRefreshing)return;sdRefreshing=true;
try{
var wk=Object.keys(evWanted);for(var wi=0;wi<wk.length;wi++){if(!evConfirmed[wk[wi]]){try{var wr2=hostCall('__sdWatchEvent',[wk[wi]]);if(wr2&&wr2.ok)evConfirmed[wk[wi]]=1;}catch(e0){}}}
var r=hostCall('__sdPoll',[sdLiveSeq]);
if(r.ok&&r.v&&typeof r.v==='object'){var res=r.v;
if(typeof res.seq==='number'&&res.seq>=sdLiveSeq){
sdLiveSeq=res.seq;if(res.events&&res.events.length)sdPublishVarEvents(res.events);
}}
}catch(e){}finally{sdRefreshing=false;}
}
window.__sdPollNow=function(){sdPull();};
// 固定时钟：状态栏 iframe 不可见（面板收起/切标签）时浏览器会节流定时器，所以宿主发生重要事件时还会直接调用 __sdNotify 叫醒
var sdTimer=setInterval(function(){if(window.parent!==window){sdLastPoll=Date.now();sdPull();}},300);
window.addEventListener('pagehide',function(){try{clearInterval(sdTimer);}catch(e){}});
// 宿主桥接：宿主动了变量（MVU 写完 / replaceVariables / 聊天变量被编辑）就会叫面板来拉
window.__sdNotify=function(){try{sdPull();}catch(e){}};
// 用户在本面板里点/敲/改了输入（游戏式状态栏常用 setTimeout 自动结算）：拉一次，立刻看到别人写的值
['click','keydown','change','input'].forEach(function(t){try{window.addEventListener(t,function(){try{sdPull();}catch(e){}},true);}catch(e){}});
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
      live: true,
    };
  } catch (e) {}
}

/* ---- 面板里看到的酒馆正则 / 角色卡上下文：还原成「酒馆原本的状态」 ----
   为了让正文里的原状态栏消失，我们可能会停用卡片的状态栏正则、再加一条「隐藏占位符」正则。
   但状态栏脚本（跑在面板 iframe 里）可能会检查「这张卡的局部正则是否启用」，看到被我们停用就只显示
   「请检查这张卡的局部正则是否启用」的提示。所以面板里读到的正则列表 / 角色卡正则数据要还原：
   我们停用的原正则显示为启用，我们加的隐藏正则不出现。 */
function sdDisabledByUsNames() {
  try {
    const cur = currentCharName() || '__current__';
    const mod = readModifiedCards();
    let names = (mod[cur] || []).slice();
    if (!names.length) {
      const legacy = readDisabledSet();
      if (legacy.length) names = legacy.slice();
    }
    return names;
  } catch (e) { return []; }
}
/* RegexScriptData[]（characters[].data.extensions.regex_scripts）形态 */
function sdSanitizeRegexScripts(arr) {
  if (!Array.isArray(arr)) return arr;
  const names = sdDisabledByUsNames();
  let changed = false;
  const out = [];
  for (let i = 0; i < arr.length; i++) {
    const r = arr[i];
    if (!r || typeof r !== 'object') continue;
    if (isManagedRegex({ id: r.id, script_name: r.scriptName })) { changed = true; continue; }
    if (r.disabled === true && names.indexOf(String(r.scriptName)) >= 0) {
      out.push(Object.assign({}, r, { disabled: false }));
      changed = true;
    } else out.push(r);
  }
  return changed ? out : arr;
}
/* getTavernRegexes() 返回的 TavernRegex[] 形态 */
function sdRegexesForPanel(list, opt) {
  if (!Array.isArray(list)) return list;
  const names = sdDisabledByUsNames();
  let changed = false;
  const out = [];
  for (let i = 0; i < list.length; i++) {
    const r = list[i];
    if (!r || typeof r !== 'object') continue;
    if (isManagedRegex(r)) { changed = true; continue; }
    if (r.enabled === false && names.indexOf(String(r.script_name)) >= 0) {
      out.push(Object.assign({}, r, { enabled: true }));
      changed = true;
    } else out.push(r);
  }
  let state = '';
  try { state = opt && opt.enable_state ? String(opt.enable_state) : ''; } catch (e) {}
  if (state === 'enabled' || state === 'disabled') {
    const want = state === 'enabled';
    return out.filter((r) => !!r.enabled === want);
  }
  return changed ? out : list;
}
function sdSanitizeContext(ctx) {
  if (!ctx || typeof ctx !== 'object') return ctx;
  try {
    const chars = ctx.characters;
    if (!Array.isArray(chars)) return ctx;
    let changed = false;
    const next = chars.map((ch) => {
      if (!ch || typeof ch !== 'object') return ch;
      const ext = ch.data && ch.data.extensions;
      const rs = ext && ext.regex_scripts;
      if (!Array.isArray(rs)) return ch;
      const nr = sdSanitizeRegexScripts(rs);
      if (nr === rs) return ch;
      changed = true;
      return Object.assign({}, ch, { data: Object.assign({}, ch.data, { extensions: Object.assign({}, ext, { regex_scripts: nr }) }) });
    });
    if (!changed) return ctx;
    return Object.assign({}, ctx, { characters: next });
  } catch (e) { return ctx; }
}

/* ---- callHostApi：面板 iframe 调用的桥接入口 ---- */
function callHostApi(name, args) {
  const a = Array.prototype.slice.call(args || []);
  if (name === '__sdState') return dockState.liveState || {};
  if (name === '__sdCurrentFloor') return currentDisplayedFloor();
  if (name === '__sdAllVariables') return computeAllVariablesLive(a[0], a[1]);
  if (name === '__sdJquery') { try { return hostWin.jQuery || hostWin.$ || null; } catch (e) { return null; } }
  if (name === '__sdLodash') { try { const lo = hostGlobal('_'); if (lo) return lo; } catch (e) {} try { return hostWin._ || null; } catch (e) { return null; } }
  if (name === '__stContext') {
    try { return sdSanitizeContext(hostWin.SillyTavern.getContext()); } catch (e) { return null; }
  }
  // —— 实时变量链路 ——
  if (name === '__sdPoll') return sdLogSince(a[0]);
  if (name === '__sdSeq') return sdLogBag.seq;
  if (name === '__sdWatchEvent') {
    try { sdWatchHostEvent(a[0]); } catch (e) {}
    return true;
  }
  if (name === '__sdUnwatchEvent') {
    try { sdUnwatchHostEvent(a[0]); } catch (e) {}
    return true;
  }
  if (name === '__sdAvatarPath') {
    try { return sdAvatarPath(String(a[0] || ''), a[1]); } catch (e) { return null; }
  }
  if (name === '__sdEmitHost') {
    // 面板里 eventEmit 除了本地派发，也像酒馆页面里一样发到宿主事件总线（页面上的卡片脚本 / 其它 iframe 才能收到）
    try {
      const nm = String(a[0] || '');
      const ag = Array.isArray(a[1]) ? a[1] : [];
      const fn = hostGlobal('eventEmit');
      if (nm && typeof fn === 'function') {
        const r = fn.apply(null, [nm].concat(ag));
        if (r && typeof r.catch === 'function') r.catch(() => {});
      }
    } catch (e) {}
    return true;
  }
  if (name === '__sdSync') {
    try { sdSyncAll(); } catch (e) {}
    return true;
  }
  if (name === '__sdFlushEdits') {
    try {
      const o = sdNormOpt(a[0]);
      if (o.type === 'message' || o.type === 'chat' || o.type === 'global' || o.type === 'character') sdFlushScopeEdits(o);
    } catch (e) {}
    return true;
  }
  if (name === '__sdReplaceMvu') {
    // Mvu.replaceMvuData(data, {type,message_id})：宿主实现内部就是 replaceVariables（换引用）→ 回读后原地灌回活对象
    const o = sdNormOpt(a[1] || { type: 'message', message_id: currentDisplayedFloor() });
    let m = null;
    try { m = hostWin.Mvu || hostMvuObj(); } catch (e) { m = hostMvuObj(); }
    if (!m || typeof m.replaceMvuData !== 'function') throw new Error('Mvu.replaceMvuData 不可用');
    const r = m.replaceMvuData(a[0] || {}, a[1] || o);
    const after = () => { try { sdAfterPanelWrite(o, 'panel'); } catch (e) {} };
    if (r && typeof r.then === 'function') { try { r.then(after, () => {}); } catch (e) {} } else after();
    return true;
  }
  if (name === 'getVariables') {
    // 读：返回活对象（引用永不过期）；宿主换了引用/原地改写时先灌回活对象
    const live = sdGetVariablesLive(a[0] || { type: 'chat' });
    if (live && typeof live === 'object') return live;
  }
  if (name === 'getTavernRegexes') {
    // 面板里读到的正则列表按「酒馆原本的状态」返回（见 sdRegexesForPanel）
    try {
      const opt = a[0];
      let full = null;
      if (opt && typeof opt === 'object') {
        const opt2 = Object.assign({}, opt);
        if (opt2.enable_state !== undefined) delete opt2.enable_state;
        full = hostCallDirect('getTavernRegexes', [opt2]);
      } else {
        full = hostCallDirect('getTavernRegexes', a);
      }
      return sdRegexesForPanel(full, opt);
    } catch (e) {}
  }
  if (SD_API_NAMES.indexOf(name) < 0) throw new Error('unsupported api: ' + name);
  let fn = hostGlobal(name);
  if (typeof fn !== 'function') {
    try { if (hostWin && typeof hostWin[name] === 'function') fn = hostWin[name].bind(hostWin); } catch (e) {}
  }
  if (typeof fn !== 'function') throw new Error(name + ' 不可用');
  const isVarWrite = name === 'replaceVariables' || name === 'updateVariablesWith' || name === 'insertOrAssignVariables' || name === 'insertVariables' || name === 'deleteVariable';
  let res;
  try {
    res = fn.apply(null, a);
  } catch (err) {
    // 楼层刚被删除时，状态栏里仍可能拿着旧 message_id 调 getVariables：夹回合法楼层再读一次，而不是抛错让状态栏显示默认值
    if (name === 'getVariables' || isVarWrite) {
      const lastIdx = isVarWrite ? a.length - 1 : 0;
      const fixed = clampMessageOpt(a[lastIdx]);
      if (fixed) {
        const args2 = isVarWrite ? a.slice(0, lastIdx).concat([fixed]) : [fixed];
        res = fn.apply(null, args2);
      } else {
        throw err;
      }
    } else {
      throw err;
    }
  }
  if (name === 'getCharacter' && res && typeof res === 'object') {
    // 角色卡数据里的局部正则同样还原成「酒馆原本的状态」（见 sdSanitizeRegexScripts）
    try {
      const ext = res.data && res.data.extensions;
      if (ext && Array.isArray(ext.regex_scripts)) {
        const nr = sdSanitizeRegexScripts(ext.regex_scripts);
        if (nr !== ext.regex_scripts) {
          res = Object.assign({}, res, { data: Object.assign({}, res.data, { extensions: Object.assign({}, ext, { regex_scripts: nr }) }) });
        }
      }
    } catch (e) {}
  }
  if (isVarWrite) {
    const o = sdNormOpt(a[a.length - 1] || { type: 'chat' });
    const after = () => { try { sdAfterPanelWrite(o, 'panel'); } catch (e) {} };
    if (res && typeof res.then === 'function') { try { res.then(after, () => {}); } catch (e) {} } else after();
    return res;
  }
  // 只有真正改变数据/触发命令的接口才需要刷新
  if (SD_MUTATING[name]) {
    const soft = !!SD_SOFT_MUTATING[name];
    const after = () => {
      try {
        if (name === 'parseMessage' || name === 'setChatMessages') { try { sdSyncAll(); } catch (e) {} }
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
    w.__sdState = stateOverride || dockState.liveState || null;
    // 预热帧（相邻 swipe）需要固定用自己的快照；正常显示帧始终读宿主最新状态，避免 iframe 里留着过期快照
    try { w.__sdPinned = !!stateOverride; } catch (e) {}
    try { if (hostWin.jQuery) { w.jQuery = hostWin.jQuery; w.$ = hostWin.jQuery; } } catch (e) {}
    try { if (hostWin._) w._ = hostWin._; } catch (e) {}
    try { if (!w._) { const lo = hostGlobal('_'); if (lo) w._ = lo; } } catch (e) {}
  } catch (e) {}
}

/* ---- postMessage 旧式桥接 + 实时日志拉取（兼容轨道） ---- */
let callBridgeInstalled = false;
let callBridgeHandler = null;
function installCallBridge() {
  if (callBridgeInstalled) return;
  callBridgeInstalled = true;
  callBridgeHandler = function (ev) {
    const d = ev && ev.data;
    if (!d) return;
    if (d.__stStatusDock === 'pull') {
      try {
        const from = Number(d.since) || 0;
        const out = sdLogSince(from);
        const src = ev.source;
        if (src && src.postMessage) src.postMessage({ __stStatusDock: 'pullres', seq: out.seq, since: from, events: out.events }, '*');
      } catch (e) {}
      return;
    }
    if (d.__stStatusDock !== 'call') return;
    const src = ev.source;
    const id = d.id;
    const method = d.method;
    const args = Array.isArray(d.args) ? d.args : [];
    const reply = (ok, payload) => {
      try {
        if (src && src.postMessage) src.postMessage({ __stStatusDock: 'result', id: id, ok: ok, result: ok ? payload : undefined, error: ok ? undefined : String(payload) }, '*');
      } catch (e) {}
    };
    try {
      if (method === 'triggerSlash') {
        Promise.resolve(callHostApi('triggerSlash', [String(args[0] || '')])).then((res) => {
          reply(true, res);
          if (/^\s*\/(?:send|sendas|setinput)\b/i.test(String(args[0] || ''))) later(() => closeDock(), 60);
        }, (err) => reply(false, (err && err.message) || err));
        return;
      }
      if (method === 'toast') {
        toast(String(args[0] || 'info'), String(args[1] || ''));
        return reply(true, null);
      }
      if (method === 'setChatMessages') {
        Promise.resolve(callHostApi('setChatMessages', [args[0] || [], args[1] || {}])).then(() => {
          reply(true, true);
          scheduleDockRefresh(200);
        }, (err) => reply(false, (err && err.message) || err));
        return;
      }
      if (method === 'replaceVariables' || method === 'insertOrAssignVariables' || method === 'deleteVariable') {
        const opt = args[1] && typeof args[1] === 'object' ? args[1] : { type: 'chat' };
        Promise.resolve(callHostApi(method, [args[0] === undefined ? {} : args[0], opt])).then((res) => {
          reply(true, res === undefined ? true : res);
        }, (err) => reply(false, (err && err.message) || err));
        return;
      }
      if (method === 'parseMessage' || method === 'replaceMvuData') {
        const fn = hostMvuObj();
        if (!fn || typeof fn[method] !== 'function') return reply(false, method + ' 不可用');
        Promise.resolve(fn[method](args[0], args[1])).then((res) => {
          reply(true, method === 'replaceMvuData' ? true : res);
          try { sdSyncAll(); } catch (e) {}
          scheduleSoftRefresh(60);
        }, (err) => reply(false, (err && err.message) || err));
        return;
      }
      reply(false, 'unknown method: ' + method);
    } catch (e) {
      reply(false, (e && e.message) || e);
    }
  };
  try { hostWin.addEventListener('message', callBridgeHandler); } catch (e) {}
}

/* 面板 iframe 写回宿主后的兜底通知（异步写入路径 / 兼容旧调用） */
function sdBroadcastLive(opt) {
  try { sdNotifyFrames(''); } catch (e) {}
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

/* ---- 还原酒馆的正则链：候选正则拿到的必须是「排在它前面的显示正则都跑完后的正文」 ----
   酒馆显示楼层时，会把全局正则 + 角色卡正则按顺序依次作用在同一条正文上（前一条的输出是后一条的输入）。
   本脚本以前是把每条候选正则直接跑在原始正文上：卡片里若有「隐藏思维链」之类的正则排在剪字台前面，
   酒馆里剪字台看到的是去掉思维链后的正文；我们却把带思维链的原文交给它——思维链里只要提到
   `<newspaper ...>` 标签，正则就会从思维链一路匹配到正文里真正的 `</newspaper>`，
   把思维链残片 + 叙事正文全当成报纸正文捕获出来（「把其他整体的文字都显示出来了」）。
   这里按酒馆同样的顺序把前置正则跑到候选正则之前，缓存每一条之前的中间结果。 */
const SD_CHAIN_TTL = 1500;
const SD_CHAIN_MAX_LEN = 1200000;
let sdChainCache = { card: '', ts: 0, list: [] };
let sdPreCache = { raw: null, list: null, states: [] };

/* 酒馆当前会作用在 AI 回复显示上的正则（全局在前、角色卡在后；含被我们停用的原正则、跳过我们加的隐藏正则） */
function sdDisplayChainList() {
  const card = String(sdCardKey ? sdCardKey() : '');
  const now = Date.now();
  if (sdChainCache.list.length && sdChainCache.card === card && now - sdChainCache.ts < SD_CHAIN_TTL) return sdChainCache.list;
  let g = [];
  let c = [];
  try { g = getTavernRegexes({ type: 'global' }) || []; } catch (e) { g = []; }
  try { c = getCharRegexes() || []; } catch (e) { c = []; }
  const list = [];
  const seen = {};
  const add = (r) => {
    if (!r || typeof r !== 'object' || isManagedRegex(r)) return;
    const key = String(r.id || '') || ('n:' + String(r.script_name || ''));
    if (seen[key]) return;
    seen[key] = 1;
    const src = r.source;
    if (src && src.ai_output === false) return;
    const dest = r.destination;
    if (dest && dest.display === false) return;
    list.push(r);
  };
  for (let i = 0; i < g.length; i++) add(g[i]);
  for (let i = 0; i < c.length; i++) add(c[i]);
  sdChainCache = { card: card, ts: now, list: list };
  sdPreCache = { raw: null, list: null, states: [] };
  return list;
}

/* 与酒馆 runRegexScript 一致的替换：只展开 $1..$n / $<name>（{{match}} 视为 $0）并去掉 trim_strings */
function sdRunRegexOnText(r, text) {
  let re = null;
  try { re = parseFindRegex(r.find_regex); } catch (e) {}
  if (!re) return text;
  const flags = re.flags.indexOf('g') >= 0 ? re.flags : re.flags + 'g';
  let gre = null;
  try { gre = new RegExp(re.source, flags); } catch (e) { return text; }
  const tpl = String(r.replace_string == null ? '' : r.replace_string).replace(/\{\{match\}\}/gi, '$0');
  const trims = Array.isArray(r.trim_strings) ? r.trim_strings.map((x) => String(x == null ? '' : x)).filter(Boolean) : [];
  const filt = (v) => {
    let x = v == null ? '' : String(v);
    for (let i = 0; i < trims.length; i++) { try { x = x.split(trims[i]).join(''); } catch (e) {} }
    return x;
  };
  try {
    return String(text).replace(gre, function () {
      const args = arguments;
      return tpl.replace(/\$(\d+)|\$<([^>]+)>/g, (all, num, name) => {
        let m;
        if (num) m = args[Number(num)];
        else if (name) { const gr = args[args.length - 1]; m = gr && typeof gr === 'object' ? gr[name] : undefined; }
        return m ? filt(m) : '';
      });
    });
  } catch (e) { return text; }
}

/* 候选正则「应该看到的正文」：原始正文依次跑过排在它前面的显示正则 */
function sdMessageForCandidate(cand, raw) {
  const rawS = String(raw == null ? '' : raw);
  if (!cand) return rawS;
  const list = sdDisplayChainList();
  if (sdPreCache.raw !== rawS || sdPreCache.list !== list) {
    sdPreCache = { raw: rawS, list: list, states: [rawS] };
  }
  let idx = -1;
  const cid = String(cand.id || '');
  const cname = String(cand.name || '');
  for (let i = 0; i < list.length; i++) {
    const r = list[i];
    if ((cid && r.id && String(r.id) === cid) || (cname && String(r.script_name || '') === cname)) { idx = i; break; }
  }
  if (idx <= 0) return rawS;
  try {
    while (sdPreCache.states.length <= idx) {
      const k = sdPreCache.states.length - 1;
      const r = list[k];
      const prev = sdPreCache.states[k];
      let next = prev;
      const off = r.enabled === false && (() => { try { return sdDisabledByUsNames().indexOf(String(r.script_name || '')) >= 0; } catch (e) { return false; } })();
      const depthSkip = (typeof r.min_depth === 'number' && r.min_depth >= -1 && 0 < r.min_depth) || (typeof r.max_depth === 'number' && r.max_depth >= 0 && 0 > r.max_depth);
      if ((r.enabled === false && !off) || depthSkip || prev.length > SD_CHAIN_MAX_LEN) {
        sdPreCache.states.push(prev);
        continue;
      }
      try { next = sdRunRegexOnText(r, prev); } catch (e) { next = prev; }
      sdPreCache.states.push(next);
    }
  } catch (e) {}
  const out = sdPreCache.states[idx];
  return out == null ? rawS : out;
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
  // 只看名字 / 模板里是否明确像「状态栏」，不再把所有大段 HTML 模板（商店、地图、对话框…）都当成状态栏
  if (/状态|status|属性面板|人物面板|角色面板|成长日志|hud|dashboard/i.test(name)) return true;
  if (/StatusPlaceHolder|status[-_ ]?(bar|panel|hud|impl)|状态栏/i.test(rep)) return true;
  if (/(?:id|class)\s*=\s*["'][^"']*(?:status[-_]?(?:bar|panel|hud)|statusbar|hud)[^"']*["']/i.test(rep)) return true;
  return false;
}

let candCache = { key: "", list: null, ts: 0 };
function invalidateCandidates() { candCache.list = null; }
function getCandidates() {
  let ck = '';
  try { const c = getCtx(); ck = String(currentCharName()) + '|' + String((c && c.chatId) || ''); } catch (e) {}
  const now = Date.now();
  if (candCache.list && candCache.key === ck && now - candCache.ts < 800) return candCache.list;
  const list = getCharRegexes();
  const out = [];
  list.forEach((r) => {
    if (!r || isManagedRegex(r)) return;
    const dest = r.destination;
    if (dest && dest.display === false) return;
    const rep = String(r.replace_string || '');
    if (!rep || rep.length < 40) return;
    if (!/<[a-zA-Z][\w-]*[\s>\/]/.test(rep)) return;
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
  // 空列表（正则还没加载好 / 角色卡切换中）不缓存，避免把「没有来源」这个瞬态结果缓存住导致侧边标签消失
  candCache = out.length ? { key: ck, list: out, ts: now } : { key: '', list: null, ts: 0 };
  return out;
}

/* 进入角色卡后确保「状态栏来源」可用（只在本卡正则确实读得到时才写入，绝不凭空清空已选来源）：
   - 本卡一个已选来源都没有（首次运行 / 旧版误清空 / 切到另一张卡）→ 自动勾选本卡推荐的状态栏正则
   - 本地记录还是旧版自动推荐（<3，曾把商店 / 地图 / 对话框等大模板一起勾上）→ 按新规则重选一次 */
function ensureSourcesForCard() {
  try {
    const cands = getCandidates();
    if (!cands.length) return false;
    const names = cands.map((c) => c.name);
    const sug = cands.filter((c) => c.suggested).map((c) => c.name);
    if (!sug.length) return false;
    const cur = (settings.sources || []).filter((n) => names.indexOf(n) >= 0);
    let next = null;
    if (!cur.length) next = sug.slice();
    else if (sourcesAutoV < SOURCES_AUTO_V) next = sug.slice();
    if (!next) return false;
    settings.sources = next;
    sourcesAutoV = SOURCES_AUTO_V;
    saveSettings();
    return true;
  } catch (e) {
    return false;
  }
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

/* 隐藏正文里的原状态栏时用的替换串：
   绝大多数模板的 findRegex 只匹配状态栏那一块（如 `<newspaper>…</newspaper>`、`<StatusPlaceHolderImpl/>`），
   替换成空串即可；但有些模板的正则会把「占位符前面的正文」一起匹配进来（如 `(.*)<StatusPlaceHolderImpl\/>`），
   再在模板末尾用 `$1` 把正文原样接回去。这种如果直接替换成空串，正文文字也会被一起删掉（表现为正文缺段/错位）。
   所以这里看一下模板最后一个标签之后剩下的尾部：如果只有捕获组引用（`$1` 之类），就保留它（正文照常留下），
   否则一律替换成空串。 */
function hideReplacementFor(rep) {
  const s = String(rep || '');
  const k = s.lastIndexOf('>');
  if (k < 0) return '';
  let tail = s.slice(k + 1);
  tail = tail.replace(/```[a-zA-Z0-9_-]*/g, '').replace(/-{3,}/g, '');
  const compact = tail.replace(/\s+/g, '');
  if (!compact) return '';
  if (!/^(?:\$\d+)+$/.test(compact)) return '';
  return tail;
}

function makeHideRegex(cand) {
  return {
    id: hideRegexId(cand.name),
    script_name: hideRegexName(cand.name),
    enabled: true,
    find_regex: cand.find,
    replace_string: hideReplacementFor(cand.replace),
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
    // 正则还没加载好（切卡/切聊天瞬间）：保持现状，别把已经停用/隐藏的还原回去，否则正文里原状态栏会重新冒出来
    if (!list.length || !cands.length) return;
    const byName = {};
    cands.forEach((c) => { byName[c.name] = c; });
    const curName = currentCharName() || '__current__';
    const modified = readModifiedCards();
    const legacyDisabled = readDisabledSet();
    const prevDisabled = (modified[curName] || legacyDisabled || []).slice();

    const selected = settings.enabled ? (settings.sources || []).filter((n) => byName[n]) : [];
    const needDisable = {};
    selected.forEach((n) => {
      const c = byName[n];
      if (!c) return;
      if (settings.hideInChat && c.strategy === 'disable') needDisable[n] = c;
    });
    const needRestore = {};
    prevDisabled.forEach((n) => {
      if (!needDisable[n]) needRestore[n] = true;
    });
    const wantHide = {};
    const hideNameOf = {};
    Object.keys(needDisable).forEach((n) => {
      const id = hideRegexId(n);
      wantHide[id] = makeHideRegex(needDisable[n]);
      hideNameOf[id] = n;
    });
    const findOrigIdx = (arr, name) => arr.findIndex((r) => r && !isManagedRegex(r) && r.script_name === name);

    // 先算出是否真的需要改动，避免每次切聊天/切回卡都触发一次正则更新
    let diff = false;
    Object.keys(needDisable).forEach((n) => {
      const r = list.find((x) => x && !isManagedRegex(x) && x.script_name === n);
      if (r && r.enabled !== false) diff = true;
    });
    Object.keys(needRestore).forEach((n) => {
      const r = list.find((x) => x && !isManagedRegex(x) && x.script_name === n);
      if (r && r.enabled === false) diff = true;
    });
    const curManaged = list.filter((r) => r && isManagedRegex(r));
    const wantIds = Object.keys(wantHide);
    if (curManaged.length !== wantIds.length) diff = true;
    curManaged.forEach((r) => {
      const id = String(r.id || '');
      const w = wantHide[id];
      if (!w) { diff = true; return; }
      if (r.find_regex !== w.find_regex || r.replace_string !== w.replace_string || r.enabled !== true) diff = true;
      // 隐藏正则必须紧跟在原正则后面（与原来同一个位置）：酒馆按顺序跑正则，原正则原本能正常渲染，
      // 说明它当时看到的正文是对的；留在列表末尾的话，后面若还有别的正则改动过正文，隐藏正则就可能匹配不到
      const oi = findOrigIdx(list, hideNameOf[id]);
      if (oi >= 0 && list.indexOf(r) !== oi + 1) diff = true;
    });

    let changed = false;
    if (diff) {
      await enqueueRegexUpdate(() => updateTavernRegexesWith((l) => {
        const next = l.slice();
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
        // 先把我们加过的隐藏正则全部摘掉，再按原正则的位置重新插回去（不能留在列表末尾，见上面 diff 的说明）
        for (let i = next.length - 1; i >= 0; i--) {
          if (next[i] && isManagedRegex(next[i])) {
            next.splice(i, 1);
            changed = true;
          }
        }
        Object.keys(wantHide).forEach((id) => {
          const w = wantHide[id];
          const name = hideNameOf[id];
          const oi = findOrigIdx(next, name);
          const at = oi >= 0 ? oi + 1 : next.length;
          next.splice(at, 0, w);
          changed = true;
        });
        return next;
      }, { type: 'character', name: 'current' }));
    }

    // 记录这张卡上被我们停用过的原正则（用于关闭脚本时还原）
    const nextDisabled = Object.keys(needDisable);
    const prevSorted = prevDisabled.slice().sort().join('|');
    const nextSorted = nextDisabled.slice().sort().join('|');
    if (prevSorted !== nextSorted || legacyDisabled.length) {
      if (nextDisabled.length) modified[curName] = nextDisabled;
      else delete modified[curName];
      writeModifiedCards(modified);
      if (legacyDisabled.length) writeDisabledSet([]);
    }
    if (changed) { invalidateCandidates(); later(() => scheduleDockRefresh(120), 120); }
  } catch (e) {
    console.warn('[ST-StatusDock] 状态栏来源同步失败', e);
  }
}

/* ---- 对最新一楼跑状态栏正则 ---- */
/* 展开替换模板里的 $1..$99 / $& / $$ / $` / $'（与酒馆正则替换语义一致） */
function expandReplace(tpl, match) {
  return String(tpl || '').replace(/\$(\$|&|`|'|\d{1,2})/g, (all, k) => {
    if (k === '$') return '$';
    if (k === '&') return match[0] != null ? match[0] : '';
    if (k === '`') return String(match.input || '').slice(0, match.index);
    if (k === "'") return String(match.input || '').slice(match.index + match[0].length);
    const idx = parseInt(k, 10);
    return idx >= 1 && idx < match.length && match[idx] != null ? match[idx] : '';
  });
}

/* 把模板按 $ 引用预编译成片段数组（每个模板只编译一次），每次命中只需拼接，不用对几十 KB 模板反复跑正则 */
function getCompiledTemplate(cand, tpl) {
  let c = cand.__sdComp;
  if (c && c.tpl === tpl) return c;
  const re = /\$(\$|&|`|'|\d{1,2})/g;
  const parts = [];
  let last = 0;
  let m;
  while ((m = re.exec(tpl))) {
    if (m.index > last) parts.push(tpl.slice(last, m.index));
    parts.push({ k: m[1] });
    last = m.index + m[0].length;
  }
  if (last < tpl.length) parts.push(tpl.slice(last));
  c = { tpl: tpl, parts: parts, hasCap: parts.some((p) => typeof p !== 'string') };
  cand.__sdComp = c;
  return c;
}

function expandCompiled(parts, match) {
  let out = '';
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (typeof p === 'string') { out += p; continue; }
    const k = p.k;
    if (k === '$') out += '$';
    else if (k === '&') out += (match[0] != null ? match[0] : '');
    else if (k === '`') out += String(match.input || '').slice(0, match.index);
    else if (k === "'") out += String(match.input || '').slice(match.index + match[0].length);
    else {
      const idx = parseInt(k, 10);
      out += (idx >= 1 && idx < match.length && match[idx] != null) ? match[idx] : '';
    }
  }
  return out;
}

/* 轻量命中检测：只判断当前 swipe 正文有没有命中 find_regex（用于非当前标签页的来源显隐，不生成 HTML） */
function sourceHasMatch(cand, snapshot) {
  let raw = String(snapshot.raw || '');
  // 候选正则拿到的正文 = 原始正文跑过排在它前面的显示正则（与酒馆显示楼层时的正则链一致）
  try { raw = sdMessageForCandidate(cand, raw); } catch (e) {}
  let re = cand.__sdRe;
  if (re === undefined) {
    const r = parseFindRegex(cand.find);
    re = r ? new RegExp(r.source, r.flags.replace(/g/g, '')) : null;
    cand.__sdRe = re;
  }
  if (!re) return false;
  if (cand.__sdMatchKey === raw) return cand.__sdMatchVal;
  let ok = false;
  try { ok = re.test(raw); } catch (e) { ok = false; }
  cand.__sdMatchKey = raw;
  cand.__sdMatchVal = ok;
  return ok;
}

/* 有些状态栏模板外面包着 markdown 代码围栏（--- + ```html ... ```），进 iframe 前要剥掉，
   否则围栏和分隔线会当成正文文字显示在状态栏上方 */
function unwrapStatusHtml(html) {
  let s = String(html || '').trim();
  s = s.replace(/^(?:-{3,}\s*)+/, '').trim();
  const open = s.match(/^```[a-zA-Z0-9_-]*[ \t]*\r?\n/);
  if (open) {
    const close = s.lastIndexOf('```');
    if (close > open[0].length) {
      const inner = s.slice(open[0].length, close).trim();
      if (/<(?:!doctype|html|body|div|section|style|script|table|aside|main)\b/i.test(inner)) s = inner;
    }
  } else {
    const m = s.match(/```[a-zA-Z0-9_-]*[ \t]*\r?\n([\s\S]*)```\s*$/);
    if (m && /<(?:!doctype|html|body|div|section|style|script|table|aside|main)\b/i.test(m[1])) s = m[1].trim();
  }
  return s;
}

function renderSourceHtml(cand, snapshot) {
  let raw = String(snapshot.raw || '');
  // 候选正则拿到的正文 = 原始正文跑过排在它前面的显示正则（与酒馆显示楼层时的正则链一致）
  try { raw = sdMessageForCandidate(cand, raw); } catch (e) {}
  const re = parseFindRegex(cand.find);
  const last = cand.__sdLast;
  if (!re) { cand.__sdLast = { key: '', html: '', dynamic: false }; return ''; }
  const tpl = String(cand.replace || '');
  const comp = getCompiledTemplate(cand, tpl);
  const hasCap = comp.hasCap;
  const names = String(snapshot.charName || '') + '\u0001' + String(snapshot.userName || '');
  const flags = re.flags.indexOf('g') >= 0 ? re.flags : re.flags + 'g';
  let out = '';
  let key;
  if (!hasCap) {
    let m = null;
    try { m = new RegExp(re.source, flags).exec(raw); } catch (e) {}
    key = names + '\u0001' + (m ? '1' : '0');
    if (last && last.key === key) return last.html;
    out = m ? tpl : '';
  } else {
    key = names + '\u0001' + raw;
    if (last && last.key === key) return last.html;
    try {
      const gre = new RegExp(re.source, flags);
      const parts = [];
      let m;
      let guard = 0;
      // 整页 HTML 状态栏（<!DOCTYPE>/<html>）只渲染第一处命中：同一楼文本里若出现多处命中，
      // 拼在一起会得到两份相同模板，元素 id 重复、脚本只改到第一份，看起来就是「状态栏渲染了两次」
      const singleOnly = /<!doctype|<html[\s>]/i.test(tpl);
      while ((m = gre.exec(raw)) && guard++ < 30) {
        if (m[0] === '') { parts.push(expandCompiled(comp.parts, m)); break; }
        parts.push(expandCompiled(comp.parts, m));
        if (singleOnly) break;
      }
      if (parts.length) out = parts.join('\n');
    } catch (e) {}
  }
  if (!out) {
    cand.__sdLast = { key: key, html: '', dynamic: false };
    return '';
  }
  // 模板用了捕获组（$1 / $& 等）时输出里会带上正文：把思维链 / 变量更新指令块去掉再渲染
  // （注意只在「渲染结果」上剥，不动用于匹配的原始正文，否则会破坏本身就要匹配 <thinking> 的正则）
  if (hasCap) { try { out = sdStripReasoning(out); } catch (e) {} }
  out = unwrapStatusHtml(out);
  if (!out) {
    cand.__sdLast = { key: key, html: '', dynamic: false };
    return '';
  }
  out = applyMacros(out);
  cand.__sdLast = { key: key, html: out, dynamic: isDynamicHtmlStr(out) };
  return out;
}

function isDynamicHtmlStr(html) {
  return /<script|onclick|onchange|oninput|addEventListener|getVariables|getAllVariables|getChatMessages|Mvu\.|stat_data/i.test(String(html || ''));
}

const sourceDocCache = new Map();
const FA_CSS_URL = 'https://testingcf.jsdelivr.net/npm/@fortawesome/fontawesome-free/css/all.min.css';
function sdDocBaseHref() {
  try {
    const loc = hostWin.location;
    if (loc) {
      if (loc.href) {
        try { const U = hostWin.URL || URL; return new U('.', String(loc.href)).href; } catch (e) {}
      }
      if (loc.origin && loc.origin !== 'null') return loc.origin + '/';
    }
  } catch (e) {}
  return '';
}
function buildSourceDoc(html, flags) {
  const fl = flags || {};
  const key = html + '\u0001' + (fl.unlockHeight ? 'h' : '') + (fl.expandAll ? 'e' : '');
  let doc = sourceDocCache.get(key);
  if (doc) return doc;
  // 状态栏用到 FontAwesome 图标类名时补上同一份 CDN 样式（酒馆助手消息 iframe 本来就带，浏览器会命中缓存）；
  // 由 shim 用 JS 异步插入 <link>，不阻塞首屏渲染与 DOMContentLoaded（CDN 慢时状态栏不会白屏等待）
  const needFa = /\bfa-(?:solid|regular|brands|light|thin|duotone)\b/.test(String(html || ''));
  const shim = buildBridgeShim({ expandAll: !!fl.expandAll, unlockHeight: !!fl.unlockHeight, fa: needFa });
  // 与酒馆助手消息 iframe 对齐：显式声明 <base>（相对路径图片/资源以酒馆地址为基准解析），
  // 并给 .char_avatar / .user_avatar 补上角色卡 / 人设头像背景图
  const baseHref = sdDocBaseHref();
  let headBits = '';
  if (baseHref) headBits += '<base href="' + escHtml(baseHref) + '">';
  let baseCss = headBits + '<style>*,*::before,*::after{box-sizing:border-box;}html,body{margin:0!important;padding:0!important;background:transparent!important;}html{overflow-x:hidden!important;}body{padding:0 2px 4px!important;box-sizing:border-box!important;}';
  if (fl.unlockHeight) {
    baseCss += 'html,body{height:auto!important;min-height:0!important;max-height:none!important;}body{overflow:visible!important;}body > *{height:auto!important;min-height:0!important;max-height:none!important;overflow:visible!important;}';
  }
  try { baseCss += sdAvatarCss(); } catch (e) {}
  baseCss += '</style>';
  const injectHead = (h) => h.replace(/<head[^>]*>/i, (m) => m + baseCss + shim);
  const isFullHtml = /<html[\s>]/i.test(html);
  const hasHeadOrBody = /<head[\s>]|<body[\s>]/i.test(html);
  if (isFullHtml) {
    if (/<head[^>]*>/i.test(html)) doc = injectHead(html);
    else doc = html.replace(/<html[^>]*>/i, (m) => m + '<head>' + baseCss + shim + '</head>');
  } else if (hasHeadOrBody) {
    // 只带 <head>/<body> 的整页片段（酒馆助手模板构建出的状态栏 index.html 去掉 <html> 外壳就是这样）：
    // 直接当成整页文档，把我们的样式/桥接插进它自己的 <head>，不要再套一层 <head>/<body>
    if (/<head[^>]*>/i.test(html)) doc = '<!DOCTYPE html><html lang="zh-CN">' + injectHead(html) + '</html>';
    else if (/<body[^>]*>/i.test(html)) doc = '<!DOCTYPE html><html lang="zh-CN">' + baseCss + shim + html + '</html>';
    else doc = '<!DOCTYPE html><html lang="zh-CN">' + baseCss + shim + html + '</html>';
  } else {
    doc = '<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' + baseCss + shim + '</head><body>' + html + '</body></html>';
  }
  if (fl.unlockHeight) {
    // 解锁样式放到文档最末尾，压过状态栏自身后出现的 !important 规则
    const unlockTail = '<style>html,body{height:auto!important;min-height:0!important;max-height:none!important;overflow:visible!important;}</style>';
    const bi = doc.lastIndexOf('</body>');
    doc = bi >= 0 ? doc.slice(0, bi) + unlockTail + doc.slice(bi) : doc + unlockTail;
  }
  if (sourceDocCache.size > 8) sourceDocCache.clear();
  sourceDocCache.set(key, doc);
  return doc;
}

function buildHideCss() {
  if (!settings.enabled || !settings.hideInChat) return '';
  const list = selectedCandidates();
  let css = '';
  list.forEach((c) => {
    if (c.strategy === 'css' && c.selector) {
      const sel = c.selector;
      // display:none 直接把原状态栏移出文档流，不留空白、不引起重排；
      // 同时把只剩状态栏的包裹块（<p>/<pre>）一起收掉，避免空壳留下外边距
      css += '#chat .mes_text ' + sel + ' { display: none !important; }\n';
      css += '#chat .mes_text p:has(> ' + sel + ':only-child), #chat .mes_text pre:has(> code > ' + sel + ':only-child) { display: none !important; }\n';
    }
  });
  return css;
}

/* ================= 03-panel.js ================= */
/* ================= 设置面板（魔法棒菜单单入口） =================
   视觉：墨色画廊卡片（深墨底 + 香槟金 + 名画底纹），支持日 / 夜两套配色；
   交互：无原生下拉框 —— 分段胶囊 / 图标宫格 / 画作主题缩略图宫格 / 实时标签预览；
         分区可折叠（折叠条带摘要），不显示滚动条（内容超出时用底部渐隐提示，仍可滑动）。 */
const PANEL_ICON = {
  mark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.8l3 6.2 6.2 3-6.2 3-3 6.2-3-6.2-6.2-3 6.2-3z"/><path d="M12 8.2l1.5 3.8 3.8 1.5-3.8 1.5-1.5 3.8-1.5-3.8-3.8-1.5 3.8-1.5z" fill="currentColor" stroke="none" opacity=".55"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>',
  refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.2v4.2h-4.2"/></svg>',
  update: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11"/><path d="M7.5 10.8L12 15.3l4.5-4.5"/><path d="M5 19.5h14"/></svg>',
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4.1"/><path d="M12 2.8v2.1M12 19.1v2.1M2.8 12h2.1M19.1 12h2.1M5.5 5.5l1.5 1.5M17 17l1.5 1.5M18.5 5.5L17 7M7 17l-1.5 1.5"/></svg>',
  moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19.6 14.9A8.2 8.2 0 1 1 9.1 4.4a6.6 6.6 0 0 0 10.5 10.5z"/></svg>',
  chevron: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9.2l6 6 6-6"/></svg>',
};
const PANEL_CHECK_URI = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12' fill='none' stroke='%23241a0a' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M2.4 6.4l2.4 2.4 4.8-5.4'/%3E%3C/svg%3E\")";

const PANEL_CSS = `
#st-status-dock-panel { position: fixed; inset: 0; z-index: 2147483600; display: flex; align-items: center; justify-content: center; padding: 12px; box-sizing: border-box; background: transparent; font-family: "Noto Serif SC","Songti SC","PingFang SC","Microsoft YaHei",serif; visibility: hidden; pointer-events: none; }
/* 遮罩单独一层做淡入淡出：卡片本身始终 100% 不透明，不会出现半透明/透明字体的过渡帧 */
#st-status-dock-panel::before { content: ""; position: absolute; inset: 0; background: rgba(6,7,10,.62); opacity: 0; pointer-events: none; transition: opacity .18s ease, background-color .28s ease; }
#st-status-dock-panel[data-panel-theme="light"]::before { background: rgba(46,36,20,.42); }
#st-status-dock-panel.show { visibility: visible; pointer-events: auto; }
#st-status-dock-panel.show::before { opacity: 1; }
/* 关闭状态下把卡片内所有后代强制隐藏：折叠动画给 .st-sd-sec-inner 写了 visibility: visible，
   会覆盖从面板继承下来的 hidden，必须在未显示时显式压掉，否则关闭面板后来源列表/说明文字会残留在页面上 */
#st-status-dock-panel:not(.show) .st-sd-card, #st-status-dock-panel:not(.show) .st-sd-card * { visibility: hidden !important; pointer-events: none !important; transition: none !important; }
#st-status-dock-panel *, #st-status-dock-panel *::before, #st-status-dock-panel *::after { box-sizing: border-box; }

/* ---- 日 / 夜配色变量（默认夜间） ---- */
#st-status-dock-panel {
  --p-bg-a: #1c1f26; --p-bg-b: #14161b;
  --p-card-bd: rgba(226,185,111,.32);
  --p-card-sh: 0 28px 80px rgba(0,0,0,.66), 0 0 0 1px rgba(0,0,0,.55), inset 0 1px 0 rgba(255,255,255,.07);
  --p-fg: #ece6d8; --p-strong: #f5efe2; --p-muted: #948c7c;
  --p-sec-bg: rgba(255,255,255,.032); --p-sec-bd: rgba(255,255,255,.07); --p-sec-h-bg: rgba(255,255,255,.06);
  --p-dot-a: #f4d9a4; --p-dot-b: #c9973f; --p-dot-sh: rgba(226,185,111,.6);
  --p-gold: #f0d6a2; --p-gold-h: #ecd3a2;
  --p-chip-fg: #f0d6a4; --p-chip-bg: rgba(226,185,111,.13); --p-chip-bd: rgba(226,185,111,.3);
  --p-chipm-fg: #9b9383; --p-chipm-bg: rgba(255,255,255,.05); --p-chipm-bd: rgba(255,255,255,.12);
  --p-hero-bg: linear-gradient(135deg, rgba(226,185,111,.16), rgba(226,185,111,.04) 70%); --p-hero-bd: rgba(226,185,111,.26);
  --p-desc: #9b9383; --p-hint: #938b7b; --p-sub2: #8f8777;
  --p-sw-bg: rgba(255,255,255,.09); --p-sw-bd: rgba(255,255,255,.16); --p-sw-knob: #f4efe2; --p-sw-sh: rgba(0,0,0,.45);
  --p-gold-grad: linear-gradient(180deg,#efd49f,#d0a257); --p-gold-grad-h: linear-gradient(180deg,#f4dcab,#d4a75d);
  --p-on-fg: #241a0a; --p-on-knob: #241a0a;
  --p-seg-bg: rgba(0,0,0,.3); --p-seg-bd: rgba(255,255,255,.08); --p-seg-fg: #b5ac9a; --p-seg-fg-h: #f1e8d4;
  --p-range-bd: rgba(255,255,255,.14); --p-range-thumb: #f8f2e4; --p-range-thumb-bd: #d9ae63;
  --p-inp-bg: rgba(0,0,0,.28); --p-inp-bd: rgba(255,255,255,.11); --p-inp-fg: #f5efe2; --p-inp-ph: #6f695c;
  --p-inp-h-bd: rgba(226,185,111,.4); --p-inp-f-bg: rgba(0,0,0,.36); --p-inp-f-bd: rgba(226,185,111,.78); --p-inp-f-ring: rgba(226,185,111,.16);
  --p-cnt: #7d7667;
  --p-row-bg: rgba(255,255,255,.028); --p-row-bd: rgba(255,255,255,.075);
  --p-row-h-bg: rgba(226,185,111,.055); --p-row-h-bd: rgba(226,185,111,.36);
  --p-row-on-bg: rgba(226,185,111,.095); --p-row-on-bd: rgba(226,185,111,.52);
  --p-cb-bg: rgba(0,0,0,.32); --p-cb-bd: rgba(226,185,111,.48); --p-cb-on: #e6c07b; --p-cb-on-bd: #e6c07b;
  --p-src-name: #f0ebdf; --p-src-meta: #948c7c;
  --p-tag-fg: #9b9383; --p-tag-bd: rgba(255,255,255,.16);
  --p-tag-auto-fg: #f0d29b; --p-tag-auto-bg: rgba(226,185,111,.13); --p-tag-auto-bd: rgba(226,185,111,.55);
  --p-ghost-fg: #efd3a0; --p-ghost-bg: rgba(226,185,111,.08); --p-ghost-bd: rgba(226,185,111,.32);
  --p-ghost-h-bg: rgba(226,185,111,.2); --p-ghost-h-bd: rgba(226,185,111,.6); --p-ghost-h-fg: #fbe8c4;
  --p-look-bg: radial-gradient(120% 150% at 0% 50%, rgba(226,185,111,.12), rgba(226,185,111,0) 62%), rgba(0,0,0,.26); --p-look-bd: rgba(255,255,255,.065);
  --p-edge-bg: linear-gradient(90deg, rgba(0,0,0,.55), rgba(0,0,0,.06)); --p-edge-bd: rgba(255,255,255,.055);
  --p-pvtxt: #e9e2d2; --p-pvsub: #948c7c;
  --p-ic-fg: #b8af9d; --p-ic-bg: rgba(255,255,255,.035); --p-ic-bd: rgba(255,255,255,.08);
  --p-ic-h-fg: #f2e7cf; --p-ic-h-bg: rgba(226,185,111,.09); --p-ic-h-bd: rgba(226,185,111,.4);
  --p-art-bd: rgba(255,255,255,.13); --p-art-h-bd: rgba(255,255,255,.3);
  --p-name: #e6dfcf; --p-sub: #867f70; --p-name-on: #f3cf8a; --p-sub-on: #b9a37c;
  --p-auto-fg: #f6f1e4; --p-auto-sub: rgba(246,241,228,.74);
  --p-foot-bg: rgba(0,0,0,.24); --p-foot-bd: rgba(255,255,255,.07); --p-foot-note: #80796b;
  --p-btn-bg: rgba(255,255,255,.06); --p-btn-bd: rgba(255,255,255,.15); --p-btn-fg: #e9e3d5;
  --p-btn-h-bg: rgba(255,255,255,.11); --p-btn-h-bd: rgba(255,255,255,.26);
  --p-chev: #b9a37c;
  --p-head-base: #15171c; --p-head-fg: #f7f2e6; --p-head-sub: rgba(247,242,230,.68); --p-head-bd: rgba(226,185,111,.3);
  --p-hbtn-bg: rgba(0,0,0,.34); --p-hbtn-bd: rgba(255,255,255,.2); --p-hbtn-fg: #f7f2e6;
  --p-hbtn-h-bg: #e6c07b; --p-hbtn-h-bd: #e6c07b; --p-hbtn-h-fg: #241a0a;
  --p-mark-fg: #f0d29b; --p-mark-bg: rgba(0,0,0,.38); --p-mark-bd: rgba(226,185,111,.55);
  --p-mark-sh: inset 0 1px 0 rgba(255,255,255,.12), 0 2px 8px rgba(0,0,0,.35);
  --p-title-sh: 0 1px 3px rgba(0,0,0,.45);
  --p-dim-op: .64;
}
/* ---- 日间配色：暖纸底 + 铜金 ---- */
#st-status-dock-panel[data-panel-theme="light"] {
  --p-bg-a: #fbf8f1; --p-bg-b: #f0e7d5;
  --p-card-bd: rgba(160,115,45,.42);
  --p-card-sh: 0 26px 70px rgba(40,28,10,.4), 0 0 0 1px rgba(120,88,36,.22), inset 0 1px 0 rgba(255,255,255,.85);
  --p-fg: #3b3225; --p-strong: #2c2418; --p-muted: #7f725c;
  --p-sec-bg: rgba(122,92,42,.055); --p-sec-bd: rgba(122,92,42,.17); --p-sec-h-bg: rgba(122,92,42,.09);
  --p-dot-a: #d9a44a; --p-dot-b: #a9762b; --p-dot-sh: rgba(176,124,42,.35);
  --p-gold: #8a5f1e; --p-gold-h: #7a5216;
  --p-chip-fg: #8a5f1e; --p-chip-bg: rgba(176,124,42,.12); --p-chip-bd: rgba(176,124,42,.36);
  --p-chipm-fg: #8a7d67; --p-chipm-bg: rgba(122,92,42,.08); --p-chipm-bd: rgba(122,92,42,.2);
  --p-hero-bg: linear-gradient(135deg, rgba(226,185,111,.34), rgba(226,185,111,.1) 72%); --p-hero-bd: rgba(176,124,42,.36);
  --p-desc: #7b705d; --p-hint: #7d715d; --p-sub2: #93876f;
  --p-sw-bg: rgba(122,92,42,.18); --p-sw-bd: rgba(122,92,42,.3); --p-sw-knob: #fffaf0; --p-sw-sh: rgba(60,40,10,.3);
  --p-on-fg: #241a0a; --p-on-knob: #241a0a;
  --p-seg-bg: rgba(122,92,42,.1); --p-seg-bd: rgba(122,92,42,.2); --p-seg-fg: #6f6452; --p-seg-fg-h: #3b3225;
  --p-range-bd: rgba(122,92,42,.24);
  --p-inp-bg: rgba(255,255,255,.7); --p-inp-bd: rgba(122,92,42,.28); --p-inp-fg: #3b3225; --p-inp-ph: #a79c86;
  --p-inp-h-bd: rgba(176,124,42,.5); --p-inp-f-bg: #fff; --p-inp-f-bd: rgba(176,124,42,.85); --p-inp-f-ring: rgba(176,124,42,.18);
  --p-cnt: #93876f;
  --p-row-bg: rgba(255,255,255,.5); --p-row-bd: rgba(122,92,42,.17);
  --p-row-h-bg: rgba(226,185,111,.18); --p-row-h-bd: rgba(176,124,42,.48);
  --p-row-on-bg: rgba(226,185,111,.3); --p-row-on-bd: rgba(176,124,42,.68);
  --p-cb-bg: rgba(255,255,255,.75); --p-cb-bd: rgba(176,124,42,.55); --p-cb-on: #d9a552; --p-cb-on-bd: #c9953f;
  --p-src-name: #2f281c; --p-src-meta: #7b705d;
  --p-tag-fg: #8a7d67; --p-tag-bd: rgba(122,92,42,.26);
  --p-tag-auto-fg: #8a5f1e; --p-tag-auto-bg: rgba(176,124,42,.14); --p-tag-auto-bd: rgba(176,124,42,.5);
  --p-ghost-fg: #7d5518; --p-ghost-bg: rgba(176,124,42,.1); --p-ghost-bd: rgba(176,124,42,.4);
  --p-ghost-h-bg: rgba(176,124,42,.2); --p-ghost-h-bd: rgba(176,124,42,.65); --p-ghost-h-fg: #5b3f12;
  --p-look-bg: radial-gradient(120% 150% at 0% 50%, rgba(226,185,111,.22), rgba(226,185,111,0) 62%), rgba(122,92,42,.07); --p-look-bd: rgba(122,92,42,.15);
  --p-edge-bg: linear-gradient(90deg, rgba(70,52,24,.22), rgba(70,52,24,.04)); --p-edge-bd: rgba(122,92,42,.18);
  --p-pvtxt: #3b3225; --p-pvsub: #7b705d;
  --p-ic-fg: #7b6a4d; --p-ic-bg: rgba(255,255,255,.5); --p-ic-bd: rgba(122,92,42,.18);
  --p-ic-h-fg: #5b3f12; --p-ic-h-bg: rgba(226,185,111,.24); --p-ic-h-bd: rgba(176,124,42,.5);
  --p-art-bd: rgba(90,65,25,.28); --p-art-h-bd: rgba(90,65,25,.5);
  --p-name: #3b3225; --p-sub: #8d7f66; --p-name-on: #8a5f1e; --p-sub-on: #a98a55;
  --p-auto-fg: #fffdf7; --p-auto-sub: rgba(255,253,247,.82);
  --p-foot-bg: rgba(122,92,42,.07); --p-foot-bd: rgba(122,92,42,.16); --p-foot-note: #8a7d67;
  --p-btn-bg: rgba(255,255,255,.6); --p-btn-bd: rgba(122,92,42,.26); --p-btn-fg: #3b3225;
  --p-btn-h-bg: #fff; --p-btn-h-bd: rgba(122,92,42,.42);
  --p-chev: #8a6f3d;
  --p-head-base: #f7f1e5; --p-head-fg: #2c2418; --p-head-sub: rgba(60,48,30,.66); --p-head-bd: rgba(160,115,45,.34);
  --p-hbtn-bg: rgba(255,255,255,.62); --p-hbtn-bd: rgba(122,92,42,.3); --p-hbtn-fg: #4a3a20;
  --p-hbtn-h-bg: #e6c07b; --p-hbtn-h-bd: #d9ae63; --p-hbtn-h-fg: #241a0a;
  --p-mark-fg: #8a5f1e; --p-mark-bg: rgba(255,255,255,.62); --p-mark-bd: rgba(176,124,42,.5);
  --p-mark-sh: inset 0 1px 0 rgba(255,255,255,.8), 0 2px 8px rgba(90,65,25,.18);
  --p-title-sh: 0 1px 0 rgba(255,255,255,.65);
  --p-dim-op: .62;
}

/* ---- 日 / 夜切换时的颜色过渡 ---- */
#st-status-dock-panel .st-sd-card, #st-status-dock-panel .st-sd-body, #st-status-dock-panel .st-sd-sec, #st-status-dock-panel .st-sd-foot, #st-status-dock-panel .st-sd-hero, #st-status-dock-panel .st-sd-src, #st-status-dock-panel .st-sd-icon-opt, #st-status-dock-panel .st-sd-sw, #st-status-dock-panel .st-sd-seg, #st-status-dock-panel .st-sd-ghost, #st-status-dock-panel .st-sd-btn, #st-status-dock-panel input[type=text], #st-status-dock-panel .st-sd-look, #st-status-dock-panel .st-sd-chip, #st-status-dock-panel .st-sd-sw-art, #st-status-dock-panel .st-sd-sw-auto, #st-status-dock-panel .st-sd-hbtn, #st-status-dock-panel .st-sd-mark, #st-status-dock-panel .st-sd-cb, #st-status-dock-panel .st-sd-sec-head, #st-status-dock-panel .st-sd-name, #st-status-dock-panel .st-sd-desc, #st-status-dock-panel .st-sd-hint, #st-status-dock-panel .st-sd-label, #st-status-dock-panel .st-sd-sec-title, #st-status-dock-panel .st-sd-src-name, #st-status-dock-panel .st-sd-src-meta, #st-status-dock-panel .st-sd-sw-name, #st-status-dock-panel .st-sd-sw-sub, #st-status-dock-panel .st-sd-pv-txt, #st-status-dock-panel .st-sd-foot-note, #st-status-dock-panel .st-sd-tag, #st-status-dock-panel .st-sd-sub2, #st-status-dock-panel .st-sd-dot { transition: background-color .28s ease, color .28s ease, border-color .28s ease, box-shadow .28s ease; }

/* ---- 卡片 ---- */
#st-status-dock-panel .st-sd-card { position: relative; z-index: 1; width: min(100%, 460px); max-height: 90vh; max-height: 90dvh; display: flex; flex-direction: column; overflow: hidden; background: linear-gradient(180deg, var(--p-bg-a) 0%, var(--p-bg-b) 100%); color: var(--p-fg); border: 1px solid var(--p-card-bd); border-radius: 18px; box-shadow: var(--p-card-sh); transform: translateY(12px) scale(.98); transition: transform .24s cubic-bezier(.22,.61,.36,1), background-color .28s ease, border-color .28s ease, box-shadow .28s ease; }
#st-status-dock-panel.show .st-sd-card { transform: none; }

/* ---- 顶栏：跟随当前主题的名画底纹 + 日/夜切换 + 关闭 ---- */
#st-status-dock-panel .st-sd-head { position: relative; flex: 0 0 auto; display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 14px 15px 13px; background: radial-gradient(130% 150% at 100% 0%, rgba(226,185,111,.22), rgba(226,185,111,0) 58%), linear-gradient(100deg, rgba(10,11,15,.9) 0%, rgba(10,11,15,.62) 48%, rgba(10,11,15,.26) 100%), var(--sd-bg, #1b1e25); background-color: var(--p-head-base); border-bottom: 1px solid var(--p-head-bd); color: var(--p-head-fg); overflow: hidden; transition: background-color .28s ease, border-color .28s ease, color .28s ease; }
#st-status-dock-panel[data-panel-theme="light"] .st-sd-head { background: radial-gradient(130% 150% at 100% 0%, rgba(255,244,214,.42), rgba(255,244,214,0) 58%), linear-gradient(100deg, rgba(252,248,241,.96) 0%, rgba(252,248,241,.8) 46%, rgba(252,248,241,.34) 100%), var(--sd-bg, #f3ebdb); background-color: var(--p-head-base); }
#st-status-dock-panel[data-panel-theme="light"] .st-sd-head[data-sd-theme="auto"] { background: radial-gradient(130% 150% at 100% 0%, rgba(226,185,111,.4), rgba(226,185,111,0) 60%), linear-gradient(120deg, #fdfaf3 0%, #f3ead6 58%, #eadcbe 100%); background-color: #f7f1e5; }
#st-status-dock-panel .st-sd-head-main { display: flex; align-items: center; gap: 11px; min-width: 0; }
#st-status-dock-panel .st-sd-mark { flex: 0 0 34px; width: 34px; height: 34px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; color: var(--p-mark-fg); background: var(--p-mark-bg); border: 1px solid var(--p-mark-bd); box-shadow: var(--p-mark-sh); }
#st-status-dock-panel .st-sd-mark svg { width: 18px; height: 18px; display: block; }
#st-status-dock-panel .st-sd-title { font-size: 16px; font-weight: 700; letter-spacing: 2px; line-height: 1.25; text-shadow: var(--p-title-sh); }
#st-status-dock-panel .st-sd-sub { margin-top: 3px; font-family: ui-monospace,Consolas,"PingFang SC",monospace; font-size: 10.5px; letter-spacing: .6px; color: var(--p-head-sub); }
#st-status-dock-panel .st-sd-head-actions { flex: 0 0 auto; display: flex; align-items: center; gap: 7px; }
#st-status-dock-panel .st-sd-hbtn { flex: 0 0 32px; width: 32px; height: 32px; padding: 0; border-radius: 50%; border: 1px solid var(--p-hbtn-bd); background: var(--p-hbtn-bg); color: var(--p-hbtn-fg); cursor: pointer; display: inline-flex; align-items: center; justify-content: center; transition: background-color .18s ease, color .18s ease, border-color .18s ease, transform .14s ease; }
#st-status-dock-panel .st-sd-hbtn svg { width: 15px; height: 15px; display: block; }
#st-status-dock-panel .st-sd-hbtn:hover { background: var(--p-hbtn-h-bg); border-color: var(--p-hbtn-h-bd); color: var(--p-hbtn-h-fg); }
#st-status-dock-panel .st-sd-hbtn:active { transform: scale(.9); }
#st-status-dock-panel .st-sd-hbtn#st-sd-panel-theme-btn svg { transition: transform .35s cubic-bezier(.3,1.3,.5,1); }
#st-status-dock-panel .st-sd-hbtn#st-sd-panel-theme-btn:active svg { transform: rotate(90deg); }

/* ---- 滚动区：不显示滚动条，内容超出时底部渐隐提示（独立渐隐层，不用 mask，避免合成闪烁） ---- */
#st-status-dock-panel .st-sd-body-wrap { position: relative; flex: 1 1 auto; min-height: 0; display: flex; }
#st-status-dock-panel .st-sd-body { flex: 1 1 100%; min-width: 0; min-height: 0; overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; padding: 12px 13px 10px; scrollbar-width: none; -ms-overflow-style: none; }
#st-status-dock-panel .st-sd-body::-webkit-scrollbar { display: none; width: 0; height: 0; }
#st-status-dock-panel .st-sd-fade { position: absolute; left: 0; right: 0; bottom: 0; height: 30px; pointer-events: none; opacity: 0; transition: opacity .18s ease; background: linear-gradient(to bottom, rgba(0,0,0,0) 0%, var(--p-bg-b) 94%); }
#st-status-dock-panel .st-sd-body-wrap.has-more .st-sd-fade { opacity: 1; }

/* ---- 总开关 ---- */
#st-status-dock-panel .st-sd-hero { display: flex; align-items: center; gap: 12px; padding: 12px 13px; margin-bottom: 10px; border-radius: 13px; background: var(--p-hero-bg); border: 1px solid var(--p-hero-bd); }
#st-status-dock-panel .st-sd-info { flex: 1 1 auto; min-width: 0; }
#st-status-dock-panel .st-sd-name { font-size: 13.5px; font-weight: 700; color: var(--p-strong); letter-spacing: .5px; }
#st-status-dock-panel .st-sd-name.sm { font-size: 12.5px; }
#st-status-dock-panel .st-sd-desc { margin-top: 3px; font-family: system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif; font-size: 11.5px; line-height: 1.6; color: var(--p-desc); }

/* ---- 分区 + 折叠条 ---- */
#st-status-dock-panel .st-sd-sections { transition: opacity .22s ease, filter .22s ease; }
#st-status-dock-panel .st-sd-sections.is-off { opacity: .4; filter: grayscale(.5); pointer-events: none; }
#st-status-dock-panel .st-sd-sec { margin-bottom: 10px; padding: 7px 13px 13px; border-radius: 13px; background: var(--p-sec-bg); border: 1px solid var(--p-sec-bd); }
#st-status-dock-panel .st-sd-sec-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 0 -6px; padding: 7px 6px; border-radius: 9px; cursor: pointer; -webkit-tap-highlight-color: transparent; transition: background-color .18s ease; user-select: none; }
#st-status-dock-panel .st-sd-sec-head:hover { background: var(--p-sec-h-bg); }
#st-status-dock-panel .st-sd-sec-head:focus-visible { outline: 2px solid #d9a552; outline-offset: 1px; }
#st-status-dock-panel .st-sd-sec-title { display: flex; align-items: center; gap: 7px; min-width: 0; font-size: 13px; font-weight: 700; letter-spacing: 1.4px; color: var(--p-gold); white-space: nowrap; }
#st-status-dock-panel .st-sd-sec-tools { display: flex; align-items: center; gap: 8px; flex: 0 0 auto; }
#st-status-dock-panel .st-sd-chev { display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 22px; color: var(--p-chev); transition: transform .26s cubic-bezier(.22,.61,.36,1); }
#st-status-dock-panel .st-sd-chev svg { width: 14px; height: 14px; display: block; }
#st-status-dock-panel .st-sd-sec.folded .st-sd-chev { transform: rotate(-90deg); }
#st-status-dock-panel .st-sd-sec-body { display: grid; grid-template-rows: 1fr; transition: grid-template-rows .22s cubic-bezier(.22,.61,.36,1); contain: layout paint; }
#st-status-dock-panel .st-sd-sec-inner { min-height: 0; overflow: hidden; visibility: visible; transition: visibility 0s linear 0s; }
#st-status-dock-panel .st-sd-sec-inner > :first-child { margin-top: 8px; }
#st-status-dock-panel .st-sd-sec.folded .st-sd-sec-body { grid-template-rows: 0fr; }
#st-status-dock-panel .st-sd-sec.folded .st-sd-sec-inner { visibility: hidden; pointer-events: none; transition: visibility 0s linear .22s; }
#st-status-dock-panel .st-sd-dot { flex: 0 0 6px; width: 6px; height: 6px; transform: rotate(45deg); background: linear-gradient(135deg, var(--p-dot-a), var(--p-dot-b)); box-shadow: 0 0 7px var(--p-dot-sh); }
#st-status-dock-panel .st-sd-chip { font-family: system-ui,-apple-system,"PingFang SC",sans-serif; padding: 1px 8px; border-radius: 999px; font-size: 10.5px; font-weight: 600; letter-spacing: .3px; color: var(--p-chip-fg); background: var(--p-chip-bg); border: 1px solid var(--p-chip-bd); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 172px; }
#st-status-dock-panel .st-sd-chip.muted { color: var(--p-chipm-fg); background: var(--p-chipm-bg); border-color: var(--p-chipm-bd); }

/* ---- 开关 ---- */
#st-status-dock-panel .st-sd-sw { position: relative; flex: 0 0 44px; width: 44px; height: 25px; border-radius: 999px; border: 1px solid var(--p-sw-bd); background: var(--p-sw-bg); cursor: pointer; padding: 0; transition: background .2s ease, border-color .2s ease; }
#st-status-dock-panel .st-sd-sw::after { content: ""; position: absolute; top: 2px; left: 2px; width: 19px; height: 19px; border-radius: 50%; background: var(--p-sw-knob); box-shadow: 0 2px 5px var(--p-sw-sh); transition: transform .22s cubic-bezier(.3,1.3,.5,1), background .2s ease; }
#st-status-dock-panel .st-sd-sw.on { background: var(--p-gold-grad); border-color: #e2b96f; }
#st-status-dock-panel .st-sd-sw.on::after { transform: translateX(19px); background: var(--p-on-knob); }

/* ---- 行 / 字段 ---- */
#st-status-dock-panel .st-sd-row { display: flex; align-items: center; gap: 12px; }
#st-status-dock-panel .st-sd-field { margin-top: 10px; }
#st-status-dock-panel .st-sd-row + .st-sd-field, #st-status-dock-panel .st-sd-field + .st-sd-field { margin-top: 12px; }
#st-status-dock-panel .st-sd-label { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; font-size: 12.5px; font-weight: 700; letter-spacing: .6px; color: var(--p-fg); margin-bottom: 6px; }
#st-status-dock-panel .st-sd-label b { font-family: ui-monospace,Consolas,monospace; font-size: 12px; font-weight: 600; color: var(--p-gold-h); }
#st-status-dock-panel .st-sd-sub2 { font-family: system-ui,-apple-system,"PingFang SC",sans-serif; font-size: 10.5px; font-weight: 400; letter-spacing: 0; color: var(--p-sub2); }
#st-status-dock-panel .st-sd-hint { margin-top: 7px; font-family: system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif; font-size: 11px; line-height: 1.7; color: var(--p-hint); }
#st-status-dock-panel .st-sd-hint b { color: var(--p-gold-h); font-weight: 600; }
#st-status-dock-panel .st-sd-grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 14px; align-items: end; }

/* ---- 分段胶囊 ---- */
#st-status-dock-panel .st-sd-seg { display: inline-flex; padding: 3px; gap: 2px; border-radius: 999px; background: var(--p-seg-bg); border: 1px solid var(--p-seg-bd); }
#st-status-dock-panel .st-sd-seg .st-sd-opt { border: 0; background: transparent; color: var(--p-seg-fg); font: inherit; font-size: 12.5px; letter-spacing: .5px; padding: 5px 15px; border-radius: 999px; cursor: pointer; transition: color .15s ease, background .18s ease, box-shadow .18s ease; }
#st-status-dock-panel .st-sd-seg .st-sd-opt:hover { color: var(--p-seg-fg-h); }
#st-status-dock-panel .st-sd-seg .st-sd-opt.on { background: var(--p-gold-grad); color: var(--p-on-fg); font-weight: 700; box-shadow: 0 2px 7px rgba(0,0,0,.28); }

/* ---- 滑杆 ---- */
#st-status-dock-panel input[type=range].st-sd-range { -webkit-appearance: none; appearance: none; width: 100%; height: 22px; margin: 0; background: transparent; cursor: pointer; --fill: 33%; }
#st-status-dock-panel input[type=range].st-sd-range::-webkit-slider-runnable-track { height: 4px; border-radius: 999px; background: linear-gradient(90deg, #e6c07b 0%, #c9973f var(--fill), var(--p-range-bd) var(--fill)); }
#st-status-dock-panel input[type=range].st-sd-range::-webkit-slider-thumb { -webkit-appearance: none; width: 16px; height: 16px; margin-top: -6px; border-radius: 50%; background: var(--p-range-thumb); border: 2px solid var(--p-range-thumb-bd); box-shadow: 0 2px 6px rgba(0,0,0,.35); transition: transform .12s ease; }
#st-status-dock-panel input[type=range].st-sd-range:active::-webkit-slider-thumb { transform: scale(1.14); }
#st-status-dock-panel input[type=range].st-sd-range::-moz-range-track { height: 4px; border-radius: 999px; background: var(--p-range-bd); }
#st-status-dock-panel input[type=range].st-sd-range::-moz-range-progress { height: 4px; border-radius: 999px; background: linear-gradient(90deg,#e6c07b,#c9973f); }
#st-status-dock-panel input[type=range].st-sd-range::-moz-range-thumb { width: 14px; height: 14px; border-radius: 50%; background: var(--p-range-thumb); border: 2px solid var(--p-range-thumb-bd); box-shadow: 0 2px 6px rgba(0,0,0,.35); }

/* ---- 文本输入 ---- */
#st-status-dock-panel .st-sd-inp-wrap { position: relative; }
#st-status-dock-panel input[type=text] { width: 100%; height: 36px; border-radius: 10px; border: 1px solid var(--p-inp-bd); background: var(--p-inp-bg); color: var(--p-inp-fg); font-family: system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif; font-size: 13px; padding: 0 46px 0 11px; outline: none; transition: border-color .15s ease, box-shadow .15s ease, background-color .28s ease, color .28s ease; }
#st-status-dock-panel input[type=text]::placeholder { color: var(--p-inp-ph); }
#st-status-dock-panel input[type=text]:hover { border-color: var(--p-inp-h-bd); }
#st-status-dock-panel input[type=text]:focus { border-color: var(--p-inp-f-bd); background: var(--p-inp-f-bg); box-shadow: 0 0 0 3px var(--p-inp-f-ring); }
#st-status-dock-panel .st-sd-counter { position: absolute; right: 11px; top: 50%; transform: translateY(-50%); font-family: ui-monospace,Consolas,monospace; font-size: 10.5px; color: var(--p-cnt); pointer-events: none; }

/* ---- 来源列表（不再内部滚动） ---- */
#st-status-dock-panel .st-sd-src-list { display: flex; flex-direction: column; gap: 6px; }
#st-status-dock-panel .st-sd-src { display: flex; align-items: flex-start; gap: 9px; padding: 9px 10px; border-radius: 10px; border: 1px solid var(--p-row-bd); background: var(--p-row-bg); cursor: pointer; transition: border-color .15s ease, background-color .15s ease; -webkit-tap-highlight-color: transparent; }
#st-status-dock-panel .st-sd-src:hover { border-color: var(--p-row-h-bd); background: var(--p-row-h-bg); }
#st-status-dock-panel .st-sd-src.on { border-color: var(--p-row-on-bd); background: var(--p-row-on-bg); }
#st-status-dock-panel .st-sd-cb { -webkit-appearance: none; appearance: none; margin: 1px 0 0; flex: 0 0 18px; width: 18px; height: 18px; border-radius: 5px; border: 1.5px solid var(--p-cb-bd); background-color: var(--p-cb-bg); background-position: center; background-repeat: no-repeat; background-size: 11px 11px; cursor: pointer; transition: background-color .15s ease, border-color .15s ease; }
#st-status-dock-panel .st-sd-cb:checked { background-color: var(--p-cb-on); border-color: var(--p-cb-on-bd); background-image: ${PANEL_CHECK_URI}; }
#st-status-dock-panel .st-sd-src-main { flex: 1 1 auto; min-width: 0; }
#st-status-dock-panel .st-sd-src-name { display: block; font-size: 12.5px; font-weight: 700; color: var(--p-src-name); line-height: 1.45; word-break: break-all; }
#st-status-dock-panel .st-sd-src-meta { display: block; margin-top: 2px; font-family: system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif; font-size: 11px; color: var(--p-src-meta); line-height: 1.55; word-break: break-all; }
#st-status-dock-panel .st-sd-tag { display: inline-block; margin-left: 5px; padding: 0 6px; border-radius: 999px; font-family: system-ui,-apple-system,"PingFang SC",sans-serif; font-size: 10px; font-weight: 500; vertical-align: 1px; border: 1px solid var(--p-tag-bd); color: var(--p-tag-fg); }
#st-status-dock-panel .st-sd-tag.auto { border-color: var(--p-tag-auto-bd); color: var(--p-tag-auto-fg); background: var(--p-tag-auto-bg); }
#st-status-dock-panel .st-sd-src.on .st-sd-tag.off { display: none; }
#st-status-dock-panel .st-sd-empty { padding: 12px 10px; border-radius: 10px; border: 1px dashed var(--p-row-bd); font-family: system-ui,-apple-system,"PingFang SC",sans-serif; font-size: 11.5px; color: var(--p-hint); line-height: 1.65; }

/* ---- 小按钮 ---- */
#st-status-dock-panel .st-sd-ghost { display: inline-flex; align-items: center; gap: 4px; border: 1px solid var(--p-ghost-bd); background: var(--p-ghost-bg); color: var(--p-ghost-fg); border-radius: 999px; padding: 3px 10px 3px 8px; font-family: system-ui,-apple-system,"PingFang SC",sans-serif; font-size: 11px; letter-spacing: .3px; cursor: pointer; transition: background-color .15s ease, border-color .15s ease, color .15s ease, transform .12s ease; }
#st-status-dock-panel .st-sd-ghost svg { width: 12px; height: 12px; display: block; }
#st-status-dock-panel .st-sd-ghost:hover { background: var(--p-ghost-h-bg); border-color: var(--p-ghost-h-bd); color: var(--p-ghost-h-fg); }
#st-status-dock-panel .st-sd-ghost:active { transform: scale(.96); }

/* ---- 标签外观：实时预览 ---- */
#st-status-dock-panel .st-sd-look { margin-bottom: 11px; padding: 10px 12px; border-radius: 12px; background: var(--p-look-bg); border: 1px solid var(--p-look-bd); }
#st-status-dock-panel .st-sd-pv-wrap { display: flex; align-items: center; gap: 14px; }
#st-status-dock-panel .st-sd-pv-edge { flex: 0 0 56px; width: 56px; min-height: 128px; display: flex; align-items: center; border-radius: 10px; background: var(--p-edge-bg); border: 1px solid var(--p-edge-bd); overflow: hidden; }
#st-status-dock-panel .st-sd-pv-tab { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; width: 32px; padding: 11px 0 13px; margin: 8px 0; border-radius: 0 12px 12px 0; border: 1px solid var(--sd-border, rgba(255,255,255,.28)); border-left: 0; background: var(--sd-bg, rgba(28,30,34,.92)); color: var(--sd-fg, #ececec); box-shadow: var(--sd-shadow, 2px 4px 12px rgba(0,0,0,.4)), inset 0 1px 0 var(--sd-inner, rgba(255,255,255,.16)); transition: color .25s ease, border-color .25s ease; }
#st-status-dock-panel .st-sd-pv-ico { display: flex; align-items: center; justify-content: center; width: 16px; height: 16px; color: var(--sd-accent, #e6c07b); filter: drop-shadow(0 1px 1px rgba(0,0,0,.25)); }
#st-status-dock-panel .st-sd-pv-ico svg { width: 16px; height: 16px; display: block; }
#st-status-dock-panel .st-sd-pv-label { display: block; writing-mode: vertical-rl; text-orientation: upright; font-family: "Noto Serif SC","Songti SC",serif; font-size: 12px; line-height: 1; letter-spacing: 2.5px; text-align: center; font-weight: 600; text-shadow: var(--sd-text-shadow, 0 1px 2px rgba(0,0,0,.25)); word-break: break-all; }
#st-status-dock-panel .st-sd-pv-txt { font-size: 12px; line-height: 1.55; color: var(--p-pvtxt); letter-spacing: .4px; }
#st-status-dock-panel .st-sd-pv-txt span { display: block; margin-top: 3px; font-family: system-ui,-apple-system,"PingFang SC",sans-serif; font-size: 11px; letter-spacing: 0; color: var(--p-pvsub); }

/* ---- 图标宫格 ---- */
#st-status-dock-panel .st-sd-icon-grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; }
#st-status-dock-panel .st-sd-icon-opt { display: flex; align-items: center; justify-content: center; height: 44px; padding: 0; border-radius: 10px; border: 1px solid var(--p-ic-bd); background: var(--p-ic-bg); color: var(--p-ic-fg); cursor: pointer; transition: color .15s ease, background-color .15s ease, border-color .15s ease, transform .12s ease; -webkit-tap-highlight-color: transparent; }
#st-status-dock-panel .st-sd-icon-opt:hover { color: var(--p-ic-h-fg); border-color: var(--p-ic-h-bd); background: var(--p-ic-h-bg); }
#st-status-dock-panel .st-sd-icon-opt:active { transform: scale(.95); }
#st-status-dock-panel .st-sd-icon-opt.on { color: var(--p-on-fg); border-color: #e6c07b; background: var(--p-gold-grad); box-shadow: 0 3px 10px rgba(0,0,0,.28); }
#st-status-dock-panel .st-sd-ic { display: block; width: 20px; height: 20px; }
#st-status-dock-panel .st-sd-ic svg { display: block; width: 20px; height: 20px; }

/* ---- 主题宫格：真实画作缩略图 ---- */
#st-status-dock-panel .st-sd-theme-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 9px 7px; }
#st-status-dock-panel .st-sd-theme-opt { display: flex; flex-direction: column; align-items: stretch; gap: 3px; padding: 0; border: 0; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; min-width: 0; -webkit-tap-highlight-color: transparent; }
#st-status-dock-panel .st-sd-theme-opt.is-auto { grid-column: 1 / -1; }
#st-status-dock-panel .st-sd-sw-art { position: relative; display: block; height: 50px; border-radius: 9px; background: var(--sd-bg, #2a2e37); border: 1px solid var(--p-art-bd); box-shadow: inset 0 0 0 1px rgba(0,0,0,.18); transition: transform .16s ease, box-shadow .18s ease, border-color .16s ease; }
#st-status-dock-panel .st-sd-theme-opt:hover .st-sd-sw-art { transform: translateY(-1.5px); border-color: var(--p-art-h-bd); }
#st-status-dock-panel .st-sd-theme-opt:active .st-sd-sw-art { transform: scale(.97); }
#st-status-dock-panel .st-sd-theme-opt.on .st-sd-sw-art { border-color: transparent; outline: 2px solid #d9a552; outline-offset: 2px; box-shadow: 0 5px 12px rgba(0,0,0,.28); }
#st-status-dock-panel .st-sd-theme-opt.on .st-sd-sw-art::after { content: ""; position: absolute; top: 4px; right: 4px; width: 16px; height: 16px; border-radius: 50%; background: #e6c07b ${PANEL_CHECK_URI} center/10px 10px no-repeat; box-shadow: 0 1px 4px rgba(0,0,0,.45); }
#st-status-dock-panel .st-sd-sw-auto { display: flex; flex-direction: column; justify-content: center; gap: 2px; height: 46px; padding: 0 13px; border-radius: 9px; background: linear-gradient(180deg, rgba(14,13,11,.52), rgba(14,13,11,.34)), linear-gradient(110deg, rgba(0,0,0,0) 38%, var(--sd-accent, #e6c07b) 170%), var(--sd-bg, #2a303b); background-color: #20242c; border: 1px solid var(--p-art-bd); transition: box-shadow .18s ease, border-color .16s ease; }
#st-status-dock-panel .st-sd-theme-opt:hover .st-sd-sw-auto { border-color: var(--p-art-h-bd); }
#st-status-dock-panel .st-sd-theme-opt.on .st-sd-sw-auto { border-color: transparent; outline: 2px solid #d9a552; outline-offset: 2px; box-shadow: 0 5px 12px rgba(0,0,0,.28); }
#st-status-dock-panel .st-sd-sw-auto-t { font-size: 12.5px; font-weight: 700; letter-spacing: 1px; color: var(--p-auto-fg); text-shadow: 0 1px 3px rgba(0,0,0,.55); }
#st-status-dock-panel .st-sd-sw-auto-s { font-family: system-ui,-apple-system,"PingFang SC",sans-serif; font-size: 10.5px; letter-spacing: 0; color: var(--p-auto-sub); text-shadow: 0 1px 2px rgba(0,0,0,.5); }
#st-status-dock-panel .st-sd-sw-name { display: block; margin-top: 2px; font-size: 11.5px; font-weight: 600; line-height: 1.35; color: var(--p-name); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#st-status-dock-panel .st-sd-sw-sub { display: block; font-family: system-ui,-apple-system,"PingFang SC",sans-serif; font-size: 10px; line-height: 1.3; color: var(--p-sub); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#st-status-dock-panel .st-sd-theme-opt.on .st-sd-sw-name { color: var(--p-name-on); }
#st-status-dock-panel .st-sd-theme-opt.on .st-sd-sw-sub { color: var(--p-sub-on); }

/* ---- 外观区在斜杠命令模式下的弱化 ---- */
#st-status-dock-panel .st-sd-sec.is-dim .st-sd-look, #st-status-dock-panel .st-sd-sec.is-dim .st-sd-field, #st-status-dock-panel .st-sd-sec.is-dim .st-sd-hint { opacity: var(--p-dim-op); transition: opacity .2s ease; }

/* ---- 底栏 ---- */
#st-status-dock-panel .st-sd-foot { flex: 0 0 auto; display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 11px 13px 12px; border-top: 1px solid var(--p-foot-bd); background: var(--p-foot-bg); }
#st-status-dock-panel .st-sd-foot-note { font-family: system-ui,-apple-system,"PingFang SC",sans-serif; font-size: 10.5px; color: var(--p-foot-note); letter-spacing: .2px; }
#st-status-dock-panel .st-sd-foot-btns { display: flex; align-items: center; gap: 8px; }
#st-status-dock-panel .st-sd-btn { display: inline-flex; align-items: center; gap: 5px; border: 1px solid var(--p-btn-bd); background: var(--p-btn-bg); color: var(--p-btn-fg); border-radius: 999px; padding: 7px 15px; font: inherit; font-size: 12.5px; letter-spacing: .5px; cursor: pointer; transition: background-color .15s ease, border-color .15s ease, color .15s ease, transform .12s ease, filter .15s ease; }
#st-status-dock-panel .st-sd-btn svg { width: 13px; height: 13px; display: block; }
#st-status-dock-panel .st-sd-btn:hover { background: var(--p-btn-h-bg); border-color: var(--p-btn-h-bd); }
#st-status-dock-panel .st-sd-btn:active { transform: scale(.97); }
#st-status-dock-panel .st-sd-btn.primary { background: var(--p-gold-grad); border-color: #e6c07b; color: #241a0a; font-weight: 700; padding: 7px 22px; letter-spacing: 1.5px; box-shadow: 0 4px 14px rgba(0,0,0,.28), inset 0 1px 0 rgba(255,255,255,.4); }
#st-status-dock-panel .st-sd-btn.primary:hover { filter: brightness(1.06); background: var(--p-gold-grad-h); }
#st-status-dock-panel .st-sd-btn:disabled { opacity: .55; cursor: default; transform: none; }

@media (max-width: 430px) {
  #st-status-dock-panel { padding: 8px; }
  #st-status-dock-panel .st-sd-theme-grid { grid-template-columns: repeat(3, 1fr); }
  #st-status-dock-panel .st-sd-foot-note { display: none; }
  #st-status-dock-panel .st-sd-foot { justify-content: flex-end; }
}
@media (max-width: 360px) {
  #st-status-dock-panel .st-sd-grid2 { grid-template-columns: 1fr; }
  #st-status-dock-panel .st-sd-icon-grid { grid-template-columns: repeat(4, 1fr); }
}
`;

const MENU_SETTINGS_ID = 'st-status-dock-menu';
const MENU_IDS = [MENU_SETTINGS_ID];

let panelEl = null;
let menuObserver = null;
let menuRetry = 0;
let srcListSig = '';
let scrollHintRaf = 0;
let sourceSyncTimer = 0;

/* 勾选 / 取消来源后的轻量应用：立即更新正文隐藏 CSS 与标签显隐；正则同步防抖合并，
   连续勾选多个来源只触发一次正则更新（酒馆每次更新正则都会重排聊天，这是勾选时卡顿的主因） */
function applySourcesChanged() {
  try { updateHideCss(); } catch (e) {}
  try { syncDockUi(); } catch (e) {}
  if (sourceSyncTimer) clearLater(sourceSyncTimer);
  sourceSyncTimer = later(() => {
    sourceSyncTimer = 0;
    try { syncSourceRegexes(); } catch (e) {}
  }, 320);
  scheduleDockRefresh(420);
}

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

function sourceListSignature(cands) {
  // 不把 enabled 放进签名：勾选来源后我们自己的正则同步会改 enabled，若因此重建列表，会让刚点过的复选框被替换、闪烁
  return cands.map((c) => [c.name, c.suggested ? 1 : 0, c.len, c.selector || '', c.strategy || '', c.fullDoc ? 1 : 0, c.findHasGroups ? 1 : 0].join('~')).join('|');
}

/* 只同步勾选态与计数，不重建 DOM —— 点选来源时零闪烁 */
function updateSourceSelectionUi() {
  if (!panelEl) return;
  const sel = settings.sources || [];
  let picked = 0;
  let enabledMap = null;
  try {
    enabledMap = {};
    getCandidates().forEach((c) => { enabledMap[c.name] = !!c.enabled; });
  } catch (e) { enabledMap = null; }
  panelEl.querySelectorAll('#st-sd-src-list .st-sd-src').forEach((row) => {
    const cb = row.querySelector('input[data-src]');
    const name = cb ? cb.getAttribute('data-src') : '';
    const on = sel.indexOf(name) >= 0;
    if (on) picked++;
    row.classList.toggle('on', on);
    if (cb && cb.checked !== on) cb.checked = on;
    if (enabledMap && Object.prototype.hasOwnProperty.call(enabledMap, name)) {
      const nameEl = row.querySelector('.st-sd-src-name');
      let offTag = nameEl ? nameEl.querySelector('.st-sd-tag.off') : null;
      if (enabledMap[name]) {
        if (offTag) offTag.remove();
      } else if (nameEl && !offTag) {
        offTag = hostCreate('span');
        offTag.className = 'st-sd-tag off';
        offTag.textContent = '当前停用';
        nameEl.appendChild(offTag);
      }
    }
  });
  const cnt = panelEl.querySelector('#st-sd-src-count');
  if (cnt) {
    const total = panelEl.querySelectorAll('#st-sd-src-list .st-sd-src').length;
    cnt.textContent = '已选 ' + picked + ' / ' + total;
  }
}

function renderSourceList(force) {
  if (!panelEl) return;
  const box = panelEl.querySelector('#st-sd-src-list');
  if (!box) return;
  const cands = getCandidates();
  const sig = sourceListSignature(cands);
  if (!force && sig === srcListSig && box.getAttribute('data-sig') === sig) {
    updateSourceSelectionUi();
    return;
  }
  srcListSig = sig;
  box.setAttribute('data-sig', sig);
  if (!cands.length) {
    box.innerHTML = '<div class="st-sd-empty">当前角色卡没有找到可用的显示层正则。请确认已经导入角色卡，并且状态栏正则处于启用状态。</div>';
    updateSourceSelectionUi();
    return;
  }
  const sel = settings.sources || [];
  let html = '';
  cands.forEach((c) => {
    const checked = sel.indexOf(c.name) >= 0;
    html += '<label class="st-sd-src' + (checked ? ' on' : '') + '">' +
      '<input type="checkbox" class="st-sd-cb" data-src="' + escHtml(c.name) + '"' + (checked ? ' checked' : '') + '>' +
      '<span class="st-sd-src-main">' +
        '<span class="st-sd-src-name">' + escHtml(c.name) + (c.suggested ? '<span class="st-sd-tag auto">推荐</span>' : '') + (!c.enabled ? '<span class="st-sd-tag off">当前停用</span>' : '') + '</span>' +
        '<span class="st-sd-src-meta">' + escHtml(sourceMetaText(c)) + '</span>' +
      '</span>' +
    '</label>';
  });
  box.innerHTML = html;
  updateSourceSelectionUi();
}

/* ---- 折叠 / 滚动提示 ---- */
function foldState(key) {
  const f = settings.folds && typeof settings.folds === 'object' ? settings.folds : {};
  if (typeof f[key] === 'boolean') return f[key];
  return key === 'sources';
}

function applyFoldUi() {
  if (!panelEl) return;
  panelEl.querySelectorAll('.st-sd-sec[data-sec]').forEach((sec) => {
    const key = sec.getAttribute('data-sec');
    const open = foldState(key);
    sec.classList.toggle('folded', !open);
    const head = sec.querySelector('.st-sd-sec-head[data-fold]');
    if (head) head.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
}

function toggleFold(key) {
  if (!key) return;
  if (!settings.folds || typeof settings.folds !== 'object') settings.folds = {};
  settings.folds[key] = !foldState(key);
  saveSettings();
  applyFoldUi();
  scheduleScrollHint();
  hostWin.setTimeout(scheduleScrollHint, 320);
}

function updatePanelScrollHint() {
  if (!panelEl) return;
  const body = panelEl.querySelector('.st-sd-body');
  const wrap = panelEl.querySelector('.st-sd-body-wrap');
  if (!body || !wrap) return;
  const more = body.scrollHeight - body.scrollTop - body.clientHeight > 6;
  wrap.classList.toggle('has-more', more);
}

function scheduleScrollHint() {
  if (scrollHintRaf) return;
  const raf = hostWin.requestAnimationFrame || function (fn) { return hostWin.setTimeout(fn, 16); };
  scrollHintRaf = raf(() => {
    scrollHintRaf = 0;
    updatePanelScrollHint();
  });
}

function syncPanel() {
  if (!panelEl) return;
  const theme = settings.theme || 'auto';
  const iconId = TAB_ICONS[settings.tabIcon] ? settings.tabIcon : 'panel';
  const label = currentTabLabel();
  const isLight = settings.panelTheme === 'light';
  const cmdMode = settings.mode === 'command';

  panelEl.setAttribute('data-panel-theme', isLight ? 'light' : 'dark');

  const tbtn = panelEl.querySelector('#st-sd-panel-theme-btn');
  if (tbtn) {
    const mode = isLight ? 'light' : 'dark';
    if (tbtn.getAttribute('data-mode') !== mode) {
      tbtn.setAttribute('data-mode', mode);
      tbtn.innerHTML = isLight ? PANEL_ICON.moon : PANEL_ICON.sun;
      tbtn.title = isLight ? '切换到夜间' : '切换到日间';
      tbtn.setAttribute('aria-label', tbtn.title);
    }
  }

  panelEl.querySelectorAll('.st-sd-sw').forEach((sw) => {
    const k = sw.getAttribute('data-key');
    const on = !!settings[k];
    sw.classList.toggle('on', on);
    sw.setAttribute('aria-checked', on ? 'true' : 'false');
  });

  panelEl.querySelectorAll('.st-sd-opt').forEach((btn) => {
    const opt = btn.getAttribute('data-opt');
    const val = btn.getAttribute('data-val');
    const on = settings[opt] === val;
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-checked', on ? 'true' : 'false');
  });

  const labelInp = panelEl.querySelector('#st-sd-tab-label');
  if (labelInp && hostDoc.activeElement !== labelInp) labelInp.value = label;
  const labelCnt = panelEl.querySelector('#st-sd-label-count');
  if (labelCnt) labelCnt.textContent = (labelInp ? String(labelInp.value || '').length : label.length) + '/10';

  const widthInp = panelEl.querySelector('#st-sd-panel-width');
  const widthVal = panelEl.querySelector('#st-sd-panel-width-val');
  if (widthVal) widthVal.textContent = settings.panelWidth + 'px';
  if (widthInp) {
    if (hostDoc.activeElement !== widthInp) widthInp.value = settings.panelWidth;
    const min = Number(widthInp.min || 300);
    const max = Number(widthInp.max || 620);
    const cur = Number(widthInp.value);
    const pct = Math.max(0, Math.min(100, ((cur - min) / (max - min || 1)) * 100));
    widthInp.style.setProperty('--fill', pct.toFixed(1) + '%');
  }

  const head = panelEl.querySelector('#st-sd-head');
  if (head) head.setAttribute('data-sd-theme', theme);
  const pv = panelEl.querySelector('#st-sd-pv-tab');
  if (pv) {
    pv.setAttribute('data-sd-theme', theme);
    const pvIco = panelEl.querySelector('#st-sd-pv-ico');
    if (pvIco && pvIco.getAttribute('data-icon') !== iconId) {
      pvIco.setAttribute('data-icon', iconId);
      pvIco.innerHTML = TAB_ICONS[iconId] || TAB_ICONS.panel;
    }
    const pvLabel = panelEl.querySelector('#st-sd-pv-label');
    if (pvLabel) pvLabel.textContent = label;
  }

  const sections = panelEl.querySelector('#st-sd-sections');
  if (sections) sections.classList.toggle('is-off', !settings.enabled);

  const look = panelEl.querySelector('#st-sd-sec-look');
  if (look) look.classList.toggle('is-dim', cmdMode);
  const lookNote = panelEl.querySelector('#st-sd-look-note');
  if (lookNote) {
    const themeMeta = THEME_LIST.filter((t) => t.id === theme)[0] || THEME_LIST[0];
    lookNote.textContent = cmdMode ? '斜杠命令模式 · 不显示标签' : ('主题 · ' + themeMeta.name);
    lookNote.classList.toggle('muted', cmdMode);
  }
  const displayChip = panelEl.querySelector('#st-sd-display-chip');
  if (displayChip) {
    displayChip.textContent = (settings.mode === 'sidebar' ? '侧边栏' : '斜杠命令') + ' · ' + (settings.size === 'fullscreen' ? '全屏' : '窗口') + ' · ' + settings.panelWidth + 'px';
  }
  const modeHint = panelEl.querySelector('#st-sd-mode-hint');
  if (modeHint && modeHint.getAttribute('data-mode') !== settings.mode) {
    modeHint.setAttribute('data-mode', settings.mode);
    modeHint.innerHTML = cmdMode
      ? '斜杠命令：在输入框发 <b>/状态栏</b> 调出 / 收起面板，屏幕上不显示侧边标签。'
      : '侧边栏：屏幕边缘的可拖拽小标签（默认贴左隐藏，点一下展开；可拖到左 / 右边缘，松手自动吸附）。';
  }

  applyFoldUi();
  updateSourceSelectionUi();
  scheduleScrollHint();
}

function buildIconGridHtml() {
  let html = '';
  TAB_ICON_LIST.forEach((it) => {
    html += '<button type="button" class="st-sd-opt st-sd-icon-opt" data-opt="tabIcon" data-val="' + it.id + '" role="radio" aria-checked="false" title="' + escHtml(it.name) + '" aria-label="' + escHtml(it.name) + '"><span class="st-sd-ic">' + (TAB_ICONS[it.id] || '') + '</span></button>';
  });
  return html;
}

function buildThemeGridHtml() {
  let html = '';
  THEME_LIST.forEach((t) => {
    if (t.id === 'auto') {
      html += '<button type="button" class="st-sd-opt st-sd-theme-opt is-auto" data-opt="theme" data-val="auto" role="radio" aria-checked="false" aria-label="' + escHtml(t.name) + '">' +
        '<span class="st-sd-sw-auto" data-sd-theme="auto"><span class="st-sd-sw-auto-t">' + escHtml(t.name) + '</span><span class="st-sd-sw-auto-s">' + escHtml(t.sub) + '</span></span>' +
      '</button>';
      return;
    }
    html += '<button type="button" class="st-sd-opt st-sd-theme-opt" data-opt="theme" data-val="' + t.id + '" role="radio" aria-checked="false" title="' + escHtml(t.name + ' · ' + t.sub) + '" aria-label="' + escHtml(t.name) + '">' +
      '<span class="st-sd-sw-art" data-sd-theme="' + t.id + '"></span>' +
      '<span class="st-sd-sw-name">' + escHtml(t.name) + '</span>' +
      '<span class="st-sd-sw-sub">' + escHtml(t.sub) + '</span>' +
    '</button>';
  });
  return html;
}

function foldHeadHtml(key, title, chipId, chipText, extraTools) {
  const open = foldState(key);
  return '<div class="st-sd-sec-head" data-fold="' + key + '" role="button" tabindex="0" aria-expanded="' + (open ? 'true' : 'false') + '" aria-label="' + escHtml(title) + '（点击展开/折叠）">' +
    '<div class="st-sd-sec-title"><i class="st-sd-dot"></i>' + escHtml(title) + '<span class="st-sd-chip" id="' + chipId + '">' + escHtml(chipText) + '</span></div>' +
    '<div class="st-sd-sec-tools">' + (extraTools || '') + '<span class="st-sd-chev" aria-hidden="true">' + PANEL_ICON.chevron + '</span></div>' +
  '</div>';
}

function ensurePanel() {
  if (panelEl && panelEl.isConnected) return panelEl;
  const el = hostCreate('div');
  el.id = 'st-status-dock-panel';
  el.setAttribute('data-panel-theme', settings.panelTheme === 'light' ? 'light' : 'dark');
  el.innerHTML =
    '<div class="st-sd-card" role="dialog" aria-modal="true" aria-label="状态栏侧边栏设置">' +
      '<div class="st-sd-head" id="st-sd-head" data-sd-theme="auto">' +
        '<div class="st-sd-head-main">' +
          '<span class="st-sd-mark" aria-hidden="true">' + PANEL_ICON.mark + '</span>' +
          '<div>' +
            '<div class="st-sd-title">状态栏侧边栏</div>' +
            '<div class="st-sd-sub">ST-StatusDock · v' + VERSION + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="st-sd-head-actions">' +
          '<button type="button" class="st-sd-hbtn" id="st-sd-panel-theme-btn" data-act="toggle-panel-theme" aria-label="切换到日间" title="切换到日间"></button>' +
          '<button type="button" class="st-sd-hbtn" data-act="close" aria-label="关闭" title="关闭">' + PANEL_ICON.close + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="st-sd-body-wrap">' +
      '<div class="st-sd-body">' +
        '<div class="st-sd-hero">' +
          '<div class="st-sd-info"><div class="st-sd-name">启用状态栏侧边栏</div><div class="st-sd-desc">把角色卡里的正则型状态栏从正文楼层抽出来，收进可拖拽的侧边栏 / 面板里显示。</div></div>' +
          '<button type="button" class="st-sd-sw" data-key="enabled" role="switch" aria-label="启用状态栏侧边栏"></button>' +
        '</div>' +
        '<div class="st-sd-sections" id="st-sd-sections">' +
          '<section class="st-sd-sec' + (foldState('sources') ? '' : ' folded') + '" data-sec="sources">' +
            foldHeadHtml('sources', '状态栏来源', 'st-sd-src-count', '已选 0 / 0', '<button type="button" class="st-sd-ghost" data-act="refresh-src" title="重新扫描当前角色卡的正则">' + PANEL_ICON.refresh + '刷新</button>') +
            '<div class="st-sd-sec-body"><div class="st-sd-sec-inner">' +
              '<div class="st-sd-src-list" id="st-sd-src-list"></div>' +
              '<div class="st-sd-hint">自动推荐名字 / 内容像状态栏的正则；勾选多个时在面板里纵向堆叠显示。<b>整页 HTML</b> 会停用原正则并加一条隐藏占位符正则；<b>内联 HTML</b> 保留原正则，只在正文里用 CSS 隐藏。</div>' +
            '</div></div>' +
          '</section>' +
          '<section class="st-sd-sec' + (foldState('display') ? '' : ' folded') + '" data-sec="display">' +
            foldHeadHtml('display', '显示与调出', 'st-sd-display-chip', '侧边栏 · 窗口 · 400px') +
            '<div class="st-sd-sec-body"><div class="st-sd-sec-inner">' +
              '<div class="st-sd-row">' +
                '<div class="st-sd-info"><div class="st-sd-name sm">隐藏正文里的原状态栏</div><div class="st-sd-desc">关闭后正文里原来的状态栏照常显示（侧边栏仍会渲染）。</div></div>' +
                '<button type="button" class="st-sd-sw" data-key="hideInChat" role="switch" aria-label="隐藏正文里的原状态栏"></button>' +
              '</div>' +
              '<div class="st-sd-row">' +
                '<div class="st-sd-info"><div class="st-sd-name sm">自动展开折叠内容</div><div class="st-sd-desc">把状态栏里默认收起的分区（&lt;details&gt;、aria-expanded 折叠头）全部展开。</div></div>' +
                '<button type="button" class="st-sd-sw" data-key="expandAll" role="switch" aria-label="自动展开折叠内容"></button>' +
              '</div>' +
              '<div class="st-sd-row">' +
                '<div class="st-sd-info"><div class="st-sd-name sm">解除固定高度限制</div><div class="st-sd-desc">去掉状态栏自身的高度上限，让它自然撑开，由侧边栏上下滚动。</div></div>' +
                '<button type="button" class="st-sd-sw" data-key="unlockHeight" role="switch" aria-label="解除固定高度限制"></button>' +
              '</div>' +
              '<div class="st-sd-field">' +
                '<div class="st-sd-label">调出方式</div>' +
                '<div class="st-sd-seg" role="radiogroup" aria-label="调出方式">' +
                  '<button type="button" class="st-sd-opt" data-opt="mode" data-val="sidebar" role="radio" aria-checked="false">侧边栏</button>' +
                  '<button type="button" class="st-sd-opt" data-opt="mode" data-val="command" role="radio" aria-checked="false">斜杠命令</button>' +
                '</div>' +
                '<div class="st-sd-hint" id="st-sd-mode-hint" data-mode=""></div>' +
              '</div>' +
              '<div class="st-sd-grid2">' +
                '<div class="st-sd-field">' +
                  '<div class="st-sd-label">面板尺寸</div>' +
                  '<div class="st-sd-seg" role="radiogroup" aria-label="面板尺寸">' +
                    '<button type="button" class="st-sd-opt" data-opt="size" data-val="window" role="radio" aria-checked="false">窗口</button>' +
                    '<button type="button" class="st-sd-opt" data-opt="size" data-val="fullscreen" role="radio" aria-checked="false">全屏</button>' +
                  '</div>' +
                '</div>' +
                '<div class="st-sd-field">' +
                  '<div class="st-sd-label">面板宽度 <b id="st-sd-panel-width-val">400px</b></div>' +
                  '<input type="range" class="st-sd-range" id="st-sd-panel-width" min="300" max="620" step="10" value="400" aria-label="面板宽度">' +
                '</div>' +
              '</div>' +
            '</div></div>' +
          '</section>' +
          '<section class="st-sd-sec' + (foldState('look') ? '' : ' folded') + '" data-sec="look" id="st-sd-sec-look">' +
            foldHeadHtml('look', '侧边标签外观', 'st-sd-look-note', '主题 · 跟随酒馆主题') +
            '<div class="st-sd-sec-body"><div class="st-sd-sec-inner">' +
              '<div class="st-sd-look">' +
                '<div class="st-sd-pv-wrap">' +
                  '<div class="st-sd-pv-edge"><div class="st-sd-pv-tab" id="st-sd-pv-tab" data-sd-theme="auto"><span class="st-sd-pv-ico" id="st-sd-pv-ico"></span><span class="st-sd-pv-label" id="st-sd-pv-label">状态栏</span></div></div>' +
                  '<div class="st-sd-pv-txt">标签效果预览<span>贴靠屏幕边缘，点一下滑出面板</span></div>' +
                '</div>' +
              '</div>' +
              '<div class="st-sd-field">' +
                '<div class="st-sd-label">标签文字 <span class="st-sd-sub2">按当前角色卡单独保存</span></div>' +
                '<div class="st-sd-inp-wrap"><input type="text" id="st-sd-tab-label" maxlength="10" placeholder="状态栏" autocomplete="off" spellcheck="false"><span class="st-sd-counter" id="st-sd-label-count">3/10</span></div>' +
              '</div>' +
              '<div class="st-sd-field">' +
                '<div class="st-sd-label">标签图标</div>' +
                '<div class="st-sd-icon-grid" id="st-sd-icon-grid" role="radiogroup" aria-label="标签图标">' + buildIconGridHtml() + '</div>' +
              '</div>' +
              '<div class="st-sd-field">' +
                '<div class="st-sd-label">标签主题 <span class="st-sd-sub2">名画原作取色与底纹</span></div>' +
                '<div class="st-sd-theme-grid" id="st-sd-theme-grid" role="radiogroup" aria-label="标签主题">' + buildThemeGridHtml() + '</div>' +
              '</div>' +
              '<div class="st-sd-hint">标签文字按角色卡分别记住：给某张卡改名后，切到别的卡自动用它自己的名字，切回来再恢复。</div>' +
            '</div></div>' +
          '</section>' +
        '</div>' +
      '</div>' +
      '<div class="st-sd-fade" aria-hidden="true"></div>' +
      '</div>' +
      '<div class="st-sd-foot">' +
        '<span class="st-sd-foot-note">改动即时生效 · 自动保存</span>' +
        '<div class="st-sd-foot-btns">' +
          '<button type="button" class="st-sd-btn" data-act="update">' + PANEL_ICON.update + '检查更新</button>' +
          '<button type="button" class="st-sd-btn primary" data-act="close">完成</button>' +
        '</div>' +
      '</div>' +
    '</div>';

  el.addEventListener('click', (e) => {
    const t = e.target;
    if (t === el) {
      closePanel();
      return;
    }
    const actBtn = t && t.closest ? t.closest('[data-act]') : null;
    if (actBtn) {
      const act = actBtn.getAttribute('data-act');
      if (act === 'close') closePanel();
      else if (act === 'update') doCheckUpdate(actBtn);
      else if (act === 'refresh-src') {
        renderSourceList(true);
        syncSourceRegexes();
        toast('info', '已刷新正则列表');
        scheduleScrollHint();
      } else if (act === 'toggle-panel-theme') {
        settings.panelTheme = settings.panelTheme === 'light' ? 'dark' : 'light';
        saveSettings();
        syncPanel();
      }
      return;
    }
    const sw = t && t.closest ? t.closest('.st-sd-sw') : null;
    if (sw) {
      const k = sw.getAttribute('data-key');
      setSetting(k, !settings[k]);
      syncPanel();
      return;
    }
    const optEl = t && t.closest ? t.closest('.st-sd-opt') : null;
    if (optEl) {
      const opt = optEl.getAttribute('data-opt');
      const val = optEl.getAttribute('data-val');
      if (opt && val && settings[opt] !== val) {
        settings[opt] = val;
        saveSettings();
        if (opt === 'theme' || opt === 'tabIcon') applyLook();
        else applyDockSetting();
        syncPanel();
      }
      return;
    }
    const headEl = t && t.closest ? t.closest('.st-sd-sec-head[data-fold]') : null;
    if (headEl) {
      toggleFold(headEl.getAttribute('data-fold'));
      return;
    }
  });

  el.addEventListener('keydown', (e) => {
    if (!e || (e.key !== 'Enter' && e.key !== ' ')) return;
    const h = e.target && e.target.closest ? e.target.closest('.st-sd-sec-head[data-fold]') : null;
    if (!h || e.target !== h) return;
    e.preventDefault();
    toggleFold(h.getAttribute('data-fold'));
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
      updateSourceSelectionUi();
      scheduleScrollHint();
      applySourcesChanged();
      return;
    }
    if (t.id === 'st-sd-tab-label') {
      if (!String(t.value || '').trim()) t.value = currentTabLabel();
      setCurrentTabLabel(t.value);
      applyLook();
      syncPanel();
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
      const min = Number(t.min || 300);
      const max = Number(t.max || 620);
      const pct = Math.max(0, Math.min(100, ((Number(t.value) - min) / (max - min || 1)) * 100));
      t.style.setProperty('--fill', pct.toFixed(1) + '%');
      settings.panelWidth = String(t.value);
      // 拖动时只改 CSS 变量，不触发正则同步/整页重排，保证跟手流畅
      if (dockState.pane) dockState.pane.style.setProperty('--sd-width', dockWidthPx() + 'px');
      const chip = el.querySelector('#st-sd-display-chip');
      if (chip) chip.textContent = (settings.mode === 'sidebar' ? '侧边栏' : '斜杠命令') + ' · ' + (settings.size === 'fullscreen' ? '全屏' : '窗口') + ' · ' + settings.panelWidth + 'px';
      return;
    }
    if (t.id === 'st-sd-tab-label') {
      const v = String(t.value || '').slice(0, 10);
      const cnt = el.querySelector('#st-sd-label-count');
      if (cnt) cnt.textContent = v.length + '/10';
      setCurrentTabLabel(v);
      // 打字时只更新标签文字与预览，不做整套 syncPanel / 全量重算
      const txt = v.trim() || '状态栏';
      const pv = el.querySelector('#st-sd-pv-label');
      if (pv) pv.textContent = txt;
      const tl = hostDoc.querySelector('#st-status-dock-tab .st-sd-tab-label');
      if (tl) tl.textContent = txt;
      return;
    }
  });

  (hostDoc.body || hostDoc.documentElement).appendChild(el);
  panelEl = el;
  srcListSig = '';
  const bodyEl = el.querySelector('.st-sd-body');
  if (bodyEl) {
    bodyEl.addEventListener('scroll', scheduleScrollHint, { passive: true });
    bodyEl.addEventListener('transitionend', scheduleScrollHint);
  }
  try {
    hostDoc.addEventListener('keydown', onPanelKey, true);
  } catch (e) {}
  return el;
}

function openPanel() {
  ensurePanel();
  // 列表没变化就复用已有 DOM（只增量同步勾选态），避免每次打开都整段重建
  renderSourceList(false);
  syncPanel();
  panelEl.classList.add('show');
  const bodyEl = panelEl.querySelector('.st-sd-body');
  if (bodyEl) bodyEl.scrollTop = 0;
  scheduleScrollHint();
  hostWin.setTimeout(scheduleScrollHint, 60);
  hostWin.setTimeout(scheduleScrollHint, 320);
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

/* ---- 魔法棒菜单入口：启动即注入 + 多层自愈 ----
   入口挂在酒馆的 #extensionsMenu 上。酒馆助手脚本 iframe 重载时注入的「清理保护器」会按 iframe 标记移除旧 iframe 创建的 DOM，
   其它脚本 / 酒馆助手 Vue Teleport 也可能重建或清空菜单节点（切换角色卡、刷新脚本、切换预设时都可能发生），
   只靠单次注入 + 观察菜单节点自身，一旦菜单节点被整体替换或旧实例清理晚于新实例启动，入口就会消失。现在：
   1) 启动（及 DOMContentLoaded）立即注入；入口带实例归属标记，只在脚本销毁时由创建它的实例移除，旧实例清理不会误删新入口；
   2) 同时观察菜单节点、菜单父节点、body 直接子节点（都只 childList 浅层，不递归），节点被替换 / 被清空都能立刻补回；
   3) 点击 / 按键捕获阶段（打开魔法棒之前）先补一次；另有 1.2s 低频守卫（页面不可见时直接跳过），只做一次 isConnected 检查，
      即使所有观察者都失效也能很快自愈；平时不写 DOM、不触发重排。 */
const INSTANCE_ID = 'sd-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
let menuWatchedEl = null;
let menuParentObserver = null;
let menuBodyObserver = null;
let menuItemEl = null;
let menuGuardTimer = 0;

function buildMenuEntry(menu) {
  const item = hostCreate('div');
  item.id = MENU_SETTINGS_ID;
  item.className = 'list-group-item flex-container flexGap5 interactable';
  item.tabIndex = 0;
  item.setAttribute('role', 'button');
  item.setAttribute('data-sd-owner', INSTANCE_ID);
  item.__sdOwner = INSTANCE_ID;
  item.__sdAlive = true;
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
  return item;
}

function menuSelfHeal() {
  if (disposed) return;
  try { ensureMenuEntry(); } catch (e) {}
}

function watchMenu(menu) {
  try {
    const Obs = hostWin.MutationObserver || MutationObserver;
    if (!Obs || !menu) return;
    if (menuObserver) menuObserver.disconnect();
    menuObserver = new Obs(menuSelfHeal);
    menuObserver.observe(menu, { childList: true });
    if (menuParentObserver) {
      menuParentObserver.disconnect();
      menuParentObserver = null;
    }
    const parent = menu.parentNode;
    if (parent && parent !== hostDoc.body) {
      menuParentObserver = new Obs(menuSelfHeal);
      menuParentObserver.observe(parent, { childList: true });
    }
    if (!menuBodyObserver && hostDoc.body) {
      // 只观察 body 的直接子节点变化（菜单容器被整体换掉时兜底），流式输出改的是深层节点，不会触发
      menuBodyObserver = new Obs(menuSelfHeal);
      menuBodyObserver.observe(hostDoc.body, { childList: true });
    }
    menuWatchedEl = menu;
  } catch (e) {}
}

function ensureMenuEntry() {
  if (disposed) return true;
  let menu = null;
  try {
    menu = hostDoc.getElementById('extensionsMenu');
  } catch (e) {
    return false;
  }
  if (!menu) return false;
  let item = null;
  try { item = menu.querySelector('#' + MENU_SETTINGS_ID); } catch (e) {}
  if (!item || item.__sdOwner !== INSTANCE_ID) {
    if (item && item.__sdAlive !== false) {
      // 另一个仍在运行的实例（例如热更新后刚启动的新实例）已经注入：让给它，不互抢
      menuItemEl = item;
      return true;
    }
    if (item) {
      try { item.remove(); } catch (e) {}
    }
    const fresh = buildMenuEntry(menu);
    try { menu.insertBefore(fresh, menu.firstChild); } catch (e) {}
    menuItemEl = fresh;
  } else {
    item.__sdAlive = true;
    menuItemEl = item;
  }
  if (!menuObserver || menuWatchedEl !== menu) watchMenu(menu);
  return true;
}

function startMenuGuard() {
  if (menuGuardTimer || disposed) return;
  menuGuardTimer = hostWin.setInterval(() => {
    if (disposed) {
      stopMenuGuard();
      return;
    }
    try {
      if (hostDoc.visibilityState === 'hidden') return;
      // 清理保护器在旧 iframe 卸载时会把宿主上的全局引用还原掉：本实例还活着就补回来
      if (apiRef && hostWin.__ST_STATUS_DOCK__ === undefined) hostWin.__ST_STATUS_DOCK__ = apiRef;
      if (hostWin.__ST_STATUS_DOCK_DISPOSE__ === undefined) hostWin.__ST_STATUS_DOCK_DISPOSE__ = dispose;
      if (lifecycle.mounted && !hostDoc.getElementById(STYLE_ID)) {
        // 样式 / 界面被外部清理（如旧 iframe 延迟清理）连根删掉了：整套重建
        try { unmountDockApp(); } catch (e) {}
        try { syncLifecycle(); } catch (e) {}
      }
      if (!menuItemEl || !menuItemEl.isConnected) ensureMenuEntry();
    } catch (e) {}
  }, 1200);
}

function stopMenuGuard() {
  if (!menuGuardTimer) return;
  try { hostWin.clearInterval(menuGuardTimer); } catch (e) {}
  menuGuardTimer = 0;
}

function mountMenuEntry() {
  startMenuGuard();
  if (ensureMenuEntry()) return;
  try {
    if (hostDoc.readyState === 'loading') {
      hostDoc.addEventListener('DOMContentLoaded', menuSelfHeal, { once: true });
    }
  } catch (e) {}
  if (menuRetry) return;
  let tries = 0;
  menuRetry = hostWin.setInterval(() => {
    if (disposed || ensureMenuEntry()) {
      try { hostWin.clearInterval(menuRetry); } catch (e) {}
      menuRetry = 0;
      return;
    }
    tries += 1;
    if (tries >= 20) {
      // 约 3 秒还没等到菜单节点：停掉定时重试，交给点击 / 守卫 / 生命周期信号继续补注入
      try { hostWin.clearInterval(menuRetry); } catch (e) {}
      menuRetry = 0;
    }
  }, 150);
}

/* ================= 04-dock.js ================= */
/* ================= 侧边栏 Dock：标签 / 面板 / 双缓冲渲染 ================= */
const DOCK_SLASH = '状态栏';
const TAB_ICONS = {
  panel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M15 4v16"/><path d="M7 9.5h4M7 13.5h4"/></svg>',
  book: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 5.5A2.5 2.5 0 0 1 7.5 3H20v15.5H7.5A2.5 2.5 0 0 0 5 21z"/><path d="M5 18.5A2.5 2.5 0 0 1 7.5 16H20"/><path d="M9 7.5h7M9 11h5"/></svg>',
  feather: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 4c-6.2.2-11.2 4-13 10.2L5 20l5.8-2c6.2-1.8 10-6.8 9.2-14z"/><path d="M5 20l9-9"/><path d="M10.5 14.5l-2.3-2.3M13.5 11.5l-2.3-2.3"/></svg>',
  star: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.2l2.55 5.5 6 .75-4.4 4.15 1.15 5.9L12 16.6l-5.3 2.9 1.15-5.9L3.45 9.45l6-.75z"/></svg>',
  spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 3.5l1.7 5 5 1.7-5 1.7-1.7 5-1.7-5-5-1.7 5-1.7z"/><path d="M18.5 14.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z"/></svg>',
  moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19.5 14.8A8.2 8.2 0 1 1 9.2 4.5a6.6 6.6 0 0 0 10.3 10.3z"/><path d="M17.5 5.2l.5 1.4 1.4.5-1.4.5-.5 1.4-.5-1.4-1.4-.5 1.4-.5z"/></svg>',
  lotus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20.2c-3.6 0-6.6-2-8.1-5.1 2.5-.4 4.6.3 6.1 1.6-.2-2.6.6-5.6 2-8.7 1.4 3.1 2.2 6.1 2 8.7 1.5-1.3 3.6-2 6.1-1.6-1.5 3.1-4.5 5.1-8.1 5.1z"/><path d="M12 8c-1.6-1.7-3.6-2.5-5.7-2.2.2 1.9 1.1 3.4 2.5 4.5M12 8c1.6-1.7 3.6-2.5 5.7-2.2-.2 1.9-1.1 3.4-2.5 4.5"/></svg>',
  leaf: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 19.5C4.6 11.5 9.5 5 19.5 4.5c.4 9.8-5 15-14.5 15z"/><path d="M5 19.5L14 10.5"/><path d="M10 14.5l.2-3.6M13 11.5l3.4-.2"/></svg>',
  wave: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 14.5c2.5-3 5-3 7.5 0s5 3 7.5 0 2.5-2.6 3-2"/><path d="M3 19c2.5-2 5-2 7.5 0s5 2 7.5 0 2.5-2 3-1.4"/><path d="M5 10.5c2.8-6 10-8 14-4-2 .1-3.4 1-4.2 2.4"/></svg>',
  compass: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8.8"/><path d="M15.6 8.4l-2 5.2-5.2 2 2-5.2z"/><circle cx="12" cy="12" r=".7" fill="currentColor" stroke="none"/></svg>',
  diamond: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.2l8.8 8.8-8.8 8.8L3.2 12z"/><path d="M12 7.8l4.2 4.2-4.2 4.2L7.8 12z"/></svg>',
  menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M5 7h14M5 12h14M5 17h10"/></svg>',
};

const DOCK_CSS = `
#st-status-dock-tab { position: fixed; left: 0; top: 50%; transform: translateY(-50%); z-index: 2147483255; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 7px; width: 32px; padding: 11px 0 13px; box-sizing: border-box; border: 1px solid var(--sd-border, rgba(255,255,255,.28)); border-left: 0; border-radius: 0 12px 12px 0; background: var(--sd-bg, rgba(28,30,34,.92)); color: var(--sd-fg, #ececec); font-family: "Noto Serif SC","Songti SC",serif; cursor: grab; box-shadow: var(--sd-shadow, 2px 4px 16px rgba(0,0,0,.38)), inset 0 1px 0 var(--sd-inner, rgba(255,255,255,.16)); user-select: none; touch-action: none; -webkit-tap-highlight-color: transparent; opacity: 0; visibility: hidden; pointer-events: none; will-change: opacity; transition: opacity .18s ease, visibility .18s ease, filter .15s ease; }
#st-status-dock-tab.show { opacity: 1; visibility: visible; pointer-events: auto; }
#st-status-dock-tab.dragging { cursor: grabbing; opacity: .92; }
#st-status-dock-tab:hover { filter: brightness(1.07) saturate(1.05); }
#st-status-dock-tab.right { border-left: 1px solid var(--sd-border, rgba(255,255,255,.28)); border-right: 0; border-radius: 12px 0 0 12px; box-shadow: var(--sd-shadow-right, -2px 4px 16px rgba(0,0,0,.38)), inset 0 1px 0 var(--sd-inner, rgba(255,255,255,.16)); }
#st-status-dock-tab .st-sd-tab-ico { display: flex; align-items: center; justify-content: center; width: 16px; height: 16px; color: var(--sd-accent, #e6c07b); filter: drop-shadow(0 1px 1px rgba(0,0,0,.25)); }
#st-status-dock-tab .st-sd-tab-ico svg { width: 16px; height: 16px; display: block; }
#st-status-dock-tab .st-sd-tab-label { display: block; writing-mode: vertical-rl; text-orientation: upright; font-size: 12px; line-height: 1; letter-spacing: 2.5px; text-align: center; font-weight: 600; text-shadow: var(--sd-text-shadow, 0 1px 2px rgba(0,0,0,.25)); }
#st-status-dock-tab[data-theme="auto"], #st-status-dock-pane[data-theme="auto"] { --sd-bg: var(--SmartThemeBlurTintColor, rgba(28,30,34,.92)); --sd-fg: var(--SmartThemeBodyColor, #ececec); --sd-border: var(--SmartThemeBorderColor, rgba(255,255,255,.28)); --sd-accent: var(--SmartThemeQuoteColor, #e6c07b); --sd-shadow: 2px 4px 16px rgba(0,0,0,.38); --sd-shadow-right: -2px 4px 16px rgba(0,0,0,.38); --sd-close-bg: rgba(20,20,22,.72); }
/* 星月夜：深群青夜空 + 星光黄 + 漩涡笔触 */
#st-status-dock-tab[data-theme="starry"], #st-status-dock-pane[data-theme="starry"] { --sd-bg: linear-gradient(165deg,rgba(6,12,28,.16),rgba(6,12,28,.40)), url("data:image/jpeg;base64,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") center/cover no-repeat; --sd-fg: #eef2fb; --sd-border: rgba(242,211,107,.55); --sd-accent: #f2d36b; --sd-inner: rgba(180,205,255,.25); --sd-shadow: 2px 4px 16px rgba(4,10,26,.55); --sd-shadow-right: -2px 4px 16px rgba(4,10,26,.55); --sd-close-bg: rgba(8,16,36,.92); }
/* 向日葵：赭金 + 亮黄花 + 深棕 */
#st-status-dock-tab[data-theme="sunflowers"], #st-status-dock-pane[data-theme="sunflowers"] { --sd-bg: linear-gradient(165deg,rgba(30,20,4,.20),rgba(40,26,6,.42)), url("data:image/jpeg;base64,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") center/cover no-repeat; --sd-fg: #fff6dc; --sd-border: rgba(246,239,143,.55); --sd-accent: #f6ef8f; --sd-inner: rgba(255,240,170,.3); --sd-shadow: 2px 4px 16px rgba(30,18,4,.5); --sd-shadow-right: -2px 4px 16px rgba(30,18,4,.5); --sd-close-bg: rgba(48,32,10,.92); }
/* 睡莲：池水蓝绿 + 花瓣粉 + 薄雾 */
#st-status-dock-tab[data-theme="waterlilies"], #st-status-dock-pane[data-theme="waterlilies"] { --sd-bg: linear-gradient(165deg,rgba(8,24,30,.16),rgba(10,28,36,.38)), url("data:image/jpeg;base64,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") center/cover no-repeat; --sd-fg: #f1f6f3; --sd-border: rgba(232,210,214,.5); --sd-accent: #f2dfe2; --sd-inner: rgba(210,240,235,.25); --sd-shadow: 2px 4px 16px rgba(8,26,32,.5); --sd-shadow-right: -2px 4px 16px rgba(8,26,32,.5); --sd-close-bg: rgba(14,40,48,.92); }
/* 睡莲池：深池绿 + 棕枝 + 倒影 */
#st-status-dock-tab[data-theme="waterlilypond"], #st-status-dock-pane[data-theme="waterlilypond"] { --sd-bg: linear-gradient(165deg,rgba(8,16,12,.22),rgba(10,20,16,.46)), url("data:image/jpeg;base64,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") center/cover no-repeat; --sd-fg: #f0f4ec; --sd-border: rgba(217,201,168,.55); --sd-accent: #d9c9a8; --sd-inner: rgba(210,235,220,.22); --sd-shadow: 2px 4px 16px rgba(6,14,10,.5); --sd-shadow-right: -2px 4px 16px rgba(6,14,10,.5); --sd-close-bg: rgba(14,26,20,.92); }
/* 春日杏花：青蓝 + 灰绿 + 白花 */
#st-status-dock-tab[data-theme="blossom"], #st-status-dock-pane[data-theme="blossom"] { --sd-bg: linear-gradient(165deg,rgba(240,246,242,.30),rgba(214,230,232,.52)), url("data:image/jpeg;base64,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") center/cover no-repeat; --sd-fg: #16343a; --sd-border: rgba(47,106,115,.5); --sd-accent: #2f6a73; --sd-inner: rgba(255,255,255,.7); --sd-shadow: 2px 4px 16px rgba(40,70,76,.3); --sd-shadow-right: -2px 4px 16px rgba(40,70,76,.3); --sd-close-bg: rgba(244,249,247,.96); --sd-close-fg: #16343a; --sd-text-shadow: none; }
/* 罂粟花田：晴空蓝 + 花瓣粉 + 田野绿 */
#st-status-dock-tab[data-theme="poppy"], #st-status-dock-pane[data-theme="poppy"] { --sd-bg: linear-gradient(165deg,rgba(12,22,40,.18),rgba(14,26,44,.42)), url("data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgwKCA0MCwwPDg0QFCIWFBISFCkdHxgiMSszMjArLy42PE1CNjlJOi4vQ1xESVBSV1dXNEFfZl5UZU1VV1P/2wBDAQ4PDxQSFCcWFidTNy83U1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1P/wAARCADYAEgDASIAAhEBAxEB/8QAGgAAAgMBAQAAAAAAAAAAAAAAAAIBBAUDBv/EAC8QAAEDAwMEAQMCBwEAAAAAAAEAAhEDEiEEMUEFIlFhEzJxgZGxFBUjQlKhwfD/xAAZAQEBAQEBAQAAAAAAAAAAAAABAAMCBAX/xAAjEQACAgICAgIDAQAAAAAAAAAAAQIRAyESMRNBMlEEFCJx/9oADAMBAAIRAxEAPwBYndTZyuwaHBBZ7X0zxHCApH3XT4+FHxtIUQkZmUYPBXSz0ptjAUQgZnZSWwNk4BCIVRHLfhC6EDwhOgHAAUiIwoHhSdoQdEHEkpboymO0JCEEBJU3YUBqYABIEgklTGd0KrqNSGl7QYIbiN1OVKyLLt0Kl057qlIySc8oXMZclZFwBSVICmJ3XQi4ROZhOWpYVQWKFIymAUEcJIg/SVhahzmaoycuJmFvPw3PKwtUANW4mdufCyyq0KL3TmgNJjICE+gLW6Zv+Tzt4QrHSiRcGyYA7oAyumy1AUlLPlMUpEqIhxxhMR2yoIhT/aFEcdTI07yBkCV5/U1XOLDuQM/qvSvywj0vP6yiKddzBtvsuZfF2TLdB3fRDYmBB9IS6Js6hpnt4H2Qsce0JtQFCjhC3ImERCMqY9pIQyVIOI4UxCCEERErH6oC2sw8EEGVsBYnWjfqLJgtghElaBlnplMuaKkfZC69IEUnWzbPKFljS4nSL0KQApjhELcCIUhSQp4QQtvlQQnI9pZVZURGFidVaHahrjgwttZ/UaLXUy8ol0NHXpLQNMT5KFx6RWLm2YgDMcIWcKa0JpirTqEBrgSRICeICw2V7Htqd0g8LWpaqnUcBME8FMJ8lZaZ0KoarXmnVLKYDrd1fdH4WDq3E6l7Yi10LpvVg9F+jry6BUZBMbK7EgFYgEtgZd5WnoSTpxLi6CRlZ48nIk7LEQqHVif4UgclaJEjCyOs1bWNZyStW9EyeiU3ESAA21Cs9LMaZvtCzh0JlyGvIyWjMlWGOD3C4c4jC5fGfiBb3SZgf+yurQNJUYXNDzbJ9LNKnoDZBBA8QqOp0IAfVLhyYOwXTQ6v5q7muaBIkLvriRpHwOFtF/QvZiaYfJWAc4gHj2trSUPjogckkrH0oc0MLsWvx7C9BTIIyuY+wiQ1vlYPWW/1idwAvQyJXnurujWEOPYW/qmUqVnTLvTYsHsShc+mVW3GSB288oXGG3EjiwNNKLyI+nzKjUMqvq3OyAIkclc2S1xDc+WnhTV1DaYESSTn0vJ5JJ6KizpLadVr3NcDB3VjqFak/ROF4kiRlZ1Ku14JILgTAK5ap4+Swtabf9rbHmXGn2clnTd9OgQYtIBJWuXtay67CxtOwBkjDSJidk5xA49Fa4WnewTotP1jn9rMe1ldRc51Zl0yeVaDm3ROypaxl2rDgXFuy7nkhTSFJvs70KcUZuJdMiRshNSfFGo0t+kiELP8eaUWm/ZSVsuv0FZ1O5m++OVTd07UXuuZ28Lba9odGSU14aYEk+14FJo9vgRj6bSllN0tIM8hLqNJVc4ubTkn8Lcc5o3/AHCWRdAcpNqV0Hhj9mJTo1mNAdTcWu58Ky3S1HNEQAdiVpPcBP8A1KHANlxAC7WR3of14Ltmf/LagMl7R+FU6hoq1GmHjMfV6W8HAgNLTlRUIeIcJERlHNl4YvpmP0+iK1Il0WxBPlC02tZQYGMbA8BCFkroY4NbILu3GR73Q3JkHBG6GhpPcbfMJrWgiPzxK42jW3J7CQCRwUrrT+UPaG7B0jfKGtN2BhDbsa1RIg7kzGCldMYMpj25/dQMyciF1ZyrX8vsa65gBReQ20nCWcwECLs+UW+i0v8ASGkPcckRuELo4bFgEeQUKs1V/YjX/I4X4GxICYuG4BI49pflYO0EyfASh0uxmE9GHKx3y4cn8JGvAeGudJPjhM0me6XNSua24ENJJEglWhdv49nUsuY50y3ykaTdEbhRV1TadMkET4lJR1Takhgd7UzmU4rTO4pNcBJgxMDhIJBjeMJgW2gcypJaRvvlAc4+hbg3cH0ZQpdaBBdAjJhCi5L2ig5zpGHADYLoL4DsAymOLd8Hbkrs0SzaB4U2cLGovbIDjG/3kbqu75WGS+W+ArMyBbG6h4hzjEk5gITNHj1dnH4g6nae/mQFIoCmRHaTtO4T0mxUtmSPqyuz3NdPaRjhKZwkpLo4tgTdIAjdAeBMwOccKHk3Ru2PGxSG4NcXYEThNaMnKSHfVe7Ida5wgDyPaFXu7LfquA7pzKEbNIvkrkzrrC1rrqTcjflTSfdDrSN98QhCO+zqk5MX5XAhzJMmcLsKzqksIaJ3OxlCEpaBtqSZDnspjsy4jMpmai4hp7Qf1KEK6s1vkhKlcvba4W8wBMe0rQKjQ6m6Z39fhCEp7o873TYjqEZLgM8bgoQhFtHoeKL2f//Z") center/cover no-repeat; --sd-fg: #f6f3ec; --sd-border: rgba(242,201,184,.55); --sd-accent: #f2c9b8; --sd-inner: rgba(220,232,255,.25); --sd-shadow: 2px 4px 16px rgba(8,16,30,.5); --sd-shadow-right: -2px 4px 16px rgba(8,16,30,.5); --sd-close-bg: rgba(18,30,48,.92); }
/* 干草堆·夏末：暖灰 + 麦秸金 + 暮棕 */
#st-status-dock-tab[data-theme="wheat"], #st-status-dock-pane[data-theme="wheat"] { --sd-bg: linear-gradient(165deg,rgba(26,18,10,.20),rgba(34,24,14,.44)), url("data:image/jpeg;base64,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") center/cover no-repeat; --sd-fg: #f7f1e3; --sd-border: rgba(233,216,178,.55); --sd-accent: #e9d8b2; --sd-inner: rgba(255,244,220,.25); --sd-shadow: 2px 4px 16px rgba(20,14,8,.5); --sd-shadow-right: -2px 4px 16px rgba(20,14,8,.5); --sd-close-bg: rgba(40,30,18,.92); }
/* 普尔维尔悬崖：海天蓝 + 草坡橄榄 + 亮白 */
#st-status-dock-tab[data-theme="cliffwalk"], #st-status-dock-pane[data-theme="cliffwalk"] { --sd-bg: linear-gradient(165deg,rgba(10,22,38,.16),rgba(12,26,44,.40)), url("data:image/jpeg;base64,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") center/cover no-repeat; --sd-fg: #f4f7fb; --sd-border: rgba(240,226,194,.55); --sd-accent: #f0e2c2; --sd-inner: rgba(214,232,255,.25); --sd-shadow: 2px 4px 16px rgba(8,16,30,.5); --sd-shadow-right: -2px 4px 16px rgba(8,16,30,.5); --sd-close-bg: rgba(18,32,50,.92); }
/* 国会大厦·雾：泰晤士雾蓝 + 淡紫灰 + 暖米 */
#st-status-dock-tab[data-theme="parliament"], #st-status-dock-pane[data-theme="parliament"] { --sd-bg: linear-gradient(165deg,rgba(14,22,34,.18),rgba(18,28,42,.44)), url("data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgwKCA0MCwwPDg0QFCIWFBISFCkdHxgiMSszMjArLy42PE1CNjlJOi4vQ1xESVBSV1dXNEFfZl5UZU1VV1P/2wBDAQ4PDxQSFCcWFidTNy83U1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1P/wAARCADYAEgDASIAAhEBAxEB/8QAGQAAAwEBAQAAAAAAAAAAAAAAAAECAwQF/8QAKhAAAgIBAwMEAQQDAAAAAAAAAAECESEDEjFBUWEEE3GBMiIjM0KRobH/xAAYAQADAQEAAAAAAAAAAAAAAAABAgMABP/EAB4RAQEBAAMBAAMBAAAAAAAAAAABEQISIUEiMVET/9oADAMBAAIRAxEAPwD0lm7eStNKMnb5GtsujdCat0sBa/xo3jFCuV54Jqly6FKTapGkhOtGpOlzizLl80axhip8DlGCeF9DtjJSt4Kf+y46dvOCdVRglnJsCRF7cMBLOQNTY6knHCVsGpNZRptp8qgbbtVgWHc1Pc8/QN08Vkt7VOryTuSdJUMmdvm02DimrkyqVdkhS4+DMy1NbauTFT3LdJ4v6FqJtY/LojJuTxf0U67Ebzsrp3qrwBhHOKYG6SN/pyetKSj8mOpq1By6LkHdW3yZalexNPoiMmL265463ua9q68lPVrWl4RxaepslbCWrcpPJbqjOfj0Iam6OPs6otPTR5fpZNo747lpRXUSzKpxuxGptvNUYSgnOkq80dFXyJRzdDTwLGUYbb7AayVcAHQxq5KqMdbHp5vwVd8Mn1FezJeBPp5+q8h22LhvI0+RPqWjmdPopXJqz0YyVHmejf7h6NpITnPyV4XxW5t+B3gzbfQW5rDeAGabgMXK+9AYcE5NVJYf/SdV3pyfdC30s9hzkvakuqQPoz9PNi7sclligEmV+ub419JjWR6LeLZ53pF+7Z6HKyLyvqnCeDdge1yV9BWqLi6XImqRLi1SQHRUZxtuKa80AnY+OCu+RajXtSfgd5xwRq405fA5N8cUGEmJPANlfrn+Oj0rrUXwdc5Vi+Ti9M7mjXWl+78E+U9V43OOujdTV9SrT60cz1Vvi2w0tXdrS7CyU3aV3uO1JNZAFP8ARlbo9gAORwOVV5dF638Uq7GOo6kqzk0n/FfgckuuBMa/ESYXkriLo9N+aovX/kbMtCW2SZeq7k2Ts9Pv44TSwytHGo+CFwVDEsmrcf69LQnSrlPoBjCSUaT4QE+ro7xwKXUbm6fYnCWBtF3HtYNNMdFyVsaX6g6xQVMsK6BdIH7C00wtpq2R0Y021kFjTkr3ZbssCUvsBcPCTG3Ykqqi6HIhLllpY8h1G+wWIT8i6gzAXTgaofKFVs2tioK1jkAj4AQ57B7ehVjF7U2RFBxZWRP4GlDqzp9CkiqDAdDqiq5DoU1ayQ67g1pDpqIEN9G2wBo46Wq7kN0bURqRvhAiljO/JNj+hWGQBWeS1HFkxyzdOocGtxpNYv5Fh9hyy7ol0DLW8S6XkAaAGtj0HprozOcEur/ybW/kynXcWK2OefaiHFd2W1zyTVspKlTgqNk248EQWTX+uFjwLaaRhKjOsmknbFFZV4G9kL9ZtAbuMK/ICC2OnLfZkTj5NWkZaifKwEaycelohIvN5Ck+oyVOCt9jVLomKKpK0n9lwSb4f0Lp5GbgS410On23V8kySj/UNrSOZxh2sBztyAUzrcMXwjGad4ABNo2MpeCFV5AAwldEIJq03Z06HP4pP5AAWnkXq9rOecU+WAGlauaeOF9AADwmv//Z") center/cover no-repeat; --sd-fg: #eef2f6; --sd-border: rgba(230,213,184,.55); --sd-accent: #e6d5b8; --sd-inner: rgba(206,224,244,.25); --sd-shadow: 2px 4px 16px rgba(8,14,24,.5); --sd-shadow-right: -2px 4px 16px rgba(8,14,24,.5); --sd-close-bg: rgba(22,34,50,.92); }
/* 千里江山：泥金 + 石青 + 石绿 */
#st-status-dock-tab[data-theme="qianli"], #st-status-dock-pane[data-theme="qianli"] { --sd-bg: linear-gradient(165deg,rgba(8,16,16,.22),rgba(10,20,20,.44)), url("data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgwKCA0MCwwPDg0QFCIWFBISFCkdHxgiMSszMjArLy42PE1CNjlJOi4vQ1xESVBSV1dXNEFfZl5UZU1VV1P/2wBDAQ4PDxQSFCcWFidTNy83U1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1P/wAARCADYAEgDASIAAhEBAxEB/8QAGQAAAwEBAQAAAAAAAAAAAAAAAAIDBAEF/8QAMBAAAgICAgEDAwMDAwUAAAAAAQIAEQMhEjFBBFFhEyKBMnGRFKGxI0LBUmKC0eH/xAAYAQADAQEAAAAAAAAAAAAAAAAAAQMCBP/EACARAQEAAgICAwEBAAAAAAAAAAEAAhEDEiExIkFRYVL/2gAMAwEAAhEDEQA/APHsm9mSOV/rjHx83+PeUWlQCTKOMvMtZJoAaAE5Cs1r9pI5WGUKOr7vYlKHyYnBhypqsk9QJTX73J/1IXLxokDtvb5lQugJH6ZXMOKfbVfFQNfcNctyNk3czv6lxm+mFoWBsy9b1EOFS5Y2STA19wzG6hOt1CKd0TLzds+g3XV6HzNtaEzgYxkUCy1UDuMkzk0LPQkuZINBrvqaAJL6IH4blZgJDUB11/aS+q5fiFJF31Wty4UQCJeju+riGdytxFfllK1oSwXcnwBycqr/AJgRdq4RoQifjoETJjxcczHfLlR3r8TexpLPQkeSuw4g9d1ELqEuhdRCrknaD8XL0ApJIoeZnRm+oeVcTAiook0JPqHsDj0KXz+8quJVdshPjftHQhhdEfvFuepSCATV1M6HJyUEjuyamyhIsmICrAN630Y8WSTFaFwjMoIowgJGp3B4njo+LkQjpkJu7I5E9nU0NQUk1qRxvzJsiztRXQmTepzFQy8SLB8SOIN9Z2KkBurE1ACpBMvN6FEEnoHxGb0xMy8kI/ijUkmJvpp93Hdmv3mg0BZ/xIpmZmQBftbyfMDevENUrYNyYXjlXdg3qpc6BN+Jlw5WdqY7vYHiGO9Q1nalN9QnXA4nkBXmEeMmt2JnX07Jn5FgRs9b3NHidb3uTFLdMhuJ4gEn3kseFsbUD9gv8/iaanCIxlIV5KRV/mpIem48Sp5Fa7NTQAJ3xDaT1KQJnXG6eoLqAA2vxNVWTCuoh1CU8uPmhXz4hKMP3hNGSepJLXe51gCsQtuMT8Ralu6O+53VTizphqNxqBP8Tgqd1DUbi4ocHzO3EKahqe6pr3hJISNwhqN3fJ1OWb71O/07uu8o/wDHUU+mUaPOuq5Sphug5z2QIG/EmcQRVAN/JFzrEKv2mvipt49EjOZf2nTWtRVa+p0nQ3JtvcX7CdvsTgb5nQQfMUbijQvzCFg9kQj1G7zcLvideDkKTZqqJ9p6OD1eLItHWQGip7mDOAcIdaXzVR/TkBebAcyOxN4HZlyAG7bkZvqUACldXO/RRl/VRPiZTktKSwfkzoc4xd6J/tKuP+aI/s2Utjamoe8cK7kfTUFf+onUMuQZFWwOQ8nqZ2y5FpFoL4A6mTEybe0rZC+NgPpcwfI6nebbKoAa18zJzys9GgPNb3HfKwIBKg9A3G8YSMlrK3IkGwa3qEkrk7YVv36hJJ+VD+2VMhdaANterl8akDVEDQP7RlwhspcUAtkidyEjsCh7xo4uo7dpK+plVGU0djcrkuqKjWhuIh4ZAWOyNEzmTJ92yTfep2ceJ193Lmvb1cxOUJBFg7ju/PCSA2jo1M5+71Kq1izyFTYGAAAHvYPmcnJ4yujDzjZMDnib6uO/3DYBB8RGYgsEXV+dVKKyj9Sir7vqPvlqZgLTcMiWDano+RCaF0DfRFwkjJq9SU5U5kC9j+RJZOTOiqCRe79pmQk5gdd6mk5irALq/cSp8sjdFOo6tIcBt8rHi5I5VDcWqyPeQOVnbu76NVFOMN2abwfYzseS5zCtlpsZZDWRT9uoelyE+nLlqPXczox7BNmLlxPRbET7kTm5NZV+P4+LZ+tgwHfZ+YjYTky1yVVPzuS9MrXwJ5htCr37T2fS4hh9OBkUc+zIux1byQN2I+mQ46XISfEJoyBGJC/a/YNahNmqXZvBxgsVClib0RHzk8LLFa3Q8y2NcYvjZPt7bkvUKNjYpqOu9Rb81j1PgJbgQmip183KszURVCwDRkcDMOIABHE2PzGLNzBSuPOu/M0tkKgRg2l/5lgpBH95xG2dfmUV1Qm6JIsSenJ/hbUxLR6bFwJy8VHsCOouX1OQvoVfW5z+oscbEjjcM53Z/wAQwNtLMfbO2Q8ePGvGzCLka3KqL9/aE6Pg0vJSxtiZBagMSeh8yHqArNxB2cg7/adVf9I8RR3R/MUEjIvMggN7/E5vvd0H4XfTYS2Qjxx2fyf/AFO50Y6QjRYgf2ncDOr5PtA/Ts9Qx5WfI6BVJBNe/cNu7Ron3gQbFno/MmjU5LqWvyJqy+mUqOTW6/xIKjNqhxBoyuRkYg2McsHLZJ9SlYjlY+Jfl9LBatZYcifedOBW/T+r+0zvj+jkbE7aNUYY7xHIjLrmhaOX01AU8j5N9mEjmJLqgHZ8fMJMhAtQZFH6aF/vM/q1xtkDYwQ/IEsRfx0ZxcgdbAIN+ZZHBoEWvsZbHJypuHVo4HbESrHkpNnkLlUYY865ECrem13/APZEr9x42R/iNo0Oj8wOT615m8f3vxbs2G8fNWv/ALT5mAu+F2IAPhllvtBoE2PMj6nYoLs6DQzMw8+pcfXerWHCqK3qZ8pGbEb/AFb/AJiU30xR3GzYRiVWx2R/uv8AzNvMOOiRxplts3Lgye4FwmhgHQaogVdQnN6unw+WOIriTr2jqOLDYqEIlX3GtVlTGAbGm7JkXJbVggaB8whMjp8T0J5lVGY/aQK7JlGxK32km67BhCX7qUeoMBCFUBtA0JMKRQINHvcISXpqeyc5B9SqFHujCEI2er//2Q==") center/cover no-repeat; --sd-fg: #f4edda; --sd-border: rgba(226,201,136,.6); --sd-accent: #e2c988; --sd-inner: rgba(200,230,220,.22); --sd-shadow: 2px 4px 16px rgba(6,16,16,.5); --sd-shadow-right: -2px 4px 16px rgba(6,16,16,.5); --sd-close-bg: rgba(12,26,26,.92); }
/* 穆夏：奶油 + 赭棕 + 金 */
#st-status-dock-tab[data-theme="mucha"], #st-status-dock-pane[data-theme="mucha"] { --sd-bg: linear-gradient(165deg,rgba(250,242,226,.30),rgba(232,214,184,.52)), url("data:image/jpeg;base64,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") center/cover no-repeat; --sd-fg: #42280f; --sd-border: rgba(138,83,34,.55); --sd-accent: #8a5322; --sd-inner: rgba(255,250,240,.75); --sd-shadow: 2px 4px 16px rgba(96,64,30,.32); --sd-shadow-right: -2px 4px 16px rgba(96,64,30,.32); --sd-close-bg: rgba(251,243,228,.96); --sd-close-fg: #42280f; --sd-text-shadow: none; }
/* 神奈川冲浪：普鲁士蓝 + 浪沫米 */
#st-status-dock-tab[data-theme="wave"], #st-status-dock-pane[data-theme="wave"] { --sd-bg: linear-gradient(165deg,rgba(8,20,36,.18),rgba(10,26,44,.40)), url("data:image/jpeg;base64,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") center/cover no-repeat; --sd-fg: #f3f6f2; --sd-border: rgba(254,245,220,.55); --sd-accent: #fef5dc; --sd-inner: rgba(206,230,244,.25); --sd-shadow: 2px 4px 16px rgba(6,16,30,.5); --sd-shadow-right: -2px 4px 16px rgba(6,16,30,.5); --sd-close-bg: rgba(14,32,50,.92); }
#st-status-dock-scrim { position: fixed; inset: 0; z-index: 2147483250; background: rgba(8,6,4,.5); display: block; opacity: 0; pointer-events: none; transition: opacity .22s ease; }
#st-status-dock-scrim.show { opacity: 1; pointer-events: auto; }
#st-status-dock-scrim.st-sd-plain { background: transparent; }
#st-status-dock-pane { position: fixed; z-index: 2147483260; display: none; flex-direction: column; background: transparent; overflow: hidden; font-family: "Noto Serif SC","Songti SC",serif; }
#st-status-dock-pane.st-sd-off { display: none !important; }
#st-status-dock-pane.st-sd-dock { display: flex; left: 0; top: 0; bottom: 0; width: min(var(--sd-width, 400px), 92vw); transform: translate3d(-104%, 0, 0); transition: transform .26s cubic-bezier(.22,.61,.36,1); will-change: transform; backface-visibility: hidden; }
#st-status-dock-pane.st-sd-dock.show { transform: translate3d(0, 0, 0); }
#st-status-dock-pane.st-sd-dock.st-sd-right { left: auto; right: 0; transform: translate3d(104%, 0, 0); }
#st-status-dock-pane.st-sd-dock.st-sd-right.show { transform: translate3d(0, 0, 0); }
#st-status-dock-pane.st-sd-float { display: flex; left: 50%; top: 50%; transform: translate(-50%, -48%) scale(.985); opacity: 0; visibility: hidden; pointer-events: none; width: min(var(--sd-width, 400px), 95vw); height: min(88vh, 900px); will-change: transform, opacity; transition: opacity .18s ease, transform .22s cubic-bezier(.22,.61,.36,1), visibility .2s ease; }
#st-status-dock-pane.st-sd-float.show { opacity: 1; visibility: visible; pointer-events: auto; transform: translate(-50%, -50%) scale(1); }
#st-status-dock-pane.st-sd-float.st-sd-full { left: 0; top: 0; transform: none; width: 100vw; height: 100vh; height: 100dvh; max-width: none; }
#st-status-dock-pane.st-sd-dock.st-sd-full { width: 100vw; max-width: none; }
#st-status-dock-pane .st-sd-close { position: absolute; top: 8px; right: 8px; z-index: 12; width: 34px; height: 34px; padding: 0; border: 0; border-radius: 50%; background: transparent; color: var(--sd-close-fg, var(--sd-fg, #f4ebd6)); cursor: pointer; display: inline-flex; align-items: center; justify-content: center; box-shadow: none; opacity: .72; transition: transform .16s ease, opacity .16s ease; -webkit-tap-highlight-color: transparent; }
#st-status-dock-pane .st-sd-close svg { width: 19px; height: 19px; display: block; transition: transform .18s ease; filter: drop-shadow(0 1px 2px rgba(0,0,0,.4)); }
#st-status-dock-pane.st-sd-right .st-sd-close { right: auto; left: 8px; }
#st-status-dock-pane.st-sd-right .st-sd-close svg { transform: scaleX(-1); }
#st-status-dock-pane .st-sd-close:hover { opacity: 1; transform: scale(1.08); }
#st-status-dock-pane .st-sd-close:active { transform: scale(.92); }
#st-status-dock-pane .st-sd-refresh { position: absolute; top: 8px; right: 44px; z-index: 12; width: 34px; height: 34px; padding: 0; border: 0; border-radius: 50%; background: transparent; color: var(--sd-close-fg, var(--sd-fg, #f4ebd6)); cursor: pointer; display: inline-flex; align-items: center; justify-content: center; box-shadow: none; opacity: .72; transition: transform .16s ease, opacity .16s ease; -webkit-tap-highlight-color: transparent; }
#st-status-dock-pane .st-sd-refresh svg { width: 17px; height: 17px; display: block; filter: drop-shadow(0 1px 2px rgba(0,0,0,.4)); }
#st-status-dock-pane.st-sd-right .st-sd-refresh { right: auto; left: 44px; }
#st-status-dock-pane .st-sd-refresh:hover { opacity: 1; transform: scale(1.08); }
#st-status-dock-pane .st-sd-refresh:active { transform: scale(.92); }
#st-status-dock-pane .st-sd-refresh.spin svg { animation: st-sd-spin .55s linear; }
@keyframes st-sd-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
#st-status-dock-pane .st-sd-tabs { flex: 0 0 auto; display: flex; align-items: center; gap: 6px; padding: 12px 8px 6px 14px; margin-right: 78px; overflow-x: auto; overflow-y: hidden; scrollbar-width: none; -ms-overflow-style: none; box-sizing: border-box; }
#st-status-dock-pane.st-sd-right .st-sd-tabs { padding: 12px 14px 6px 8px; margin-right: 0; margin-left: 78px; }
#st-status-dock-pane .st-sd-tabs::-webkit-scrollbar { display: none; }
#st-status-dock-pane .st-sd-tabs.st-sd-tabs-off { display: none; }
#st-status-dock-pane .st-sd-tab { flex: 0 0 auto; max-width: 190px; display: inline-flex; align-items: center; gap: 6px; padding: 5px 12px 5px 11px; border: 1px solid transparent; border-radius: 999px; background: transparent; color: var(--sd-fg, #ececec); font: 600 12.5px/1.35 "Noto Serif SC","Songti SC",serif; letter-spacing: .3px; white-space: nowrap; cursor: pointer; opacity: .68; transition: opacity .16s ease, background-color .16s ease, border-color .16s ease, color .16s ease, transform .12s ease; -webkit-tap-highlight-color: transparent; }
#st-status-dock-pane .st-sd-tab .st-sd-tab-txt { overflow: hidden; text-overflow: ellipsis; }
#st-status-dock-pane .st-sd-tab .st-sd-tab-dot { flex: 0 0 auto; width: 5px; height: 5px; border-radius: 50%; background: currentColor; opacity: .55; transition: opacity .16s ease, transform .16s ease; }
#st-status-dock-pane .st-sd-tab:hover { opacity: .95; background: rgba(255,255,255,.07); }
#st-status-dock-pane .st-sd-tab:active { transform: scale(.97); }
#st-status-dock-pane .st-sd-tab.on { opacity: 1; color: var(--sd-accent, #e6c07b); background: color-mix(in srgb, var(--sd-accent, #e6c07b) 16%, transparent); border-color: color-mix(in srgb, var(--sd-accent, #e6c07b) 42%, transparent); box-shadow: 0 1px 6px rgba(0,0,0,.16), inset 0 1px 0 rgba(255,255,255,.08); }
#st-status-dock-pane .st-sd-tab.on .st-sd-tab-dot { opacity: 1; transform: scale(1.15); }
#st-status-dock-pane .st-sd-stack { flex: 1 1 auto; min-height: 0; overflow-y: auto; overflow-x: hidden; padding: 8px 4px 14px; box-sizing: border-box; display: flex; flex-direction: column; gap: 10px; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; }
#st-status-dock-pane .st-sd-item { position: relative; width: 100%; min-width: 0; flex: 0 0 auto; contain: layout paint; }
#st-status-dock-pane .st-sd-item.st-sd-item-off { display: none; }
#st-status-dock-pane .st-sd-frame { display: block; width: 100%; border: 0; background: transparent; }
#st-status-dock-pane .st-sd-frame.st-sd-warm { position: absolute; left: 0; top: 0; width: 100%; visibility: hidden; pointer-events: none; z-index: -1; }
#st-status-dock-pane .st-sd-empty-hint { padding: 16px 14px; font-size: 13px; line-height: 1.7; color: var(--sd-fg, #ddd); opacity: .9; }
#st-status-dock-pane .st-sd-floor-note { flex: 0 0 auto; padding: 2px 14px 6px; font-size: 11.5px; line-height: 1.5; letter-spacing: .3px; color: var(--sd-fg, #ddd); opacity: .62; }
`;

/* 主题变量原本只挂在侧边标签 / 面板上；这里额外挂一份到任意 [data-sd-theme] 元素，
   让设置面板里的主题缩略图、实时预览、标题栏也能直接复用同一套画作底纹与配色。 */
let dockCssFullCache = '';
function dockCssFull() {
  if (!dockCssFullCache) {
    dockCssFullCache = DOCK_CSS.replace(/#st-status-dock-pane\[data-theme="([a-z]+)"\]/g, '#st-status-dock-pane[data-theme="$1"], [data-sd-theme="$1"]');
  }
  return dockCssFullCache;
}

const dockState = {
  open: false,
  tab: null,
  scrim: null,
  pane: null,
  stack: null,
  tabsEl: null,
  active: '',
  liveState: null,
  dirty: true,
  opening: false,
  hasSources: null,
  softTimer: 0,
  fallbackFloor: null,
  forceRebuild: false,
  displayedFloorId: null,
  watchSig: '',
  varTimer: 0,
  prewarmTimer: 0,
  lastEmptyToast: 0,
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
  fitTimer: 0,
  inited: false,
};

function dockTheme() {
  return settings.theme || 'auto';
}

function dockTabIcon() {
  return TAB_ICONS[settings.tabIcon] || TAB_ICONS.panel;
}

function charKey() {
  try {
    const ctx = getCtx();
    if (ctx) {
      const chars = ctx.characters;
      const idx = ctx.characterId;
      const ch = chars && chars[idx];
      if (ch && ch.avatar) return 'avatar:' + String(ch.avatar);
      if (ctx.name1) return 'name:' + String(ctx.name1);
    }
  } catch (e) {}
  return 'default';
}

function currentTabLabel() {
  const k = charKey();
  const m = settings.tabLabels && typeof settings.tabLabels === 'object' ? settings.tabLabels : {};
  const v = m[k];
  if (typeof v === 'string' && v.trim()) return v.trim().slice(0, 10);
  return settings.tabLabel || '状态栏';
}

function setCurrentTabLabel(v) {
  const k = charKey();
  const s = String(v == null ? '' : v).trim().slice(0, 10) || '状态栏';
  if (!settings.tabLabels || typeof settings.tabLabels !== 'object') settings.tabLabels = {};
  settings.tabLabels[k] = s;
  saveSettings();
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
  let rafId = 0;
  let lastPoint = null;
  const TAP_SLOP = 12; // 点击容差：位移小于该值一律算点击（手指轻点时的抖动不触发拖动）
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
    lastPoint = null;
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
      e.stopPropagation();
    } catch (err) {}
  };
  const flushMove = () => {
    rafId = 0;
    if (!dragging || !lastPoint) return;
    const p = lastPoint;
    const dx = p.x - startX;
    const dy = p.y - startY;
    if (!moved && Math.abs(dx) + Math.abs(dy) < TAP_SLOP) return;
    moved = true;
    const w = tab.offsetWidth || 32;
    const h = tab.offsetHeight || 96;
    const vw = hostWin.innerWidth || 375;
    const vh = hostWin.innerHeight || 667;
    const nx = Math.max(0, Math.min(vw - w, origX + dx));
    const ny = Math.max(4, Math.min(vh - h - 4, origY + dy));
    dockState.tabPos = { x: Math.round(nx), y: Math.round(ny) };
    applyTabPosition();
  };
  const move = (e) => {
    if (!dragging) return;
    lastPoint = point(e);
    if (!rafId) {
      try {
        if (typeof hostWin.requestAnimationFrame === 'function') rafId = hostWin.requestAnimationFrame(flushMove);
        else rafId = hostWin.setTimeout(flushMove, 16);
      } catch (err) {
        rafId = hostWin.setTimeout(flushMove, 16);
      }
    }
    try {
      e.stopPropagation();
      if (moved) e.preventDefault();
    } catch (err) {}
  };
  const finish = (allowOpen) => {
    if (!dragging) return;
    if (rafId) {
      try {
        if (typeof hostWin.cancelAnimationFrame === 'function') hostWin.cancelAnimationFrame(rafId);
        else hostWin.clearTimeout(rafId);
      } catch (err) {}
      rafId = 0;
    }
    flushMove();
    dragging = false;
    tab.classList.remove('dragging');
    if (!moved) {
      if (allowOpen) openDock();
      return;
    }
    // 真正拖动过：短时间屏蔽浏览器随后补发的 click，避免拖完又误触打开
    dockState.dragSuppressClick = true;
    later(() => {
      dockState.dragSuppressClick = false;
    }, 400);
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
  tab.addEventListener('pointerup', (e) => {
    try { e.stopPropagation(); } catch (err) {}
    finish(true);
  });
  tab.addEventListener('pointercancel', (e) => {
    try { e.stopPropagation(); } catch (err) {}
    finish(false);
  });
  tab.addEventListener('pointerleave', (e) => {
    if (dragging && e.buttons === 0) finish(true);
  });
}

function ensureDockDom() {
  if (!dockState.tab) {
    dockState.tabPos = loadTabPos();
    const tab = hostCreate('button');
    tab.id = 'st-status-dock-tab';
    tab.type = 'button';
    tab.title = '展开状态栏（可拖动到左/右边缘）';
    tab.innerHTML = '<span class="st-sd-tab-ico" data-icon=""></span><span class="st-sd-tab-label"></span>';
    tab.addEventListener('click', (e) => {
      // 无论哪个分支都吞掉冒泡：避免被页面上的翻页 / 全局点击脚本当成普通点击
      try {
        e.preventDefault();
        e.stopPropagation();
      } catch (err) {}
      if (dockState.dragSuppressClick) return;
      if (!dockState.open) openDock();
    });
    (hostDoc.body || hostDoc.documentElement).appendChild(tab);
    dockState.tab = tab;
    installTabDrag(tab);
    applyTabPosition();
  }
  if (!dockState.scrim) {
    const scrim = hostCreate('div');
    scrim.id = 'st-status-dock-scrim';
    scrim.addEventListener('click', () => closeDock());
    (hostDoc.body || hostDoc.documentElement).appendChild(scrim);
    dockState.scrim = scrim;
  }
  if (!dockState.pane) {
    const pane = hostCreate('div');
    pane.id = 'st-status-dock-pane';
    pane.innerHTML = '<div class="st-sd-tabs st-sd-tabs-off" role="tablist"></div><div class="st-sd-stack"></div><button type="button" class="st-sd-refresh" title="重新读取变量并刷新状态栏" aria-label="刷新状态栏"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4.5V11h-6.2"/></svg></button><button type="button" class="st-sd-close" title="收起状态栏（Esc）" aria-label="收起状态栏"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.5 5.5L8 12l6.5 6.5"/></svg></button>';
    pane.querySelector('.st-sd-close').addEventListener('click', () => closeDock());
    const refreshBtn = pane.querySelector('.st-sd-refresh');
    if (refreshBtn) refreshBtn.addEventListener('click', () => {
      try {
        refreshBtn.classList.remove('spin');
        void refreshBtn.offsetWidth;
        refreshBtn.classList.add('spin');
        later(() => { try { refreshBtn.classList.remove('spin'); } catch (e) {} }, 600);
      } catch (e) {}
      refreshDockManual();
    });
    (hostDoc.body || hostDoc.documentElement).appendChild(pane);
    dockState.pane = pane;
    dockState.tabsEl = pane.querySelector('.st-sd-tabs');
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

function startFitTimer() {
  if (dockState.fitTimer) return;
  dockState.fitTimer = hostWin.setInterval(() => {
    if (disposed || !dockState.open) return;
    const names = Object.keys(dockState.items);
    for (let i = 0; i < names.length; i++) {
      const it = dockState.items[names[i]];
      if (it && it.frame && it.frame.isConnected && !it.wrap.classList.contains('st-sd-item-off')) fitFrame(it.frame, it);
    }
  }, 800);
}

function stopFitTimer() {
  if (!dockState.fitTimer) return;
  try {
    hostWin.clearInterval(dockState.fitTimer);
  } catch (e) {}
  dockState.fitTimer = 0;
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
  if (label) label.textContent = currentTabLabel();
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
  const hasContent = Object.keys(dockState.items).length > 0;
  if (dockState.open && !hasContent) dockState.open = false;
  const open = enabled && dockState.open && hasContent;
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
    dockState.scrim.classList.toggle('show', open && !full);
    dockState.scrim.classList.toggle('st-sd-plain', dock);
  }
  if (dockState.tab) {
    if (enabled && dockState.hasSources === null) dockState.hasSources = selectedCandidates().length > 0;
    const hasSources = enabled ? !!dockState.hasSources : false;
    dockState.tab.classList.toggle('show', enabled && dock && !open && hasSources);
  }
  updateTabSide();
}

/* ---- 隐藏正文原状态栏的 CSS ---- */
function updateHideCss() {
  const css = buildHideCss();
  if (dockState.hideCss === css) return;
  dockState.hideCss = css;
  let el = hostDoc.getElementById(HIDE_STYLE_ID);
  if (!el) {
    el = hostCreate('style');
    el.id = HIDE_STYLE_ID;
    (hostDoc.head || hostDoc.documentElement).appendChild(el);
  }
  el.textContent = css;
}

/* ---- 渲染（双缓冲 iframe，避免闪烁） ---- */
function fitFrame(frame, item) {
  try {
    const d = frame.contentDocument;
    if (!d || !d.body) return;
    const h = Math.max(24, Math.ceil(d.body.scrollHeight + 2));
    if (frame.getAttribute('data-h') === String(h)) return;
    frame.setAttribute('data-h', String(h));
    frame.style.height = h + 'px';
  } catch (e) {}
}

function watchFrameResize(frame, item) {
  fitFrame(frame, item);
  // 同源 iframe：用 ResizeObserver 盯住内容高度，脚本异步渲染/展开折叠后立刻贴合高度，不用等轮询
  try {
    const d = frame.contentDocument;
    const target = d && (d.body || d.documentElement);
    if (target && typeof hostWin.ResizeObserver === 'function') {
      if (item.ro) { try { item.ro.disconnect(); } catch (e) {} }
      const raf = hostWin.requestAnimationFrame ? (f) => hostWin.requestAnimationFrame(f) : (f) => hostWin.setTimeout(f, 16);
      const ro = new hostWin.ResizeObserver(() => {
        if (item.frame !== frame || item.fitRaf) return;
        item.fitRaf = raf(() => {
          item.fitRaf = 0;
          if (item.frame === frame) fitFrame(frame, item);
        });
      });
      ro.observe(target);
      item.ro = ro;
    }
  } catch (e) {}
}

function createFrame(item, doc, isSwap) {
  const frame = hostCreate('iframe');
  // 每次重建发一个序号：连续触发多次刷新时，先创建但后加载完的旧帧不能把新帧顶掉（否则会停在旧楼层的快照上）
  const seq = (item.frameSeq = (item.frameSeq || 0) + 1);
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
  const finish = () => {
    if (done) return;
    if (!frame.parentNode) return;
    done = true;
    if (item.frameSeq !== seq) {
      try { frame.parentNode.removeChild(frame); } catch (e) {}
      return;
    }
    try { bindFrameApi(frame); } catch (e) {}
    if (isSwap) {
      // 先按新内容量好高度再交换：旧内容一直留到新内容首屏就绪，交换瞬间不闪、不跳高度
      fitFrame(frame, item);
      const old = item.frame;
      item.frame = frame;
      frame.style.position = '';
      frame.style.left = '';
      frame.style.top = '';
      frame.style.width = '';
      frame.style.visibility = '';
      if (old && old.parentNode === item.wrap) {
        try { cleanupFrameOverlay(old); } catch (e) {}
        try { old.parentNode.removeChild(old); } catch (e) {}
      }
    } else {
      item.frame = frame;
      fitFrame(frame, item);
    }
    watchFrameResize(frame, item);
    later(() => {
      if (dockState.items[item.name] === item && item.frame === frame) fitFrame(frame, item);
    }, 450);
  };
  frame.addEventListener('load', finish);
  item.wrap.appendChild(frame);
  bindFrameApi(frame);
  frame.srcdoc = doc;
  // srcdoc 的 load 要等图片/字体等子资源全部加载完才触发；DOMContentLoaded 一完成（DOM 就绪、同步脚本已跑）
  // 就等一帧交换，切 swipe 时几乎立刻换成新状态栏
  try {
    const cw = frame.contentWindow;
    if (cw) cw.addEventListener('DOMContentLoaded', () => { hostWin.requestAnimationFrame(finish); });
  } catch (e) {}
  let tries = 0;
  const poll = () => {
    if (done) return;
    try {
      const d = frame.contentDocument;
      if (d && (d.readyState === 'interactive' || d.readyState === 'complete')) {
        hostWin.requestAnimationFrame(finish);
        return;
      }
    } catch (e) {}
    if (++tries < 60) hostWin.setTimeout(poll, 16);
  };
  hostWin.setTimeout(poll, 16);
}

/* 卡片脚本会在酒馆页面 body 上挂全屏遮罩/弹窗（比如汉堡王冠店堂、地图、手机），
   销毁/替换面板 iframe 前先让它自己收掉，避免遮罩残留 */
function cleanupFrameOverlay(frame) {
  if (!frame) return;
  try {
    const cw = frame.contentWindow;
    if (!cw) return;
    try { if (typeof cw.activeOverlayClose === 'function') cw.activeOverlayClose(); } catch (e) {}
    try { if (typeof cw.__sdStopEvents === 'function') cw.__sdStopEvents(); } catch (e) {}
  } catch (e) {}
}

function removeItem(name) {
  const item = dockState.items[name];
  if (!item) return;
  try { cleanupFrameOverlay(item.frame); } catch (e) {}
  if (item.warm) { try { cleanupFrameOverlay(item.warm.frame); } catch (e) {} }
  try { if (item.ro) item.ro.disconnect(); } catch (e) {}
  try { if (item.wrap && item.wrap.parentNode) item.wrap.parentNode.removeChild(item.wrap); } catch (e) {}
  delete dockState.items[name];
}

function tabTitle(name) {
  const s = String(name || '').trim();
  const short = s.replace(/^状态栏[\s·\-_:：]*/, '').trim();
  const t = short || s;
  return t.length > 14 ? t.slice(0, 13) + '…' : t;
}

function syncTabs(visibleNames) {
  const el = dockState.tabsEl;
  if (!el) return;
  if (visibleNames.length <= 1) {
    if (el._sig !== '') {
      el.innerHTML = '';
      el._sig = '';
    }
    el.classList.add('st-sd-tabs-off');
    return;
  }
  el.classList.remove('st-sd-tabs-off');
  const sig = visibleNames.join('\u0001') + '\u0002' + dockState.active;
  if (el._sig === sig) return;
  el._sig = sig;
  el.innerHTML = '';
  visibleNames.forEach((n) => {
    const on = n === dockState.active;
    const b = hostCreate('button');
    b.type = 'button';
    b.className = 'st-sd-tab' + (on ? ' on' : '');
    b.setAttribute('role', 'tab');
    b.setAttribute('aria-selected', on ? 'true' : 'false');
    b.title = n;
    const dot = hostCreate('span');
    dot.className = 'st-sd-tab-dot';
    const txt = hostCreate('span');
    txt.className = 'st-sd-tab-txt';
    txt.textContent = tabTitle(n);
    b.appendChild(dot);
    b.appendChild(txt);
    b.addEventListener('click', (e) => {
      try {
        e.preventDefault();
        e.stopPropagation();
      } catch (err) {}
      if (dockState.active === n) return;
      dockState.active = n;
      try {
        renderDock();
      } catch (err) {}
    });
    el.appendChild(b);
  });
}

function isDynamicHtml(html) {
  return /<script|onclick|onchange|oninput|addEventListener|getVariables|getAllVariables|getChatMessages|Mvu\.|stat_data/i.test(String(html || ''));
}

function computeSnapSig(snapshot) {
  try {
    const slim = (v) => {
      if (!v || typeof v !== 'object') return v;
      if (v.schema === undefined && v.initialized_lorebooks === undefined) return v;
      const o = {};
      for (const k in v) { if (k === 'schema' || k === 'initialized_lorebooks') continue; o[k] = v[k]; }
      return o;
    };
    return hashKey(JSON.stringify([snapshot.currentId, snapshot.swipeId, snapshot.raw, slim(snapshot.latest), snapshot.chat, snapshot.globals]));
  } catch (e) { return ''; }
}

/* 面板打开期间低频检查「正在显示的那一楼」是否变化（正文 / 变量 / 楼层号 / 聊天变量）：
   别的脚本写变量没发事件、MVU 稍后才把状态栏占位符补进正文、楼层被删……都能在 700ms 内自愈。
   签名取的是「实际显示的那一楼」：最新楼正在流式输出、而面板回退显示的是往前某一楼时，
   最新楼正文每个 token 变化都不改变签名，不会把已显示的状态栏一遍遍重建（整块界面不停刷新）；
   最新楼一旦出现状态栏 / 变量更新，它就成了显示楼层，签名随之变化，轮询立刻把面板切回最新楼 */
function startVarWatch() {
  if (dockState.varTimer || disposed) return;
  try {
    dockState.varTimer = hostWin.setInterval(() => {
      if (disposed || !settings.enabled || !dockState.open) return;
      try {
        const fid = dockState.displayedFloorId;
        if (fid != null) {
          const ctx = getCtx();
          const chatArr = ctx && Array.isArray(ctx.chat) ? ctx.chat : [];
          // 正在显示的楼层被删掉了：立刻按最新楼重建，绝不停在已删除楼层的快照上
          if (!chatArr[fid]) {
            dockState.watchSig = '';
            dockState.forceRebuild = true;
            scheduleDockRefresh(0);
            return;
          }
        }
        let snap;
        // 先把宿主变量同步进活对象（MVU 原地改写 / replaceVariables 换引用都会被灌回活对象并记日志）
        try { if (sdSyncAll()) sdNotifyFrames(''); } catch (e) {}
        try { snap = buildSnapshot(); } catch (e) { return; }
        if (!snap || !isFinite(Number(snap.currentId)) || Number(snap.currentId) < 0) return;
        let picked = null;
        try { picked = pickDisplaySnapshot(snap); } catch (e) { picked = null; }
        const disp = picked && picked.snapshot ? picked.snapshot : snap;
        const sig = computeSnapSig(disp);
        if (!sig) return;
        if (sig !== dockState.watchSig) {
          dockState.watchSig = sig;
          // 不设 forceRebuild：renderDockCore 会按「显示楼层快照签名 / HTML」自行判断是否需要重建 iframe，
          // 只是最新楼流式正文变化时不会触发任何重建
          scheduleDockRefresh(0);
        }
      } catch (e) {}
    }, 700);
  } catch (e) { dockState.varTimer = 0; }
}

/* 手动刷新：强制重建当前标签页 iframe，重新按最新变量渲染（变量改错了手动修正后点一下即可） */
function refreshDockManual() {
  try {
    dockState.forceRebuild = true;
    dockState.watchSig = '';
    // 清掉来源渲染缓存，保证重新按当前正文展开模板
    try { selectedCandidates().forEach((c) => { if (c) { c.__sdLast = null; } }); } catch (e) {}
    scheduleDockRefresh(0);
  } catch (e) {}
}

function stopVarWatch() {
  if (!dockState.varTimer) return;
  try { hostWin.clearInterval(dockState.varTimer); } catch (e) {}
  dockState.varTimer = 0;
}

function dropWarm(item) {
  if (!item || !item.warm) return;
  try { cleanupFrameOverlay(item.warm.frame); } catch (e) {}
  try { if (item.warm.frame && item.warm.frame.parentNode) item.warm.frame.parentNode.removeChild(item.warm.frame); } catch (e) {}
  item.warm = null;
}

function adoptWarm(item) {
  const wf = item.warm && item.warm.frame;
  if (!wf) return false;
  item.warm = null;
  item.frameSeq = (item.frameSeq || 0) + 1;
  const old = item.frame;
  wf.className = 'st-sd-frame';
  wf.removeAttribute('tabindex');
  wf.removeAttribute('aria-hidden');
  wf.style.height = '';
  try {
    if (wf.contentWindow) {
      // 预热帧转正：解除快照固定，改读宿主最新状态（避免沿用预热时的旧快照）
      wf.contentWindow.__sdPinned = false;
      wf.contentWindow.__sdState = dockState.liveState;
    }
  } catch (e) {}
  item.frame = wf;
  fitFrame(wf, item);
  if (old && old.parentNode === item.wrap) {
    try { cleanupFrameOverlay(old); } catch (e) {}
    try { old.parentNode.removeChild(old); } catch (e) {}
  }
  watchFrameResize(wf, item);
  later(() => { if (dockState.items[item.name] === item && item.frame === wf) fitFrame(wf, item); }, 120);
  return true;
}

/* 空闲时后台预热相邻 swipe 的状态栏 iframe：用户切到相邻 swipe 时直接换上去，零加载等待 */
function schedulePrewarm(item, cand, snapshot, flags, flagsKey) {
  if (dockState.prewarmTimer) clearLater(dockState.prewarmTimer);
  dockState.prewarmTimer = later(() => {
    dockState.prewarmTimer = 0;
    if (!dockState.open || !settings.enabled || disposed) return;
    try { prewarmNeighbor(item, cand, snapshot, flags, flagsKey); } catch (e) {}
  }, 360);
}

function prewarmNeighbor(item, cand, snapshot, flags, flagsKey) {
  if (!item || dockState.items[item.name] !== item) return;
  const sw = snapshot.swipes || [];
  if (sw.length < 2) return;
  const cur = Number(snapshot.swipeId || 0);
  const k = cur + 1 < sw.length ? cur + 1 : cur - 1;
  if (k < 0 || k === cur) return;
  const snapK = makeSwipeSnapshot(snapshot, k);
  if (!snapK) return;
  let htmlK = '';
  try { htmlK = renderSourceHtml(cand, snapK); } catch (e) { htmlK = ''; }
  if (!htmlK) { dropWarm(item); return; }
  const info = cand.__sdLast && cand.__sdLast.html === htmlK ? cand.__sdLast : null;
  const dyn = info ? info.dynamic : isDynamicHtml(htmlK);
  if (!dyn) { dropWarm(item); return; }
  const sigK = computeSnapSig(snapK) + '|' + flagsKey;
  if (item.warm && item.warm.sig === sigK && item.warm.html === htmlK) return;
  dropWarm(item);
  const doc = buildSourceDoc(htmlK, flags);
  if (!doc) return;
  const frame = hostCreate('iframe');
  frame.className = 'st-sd-frame st-sd-warm';
  frame.setAttribute('allowtransparency', 'true');
  frame.setAttribute('tabindex', '-1');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.height = '600px';
  item.wrap.appendChild(frame);
  bindFrameApi(frame, snapK);
  frame.srcdoc = doc;
  item.warm = { sig: sigK, html: htmlK, frame: frame };
}

function setFloorNote(text) {
  const stack = dockState.stack;
  if (!stack) return;
  let el = stack.querySelector('.st-sd-floor-note');
  if (!text) {
    if (el) el.remove();
    return;
  }
  if (!el) {
    el = hostCreate('div');
    el.className = 'st-sd-floor-note';
    stack.insertBefore(el, stack.firstChild);
  }
  if (el.textContent !== text) el.textContent = text;
}

function renderDock() {
  return withCtxMemo(renderDockCore);
}

/* 选出「当前应该显示哪一楼的快照」：最新楼命中状态栏正则就用最新楼；
   否则（正在生成 / 普通回复）往前找最近一楼有状态栏的，回退显示那一楼的状态栏。
   renderDockCore 与轮询（startVarWatch）共用这套判定，保证两边比较的是同一个「正在显示的楼层」 */
function pickDisplaySnapshot(snapshot, selected) {
  const list = selected || (settings.enabled ? selectedCandidates() : []);
  const collect = (snap) => {
    const out = [];
    for (let i = 0; i < list.length; i++) {
      if (sourceHasMatch(list[i], snap)) out.push(list[i]);
    }
    return out;
  };
  if (!snapshot) return { snapshot: snapshot, matched: [], fallback: false };
  let matched = collect(snapshot);
  if (matched.length) return { snapshot: snapshot, matched: matched, fallback: false };
  let minFloor = 0;
  try { if (snapshot.messages && snapshot.messages.length) minFloor = snapshot.messages[0].message_id; } catch (e) {}
  const from = Math.max(minFloor, Number(snapshot.currentId || 0) - 14);
  for (let fid = Number(snapshot.currentId || 0) - 1; fid >= from; fid--) {
    const fs = makeFloorSnapshot(snapshot, fid);
    if (!fs) continue;
    if (!fs.raw) continue;
    const m2 = collect(fs);
    if (m2.length) return { snapshot: fs, matched: m2, fallback: true };
  }
  return { snapshot: snapshot, matched: [], fallback: false };
}

function renderDockCore() {
  ensureDockDom();
  // 每次都先把宿主变量同步进活对象：面板 iframe 缓存的是活对象引用，同步后它们读到的就是最新值
  try { if (sdSyncAll()) sdNotifyFrames(''); } catch (e) {}
  const forceRebuild = !!dockState.forceRebuild;
  dockState.forceRebuild = false;
  const stack = dockState.stack;
  if (!stack) return;
  dockState.dirty = false;
  const selected = settings.enabled ? selectedCandidates() : [];
  dockState.hasSources = selected.length > 0;
  const names = selected.map((c) => c.name);
  Object.keys(dockState.items).forEach((n) => {
    if (names.indexOf(n) < 0) removeItem(n);
  });
  if (!selected.length) {
    Object.keys(dockState.items).forEach((n) => removeItem(n));
    dockState.active = '';
    syncTabs([]);
    let hint = stack.querySelector('.st-sd-empty-hint');
    if (!hint) {
      hint = hostCreate('div');
      hint.className = 'st-sd-empty-hint';
      stack.appendChild(hint);
    }
    hint.textContent = settings.enabled
      ? '还没有选择状态栏来源：打开魔法棒菜单 →「状态栏侧边栏」，在设置面板里勾选角色卡的状态栏正则。'
      : '状态栏侧边栏已关闭。';
    if (dockState.open) closeDock();
    return;
  }
  const oldHint = stack.querySelector('.st-sd-empty-hint');
  if (oldHint) oldHint.remove();

  let snapshot = {};
  try {
    snapshot = buildSnapshot();
  } catch (e) {
    snapshot = {};
  }
  const dockFlags = { expandAll: !!settings.expandAll, unlockHeight: !!settings.unlockHeight };
  const flagsKey = (dockFlags.expandAll ? 'e' : '') + (dockFlags.unlockHeight ? 'h' : '');

  // 先只做轻量命中检测：当前 swipe 没命中的来源不显示；非当前标签页不生成 HTML（切过去时再生成）
  // 最新这一楼没有状态栏（正在生成 / 普通回复）时自动回退到最近一楼有状态栏的（见 pickDisplaySnapshot）
  const picked = pickDisplaySnapshot(snapshot, selected);
  snapshot = picked.snapshot;
  let matched = picked.matched;
  const floorFallback = picked.fallback;
  dockState.liveState = snapshot;
  // 轮询比对用的「正在显示的那一楼」签名：最新楼正在流式输出时正文每个 token 都在变，
  // 但只要面板显示的是回退的旧楼、旧楼本身没变，签名就不变 → 不会每次轮询都重建 iframe；
  // 最新楼之后出现占位符 / 变量更新时它会立刻成为显示楼层，签名随之变化，轮询就能切回最新楼
  dockState.watchSig = computeSnapSig(snapshot);
  const snapSig = dockState.watchSig;
  const matchedNames = matched.map((c) => c.name);
  if (dockState.active && matchedNames.indexOf(dockState.active) < 0) dockState.active = '';
  if (!dockState.active && matchedNames.length) dockState.active = matchedNames[0];
  // 只给当前标签页生成 HTML；万一模板展开后为空，换下一个命中来源
  let activeCand = null;
  let activeHtml = '';
  let idx = 0;
  while (idx < matched.length) {
    const c = matched[idx];
    if (c.name !== dockState.active) { idx++; continue; }
    let h = '';
    try { h = renderSourceHtml(c, snapshot); } catch (e) { h = ''; }
    if (h) { activeCand = c; activeHtml = h; break; }
    matched = matched.slice(0, idx).concat(matched.slice(idx + 1));
    dockState.active = matched.length ? matched[0].name : '';
    idx = 0;
  }
  if (matched.length && !activeCand) dockState.active = '';
  const visibleNames = matched.map((c) => c.name);
  Object.keys(dockState.items).forEach((n) => {
    if (visibleNames.indexOf(n) < 0) removeItem(n);
  });
  syncTabs(visibleNames);
  // 当前 swipe 没有任何可显示的状态栏：不要留着空的透明面板/遮罩挡住酒馆，直接收起
  if (!matched.length) {
    dockState.fallbackFloor = null;
    dockState.displayedFloorId = null;
    dockState.watchSig = '';
    setFloorNote('');
    if (dockState.open) closeDock();
    return;
  }
  dockState.fallbackFloor = floorFallback ? Number(snapshot.currentId) : null;
  dockState.displayedFloorId = Number(snapshot.currentId);
  setFloorNote(floorFallback ? ('当前楼暂无状态栏 · 显示第 ' + (Number(snapshot.currentId || 0) + 1) + ' 楼') : '');

  const visible = activeCand ? [{ cand: activeCand, html: activeHtml }] : [];
  // 非当前标签页的已缓存 iframe 统一隐藏并丢掉预热帧（否则切标签后上一个标签页还会叠在下面显示）
  Object.keys(dockState.items).forEach((n) => {
    const it = dockState.items[n];
    if (!it) return;
    const on = n === dockState.active;
    it.wrap.classList.toggle('st-sd-item-off', !on);
    if (!on) dropWarm(it);
  });
  visible.forEach((v) => {
    const cand = v.cand;
    const html = v.html;
    let item = dockState.items[cand.name];
    if (!item) {
      const wrap = hostCreate('div');
      wrap.className = 'st-sd-item';
      wrap.setAttribute('data-src', cand.name);
      stack.appendChild(wrap);
      item = { name: cand.name, wrap: wrap, frame: null, html: '', sig: '', ro: null };
      dockState.items[cand.name] = item;
    }
    const isActive = cand.name === dockState.active;
    item.wrap.classList.toggle('st-sd-item-off', !isActive);
    if (!isActive) { dropWarm(item); return; }
    // 纯静态 HTML（没有脚本、不读变量）：只要 HTML 没变就不重建 iframe，变量更新零开销
    const info = cand.__sdLast && cand.__sdLast.html === html ? cand.__sdLast : null;
    const dynamic = info ? info.dynamic : isDynamicHtml(html);
    const sig = (dynamic ? snapSig : 'static:' + hashKey(html)) + '|' + flagsKey;
    if (!forceRebuild && item.html === html && item.frame && item.sig === sig) {
      try { if (item.frame.contentWindow) item.frame.contentWindow.__sdState = snapshot; } catch (e) {}
      schedulePrewarm(item, cand, snapshot, dockFlags, flagsKey);
      return;
    }
    // 手动刷新 / 变量变更强制重建时，丢掉可能已过期的预热帧
    if (forceRebuild) dropWarm(item);
    // 相邻 swipe 已经后台预热好了：直接换上去，零加载
    if (!forceRebuild && item.warm && item.warm.sig === sig && item.warm.html === html) {
      item.html = html;
      item.sig = sig;
      if (adoptWarm(item)) {
        schedulePrewarm(item, cand, snapshot, dockFlags, flagsKey);
        return;
      }
    }
    try {
      const doc = buildSourceDoc(html, dockFlags);
      if (!doc) return;
      item.html = html;
      item.sig = sig;
      if (!item.frame) createFrame(item, doc, false);
      else {
        // 面板刚从关闭状态打开时，旧内容可能已经过期（比如上一楼才有的界面），先藏起来，等新内容就绪再交换
        if (dockState.opening) { try { item.frame.style.visibility = 'hidden'; } catch (e) {} }
        createFrame(item, doc, true);
      }
      schedulePrewarm(item, cand, snapshot, dockFlags, flagsKey);
    } catch (e) {
      console.warn('[ST-StatusDock] 渲染来源失败', e);
    }
  });
}

/* 立即重建「当前正在显示的那一楼 / swipe」的快照并推给现有 iframe（不重建 iframe、不重排、不闪）。
   状态栏或游戏弹层自己改变量后调用：卡片紧接着触发的自定义事件里读 getVariables / getChatMessages 能立刻拿到新值 */
function refreshLiveStateNow() {
  if (disposed || !settings.enabled) return;
  try {
    try { if (sdSyncAll()) sdNotifyFrames(''); } catch (e) {}
    const baseSnap = buildSnapshot();
    // 记录最新楼的视图签名（这是「自己写」的变量，不触发轮询重建，卡片自己会重渲染界面）
    let snap = baseSnap;
    // 面板正在显示「往前某一楼」的回退状态栏时，保持那一楼的视角，不要被当前正在生成的楼层覆盖
    const fid = dockState.displayedFloorId;
    if (fid != null && snap && Number(snap.currentId) !== Number(fid)) {
      const fs = makeFloorSnapshot(snap, fid);
      if (fs) snap = fs;
    }
    // 轮询签名记录的是「正在显示的那一楼」的签名（与 renderDockCore / startVarWatch 保持一致）
    dockState.watchSig = computeSnapSig(snap);
    dockState.liveState = snap;
    Object.keys(dockState.items).forEach((n) => {
      const it = dockState.items[n];
      if (!it) return;
      try { if (it.frame && it.frame.contentWindow) it.frame.contentWindow.__sdState = snap; } catch (e) {}
    });
  } catch (e) {}
}

/* 异步写入（postMessage 回退路径）后的轻量刷新：防抖后推最新状态 */
function scheduleSoftRefresh(delay) {
  if (disposed) return;
  if (dockState.softTimer) clearLater(dockState.softTimer);
  dockState.softTimer = later(() => {
    dockState.softTimer = 0;
    if (!settings.enabled || !dockState.open) return;
    refreshLiveStateNow();
  }, typeof delay === 'number' ? delay : 60);
}

function scheduleDockRefresh(delay) {
  if (disposed) return;
  if (dockState.refreshTimer) clearLater(dockState.refreshTimer);
  dockState.refreshTimer = later(() => {
    dockState.refreshTimer = 0;
    if (!settings.enabled) return;
    updateHideCss();
    if (dockState.open) {
      try {
        renderDock();
      } catch (e) {
        console.warn('[ST-StatusDock] 刷新状态栏失败', e);
      }
      // 兜底：任何异常/空内容都不允许留下空面板和遮罩挡住酒馆
      if (dockState.open && !Object.keys(dockState.items).length) {
        try { closeDock(); } catch (e) {}
      }
    } else {
      // 面板没打开时不重建 iframe，等打开时再按最新快照渲染
      dockState.dirty = true;
      // 每次刷新都重算一次来源勾选状态并同步 UI：正则/来源刚加载好时侧边标签能立刻出现，
      // 视觉上残留的面板/遮罩也会被一起收掉
      dockState.hasSources = null;
      try { syncDockUi(); } catch (e) {}
    }
    if (panelEl && panelEl.classList.contains('show')) renderSourceList();
  }, typeof delay === 'number' ? delay : 450);
}

function applyLook() {
  ensureDockDom();
  updateHideCss();
  syncDockUi();
  if (panelEl && panelEl.classList.contains('show')) syncPanel();
}

function openDock() {
  if (!settings.enabled) {
    toast('info', '状态栏侧边栏未启用');
    return;
  }
  ensureDockDom();
  // 先按最新快照对齐内容（移除当前 swipe 已经没有的来源、切换到正确的标签页），再显示面板：
  // 避免滑入时先闪一下旧内容（比如上一楼才有的界面 I）
  dockState.opening = true;
  try {
    renderDock();
  } catch (e) {
    console.warn('[ST-StatusDock] 渲染状态栏失败', e);
  } finally {
    dockState.opening = false;
  }
  if (!Object.keys(dockState.items).length) {
    // 当前楼层 / 当前 swipe 没有可显示的状态栏：不打开面板、不铺遮罩，酒馆照常可点
    const now = Date.now();
    if (now - dockState.lastEmptyToast > 1500) {
      dockState.lastEmptyToast = now;
      toast('info', '当前这一楼没有可显示的状态栏');
    }
    return;
  }
  dockState.open = true;
  syncDockUi();
  startFitTimer();
  startVarWatch();
  // 滑入后再静默刷新一次，接住动画期间可能到来的新数据
  later(() => {
    if (!dockState.open || !settings.enabled) return;
    try {
      renderDock();
    } catch (e) {
      console.warn('[ST-StatusDock] 渲染状态栏失败', e);
    }
  }, 300);
}

function closeDock() {
  dockState.open = false;
  stopFitTimer();
  stopVarWatch();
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
function resolveTavernEventName(name) {
  try {
    if (typeof tavern_events !== 'undefined' && tavern_events && tavern_events[name]) return tavern_events[name];
  } catch (e) {}
  // 酒馆助手没注入 tavern_events 时退回酒馆原生事件名，避免 eventOn('CHAT_CHANGED') 订阅到不存在的事件名
  try {
    const ctx = getCtx();
    const t = ctx && (ctx.event_types || ctx.eventTypes);
    if (t && t[name]) return t[name];
  } catch (e) {}
  return ST_EVENT_FALLBACK[name] || name;
}
function hookTavernEvent(name, fn) {
  try {
    if (typeof eventOn !== 'function') return;
    const ev = resolveTavernEventName(name);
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

/* ---- 酒馆 eventSource 直连（生命周期用） ----
   酒馆助手脚本 iframe 的 eventOn 要走一层事件桥，脚本加载晚于 CHAT_CHANGED 时也会错过；
   直接挂宿主 eventSource 同步触发、无桥接延迟，作为进入聊天 / 新消息渲染的即时唤醒信号（回调幂等、防抖合并）。 */
const ST_EVENT_FALLBACK = {
  CHAT_CHANGED: 'chat_id_changed',
  CHAT_LOADED: 'chat_loaded',
  CHARACTER_DELETED: 'character_deleted',
  MESSAGE_SENT: 'message_sent',
  MESSAGE_RECEIVED: 'message_received',
  USER_MESSAGE_RENDERED: 'user_message_rendered',
  CHARACTER_MESSAGE_RENDERED: 'character_message_rendered',
};
const hostHandlers = [];
function hookHostEvent(name, fn) {
  try {
    const ctx = getCtx();
    const es = ctx && ctx.eventSource;
    if (!es || typeof es.on !== 'function') return false;
    const types = ctx.event_types || ctx.eventTypes || null;
    const ev = (types && types[name]) || ST_EVENT_FALLBACK[name] || name;
    const wrapped = function () {
      if (disposed) return;
      try {
        return fn.apply(null, arguments);
      } catch (e) {}
    };
    es.on(ev, wrapped);
    hostHandlers.push([es, ev, wrapped]);
    return true;
  } catch (e) {
    return false;
  }
}
function unhookHostEvents() {
  hostHandlers.forEach(([es, ev, fn]) => {
    try {
      if (typeof es.removeListener === 'function') es.removeListener(ev, fn);
      else if (typeof es.off === 'function') es.off(ev, fn);
    } catch (e) {}
  });
  hostHandlers.length = 0;
}

function initDock() {
  if (dockState.inited) return;
  dockState.inited = true;
  // 切 swipe / 编辑 / 删除要立刻跟手（下一帧就换）；生成结束、变量更新稍等一下让数据落盘
  const refreshFast = () => scheduleDockRefresh(30);
  const refreshSoft = () => scheduleDockRefresh(120);
  // 酒馆 / MVU 事件到来：先把宿主变量同步进活对象并叫醒所有面板，再按需重建
  const refreshLive = () => {
    try { if (sdSyncAll()) sdNotifyFrames(''); } catch (e) {}
    refreshSoft();
  };
  hookTavernEvent('MESSAGE_RECEIVED', refreshLive);
  hookTavernEvent('MESSAGE_EDITED', () => {
    try { if (sdSyncAll()) sdNotifyFrames(''); } catch (e) {}
    refreshFast();
  });
  hookTavernEvent('MESSAGE_UPDATED', () => {
    try { if (sdSyncAll()) sdNotifyFrames(''); } catch (e) {}
    refreshFast();
  });
  hookTavernEvent('MESSAGE_SWIPED', () => {
    try { if (sdSyncAll()) sdNotifyFrames(''); } catch (e) {}
    refreshFast();
  });
  hookTavernEvent('MESSAGE_DELETED', () => {
    // 楼层被删除后显示楼层可能整体前移：强制按最新楼重建，不复用旧 iframe
    dockState.forceRebuild = true;
    dockState.watchSig = '';
    refreshFast();
  });
  // MVU 等变量引擎写完变量后会 setChatMessages(refresh:'affected') 重渲染楼层（正文里的状态栏就是靠这个刷新的），
  // 这里跟它同步刷新，不再只依赖 700ms 轮询
  hookTavernEvent('CHARACTER_MESSAGE_RENDERED', refreshLive);
  hookTavernEvent('USER_MESSAGE_RENDERED', refreshLive);
  // 真实 MVU 变量更新事件：面板监听时宿主会原样转发；变量日志那边就不再合成一遍（避免重复派发/重渲染）
  hookTavernEvent('mag_variable_update_ended', () => {
    sdHostMvuEvtAt = Date.now();
    refreshLive();
  });
  // 生成彻底结束（此时卡片自带的变量引擎通常已写完变量）再补一次刷新，避免比引擎的异步同步早一步
  hookTavernEvent('generation_ended', refreshLive);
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

/* ================= 生命周期与清理 ================= */
const lifecycle = { mounted: false, lastCharName: '', checkTimer: 0 };

function currentCharName() {
  try {
    const ctx = getCtx();
    return String((ctx && ctx.name1) || '');
  } catch (e) {
    return '';
  }
}

function isOnMainScreen() {
  try {
    const ctx = getCtx();
    if (!ctx) return true;
    const cid = ctx.characterId;
    if (cid === undefined || cid === null || cid === '') return true;
    if (!ctx.name1 && !(ctx.characters && ctx.characters[cid])) return true;
    if (!ctx.chatId && (!Array.isArray(ctx.chat) || !ctx.chat.length)) return true;
    try {
      if (hostDoc.querySelector('#chat .welcomePanel') && !hostDoc.querySelector('#chat .mes')) return true;
    } catch (e) {}
    return false;
  } catch (e) {
    return true;
  }
}

/* 还原某张角色卡上被本脚本改过的正则：重新启用我们停用的原正则，删除我们加的隐藏占位符正则 */
async function restoreCardRegexesFor(name) {
  if (!name) return;
  if (typeof updateTavernRegexesWith !== 'function' || typeof getTavernRegexes !== 'function') return;
  const modified = readModifiedCards();
  const legacy = readDisabledSet();
  const namesToEnable = (modified[name] && modified[name].length ? modified[name] : legacy).slice();
  const tryOne = async (option) => {
    let list = [];
    try {
      list = getTavernRegexes(option) || [];
    } catch (e) {
      return false;
    }
    if (!Array.isArray(list) || !list.length) return false;
    await enqueueRegexUpdate(() => updateTavernRegexesWith((l) => {
      const next = l.slice();
      for (let i = next.length - 1; i >= 0; i--) {
        if (next[i] && isManagedRegex(next[i])) next.splice(i, 1);
      }
      for (let i = 0; i < next.length; i++) {
        const r = next[i];
        if (r && !isManagedRegex(r) && r.enabled === false && namesToEnable.indexOf(String(r.script_name)) >= 0) {
          next[i] = Object.assign({}, r, { enabled: true });
        }
      }
      return next;
    }, option));
    return true;
  };
  let ok = false;
  try {
    ok = await tryOne({ type: 'character', name: name });
  } catch (e) {}
  if (!ok) {
    const now = currentCharName();
    if (!now || now === name) {
      try {
        await tryOne({ type: 'character', name: 'current' });
      } catch (e) {}
    }
  }
  const map = readModifiedCards();
  if (map[name]) {
    delete map[name];
    writeModifiedCards(map);
  }
  if (legacy.length) writeDisabledSet([]);
}

/* 关闭脚本 / 页面关闭时：把本脚本改过的所有角色卡正则一次性还原 */
function restoreAllModifiedCards() {
  const map = readModifiedCards();
  const names = Object.keys(map);
  const cur = currentCharName();
  const legacy = readDisabledSet();
  if (legacy.length && cur && names.indexOf(cur) < 0) names.push(cur);
  if (cur && names.indexOf(cur) < 0) names.push(cur);
  names.forEach((n) => {
    restoreCardRegexesFor(n);
  });
  writeModifiedCards({});
}

/* 启动时把上次异常退出遗留的其他角色卡改动还原掉 */
function reconcileModifiedCards() {
  const map = readModifiedCards();
  const cur = currentCharName();
  Object.keys(map).forEach((n) => {
    if (n !== cur) restoreCardRegexesFor(n);
  });
}

function mountDockApp() {
  if (lifecycle.mounted || disposed) return;
  ensureHostStyle();
  installCallBridge();
  publishHostBridge();
  initDock();
  // 设置面板改为首次点开时才构建（以前每次进入角色卡都整段建一遍，白白拖慢挂载与魔法棒入口出现）
  lifecycle.mounted = true;
  try { ensureSourcesForCard(); } catch (e) {}
  applyAll();
}

function unmountDockApp() {
  if (!lifecycle.mounted) return;
  try {
    closeDock();
  } catch (e) {}
  Object.keys(dockState.items).forEach((n) => removeItem(n));
  stopFitTimer();
  stopVarWatch();
  try { unregisterDockCommand(); } catch (e) {}
  try {
    if (callBridgeHandler) hostWin.removeEventListener('message', callBridgeHandler);
  } catch (e) {}
  callBridgeInstalled = false;
  callBridgeHandler = null;
  if (panelEl) {
    try { hostDoc.removeEventListener('keydown', onPanelKey, true); } catch (e) {}
    try { panelEl.remove(); } catch (e) {}
    panelEl = null;
  }
  try {
    // 魔法棒菜单入口与静态主题样式不属于角色卡界面：一直保留（切卡/回主界面不用重解析上百 KB CSS、入口也不闪没），
    // 只在脚本销毁（dispose）时移除；隐藏正文原状态栏的规则先清空，避免旧卡规则带到下一张卡
    ['st-status-dock-tab', 'st-status-dock-scrim', 'st-status-dock-pane', 'st-status-dock-panel']
      .forEach((id) => {
        const n = hostDoc.getElementById(id);
        if (n) n.remove();
      });
    const hs = hostDoc.getElementById(HIDE_STYLE_ID);
    if (hs) hs.textContent = '';
  } catch (e) {}
  dockState.tab = null;
  dockState.scrim = null;
  dockState.pane = null;
  dockState.stack = null;
  dockState.tabsEl = null;
  dockState.active = '';
  dockState.hookedDoc = null;
  dockState.open = false;
  dockState.hideCss = '';
  lifecycle.mounted = false;
}

/* 离开当前角色卡 / 回到主界面：只移除界面元素，不动角色卡正则（正则留到关闭脚本时统一还原） */
function leaveCurrentCard() {
  if (lifecycle.mounted) unmountDockApp();
  lifecycle.lastCharName = '';
}

function handleChatChanged() {
  // 切换聊天/角色：活对象表按 cardKey 自动失效重建
  try { sdLive.card = ''; sdLive.scopes = Object.create(null); } catch (e) {}
  const main = isOnMainScreen();
  const now = currentCharName();
  const prev = lifecycle.lastCharName;
  if (main) {
    leaveCurrentCard();
    return;
  }
  if (lifecycle.mounted && prev && now && now !== prev) {
    // 切卡：卸载旧卡界面；旧卡正则保持已应用状态（切回时不用再改一遍），关闭脚本时统一还原
    unmountDockApp();
    lifecycle.lastCharName = '';
    later(() => syncLifecycle(), 40);
    return;
  }
  if (!lifecycle.mounted) {
    mountDockApp();
    lifecycle.lastCharName = now;
    return;
  }
  try { ensureSourcesForCard(); } catch (e) {}
  scheduleDockRefresh(450);
  syncSourceRegexes();
  try {
    syncTabAppearance();
    syncDockUi();
    if (panelEl && panelEl.classList.contains('show')) syncPanel();
  } catch (e) {}
}

function syncLifecycle() {
  if (disposed) return;
  if (isOnMainScreen()) {
    if (lifecycle.mounted || lifecycle.lastCharName) leaveCurrentCard();
    return;
  }
  const now = currentCharName();
  if (lifecycle.mounted && now && lifecycle.lastCharName && now !== lifecycle.lastCharName) {
    handleChatChanged();
    return;
  }
  if (!lifecycle.mounted) {
    mountDockApp();
    lifecycle.lastCharName = now;
  }
}

function scheduleLifecycleCheck() {
  if (disposed || lifecycle.checkTimer) return;
  lifecycle.checkTimer = later(() => {
    lifecycle.checkTimer = 0;
    syncLifecycle();
  }, 80);
}

function onLifecycleSignal() {
  // 顺带自愈一次魔法棒入口（一次 getElementById，入口在就什么都不做）
  menuSelfHeal();
  scheduleLifecycleCheck();
}

/* 打开魔法棒之前的捕获阶段守卫：即使入口刚被外部清掉，也会在菜单弹出之前补回来（比 pointerup 更早） */
function onMenuGuard() {
  if (disposed) return;
  if (!menuItemEl || !menuItemEl.isConnected) menuSelfHeal();
}

/* 启动时聊天/角色可能还在异步加载（脚本早于 CHAT_CHANGED 执行完）：
   短时间有界探测，一挂载就停；之后完全交给事件，不常驻轮询。 */
let bootProbeTimer = 0;
let bootProbeCount = 0;
function stopBootProbe() {
  if (bootProbeTimer) {
    try { hostWin.clearInterval(bootProbeTimer); } catch (e) {}
    bootProbeTimer = 0;
  }
}
function startBootProbe() {
  if (bootProbeTimer || disposed) return;
  bootProbeCount = 0;
  bootProbeTimer = hostWin.setInterval(() => {
    if (disposed || lifecycle.mounted) {
      stopBootProbe();
      return;
    }
    bootProbeCount += 1;
    menuSelfHeal();
    syncLifecycle();
    if (lifecycle.mounted || bootProbeCount >= 30) stopBootProbe();
  }, 150);
}

function startLifecycle() {
  // 魔法棒入口先注入：不依赖聊天是否就绪、也不排在挂载重活后面
  try { mountMenuEntry(); } catch (e) {}
  syncLifecycle();
  reconcileModifiedCards();
  hookTavernEvent('CHAT_CHANGED', () => {
    handleChatChanged();
  });
  try { hookTavernEvent('CHAT_LOADED', onLifecycleSignal); } catch (e) {}
  try { hookTavernEvent('CHARACTER_DELETED', onLifecycleSignal); } catch (e) {}
  // 宿主 eventSource 直连：不依赖酒馆助手事件桥，进入聊天 / 新消息渲染时立刻唤醒（幂等，防抖合并）
  hookHostEvent('CHAT_CHANGED', () => {
    if (!lifecycle.mounted) onLifecycleSignal();
  });
  hookHostEvent('CHAT_LOADED', onLifecycleSignal);
  hookHostEvent('CHARACTER_DELETED', onLifecycleSignal);
  hookHostEvent('MESSAGE_SENT', onLifecycleSignal);
  hookHostEvent('MESSAGE_RECEIVED', onLifecycleSignal);
  hookHostEvent('USER_MESSAGE_RENDERED', onLifecycleSignal);
  hookHostEvent('CHARACTER_MESSAGE_RENDERED', onLifecycleSignal);
  try { hostDoc.addEventListener('visibilitychange', onLifecycleSignal, true); } catch (e) {}
  try { hostWin.addEventListener('focus', onLifecycleSignal); } catch (e) {}
  try { hostWin.addEventListener('popstate', onLifecycleSignal); } catch (e) {}
  try { hostDoc.addEventListener('pointerup', onLifecycleSignal, true); } catch (e) {}
  // 点击 / 按键捕获阶段先保入口：用户点魔法棒或按快捷键时，入口一定已经在菜单里
  try { hostDoc.addEventListener('pointerdown', onMenuGuard, true); } catch (e) {}
  try { hostDoc.addEventListener('click', onMenuGuard, true); } catch (e) {}
  try { hostDoc.addEventListener('keydown', onMenuGuard, true); } catch (e) {}
  try { hostWin.addEventListener('pagehide', onHostPageHide); } catch (e) {}
  try { window.addEventListener('pagehide', onHostPageHide); } catch (e) {}
  try { hostWin.addEventListener('beforeunload', onHostPageHide); } catch (e) {}
  try { hostWin.addEventListener('pageshow', onHostPageShow); } catch (e) {}
  try { window.addEventListener('pageshow', onHostPageShow); } catch (e) {}
  if (!lifecycle.mounted) startBootProbe();
}

function stopLifecycle() {
  if (lifecycle.checkTimer) {
    try { clearLater(lifecycle.checkTimer); } catch (e) {}
    lifecycle.checkTimer = 0;
  }
  stopBootProbe();
  try { unhookHostEvents(); } catch (e) {}
  try { hostDoc.removeEventListener('visibilitychange', onLifecycleSignal, true); } catch (e) {}
  try { hostWin.removeEventListener('focus', onLifecycleSignal); } catch (e) {}
  try { hostWin.removeEventListener('popstate', onLifecycleSignal); } catch (e) {}
  try { hostDoc.removeEventListener('pointerup', onLifecycleSignal, true); } catch (e) {}
  try { hostDoc.removeEventListener('pointerdown', onMenuGuard, true); } catch (e) {}
  try { hostDoc.removeEventListener('click', onMenuGuard, true); } catch (e) {}
  try { hostDoc.removeEventListener('keydown', onMenuGuard, true); } catch (e) {}
  try { hostWin.removeEventListener('pagehide', onHostPageHide); } catch (e) {}
  try { window.removeEventListener('pagehide', onHostPageHide); } catch (e) {}
  try { hostWin.removeEventListener('beforeunload', onHostPageHide); } catch (e) {}
  try { hostWin.removeEventListener('pageshow', onHostPageShow); } catch (e) {}
  try { window.removeEventListener('pageshow', onHostPageShow); } catch (e) {}
}

function onHostPageHide(e) {
  // 脚本被卸载 / 酒馆页面关闭：还原正则并清掉界面
  if (disposed) return;
  // 进 bfcache 的 pagehide（persisted=true）：页面可能从缓存恢复而不会重新执行脚本，这里不能销毁
  if (e && e.persisted) return;
  dispose();
}

function onHostPageShow(e) {
  if (disposed) return;
  if (e && e.persisted) {
    // 从 bfcache 恢复：酒馆助手的清理保护器在 pagehide 时可能已经把父窗口里本脚本创建的 DOM 清掉了，
    // 这里重建界面与菜单入口（脚本本身没有被重新执行）
    try { unmountDockApp(); } catch (err) {}
    try { mountMenuEntry(); } catch (err) {}
    try { syncLifecycle(); } catch (err) {}
  }
  menuSelfHeal();
}

/* ================= 05-main.js ================= */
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

})();
