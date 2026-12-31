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
#st-status-dock-tab[data-theme="poppy"], #st-status-dock-pane[data-theme="poppy"] { --sd-bg: linear-gradient(165deg,rgba(12,22,40,.18),rgba(14,26,44,.42)), url("data:image/jpeg;base64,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") center/cover no-repeat; --sd-fg: #f6f3ec; --sd-border: rgba(242,201,184,.55); --sd-accent: #f2c9b8; --sd-inner: rgba(220,232,255,.25); --sd-shadow: 2px 4px 16px rgba(8,16,30,.5); --sd-shadow-right: -2px 4px 16px rgba(8,16,30,.5); --sd-close-bg: rgba(18,30,48,.92); }
/* 干草堆·夏末：暖灰 + 麦秸金 + 暮棕 */
#st-status-dock-tab[data-theme="wheat"], #st-status-dock-pane[data-theme="wheat"] { --sd-bg: linear-gradient(165deg,rgba(26,18,10,.20),rgba(34,24,14,.44)), url("data:image/jpeg;base64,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") center/cover no-repeat; --sd-fg: #f7f1e3; --sd-border: rgba(233,216,178,.55); --sd-accent: #e9d8b2; --sd-inner: rgba(255,244,220,.25); --sd-shadow: 2px 4px 16px rgba(20,14,8,.5); --sd-shadow-right: -2px 4px 16px rgba(20,14,8,.5); --sd-close-bg: rgba(40,30,18,.92); }
/* 普尔维尔悬崖：海天蓝 + 草坡橄榄 + 亮白 */
#st-status-dock-tab[data-theme="cliffwalk"], #st-status-dock-pane[data-theme="cliffwalk"] { --sd-bg: linear-gradient(165deg,rgba(10,22,38,.16),rgba(12,26,44,.40)), url("data:image/jpeg;base64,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") center/cover no-repeat; --sd-fg: #f4f7fb; --sd-border: rgba(240,226,194,.55); --sd-accent: #f0e2c2; --sd-inner: rgba(214,232,255,.25); --sd-shadow: 2px 4px 16px rgba(8,16,30,.5); --sd-shadow-right: -2px 4px 16px rgba(8,16,30,.5); --sd-close-bg: rgba(18,32,50,.92); }
/* 国会大厦·雾：泰晤士雾蓝 + 淡紫灰 + 暖米 */
#st-status-dock-tab[data-theme="parliament"], #st-status-dock-pane[data-theme="parliament"] { --sd-bg: linear-gradient(165deg,rgba(14,22,34,.18),rgba(18,28,42,.44)), url("data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgwKCA0MCwwPDg0QFCIWFBISFCkdHxgiMSszMjArLy42PE1CNjlJOi4vQ1xESVBSV1dXNEFfZl5UZU1VV1P/2wBDAQ4PDxQSFCcWFidTNy83U1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1NTU1P/wAARCADYAEgDASIAAhEBAxEB/8QAGQAAAwEBAQAAAAAAAAAAAAAAAAECAwQF/8QAKhAAAgIBAwMEAQQDAAAAAAAAAAECESEDEjFBUWEEE3GBMiIjM0KRobH/xAAYAQADAQEAAAAAAAAAAAAAAAABAgMABP/EAB4RAQEBAAMBAAMBAAAAAAAAAAABEQISIUEiMVET/9oADAMBAAIRAxEAPwD0lm7eStNKMnb5GtsujdCat0sBa/xo3jFCuV54Jqly6FKTapGkhOtGpOlzizLl80axhip8DlGCeF9DtjJSt4Kf+y46dvOCdVRglnJsCRF7cMBLOQNTY6knHCVsGpNZRptp8qgbbtVgWHc1Pc8/QN08Vkt7VOryTuSdJUMmdvm02DimrkyqVdkhS4+DMy1NbauTFT3LdJ4v6FqJtY/LojJuTxf0U67Ebzsrp3qrwBhHOKYG6SN/pyetKSj8mOpq1By6LkHdW3yZalexNPoiMmL265463ua9q68lPVrWl4RxaepslbCWrcpPJbqjOfj0Iam6OPs6otPTR5fpZNo747lpRXUSzKpxuxGptvNUYSgnOkq80dFXyJRzdDTwLGUYbb7AayVcAHQxq5KqMdbHp5vwVd8Mn1FezJeBPp5+q8h22LhvI0+RPqWjmdPopXJqz0YyVHmejf7h6NpITnPyV4XxW5t+B3gzbfQW5rDeAGabgMXK+9AYcE5NVJYf/SdV3pyfdC30s9hzkvakuqQPoz9PNi7sclligEmV+ub419JjWR6LeLZ53pF+7Z6HKyLyvqnCeDdge1yV9BWqLi6XImqRLi1SQHRUZxtuKa80AnY+OCu+RajXtSfgd5xwRq405fA5N8cUGEmJPANlfrn+Oj0rrUXwdc5Vi+Ti9M7mjXWl+78E+U9V43OOujdTV9SrT60cz1Vvi2w0tXdrS7CyU3aV3uO1JNZAFP8ARlbo9gAORwOVV5dF638Uq7GOo6kqzk0n/FfgckuuBMa/ESYXkriLo9N+aovX/kbMtCW2SZeq7k2Ts9Pv44TSwytHGo+CFwVDEsmrcf69LQnSrlPoBjCSUaT4QE+ro7xwKXUbm6fYnCWBtF3HtYNNMdFyVsaX6g6xQVMsK6BdIH7C00wtpq2R0Y021kFjTkr3ZbssCUvsBcPCTG3Ykqqi6HIhLllpY8h1G+wWIT8i6gzAXTgaofKFVs2tioK1jkAj4AQ57B7ehVjF7U2RFBxZWRP4GlDqzp9CkiqDAdDqiq5DoU1ayQ67g1pDpqIEN9G2wBo46Wq7kN0bURqRvhAiljO/JNj+hWGQBWeS1HFkxyzdOocGtxpNYv5Fh9hyy7ol0DLW8S6XkAaAGtj0HprozOcEur/ybW/kynXcWK2OefaiHFd2W1zyTVspKlTgqNk248EQWTX+uFjwLaaRhKjOsmknbFFZV4G9kL9ZtAbuMK/ICC2OnLfZkTj5NWkZaifKwEaycelohIvN5Ck+oyVOCt9jVLomKKpK0n9lwSb4f0Lp5GbgS410On23V8kySj/UNrSOZxh2sBztyAUzrcMXwjGad4ABNo2MpeCFV5AAwldEIJq03Z06HP4pP5AAWnkXq9rOecU+WAGlauaeOF9AADwmv//Z") center/cover no-repeat; --sd-fg: #eef2f6; --sd-border: rgba(230,213,184,.55); --sd-accent: #e6d5b8; --sd-inner: rgba(206,224,244,.25); --sd-shadow: 2px 4px 16px rgba(8,14,24,.5); --sd-shadow-right: -2px 4px 16px rgba(8,14,24,.5); --sd-close-bg: rgba(22,34,50,.92); }
/* 千里江山：泥金 + 石青 + 石绿 */
#st-status-dock-tab[data-theme="qianli"], #st-status-dock-pane[data-theme="qianli"] { --sd-bg: linear-gradient(165deg,rgba(8,16,16,.22),rgba(10,20,20,.44)), url("data:image/jpeg;base64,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") center/cover no-repeat; --sd-fg: #f4edda; --sd-border: rgba(226,201,136,.6); --sd-accent: #e2c988; --sd-inner: rgba(200,230,220,.22); --sd-shadow: 2px 4px 16px rgba(6,16,16,.5); --sd-shadow-right: -2px 4px 16px rgba(6,16,16,.5); --sd-close-bg: rgba(12,26,26,.92); }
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
