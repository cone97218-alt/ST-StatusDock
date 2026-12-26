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
