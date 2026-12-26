/* ================= 设置面板（魔法棒菜单单入口） =================
   视觉：墨色画廊卡片（深墨底 + 香槟金 + 名画底纹），与侧边标签同一套主题语言；
   交互：无原生下拉框 —— 分段胶囊 / 图标宫格 / 画作主题缩略图宫格 / 实时标签预览。 */
const PANEL_ICON = {
  mark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.8l3 6.2 6.2 3-6.2 3-3 6.2-3-6.2-6.2-3 6.2-3z"/><path d="M12 8.2l1.5 3.8 3.8 1.5-3.8 1.5-1.5 3.8-1.5-3.8-3.8-1.5 3.8-1.5z" fill="currentColor" stroke="none" opacity=".55"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" aria-hidden="true"><path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/></svg>',
  refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.2v4.2h-4.2"/></svg>',
  update: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v11"/><path d="M7.5 10.8L12 15.3l4.5-4.5"/><path d="M5 19.5h14"/></svg>',
};
const PANEL_CHECK_URI = "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12' fill='none' stroke='%23241a0a' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M2.4 6.4l2.4 2.4 4.8-5.4'/%3E%3C/svg%3E\")";

const PANEL_CSS = `
#st-status-dock-panel { position: fixed; inset: 0; z-index: 2147483600; display: flex; align-items: center; justify-content: center; padding: 12px; box-sizing: border-box; background: rgba(6,7,10,.62); -webkit-backdrop-filter: blur(3px); backdrop-filter: blur(3px); font-family: "Noto Serif SC","Songti SC","PingFang SC","Microsoft YaHei",serif; opacity: 0; visibility: hidden; pointer-events: none; transition: opacity .2s ease, visibility .2s ease; }
#st-status-dock-panel.show { opacity: 1; visibility: visible; pointer-events: auto; }
#st-status-dock-panel * { box-sizing: border-box; }
#st-status-dock-panel .st-sd-card { width: min(100%, 460px); max-height: 90vh; max-height: 90dvh; display: flex; flex-direction: column; overflow: hidden; background: linear-gradient(180deg,#1c1f26 0%,#14161b 100%); color: #ece6d8; border: 1px solid rgba(226,185,111,.32); border-radius: 18px; box-shadow: 0 28px 80px rgba(0,0,0,.66), 0 0 0 1px rgba(0,0,0,.55), inset 0 1px 0 rgba(255,255,255,.07); transform: translateY(14px) scale(.965); opacity: .5; transition: transform .26s cubic-bezier(.22,.61,.36,1), opacity .22s ease; }
#st-status-dock-panel.show .st-sd-card { transform: none; opacity: 1; }

/* ---- 顶栏：跟随当前主题的名画底纹 ---- */
#st-status-dock-panel .st-sd-head { position: relative; flex: 0 0 auto; display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 14px 15px 13px; background: radial-gradient(130% 150% at 100% 0%, rgba(226,185,111,.22), rgba(226,185,111,0) 58%), linear-gradient(100deg, rgba(10,11,15,.9) 0%, rgba(10,11,15,.62) 48%, rgba(10,11,15,.26) 100%), var(--sd-bg, #1b1e25); background-color: #15171c; border-bottom: 1px solid rgba(226,185,111,.3); color: #f7f2e6; overflow: hidden; }
#st-status-dock-panel .st-sd-head-main { display: flex; align-items: center; gap: 11px; min-width: 0; }
#st-status-dock-panel .st-sd-mark { flex: 0 0 34px; width: 34px; height: 34px; border-radius: 50%; display: inline-flex; align-items: center; justify-content: center; color: #f0d29b; background: rgba(0,0,0,.38); border: 1px solid rgba(226,185,111,.55); box-shadow: inset 0 1px 0 rgba(255,255,255,.12), 0 2px 8px rgba(0,0,0,.35); }
#st-status-dock-panel .st-sd-mark svg { width: 18px; height: 18px; display: block; }
#st-status-dock-panel .st-sd-title { font-size: 16px; font-weight: 700; letter-spacing: 2px; line-height: 1.25; text-shadow: 0 1px 3px rgba(0,0,0,.45); }
#st-status-dock-panel .st-sd-sub { margin-top: 3px; font-family: ui-monospace,Consolas,"PingFang SC",monospace; font-size: 10.5px; letter-spacing: .6px; color: rgba(247,242,230,.68); }
#st-status-dock-panel .st-sd-x { flex: 0 0 32px; width: 32px; height: 32px; padding: 0; border-radius: 50%; border: 1px solid rgba(255,255,255,.2); background: rgba(0,0,0,.34); color: #f7f2e6; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; transition: background .16s ease, color .16s ease, border-color .16s ease, transform .12s ease; }
#st-status-dock-panel .st-sd-x svg { width: 15px; height: 15px; display: block; }
#st-status-dock-panel .st-sd-x:hover { background: #e6c07b; border-color: #e6c07b; color: #241a0a; }
#st-status-dock-panel .st-sd-x:active { transform: scale(.92); }

/* ---- 滚动区 ---- */
#st-status-dock-panel .st-sd-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; padding: 12px 13px 6px; scrollbar-width: thin; scrollbar-color: rgba(226,185,111,.38) transparent; }
#st-status-dock-panel .st-sd-body::-webkit-scrollbar { width: 6px; }
#st-status-dock-panel .st-sd-body::-webkit-scrollbar-thumb { background: rgba(226,185,111,.34); border-radius: 999px; }
#st-status-dock-panel .st-sd-body::-webkit-scrollbar-track { background: transparent; }

/* ---- 总开关 ---- */
#st-status-dock-panel .st-sd-hero { display: flex; align-items: center; gap: 12px; padding: 12px 13px; margin-bottom: 10px; border-radius: 13px; background: linear-gradient(135deg, rgba(226,185,111,.16), rgba(226,185,111,.04) 70%); border: 1px solid rgba(226,185,111,.26); }
#st-status-dock-panel .st-sd-info { flex: 1 1 auto; min-width: 0; }
#st-status-dock-panel .st-sd-name { font-size: 13.5px; font-weight: 700; color: #f3ead6; letter-spacing: .5px; }
#st-status-dock-panel .st-sd-name.sm { font-size: 12.5px; }
#st-status-dock-panel .st-sd-desc { margin-top: 3px; font-family: system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif; font-size: 11.5px; line-height: 1.6; color: #9b9383; }

/* ---- 分区 ---- */
#st-status-dock-panel .st-sd-sections { transition: opacity .22s ease, filter .22s ease; }
#st-status-dock-panel .st-sd-sections.is-off { opacity: .4; filter: grayscale(.5); pointer-events: none; }
#st-status-dock-panel .st-sd-sec { margin-bottom: 10px; padding: 12px 13px 13px; border-radius: 13px; background: rgba(255,255,255,.032); border: 1px solid rgba(255,255,255,.07); }
#st-status-dock-panel .st-sd-sec-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 9px; }
#st-status-dock-panel .st-sd-sec-title { display: flex; align-items: center; gap: 7px; font-size: 13px; font-weight: 700; letter-spacing: 1.4px; color: #f0d6a2; }
#st-status-dock-panel .st-sd-dot { flex: 0 0 6px; width: 6px; height: 6px; transform: rotate(45deg); background: linear-gradient(135deg,#f4d9a4,#c9973f); box-shadow: 0 0 7px rgba(226,185,111,.6); }
#st-status-dock-panel .st-sd-chip { font-family: system-ui,-apple-system,"PingFang SC",sans-serif; padding: 1px 8px; border-radius: 999px; font-size: 10.5px; font-weight: 600; letter-spacing: .3px; color: #f0d6a4; background: rgba(226,185,111,.13); border: 1px solid rgba(226,185,111,.3); white-space: nowrap; }
#st-status-dock-panel .st-sd-chip.muted { color: #9b9383; background: rgba(255,255,255,.05); border-color: rgba(255,255,255,.12); }

/* ---- 开关 ---- */
#st-status-dock-panel .st-sd-sw { position: relative; flex: 0 0 44px; width: 44px; height: 25px; border-radius: 999px; border: 1px solid rgba(255,255,255,.16); background: rgba(255,255,255,.09); cursor: pointer; padding: 0; transition: background .2s ease, border-color .2s ease; }
#st-status-dock-panel .st-sd-sw::after { content: ""; position: absolute; top: 2px; left: 2px; width: 19px; height: 19px; border-radius: 50%; background: #f4efe2; box-shadow: 0 2px 5px rgba(0,0,0,.45); transition: transform .22s cubic-bezier(.3,1.3,.5,1), background .2s ease; }
#st-status-dock-panel .st-sd-sw.on { background: linear-gradient(180deg,#edd09a,#c9973f); border-color: #e2b96f; }
#st-status-dock-panel .st-sd-sw.on::after { transform: translateX(19px); background: #241a0a; }

/* ---- 行 / 字段 ---- */
#st-status-dock-panel .st-sd-row { display: flex; align-items: center; gap: 12px; }
#st-status-dock-panel .st-sd-field { margin-top: 10px; }
#st-status-dock-panel .st-sd-row + .st-sd-field, #st-status-dock-panel .st-sd-field + .st-sd-field { margin-top: 12px; }
#st-status-dock-panel .st-sd-label { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; font-size: 12.5px; font-weight: 700; letter-spacing: .6px; color: #e9e0cc; margin-bottom: 6px; }
#st-status-dock-panel .st-sd-label b { font-family: ui-monospace,Consolas,monospace; font-size: 12px; font-weight: 600; color: #f0d29b; }
#st-status-dock-panel .st-sd-sub2 { font-family: system-ui,-apple-system,"PingFang SC",sans-serif; font-size: 10.5px; font-weight: 400; letter-spacing: 0; color: #8f8777; }
#st-status-dock-panel .st-sd-hint { margin-top: 7px; font-family: system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif; font-size: 11px; line-height: 1.7; color: #938b7b; }
#st-status-dock-panel .st-sd-hint b { color: #ecd3a2; font-weight: 600; }
#st-status-dock-panel .st-sd-grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 14px; align-items: end; }

/* ---- 分段胶囊 ---- */
#st-status-dock-panel .st-sd-seg { display: inline-flex; padding: 3px; gap: 2px; border-radius: 999px; background: rgba(0,0,0,.3); border: 1px solid rgba(255,255,255,.08); }
#st-status-dock-panel .st-sd-seg .st-sd-opt { border: 0; background: transparent; color: #b5ac9a; font: inherit; font-size: 12.5px; letter-spacing: .5px; padding: 5px 15px; border-radius: 999px; cursor: pointer; transition: color .15s ease, background .18s ease, box-shadow .18s ease; }
#st-status-dock-panel .st-sd-seg .st-sd-opt:hover { color: #f1e8d4; }
#st-status-dock-panel .st-sd-seg .st-sd-opt.on { background: linear-gradient(180deg,#efd49f,#d0a257); color: #241a0a; font-weight: 700; box-shadow: 0 2px 7px rgba(0,0,0,.38); }

/* ---- 滑杆 ---- */
#st-status-dock-panel input[type=range].st-sd-range { -webkit-appearance: none; appearance: none; width: 100%; height: 22px; margin: 0; background: transparent; cursor: pointer; --fill: 33%; }
#st-status-dock-panel input[type=range].st-sd-range::-webkit-slider-runnable-track { height: 4px; border-radius: 999px; background: linear-gradient(90deg, #e6c07b 0%, #c9973f var(--fill), rgba(255,255,255,.14) var(--fill)); }
#st-status-dock-panel input[type=range].st-sd-range::-webkit-slider-thumb { -webkit-appearance: none; width: 16px; height: 16px; margin-top: -6px; border-radius: 50%; background: #f8f2e4; border: 2px solid #d9ae63; box-shadow: 0 2px 6px rgba(0,0,0,.5); transition: transform .12s ease; }
#st-status-dock-panel input[type=range].st-sd-range:active::-webkit-slider-thumb { transform: scale(1.14); }
#st-status-dock-panel input[type=range].st-sd-range::-moz-range-track { height: 4px; border-radius: 999px; background: rgba(255,255,255,.14); }
#st-status-dock-panel input[type=range].st-sd-range::-moz-range-progress { height: 4px; border-radius: 999px; background: linear-gradient(90deg,#e6c07b,#c9973f); }
#st-status-dock-panel input[type=range].st-sd-range::-moz-range-thumb { width: 14px; height: 14px; border-radius: 50%; background: #f8f2e4; border: 2px solid #d9ae63; box-shadow: 0 2px 6px rgba(0,0,0,.5); }

/* ---- 文本输入 ---- */
#st-status-dock-panel .st-sd-inp-wrap { position: relative; }
#st-status-dock-panel input[type=text] { width: 100%; height: 36px; border-radius: 10px; border: 1px solid rgba(255,255,255,.11); background: rgba(0,0,0,.28); color: #f5efe2; font-family: system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif; font-size: 13px; padding: 0 46px 0 11px; outline: none; transition: border-color .15s ease, box-shadow .15s ease, background .15s ease; }
#st-status-dock-panel input[type=text]::placeholder { color: #6f695c; }
#st-status-dock-panel input[type=text]:hover { border-color: rgba(226,185,111,.4); }
#st-status-dock-panel input[type=text]:focus { border-color: rgba(226,185,111,.78); background: rgba(0,0,0,.36); box-shadow: 0 0 0 3px rgba(226,185,111,.16); }
#st-status-dock-panel .st-sd-counter { position: absolute; right: 11px; top: 50%; transform: translateY(-50%); font-family: ui-monospace,Consolas,monospace; font-size: 10.5px; color: #7d7667; pointer-events: none; }

/* ---- 来源列表 ---- */
#st-status-dock-panel .st-sd-src-list { display: flex; flex-direction: column; gap: 6px; max-height: 196px; overflow-y: auto; overscroll-behavior: contain; padding-right: 2px; scrollbar-width: thin; scrollbar-color: rgba(226,185,111,.34) transparent; }
#st-status-dock-panel .st-sd-src-list::-webkit-scrollbar { width: 5px; }
#st-status-dock-panel .st-sd-src-list::-webkit-scrollbar-thumb { background: rgba(226,185,111,.32); border-radius: 999px; }
#st-status-dock-panel .st-sd-src { display: flex; align-items: flex-start; gap: 9px; padding: 9px 10px; border-radius: 10px; border: 1px solid rgba(255,255,255,.075); background: rgba(255,255,255,.028); cursor: pointer; transition: border-color .15s ease, background .15s ease; -webkit-tap-highlight-color: transparent; }
#st-status-dock-panel .st-sd-src:hover { border-color: rgba(226,185,111,.36); background: rgba(226,185,111,.055); }
#st-status-dock-panel .st-sd-src.on { border-color: rgba(226,185,111,.52); background: rgba(226,185,111,.095); }
#st-status-dock-panel .st-sd-cb { -webkit-appearance: none; appearance: none; margin: 1px 0 0; flex: 0 0 18px; width: 18px; height: 18px; border-radius: 5px; border: 1.5px solid rgba(226,185,111,.48); background-color: rgba(0,0,0,.32); background-position: center; background-repeat: no-repeat; background-size: 11px 11px; cursor: pointer; transition: background-color .15s ease, border-color .15s ease; }
#st-status-dock-panel .st-sd-cb:checked { background-color: #e6c07b; border-color: #e6c07b; background-image: ${PANEL_CHECK_URI}; }
#st-status-dock-panel .st-sd-src-main { flex: 1 1 auto; min-width: 0; }
#st-status-dock-panel .st-sd-src-name { display: block; font-size: 12.5px; font-weight: 700; color: #f0ebdf; line-height: 1.45; word-break: break-all; }
#st-status-dock-panel .st-sd-src-meta { display: block; margin-top: 2px; font-family: system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif; font-size: 11px; color: #948c7c; line-height: 1.55; word-break: break-all; }
#st-status-dock-panel .st-sd-tag { display: inline-block; margin-left: 5px; padding: 0 6px; border-radius: 999px; font-family: system-ui,-apple-system,"PingFang SC",sans-serif; font-size: 10px; font-weight: 500; vertical-align: 1px; border: 1px solid rgba(255,255,255,.16); color: #9b9383; }
#st-status-dock-panel .st-sd-tag.auto { border-color: rgba(226,185,111,.55); color: #f0d29b; background: rgba(226,185,111,.13); }
#st-status-dock-panel .st-sd-src.on .st-sd-tag.off { display: none; }
#st-status-dock-panel .st-sd-empty { padding: 12px 10px; border-radius: 10px; border: 1px dashed rgba(255,255,255,.14); font-family: system-ui,-apple-system,"PingFang SC",sans-serif; font-size: 11.5px; color: #948c7c; line-height: 1.65; }

/* ---- 小按钮 ---- */
#st-status-dock-panel .st-sd-ghost { display: inline-flex; align-items: center; gap: 4px; border: 1px solid rgba(226,185,111,.32); background: rgba(226,185,111,.08); color: #efd3a0; border-radius: 999px; padding: 3px 10px 3px 8px; font-family: system-ui,-apple-system,"PingFang SC",sans-serif; font-size: 11px; letter-spacing: .3px; cursor: pointer; transition: background .15s ease, border-color .15s ease, color .15s ease; }
#st-status-dock-panel .st-sd-ghost svg { width: 12px; height: 12px; display: block; }
#st-status-dock-panel .st-sd-ghost:hover { background: rgba(226,185,111,.2); border-color: rgba(226,185,111,.6); color: #fbe8c4; }
#st-status-dock-panel .st-sd-ghost:active { transform: scale(.97); }

/* ---- 标签外观：实时预览 ---- */
#st-status-dock-panel .st-sd-look { margin-bottom: 11px; padding: 10px 12px; border-radius: 12px; background: radial-gradient(120% 150% at 0% 50%, rgba(226,185,111,.12), rgba(226,185,111,0) 62%), rgba(0,0,0,.26); border: 1px solid rgba(255,255,255,.065); }
#st-status-dock-panel .st-sd-pv-wrap { display: flex; align-items: center; gap: 14px; }
#st-status-dock-panel .st-sd-pv-edge { flex: 0 0 56px; width: 56px; min-height: 128px; display: flex; align-items: center; border-radius: 10px; background: linear-gradient(90deg, rgba(0,0,0,.55), rgba(0,0,0,.06)); border: 1px solid rgba(255,255,255,.055); overflow: hidden; }
#st-status-dock-panel .st-sd-pv-tab { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; width: 32px; padding: 11px 0 13px; margin: 8px 0; border-radius: 0 12px 12px 0; border: 1px solid var(--sd-border, rgba(255,255,255,.28)); border-left: 0; background: var(--sd-bg, rgba(28,30,34,.92)); color: var(--sd-fg, #ececec); box-shadow: var(--sd-shadow, 2px 4px 12px rgba(0,0,0,.4)), inset 0 1px 0 var(--sd-inner, rgba(255,255,255,.16)); transition: color .25s ease, border-color .25s ease; }
#st-status-dock-panel .st-sd-pv-ico { display: flex; align-items: center; justify-content: center; width: 16px; height: 16px; color: var(--sd-accent, #e6c07b); filter: drop-shadow(0 1px 1px rgba(0,0,0,.25)); }
#st-status-dock-panel .st-sd-pv-ico svg { width: 16px; height: 16px; display: block; }
#st-status-dock-panel .st-sd-pv-label { display: block; writing-mode: vertical-rl; text-orientation: upright; font-family: "Noto Serif SC","Songti SC",serif; font-size: 12px; line-height: 1; letter-spacing: 2.5px; text-align: center; font-weight: 600; text-shadow: var(--sd-text-shadow, 0 1px 2px rgba(0,0,0,.25)); word-break: break-all; }
#st-status-dock-panel .st-sd-pv-txt { font-size: 12px; line-height: 1.55; color: #e9e2d2; letter-spacing: .4px; }
#st-status-dock-panel .st-sd-pv-txt span { display: block; margin-top: 3px; font-family: system-ui,-apple-system,"PingFang SC",sans-serif; font-size: 11px; letter-spacing: 0; color: #948c7c; }

/* ---- 图标宫格 ---- */
#st-status-dock-panel .st-sd-icon-grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; }
#st-status-dock-panel .st-sd-icon-opt { display: flex; align-items: center; justify-content: center; height: 44px; padding: 0; border-radius: 10px; border: 1px solid rgba(255,255,255,.08); background: rgba(255,255,255,.035); color: #b8af9d; cursor: pointer; transition: color .15s ease, background .15s ease, border-color .15s ease, transform .12s ease; -webkit-tap-highlight-color: transparent; }
#st-status-dock-panel .st-sd-icon-opt:hover { color: #f2e7cf; border-color: rgba(226,185,111,.4); background: rgba(226,185,111,.09); }
#st-status-dock-panel .st-sd-icon-opt:active { transform: scale(.95); }
#st-status-dock-panel .st-sd-icon-opt.on { color: #241a0a; border-color: #e6c07b; background: linear-gradient(180deg,#efd49f,#d0a257); box-shadow: 0 3px 10px rgba(0,0,0,.38); }
#st-status-dock-panel .st-sd-ic { display: block; width: 20px; height: 20px; }
#st-status-dock-panel .st-sd-ic svg { display: block; width: 20px; height: 20px; }

/* ---- 主题宫格：真实画作缩略图 ---- */
#st-status-dock-panel .st-sd-theme-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px 7px; }
#st-status-dock-panel .st-sd-theme-opt { display: flex; flex-direction: column; align-items: stretch; gap: 3px; padding: 0; border: 0; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; min-width: 0; -webkit-tap-highlight-color: transparent; }
#st-status-dock-panel .st-sd-theme-opt.is-auto { grid-column: 1 / -1; }
#st-status-dock-panel .st-sd-sw-art { position: relative; display: block; height: 50px; border-radius: 9px; background: var(--sd-bg, #2a2e37); border: 1px solid rgba(255,255,255,.13); box-shadow: inset 0 0 0 1px rgba(0,0,0,.22); transition: transform .16s ease, box-shadow .18s ease, border-color .16s ease; }
#st-status-dock-panel .st-sd-theme-opt:hover .st-sd-sw-art { transform: translateY(-1.5px); border-color: rgba(255,255,255,.3); }
#st-status-dock-panel .st-sd-theme-opt:active .st-sd-sw-art { transform: scale(.97); }
#st-status-dock-panel .st-sd-theme-opt.on .st-sd-sw-art { border-color: transparent; box-shadow: 0 0 0 2px #15171c, 0 0 0 3.5px #e6c07b, 0 6px 14px rgba(0,0,0,.42); }
#st-status-dock-panel .st-sd-theme-opt.on .st-sd-sw-art::after { content: ""; position: absolute; top: 4px; right: 4px; width: 16px; height: 16px; border-radius: 50%; background: #e6c07b ${PANEL_CHECK_URI} center/10px 10px no-repeat; box-shadow: 0 1px 4px rgba(0,0,0,.55); }
#st-status-dock-panel .st-sd-sw-auto { display: flex; flex-direction: column; justify-content: center; gap: 2px; height: 46px; padding: 0 13px; border-radius: 9px; background: linear-gradient(110deg, rgba(0,0,0,0) 38%, var(--sd-accent, #e6c07b) 170%), var(--sd-bg, #2a303b); background-color: #20242c; border: 1px solid rgba(255,255,255,.13); transition: box-shadow .18s ease, border-color .16s ease; }
#st-status-dock-panel .st-sd-theme-opt:hover .st-sd-sw-auto { border-color: rgba(255,255,255,.3); }
#st-status-dock-panel .st-sd-theme-opt.on .st-sd-sw-auto { border-color: transparent; box-shadow: 0 0 0 2px #15171c, 0 0 0 3.5px #e6c07b, 0 6px 14px rgba(0,0,0,.42); }
#st-status-dock-panel .st-sd-sw-auto-t { font-size: 12.5px; font-weight: 700; letter-spacing: 1px; color: #f6f1e4; text-shadow: 0 1px 3px rgba(0,0,0,.55); }
#st-status-dock-panel .st-sd-sw-auto-s { font-family: system-ui,-apple-system,"PingFang SC",sans-serif; font-size: 10.5px; letter-spacing: 0; color: rgba(246,241,228,.72); text-shadow: 0 1px 2px rgba(0,0,0,.5); }
#st-status-dock-panel .st-sd-sw-name { display: block; margin-top: 2px; font-size: 11.5px; font-weight: 600; line-height: 1.35; color: #e6dfcf; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#st-status-dock-panel .st-sd-sw-sub { display: block; font-family: system-ui,-apple-system,"PingFang SC",sans-serif; font-size: 10px; line-height: 1.3; color: #867f70; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#st-status-dock-panel .st-sd-theme-opt.on .st-sd-sw-name { color: #f3cf8a; }
#st-status-dock-panel .st-sd-theme-opt.on .st-sd-sw-sub { color: #b9a37c; }

/* ---- 外观区在斜杠命令模式下的弱化 ---- */
#st-status-dock-panel .st-sd-sec.is-dim .st-sd-look, #st-status-dock-panel .st-sd-sec.is-dim .st-sd-field, #st-status-dock-panel .st-sd-sec.is-dim .st-sd-hint { opacity: .64; transition: opacity .2s ease; }

/* ---- 底栏 ---- */
#st-status-dock-panel .st-sd-foot { flex: 0 0 auto; display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 11px 13px 12px; border-top: 1px solid rgba(255,255,255,.07); background: rgba(0,0,0,.24); }
#st-status-dock-panel .st-sd-foot-note { font-family: system-ui,-apple-system,"PingFang SC",sans-serif; font-size: 10.5px; color: #80796b; letter-spacing: .2px; }
#st-status-dock-panel .st-sd-foot-btns { display: flex; align-items: center; gap: 8px; }
#st-status-dock-panel .st-sd-btn { display: inline-flex; align-items: center; gap: 5px; border: 1px solid rgba(255,255,255,.15); background: rgba(255,255,255,.06); color: #e9e3d5; border-radius: 999px; padding: 7px 15px; font: inherit; font-size: 12.5px; letter-spacing: .5px; cursor: pointer; transition: background .15s ease, border-color .15s ease, color .15s ease, transform .12s ease, filter .15s ease; }
#st-status-dock-panel .st-sd-btn svg { width: 13px; height: 13px; display: block; }
#st-status-dock-panel .st-sd-btn:hover { background: rgba(255,255,255,.11); border-color: rgba(255,255,255,.26); }
#st-status-dock-panel .st-sd-btn:active { transform: scale(.97); }
#st-status-dock-panel .st-sd-btn.primary { background: linear-gradient(180deg,#f0d5a0,#d0a257); border-color: #e6c07b; color: #241a0a; font-weight: 700; padding: 7px 22px; letter-spacing: 1.5px; box-shadow: 0 4px 14px rgba(0,0,0,.38), inset 0 1px 0 rgba(255,255,255,.4); }
#st-status-dock-panel .st-sd-btn.primary:hover { filter: brightness(1.06); background: linear-gradient(180deg,#f4dcab,#d4a75d); }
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
  return cands.map((c) => [c.name, c.suggested ? 1 : 0, c.enabled ? 1 : 0, c.len, c.selector || '', c.strategy || '', c.fullDoc ? 1 : 0, c.findHasGroups ? 1 : 0].join('~')).join('|');
}

/* 只同步勾选态与计数，不重建 DOM —— 点选来源时零闪烁 */
function updateSourceSelectionUi() {
  if (!panelEl) return;
  const sel = settings.sources || [];
  let picked = 0;
  panelEl.querySelectorAll('#st-sd-src-list .st-sd-src').forEach((row) => {
    const cb = row.querySelector('input[data-src]');
    const name = cb ? cb.getAttribute('data-src') : '';
    const on = sel.indexOf(name) >= 0;
    if (on) picked++;
    row.classList.toggle('on', on);
    if (cb && cb.checked !== on) cb.checked = on;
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

function syncPanel() {
  if (!panelEl) return;
  const theme = settings.theme || 'auto';
  const iconId = TAB_ICONS[settings.tabIcon] ? settings.tabIcon : 'panel';
  const label = currentTabLabel();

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

  const cmdMode = settings.mode === 'command';
  const look = panelEl.querySelector('#st-sd-sec-look');
  if (look) look.classList.toggle('is-dim', cmdMode);
  const lookNote = panelEl.querySelector('#st-sd-look-note');
  if (lookNote) {
    lookNote.textContent = cmdMode ? '斜杠命令模式 · 不显示标签' : '实时预览';
    lookNote.classList.toggle('muted', cmdMode);
  }
  const modeHint = panelEl.querySelector('#st-sd-mode-hint');
  if (modeHint && modeHint.getAttribute('data-mode') !== settings.mode) {
    modeHint.setAttribute('data-mode', settings.mode);
    modeHint.innerHTML = cmdMode
      ? '斜杠命令：在输入框发 <b>/状态栏</b> 调出 / 收起面板，屏幕上不显示侧边标签。'
      : '侧边栏：屏幕边缘的可拖拽小标签（默认贴左隐藏，点一下展开；可拖到左 / 右边缘，松手自动吸附）。';
  }

  updateSourceSelectionUi();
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

function ensurePanel() {
  if (panelEl && panelEl.isConnected) return panelEl;
  const el = hostDoc.createElement('div');
  el.id = 'st-status-dock-panel';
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
        '<button type="button" class="st-sd-x" data-act="close" aria-label="关闭">' + PANEL_ICON.close + '</button>' +
      '</div>' +
      '<div class="st-sd-body">' +
        '<div class="st-sd-hero">' +
          '<div class="st-sd-info"><div class="st-sd-name">启用状态栏侧边栏</div><div class="st-sd-desc">把角色卡里的正则型状态栏从正文楼层抽出来，收进可拖拽的侧边栏 / 面板里显示。</div></div>' +
          '<button type="button" class="st-sd-sw" data-key="enabled" role="switch" aria-label="启用状态栏侧边栏"></button>' +
        '</div>' +
        '<div class="st-sd-sections" id="st-sd-sections">' +
          '<section class="st-sd-sec">' +
            '<div class="st-sd-sec-head">' +
              '<div class="st-sd-sec-title"><i class="st-sd-dot"></i>状态栏来源<span class="st-sd-chip" id="st-sd-src-count">已选 0 / 0</span></div>' +
              '<button type="button" class="st-sd-ghost" data-act="refresh-src" title="重新扫描当前角色卡的正则">' + PANEL_ICON.refresh + '刷新</button>' +
            '</div>' +
            '<div class="st-sd-src-list" id="st-sd-src-list"></div>' +
            '<div class="st-sd-hint">自动推荐名字 / 内容像状态栏的正则；勾选多个时在面板里纵向堆叠显示。<b>整页 HTML</b> 会停用原正则并加一条隐藏占位符正则；<b>内联 HTML</b> 保留原正则，只在正文里用 CSS 隐藏。</div>' +
          '</section>' +
          '<section class="st-sd-sec">' +
            '<div class="st-sd-sec-head"><div class="st-sd-sec-title"><i class="st-sd-dot"></i>显示与调出</div></div>' +
            '<div class="st-sd-row">' +
              '<div class="st-sd-info"><div class="st-sd-name sm">隐藏正文里的原状态栏</div><div class="st-sd-desc">关闭后正文里原来的状态栏照常显示（侧边栏仍会渲染）。</div></div>' +
              '<button type="button" class="st-sd-sw" data-key="hideInChat" role="switch" aria-label="隐藏正文里的原状态栏"></button>' +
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
          '</section>' +
          '<section class="st-sd-sec" id="st-sd-sec-look">' +
            '<div class="st-sd-sec-head">' +
              '<div class="st-sd-sec-title"><i class="st-sd-dot"></i>侧边标签外观</div>' +
              '<span class="st-sd-chip" id="st-sd-look-note">实时预览</span>' +
            '</div>' +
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
          '</section>' +
        '</div>' +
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
    const btn = t && t.closest ? t.closest('[data-act]') : null;
    if (!btn) return;
    const act = btn.getAttribute('data-act');
    if (act === 'close') closePanel();
    else if (act === 'update') doCheckUpdate(btn);
    else if (act === 'refresh-src') {
      renderSourceList(true);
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
      updateSourceSelectionUi();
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
      return;
    }
    if (t.id === 'st-sd-tab-label') {
      const v = String(t.value || '').slice(0, 10);
      const cnt = el.querySelector('#st-sd-label-count');
      if (cnt) cnt.textContent = v.length + '/10';
      setCurrentTabLabel(v);
      applyLook();
      return;
    }
  });

  (hostDoc.body || hostDoc.documentElement).appendChild(el);
  panelEl = el;
  srcListSig = '';
  try {
    hostDoc.addEventListener('keydown', onPanelKey, true);
  } catch (e) {}
  return el;
}

function openPanel() {
  ensurePanel();
  renderSourceList(true);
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
