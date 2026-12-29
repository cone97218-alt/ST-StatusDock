/* ================= 基础环境 ================= */
const SLUG = 'ST-StatusDock';
const STYLE_ID = 'st-status-dock-style';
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

/* 消息楼层变量里由 MVU 等变量框架维护的键：它们必须来自「当前楼层 + 当前 swipe」的消息变量，
   聊天变量里可能残留着别的 swipe（上一次被解析/更新的那条）镜像过来的旧值，不能拿来用 */
const MVU_MIRROR_KEYS = ['stat_data', 'display_data', 'delta_data', 'schema', 'initialized_lorebooks'];
const SNAP_VAR_FLOORS = 8;

function hasVars(o) {
  if (!o || typeof o !== 'object') return false;
  const keys = Object.keys(o);
  for (let i = 0; i < keys.length; i++) {
    if (o[keys[i]] !== undefined) return true;
  }
  return false;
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

function stripMvuMirror(obj) {
  const out = Object.assign({}, obj && typeof obj === 'object' ? obj : {});
  MVU_MIRROR_KEYS.forEach((k) => { delete out[k]; });
  return out;
}

function overlayMvuKeys(base, latest) {
  const out = Object.assign({}, base && typeof base === 'object' ? base : {});
  MVU_MIRROR_KEYS.forEach((k) => {
    if (latest && latest[k] !== undefined) out[k] = latest[k];
  });
  return out;
}

function getCharMessagesSnapshot(currentId) {
  const out = [];
  let base = 0;
  try {
    const ctx = getCtx();
    const chat = ctx && Array.isArray(ctx.chat) ? ctx.chat : [];
    const start = Math.max(0, chat.length - 40);
    base = start;
    for (let i = start; i < chat.length; i++) {
      const m = chat[i] || {};
      const sid = Number(m.swipe_id || 0);
      const item = {
        message_id: i,
        role: m.is_user ? 'user' : (m.is_system ? 'system' : 'assistant'),
        name: String(m.name || ''),
        is_hidden: !!m.is_system,
        // m.mes 是酒馆当前显示的这条 swipe 的正文（切 swipe 时酒馆会同步写回 mes）
        message: String(m.mes != null ? m.mes : (m.message != null ? m.message : '')),
        swipe_id: sid,
      };
      if (i === currentId) {
        // 当前楼层：带上全部 swipe 的正文与每个 swipe 各自的变量（getChatMessages(..., {include_swipes:true}) 要用）
        const sw = Array.isArray(m.swipes) && m.swipes.length ? m.swipes.map((s) => String(s == null ? '' : s)) : [item.message];
        let sd;
        if (Array.isArray(m.variables)) sd = m.variables.map((v) => (v && typeof v === 'object' ? v : {}));
        else if (m.variables && typeof m.variables === 'object') sd = [m.variables];
        else sd = [];
        for (let k = 0; k < sw.length; k++) if (!sd[k]) sd[k] = {};
        item.swipes = sw;
        item.swipes_data = sd;
        item.data = sd[sid] || {};
      } else if (i >= chat.length - SNAP_VAR_FLOORS) {
        try { item.data = getVariables({ type: 'message', message_id: i }) || {}; } catch (e) { item.data = {}; }
      } else {
        item.data = {};
      }
      out.push(item);
    }
  } catch (e) {}
  return { messages: out, base: base };
}

function buildSnapshot() {
  const ctx = getCtx();
  const chatArr = ctx && Array.isArray(ctx.chat) ? ctx.chat : [];
  const id = lastAiMessageId();
  const addr = { type: 'message', message_id: id };
  const curMsg = id >= 0 && chatArr[id] ? chatArr[id] : null;
  const swipeId = Number((curMsg && curMsg.swipe_id) || 0);
  const usesMsgVars = chatUsesMessageVars(chatArr);

  /* 只认「当前楼层当前 swipe」的消息变量：酒馆助手的消息变量就是 variables[swipe_id]，切 swipe 后天然是这一条的；
     只有卡根本不用消息楼层变量（旧式卡把变量放在聊天/全局变量里）时，才允许退回全局合并变量，
     否则当前 swipe 还没有变量时会把别的 swipe 残留的 stat_data 当成当前状态显示出来 */
  let latest = {};
  try {
    if (typeof Mvu !== 'undefined' && Mvu && typeof Mvu.getMvuData === 'function') {
      const mv = Mvu.getMvuData(addr);
      if (hasVars(mv)) latest = mv;
    }
  } catch (e) {}
  if (!hasVars(latest)) {
    try {
      const v = getVariables(addr);
      if (hasVars(v)) latest = v;
    } catch (e) {}
  }
  if (!hasVars(latest) && !usesMsgVars) {
    try {
      const g = getAllVariables();
      if (hasVars(g)) latest = g;
    } catch (e) {}
  }

  let all = null;
  try { all = getAllVariables(); } catch (e) {}
  all = all && typeof all === 'object' ? all : {};
  if (usesMsgVars) {
    // 对齐酒馆助手消息 iframe 里 getAllVariables() 的合并顺序：消息变量最后合并、覆盖聊天变量里的同名键
    all = Object.assign(stripMvuMirror(all), latest);
  } else if (hasVars(latest)) {
    all = Object.assign({}, all, latest);
  }

  let chatVars = null;
  try { chatVars = getVariables({ type: 'chat' }); } catch (e) {}
  chatVars = chatVars && typeof chatVars === 'object' ? chatVars : {};
  // 聊天变量里 MVU 镜像的 stat_data 等是「上一次被更新的 swipe」留下的，统一换成当前 swipe 的值
  if (usesMsgVars) chatVars = overlayMvuKeys(stripMvuMirror(chatVars), latest);

  const globals = { global: {}, character: {}, script: {} };
  try { globals.global = getVariables({ type: 'global' }) || {}; } catch (e) {}
  try { globals.character = getVariables({ type: 'character' }) || {}; } catch (e) {}
  try { globals.script = getVariables({ type: 'script' }) || {}; } catch (e) {}

  const ms = getCharMessagesSnapshot(id);
  let raw = '';
  let cur = null;
  try { cur = ms.messages.find((m) => m.message_id === id) || null; } catch (e) {}
  if (cur) {
    raw = cur.message;
    cur.data = latest;
    if (Array.isArray(cur.swipes_data)) cur.swipes_data[swipeId] = latest;
  }
  if (!raw) {
    try {
      const got = getChatMessages(id) || [];
      if (got[0]) raw = String(got[0].message || '');
    } catch (e) {}
  }
  let swipes = [];
  try {
    if (curMsg && Array.isArray(curMsg.swipes) && curMsg.swipes.length) {
      swipes = curMsg.swipes.map((s) => String(s == null ? '' : s));
    }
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
    messages: ms.messages,
    raw: raw,
    charName: (() => { try { const c = getCtx(); return String((c && c.name1) || ''); } catch (e) { return ''; } })(),
    userName: (() => { try { const c = getCtx(); return String((c && c.name2) || ''); } catch (e) { return ''; } })(),
  };
}

/* ---- iframe 内桥接 shim ---- */
function buildBridgeShim(snapshot, snapJson) {
  const S = (snapJson || JSON.stringify(snapshot)).replace(/</g, '\\u003c');
  const shim = `(function(){
var S=${S};
var pending={},seq=0;
window.addEventListener("message",function(ev){var d=ev.data;if(!d||d.__stStatusDock!=="result")return;var p=pending[d.id];if(!p)return;delete pending[d.id];if(d.ok)p.resolve(d.result);else p.reject(new Error(d.error||"call failed"));});
function call(method,args){return new Promise(function(resolve,reject){var id="c"+(++seq);pending[id]={resolve:resolve,reject:reject};try{window.parent.postMessage({__stStatusDock:"call",id:id,method:method,args:args},"*");}catch(e){delete pending[id];reject(e);}});}
window.__stStatusDockSetSnapshot=function(n){S=n||{};};
function msgs(){return Array.isArray(S.messages)?S.messages:[];}
function chatLen(){return Number(S.chatLen||0)||msgs().length;}
function byId(id){var a=msgs();for(var i=0;i<a.length;i++){if(a[i].message_id===id)return a[i];}return null;}
function normId(v){if(v===undefined||v===null||v===""||v==="latest")return S.latestId;var n=Number(v);if(!isFinite(n))return S.latestId;if(n<0)n=chatLen()+n;return n;}
function msgVars(id){if(id===S.currentId)return S.latest||{};var m=byId(id);return (m&&m.data)||{};}
window.getVariables=function(opt){opt=opt||{};var t=opt.type||"chat";
if(t==="message")return msgVars(normId(opt.message_id));
if(t==="chat")return S.chat||{};
if(t==="global")return (S.globals&&S.globals.global)||{};
if(t==="character")return (S.globals&&S.globals.character)||{};
if(t==="script")return (S.globals&&S.globals.script)||{};
return S.all||{};};
window.getAllVariables=function(){return S.all||{};};
window.getCurrentMessageId=function(){return S.currentId;};
window.getLastMessageId=function(){return S.lastId;};
window.getChatMessages=function(arg,opt){opt=opt||{};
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
window.setChatMessages=function(list,opt){return call("setChatMessages",[list||[],opt||{}]).then(function(){return true;});};
window.triggerSlash=function(cmd){return call("triggerSlash",[String(cmd)]);};
window.waitGlobalInitialized=function(){return Promise.resolve();};
window.eventOn=function(){};window.eventRemoveListener=function(){};window.eventOnce=function(){};
window.replaceVariables=function(vars,opt){return call("replaceVariables",[vars||{},opt||{type:"chat"}]).then(function(){return true;});};
window.insertOrAssignVariables=function(vars,opt){return call("insertOrAssignVariables",[vars||{},opt||{type:"chat"}]).then(function(){return true;});};
window.updateVariablesWith=function(updater,opt){opt=opt||{type:"chat"};var cur;try{cur=window.getVariables(opt);}catch(e){cur={};}var res;try{res=updater(cur);}catch(e){return Promise.reject(e);}
if(res&&typeof res.then==="function")return res.then(function(nv){nv=nv||{};return call("replaceVariables",[nv,opt]).then(function(){return nv;});});
res=res||{};return call("replaceVariables",[res,opt]).then(function(){return res;});};
window.deleteVariable=function(key,opt){return call("deleteVariable",[String(key),opt||{type:"chat"}]).then(function(){return true;});};
window.Mvu={events:{VARIABLE_INITIALIZED:"mag_variable_initialized",VARIABLE_UPDATE_STARTED:"mag_variable_update_started",COMMAND_PARSED:"mag_command_parsed",VARIABLE_UPDATE_ENDED:"mag_variable_update_ended",BEFORE_MESSAGE_UPDATE:"mag_before_message_update"},
getMvuData:function(opt){return window.getVariables(opt||{type:"message",message_id:S.currentId});},
getCurrentMvuData:function(){return S.latest||{};},
parseMessage:function(text,old){return call("parseMessage",[String(text),old||window.Mvu.getMvuData({type:"message",message_id:S.currentId})]);},
replaceMvuData:function(data,opt){return call("replaceMvuData",[data||{},opt||{type:"message",message_id:S.currentId}]).then(function(){return true;});},
replaceCurrentMvuData:function(data){return window.Mvu.replaceMvuData(data,{type:"message",message_id:S.currentId});}};
window.toastr={info:function(m,t){call("toast",["info",String(m||"")]).catch(function(){});},success:function(m,t){call("toast",["success",String(m||"")]).catch(function(){});},warning:function(m,t){call("toast",["warning",String(m||"")]).catch(function(){});},error:function(m,t){call("toast",["error",String(m||"")]).catch(function(){});}};
window.SillyTavern={getContext:function(){return {name1:S.charName||"",name2:S.userName||"",chat:msgs().map(function(m){return {name:m.name,is_user:m.role==="user",is_system:m.role==="system",mes:m.message};})};}};
})();`;
  return '<script>' + shim + '<\/script>';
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
          afterWrite();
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
          if (res) afterWrite();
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
          afterWrite();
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
