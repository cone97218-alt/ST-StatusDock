# ST-StatusDock · 通用状态栏侧边栏

单个酒馆助手脚本（热更新），**不绑定具体角色卡**：把任意角色卡的**正则型状态栏**从正文楼层抽出来，收进可拖拽的侧边栏/面板里显示。

## 入口

魔法棒菜单（扩展菜单）多出一项 **状态栏侧边栏** → 打开设置面板。

## 功能

- **状态栏来源**：自动扫描当前角色卡的显示层正则，只推荐名字/模板明确像状态栏的正则（商店、地图、战斗、对话框等大段 HTML 模板不再被误推荐；旧版误勾选的会在升级后自动重选一次）；勾选即用（可多选，面板里纵向堆叠）。
- **来源自动勾选的时机**：只在**进入角色卡、确实读到本卡正则之后**才自动勾选推荐的状态栏正则（`sourcesAutoV` 版本号 3）；主界面启动或正则尚未加载时不会改动已选来源。本卡一个已选来源都没有（首次 / 切到另一张卡 / 旧版被误清空）时自动补选推荐项；旧版误选（把商店/地图/对话框等一起勾上）升级后重选一次。
- **按当前 swipe 渲染**：状态栏只显示当前正在看的那一条 swipe 的状态；模板是静态 HTML 时也会按「状态快照签名」（当前楼层 / swipe 的变量、正文、聊天记录）判断是否重建 iframe，切 swipe、重 roll、变量更新后不会停留在上一条 swipe 的状态。快照里的变量与酒馆助手消息 iframe 完全同源：`getVariables` / `getChatMessages` 直通宿主真实 API，`getAllVariables()` 每次实时按酒馆助手语义合并（global → character → chat → 第 0..当前楼各楼消息变量，当前楼取当前 swipe），**不再从聊天变量里剥离 `stat_data` / `display_data` 等键、也不再用消息变量去覆盖聊天变量**（数据即时更新类框架把最新值写在聊天变量里时，剥离会让状态栏永远读到空值/旧值）；`Mvu` 优先取宿主真实 MVU 接口，`TavernHelper` / `waitGlobalInitialized` / `getIframeName` 语义对齐消息 iframe。当前 swipe 没命中占位符、但同一楼其他 swipe 命中时，不再拿静态模板硬凑状态栏（避免把别的 swipe 的状态栏显示出来）；只有所有 swipe 都没命中占位符且模板不依赖捕获组时才按模板渲染。iframe 内 shim 的 `getVariables({type:'message'})` / `getChatMessages()`（含 `data`、`swipes`、`swipes_data`、区间与 `{{lastMessageId}}` 解析）/ `getAllVariables()` / `Mvu.getMvuData()` 均按酒馆助手语义对齐，并跟随当前 swipe。
- **只渲染状态栏本身**：对最新一楼执行正则时只取「命中占位符后被替换出来的那一段 HTML」（支持 `$1` 等捕获组展开），不会把占位符前面的正文文字带进面板；模板外层若包着 markdown 代码围栏（`---` + ```` ```html ````）会自动剥掉。正则仍跑在原始正文上（本身就要匹配 `<thinking>` 的正则不会被破坏）；模板用了捕获组（`$1` / `$&` 等）把正文带进输出时，渲染前会把思维链/推理块（`<thinking>`、`<think>`、`<reasoning>`、`<Interleaving>` 等成对标签块，以及 summary 写着思维链/思考/推理的 `<details>` 折叠块）和 MVU 变量更新指令块（`<UpdateVariable>…</UpdateVariable>`）整段去掉——它们本来就被卡片的显示正则藏起来，不该出现在侧边栏里。只删成对块、不截断未闭合标签，且 `<script>` / `<style>` 内部原样保留（状态栏脚本里写着 `'<thinking>'` 之类的字符串不会把后面的 HTML 截没）。
- **面板里读到的正则状态与酒馆一致**：为隐藏正文原状态栏而停用的卡片正则，在面板 iframe 里通过 `getTavernRegexes` / `SillyTavern.getContext()` / `getCharacter` 读到的仍是「启用」状态，脚本加的「状态栏侧边栏·隐藏·…」正则不可见——状态栏脚本检查「这张卡的局部正则是否启用」时不会误报（正文里该正则依然是停用/隐藏状态）；同时补齐了面板里常用的酒馆助手接口（`getTavernRegexes / getCharacter / getLorebookEntries / getPreset / substitudeMacros / formatAsTavernRegexedString` 等）经桥接转发。
- **隐藏正文里的原状态栏**：
  - 内联 HTML 状态栏（`div + style`）：保留原正则，自动解析根元素选择器并在正文里 CSS `display:none` 隐藏（直接移出文档流、不占位不重排），同时把只剩状态栏的空壳 `<p>` / `<pre>` 包裹块一起收掉；
  - 整页 HTML 状态栏（`<!DOCTYPE>/<html>`，酒馆助手会渲染成 iframe）或拿不到根选择器：停用原正则，并自动加一条「隐藏占位符」正则（`findRegex` → 空），正文里不留占位；关闭/取消勾选时还原。
- **多状态栏标签页**：同时勾选多个来源时，面板顶部变成一排简洁的胶囊标签页（当前项用主题强调色淡染 + 小圆点，可横向滑动、不带粗重分割条），点标签切换；当前 swipe 里没有命中占位符的来源直接不显示——不出提示、不占位、标签页里也不出现（只有一个来源有内容时不显示标签栏）。
- **手动刷新按钮**：面板右上角（收起箭头左侧）有刷新按钮，点一下强制重建当前标签页 iframe、重新读取最新变量（手动修正 MVU 变量后、或外部脚本改了变量没发事件时用）；iframe 内的 `getVariables / getChatMessages` 优先直通宿主真实 API（和酒馆聊天里的状态栏读到的完全一致，支持任意楼层变量与聊天变量手动修改），快照只作兜底。
- **变量状态栏可交互**：iframe 内对变量的修改会经桥接写回酒馆（`replaceVariables / updateVariablesWith / insertOrAssignVariables / deleteVariable / Mvu.replaceMvuData / Mvu.parseMessage / setChatMessages / triggerSlash`）；写回后**同步**把最新状态推给当前 iframe（不重建、不闪、不重排），状态栏自己的事件回调里读 `getVariables` 立刻就是新值；面板打开期间每 700ms 轻量比对一次「当前显示楼层」的变量签名，别的脚本/游戏直接写变量却没发任何事件时也会自动刷新。
- **实时变量链路（活对象 + 事件本地派发）**：状态栏 iframe 里的 `getVariables / getAllVariables / Mvu.getMvuData` 返回的是**活对象**——引用永不过期，宿主（MVU、酒馆变量面板、别的脚本）无论用 `replaceVariables` 换了整个对象引用还是在对象上原地改字段，最新值都会在几十毫秒内被原地灌进这个对象：① 面板 iframe 每 300ms 向宿主拉一次「变量变化日志」，宿主还会在 MVU 事件 / 消息事件 / 面板写入后主动叫醒所有面板；② 面板收到日志后在自己 iframe 的本地事件表里派发 `mag_variable_update_ended / mag_before_message_update / mag_variable_updated / mag_variable_update_started` 等事件（与酒馆页面里 MVU 的事件同名、同参数），只缓存 `Mvu.getMvuData()` 引用、只在这些事件里重读的状态栏也会立刻重渲染；③ 面板自己写变量（`replaceVariables / updateVariablesWith / Mvu.replaceMvuData` 等）写完后，宿主把新内容同步回所有面板的活对象并再派发一轮事件，多标签面板始终看到同一份最新值；④ 面板 iframe 里的 `eventOn / eventOnce / eventRemoveListener / eventEmit` 登记在本 iframe 的本地事件表（避免宿主事件与本地派发重复触发），并提供 `tavern_events` / `iframe_events` 常量表（含 MVU 六个事件名）；状态栏监听了别的酒馆事件（`MESSAGE_RECEIVED / MESSAGE_UPDATED / GENERATION_ENDED / mag_variable_update_started / 卡片自定义事件……`）时，宿主按事件名订阅并转发进变化日志，面板拉到后在本地照常派发（与酒馆页面里状态栏 iframe 收到的事件一致）；真实 MVU 事件原样转发（带真实参数，包括 `mag_variable_update_ended` 的更新前快照）；面板自己写变量（`replaceVariables / updateVariablesWith / Mvu.replaceMvuData`）不再合成 MVU 事件（酒馆页面里这些接口本来就不发事件），不会把状态栏刚点开的二级界面重渲染掉；面板里 `eventEmit` 除了本地派发，也会发到宿主事件总线（页面上的卡片脚本 / 其它 iframe 能收到），回声不会重复派发给自己；新加载的面板从「当前日志序号」开始拉，不会把历史事件重放一遍；重建/销毁 iframe 时自动清空旧监听，监听器不会越积越多。
- **调出方式**：侧边栏（屏幕边缘可拖拽小标签，松手吸附左/右边缘，可拖到任意纵向位置，位置记忆）/ 斜杠命令（输入框发 `/状态栏`）。标签点击带 12px 抖动容差：轻点时的轻微位移仍算点击、不会误触发拖动；即使 pointer 事件被其他脚本拦截，click 也能正常打开；真正拖动后才屏蔽随后的误触 click。 关闭方式：面板右上角圆形收起按钮（无底色，只留主题色箭头，左右停靠自动翻转）、**点面板外空白处**（侧边栏模式遮罩透明、不压暗聊天）、`Esc`、斜杠命令再次输入切换。标签的 pointer 事件会 `stopPropagation`，尽量不与翻页类插件冲突。
- **面板尺寸**：窗口 / 全屏；面板宽度 300–620px。
- **侧边标签外观**：标签文字（**按角色卡分别保存**，切换角色卡自动切换）、图标（12 个手绘线性 SVG：面板 / 书页 / 羽毛笔 / 星芒 / 火花 / 月牙 / 莲花 / 叶片 / 浪花 / 罗盘 / 菱形 / 三条）、主题（跟随酒馆主题 / 星月夜·梵高 / 向日葵·梵高 / 睡莲·莫奈 / 睡莲池·莫奈 / 春日杏花·莫奈 / 罂粟花田·莫奈 / 干草堆·夏末·莫奈 / 普尔维尔悬崖·莫奈 / 国会大厦·雾·莫奈 / 千里江山·青绿山水 / 穆夏·新艺术 / 神奈川冲浪·浮世绘）。配色从芝加哥艺术博物馆 / 维基共享的公有领域原作实际取色，并把原画裁切的小条（72×216，几 KB）内嵌为标签底纹，不依赖外链图床。
- **渲染**：对最新一楼运行状态栏正则（支持捕获组与占位符），在隔离 iframe 里渲染；内置桥接 shim（`getVariables / getAllVariables / getChatMessages / setChatMessages / replaceVariables / updateVariablesWith / insertOrAssignVariables / deleteVariable / Mvu.getMvuData / Mvu.parseMessage / triggerSlash / toastr / SillyTavern.getContext` 等）；iframe 文档与酒馆助手消息 iframe 对齐：显式 `<base href>`（相对路径图片/资源以酒馆地址解析）、`.char_avatar / .user_avatar` 头像背景图与 `getCharAvatarPath / getPersonaAvatarPath / getUserAvatarPath`、用到 FontAwesome 类名时补上同一份 CDN 样式；双缓冲 iframe 更新，避免闪烁。多标签时只渲染当前标签页，其余标签页切过去时才按最新快照渲染；面板关闭时只记脏标记、不重建 iframe，打开时再刷新。
- **生命周期与清理（纯事件驱动，无常驻定时器）**：只监听 `CHAT_CHANGED` / `CHAT_LOADED` / `CHARACTER_DELETED`、`visibilitychange` / `focus` / `popstate`、点击后的 220ms 防抖检查，以及 `pagehide` / `beforeunload`。在主界面不挂载任何界面；离开角色卡或切卡时只移除界面元素（标签、面板、遮罩、设置面板、菜单项、样式、iframe），**不反复删改正则**；被本脚本停用的原正则与自动添加的隐藏占位符正则按角色卡记录在本地，**只在关闭脚本 / 停用脚本 / 页面关闭时统一还原**；切回已应用过的卡不会重复写正则；启动时会还原上次异常退出遗留的其他卡改动。
- **设置面板**：墨色画廊风格卡片（深墨底 + 香槟金），顶栏底纹跟随当前所选主题的名画原画；不用原生下拉框——调出方式 / 面板尺寸是分段胶囊，12 个标签图标是 SVG 宫格，13 套主题是带真实画作缩略图的宫格（点选即换）；标签外观区有 1:1 实时预览（竖排标签 + 图标 + 主题底纹随输入/点选即时变化）、字数计数；面板宽高滑杆自绘；总开关关闭或切到斜杠命令模式时对应分区自动弱化提示；来源列表只增量更新勾选态不重建 DOM（零闪烁），带已选计数与「刷新」；打开 / 关闭为「卡片轻微上滑 + 独立遮罩层淡入淡出」，卡片本身始终保持不透明（不会出现半透明过渡帧 / 透明字体），首次挂载时折叠分区已处于收起态（不会先展开再收起）；Esc / 点遮罩关闭。\n- **勾选来源不卡顿**：勾选 / 取消来源只做轻量更新（隐藏 CSS、标签显隐立即生效），正则同步防抖 320ms 合并（连续勾选多个只触发一次正则更新，酒馆每次更新正则都会重排聊天）；来源列表不再因我们自己的 enabled 变化而重建 DOM，避免闪烁。
- **设置面板 · 日 / 夜切换**：顶栏右上角太阳 / 月亮按钮一键切换面板的夜间（墨色 + 香槟金）与日间（暖纸底 + 铜金）配色，顶栏名画底纹、缩略图、预览、控件全部联动，选择保存在本地。\n- **设置面板 · 分区折叠**：三个分区（状态栏来源 / 显示与调出 / 侧边标签外观）各有一条折叠条，点标题或右侧箭头（支持键盘 Enter / 空格）平滑展开收起；默认只展开「状态栏来源」，其余折叠成带摘要的折叠条（如「侧边栏 · 窗口 · 400px」「主题 · 星月夜」）；折叠状态持久化，刷新后保持。\n- **设置面板 · 无滚动条**：内容区不显示滚动条（`scrollbar-width: none` + 隐藏 webkit 滚动条），来源列表也不再内部滚动；内容超出时底部自动出现独立渐隐层提示（不用 CSS mask，仍可用滚轮 / 触摸滑动）。
- **刷新**：监听新消息、编辑、swipe、删除、变量更新、切换聊天，以及楼层重渲染事件（MVU 等变量引擎写完变量后会 `setChatMessages(refresh: affected)` 重渲染楼层，正文状态栏正是靠它刷新，面板同步跟进），另有 700ms 变量签名轮询兜底（显示中的楼层被删除 / 最新楼变化时也会立刻重建）。面板 iframe 内的楼层号以宿主当前实际显示为准（`getCurrentMessageId` / `getAllVariables` 实时向宿主查询，楼层刚被删除时越界的 `message_id` 会自动夹回合法楼层），旧 iframe 的过期快照不会把状态栏带回默认值。上述每个酒馆事件到来时都会先把宿主变量同步进活对象、叫醒所有面板 iframe，再按需重建。轮询比对的是**正在显示的那一楼**的快照签名：最新楼正在流式输出、面板回退显示的是往前某一楼时，正文每个 token 的变化都不会让已显示的状态栏重建（不再整块界面不停刷新）；最新楼一旦出现状态栏 / 变量更新，它就成为显示楼层，立刻切回。
- **状态栏展示增强（设置 → 显示与调出，默认关闭）**：「自动展开折叠内容」把状态栏里默认收起的 `<details>` 与 `aria-expanded="false"` 折叠头全部展开（iframe 内一次性小脚本，无轮询）；「解除固定高度限制」给 html/body 及 body 直接子容器去掉 height/max-height 限制并放开 overflow，让状态栏自然撑开、由侧边栏统一滚动（纯 CSS 注入，零 JS 开销）。两个开关只影响重建时的文档内容，文档缓存键已包含开关状态。两个增强都按「加载后 0~3.2 秒内多次执行 + MutationObserver 观察新增节点」的方式跑（并在首次运行后停止观察），所以状态栏内容异步注入（Vue 挂载、`$('body').load(...)`、`fetch` 渲染、折叠面板延迟出现）时同样生效；自动展开会记住用户自己点过的折叠项，不会反复替你展开；`[aria-expanded]` 折叠头的自动点击只在前几轮（约 1.2 秒内，内容刚渲染出来时）进行，后期出现的按钮多半是二级界面自己的开关，不替用户点。
- **打开即对齐、无内容不挡屏**：点开侧边栏时先用最新快照对齐来源与标签页（移除当前 swipe 已经没有的来源、切到正确标签页、把过期的旧 iframe 先藏起来），再滑入面板，不会先闪一下上一楼的旧内容；当前楼层 / swipe 没有任何可显示的状态栏时**不打开面板、不铺遮罩**（只轻提示「当前这一楼没有可显示的状态栏」），面板开着时状态栏消失也会自动收起，不会留下透明遮罩挡住酒馆点击。
- **相邻 swipe 预热**：空闲时（360ms 后）在后台把同楼相邻 swipe 的状态栏 iframe 预先渲染好，切到相邻 swipe 时直接换上、零加载等待；面板/来源/标签切换时缓存复用渲染结果与文档字符串。
- **零序列化热路径**：状态栏 iframe 不再内嵌整份快照 JSON（原本次次把 40 楼正文+变量序列化进 srcdoc、iframe 里再解析一遍）；快照改为零拷贝直读酒馆 ctx.chat/ctx.chatMetadata 的对象引用，同源注入 `__sdState` 供 iframe 同步读取，切换 swipe 只需刷新引用；文档字符串按 HTML 缓存，静态模板（无脚本/不读变量）在变量更新时完全不重建 iframe；
- **流畅度**：切 swipe / 编辑 / 删除后 30ms 内刷新（生成结束、变量更新 120ms）；新状态栏 DOM 一就绪（DOMContentLoaded 下一帧，不等图片字体）就与旧内容交换，旧内容一直保留到交换瞬间，不闪不跳；交换前先量好高度、同源 iframe 用 ResizeObserver 贴合异步渲染后的高度；关闭面板不重建 iframe、多标签只渲染当前标签。侧边栏用 `translate3d` + 缓动曲线滑入滑出、标签/遮罩透明度过渡、窗口模式缩放淡入；打开时先滑出缓存内容、动画结束后再双缓冲静默刷新（首次打开延后一帧构建）；标签拖拽用 rAF 节流；切换主题/图标/文字/宽度不触发正则同步与整页重排，宽度滑块只改 CSS 变量。

## 目录

- `src/`：源码（按文件名顺序拼接进同一个 IIFE）
- `scripts/build.mjs`：拼包 → `node --check` → 生成 `dist/st-status-dock.js` 与 `dist/version.json`
- `loader/loader.js`：热更新 Loader（GitHub raw / jsDelivr 镜像 + 本地缓存 + 手动刷新）
- `dist/`：构建产物（入库）

## 使用

1. 酒馆助手 → 脚本 → 新建脚本，粘贴 `loader/loader.js` 全部内容，保存并启用。
2. 魔法棒菜单 →「状态栏侧边栏」→ 勾选状态栏来源、调外观。

## 发布

```bash
node scripts/build.mjs
git add -A && git commit -m "feat: xxx (v0.x.x)" && git push
```
