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
