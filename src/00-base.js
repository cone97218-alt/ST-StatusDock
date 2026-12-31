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

