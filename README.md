# ST-StatusDock · 通用状态栏侧边栏

单个酒馆助手脚本（热更新），**不绑定具体角色卡**：把任意角色卡的**正则型状态栏**从正文楼层抽出来，收进可拖拽的侧边栏/面板里显示。

## 入口

魔法棒菜单（扩展菜单）多出一项 **状态栏侧边栏** → 打开设置面板。

## 功能

- **状态栏来源**：自动扫描当前角色卡的显示层正则，按名字/内容推荐状态栏正则；勾选即用（可多选，面板里纵向堆叠）。首次运行会自动勾选推荐项。
- **隐藏正文里的原状态栏**：
  - 内联 HTML 状态栏（`div + style`）：保留原正则，自动解析根元素选择器并在正文里 CSS 隐藏；
  - 整页 HTML 状态栏（`<!DOCTYPE>/<html>`，酒馆助手会渲染成 iframe）或拿不到根选择器：停用原正则，并自动加一条「隐藏占位符」正则（`findRegex` → 空）；关闭/取消勾选时还原。
- **调出方式**：侧边栏（屏幕边缘可拖拽小标签，松手吸附左/右边缘，可拖到任意纵向位置，位置记忆）/ 斜杠命令（输入框发 `/状态栏`）。
- **面板尺寸**：窗口 / 全屏；面板宽度 300–620px。
- **侧边标签外观**：标签文字、图标（面板/星芒/菱形/三条/火花）、主题（跟随酒馆主题 / 星月夜·梵高 / 向日葵·梵高 / 睡莲·莫奈 / 春日杏花·莫奈 / 千里江山·青绿山水 / 水墨·宣纸朱印 / 穆夏·新艺术 / 蒙娜丽莎·晕涂 / 神奈川冲浪·浮世绘）。
- **渲染**：对最新一楼运行状态栏正则（支持捕获组与占位符），在隔离 iframe 里渲染；内置桥接 shim（`getVariables / getAllVariables / getChatMessages / setChatMessages / Mvu.getMvuData / triggerSlash / toastr / SillyTavern.getContext` 等）；双缓冲 iframe 更新，避免闪烁。
- **刷新**：监听新消息、编辑、swipe、删除、变量更新、切换聊天。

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
