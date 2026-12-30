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
