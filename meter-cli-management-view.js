'use strict';
// Generated from src/renderer/cli-console*.{html,css,js}
exports.managementMarkup = "<div id=\"unlock\" class=\"cx-unlock\" hidden>\n  <div class=\"cx-unlock-hero\" aria-hidden=\"true\">\n    <div class=\"cx-unlock-hero-copy\">\n      <div class=\"cx-eyebrow bar\" style=\"margin-bottom:12px\">AGY CONTROL PLANE</div>\n      <h2>账号、额度与调度<br>尽在掌控</h2>\n      <p>实时监测 agy CLI 多账号配额余量与消耗趋势，自动巡检刷新并在忙碌时智能预约切换。</p>\n    </div>\n  </div>\n  <div class=\"cx-unlock-form-wrap\">\n    <form id=\"unlock-form\" class=\"cx-unlock-card\" autocomplete=\"off\">\n      <div class=\"row\" style=\"gap:10px\">\n        <span class=\"sidebar-brand-logo\" aria-hidden=\"true\">AG</span>\n        <strong style=\"font-size:15px\">agy CLI 管理台</strong>\n      </div>\n      <div>\n        <h1>输入访问密钥</h1>\n        <p style=\"margin-top:6px\">密钥仅保存在当前浏览器会话中，通过请求头鉴权。</p>\n      </div>\n      <div class=\"cx-field\">\n        <label for=\"unlock-key\">管理密钥</label>\n        <input id=\"unlock-key\" class=\"cx-input\" type=\"password\" autocomplete=\"current-password\" placeholder=\"服务启动时显示的访问密钥\" required>\n      </div>\n      <p id=\"unlock-error\" class=\"cx-error-text\" role=\"alert\" hidden></p>\n      <button class=\"cx-btn primary lg block\" type=\"submit\">连接管理台</button>\n    </form>\n  </div>\n</div>\n\n<div id=\"app\" class=\"app-shell\" data-collapsed=\"false\" data-open=\"false\">\n  <header class=\"main-header\">\n    <div class=\"mobile-sidebar-actions\">\n      <button id=\"mobile-menu-btn\" class=\"hdr-btn\" type=\"button\" aria-label=\"展开导航\">\n        <svg viewBox=\"0 0 24 24\"><path d=\"M4 7h16M4 12h16M4 17h16\"/></svg>\n      </button>\n    </div>\n\n    <button id=\"sidebar-toggle-edge\" class=\"sidebar-toggle-floating\" type=\"button\" aria-label=\"收起或展开侧边栏\" title=\"收起/展开侧栏\">\n      <svg viewBox=\"0 0 24 24\"><path d=\"m14 18-6-6 6-6\"/></svg>\n    </button>\n\n    <div class=\"header-actions\">\n      <span id=\"live\" class=\"hdr-live\" data-state=\"busy\" title=\"实时推送连接状态\"><i></i><span id=\"live-text\">连接中</span></span>\n      <span class=\"hdr-sep\" aria-hidden=\"true\"></span>\n      <button id=\"palette-btn\" class=\"hdr-btn\" type=\"button\" aria-label=\"快速搜索 (Ctrl+K)\" title=\"命令面板 (Ctrl+K)\">\n        <svg viewBox=\"0 0 24 24\"><circle cx=\"11\" cy=\"11\" r=\"6.5\"/><path d=\"m16 16 4 4\"/></svg>\n      </button>\n      <button id=\"hdr-refresh-btn\" class=\"hdr-btn\" type=\"button\" aria-label=\"刷新当前数据\" title=\"刷新数据\">\n        <svg viewBox=\"0 0 24 24\"><path d=\"M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8\"/><path d=\"M21 3v5h-5\"/></svg>\n      </button>\n      <div id=\"theme-menu\" class=\"theme-menu\">\n        <button id=\"theme-toggle\" class=\"hdr-btn\" type=\"button\" aria-label=\"切换主题\" aria-haspopup=\"true\" aria-expanded=\"false\" title=\"主题方案\">\n          <svg id=\"theme-icon\" viewBox=\"0 0 24 24\"><circle cx=\"12\" cy=\"12\" r=\"4\"/></svg>\n        </button>\n        <div id=\"theme-popover\" class=\"theme-menu-popover\" role=\"menu\" hidden>\n          <button type=\"button\" class=\"theme-card\" data-theme-pick=\"light\" role=\"menuitemradio\">\n            <div class=\"theme-card-preview\" style=\"background:#efece5\">\n              <div class=\"theme-card-sidebar\" style=\"background:#e8e5dd\"></div>\n              <div class=\"theme-card-content\" style=\"background:#fbfaf6\">\n                <div class=\"theme-card-line\" style=\"background:#0e3f66\"></div>\n                <div class=\"theme-card-line short\" style=\"background:#cdc8bc\"></div>\n              </div>\n            </div>\n            <span class=\"theme-card-label\">羊皮纸</span>\n          </button>\n          <button type=\"button\" class=\"theme-card\" data-theme-pick=\"white\" role=\"menuitemradio\">\n            <div class=\"theme-card-preview\" style=\"background:#ffffff\">\n              <div class=\"theme-card-sidebar\" style=\"background:#f5f5f5\"></div>\n              <div class=\"theme-card-content\" style=\"background:#ffffff\">\n                <div class=\"theme-card-line\" style=\"background:#0e3f66\"></div>\n                <div class=\"theme-card-line short\" style=\"background:#d9d9d9\"></div>\n              </div>\n            </div>\n            <span class=\"theme-card-label\">纯白</span>\n          </button>\n          <button type=\"button\" class=\"theme-card\" data-theme-pick=\"dark\" role=\"menuitemradio\">\n            <div class=\"theme-card-preview\" style=\"background:#151412\">\n              <div class=\"theme-card-sidebar\" style=\"background:#0a0b0d\"></div>\n              <div class=\"theme-card-content\" style=\"background:#16171b\">\n                <div class=\"theme-card-line\" style=\"background:#5fa8de\"></div>\n                <div class=\"theme-card-line short\" style=\"background:#383a44\"></div>\n              </div>\n            </div>\n            <span class=\"theme-card-label\">墨色深色</span>\n          </button>\n        </div>\n      </div>\n    </div>\n  </header>\n\n  <div class=\"main-body\">\n    <aside id=\"sidebar\" class=\"sidebar\" aria-label=\"主导航\">\n      <div class=\"sidebar-header\">\n        <a href=\"#overview\" class=\"sidebar-brand\">\n          <span class=\"sidebar-brand-logo\" aria-hidden=\"true\">AG</span>\n          <span class=\"sidebar-brand-text\">\n            <span class=\"sidebar-brand-title\">agy 管理台</span>\n            <span class=\"sidebar-brand-sub\">CLI Control Center</span>\n          </span>\n        </a>\n      </div>\n\n      <nav id=\"nav\" class=\"nav-section\">\n        <div class=\"nav-group\">\n          <div class=\"nav-group-label\">监控</div>\n          <a class=\"nav-item\" href=\"#overview\" data-nav=\"overview\" title=\"总览\">\n            <span class=\"nav-icon\"><svg viewBox=\"0 0 24 24\"><rect x=\"3\" y=\"3\" width=\"7\" height=\"9\" rx=\"1.5\"/><rect x=\"14\" y=\"3\" width=\"7\" height=\"5\" rx=\"1.5\"/><rect x=\"14\" y=\"12\" width=\"7\" height=\"9\" rx=\"1.5\"/><rect x=\"3\" y=\"16\" width=\"7\" height=\"5\" rx=\"1.5\"/></svg></span>\n            <span class=\"nav-label\">总览</span>\n            <span id=\"nav-badge-overview\" class=\"nav-badge warn\" hidden></span>\n          </a>\n          <a class=\"nav-item\" href=\"#logs\" data-nav=\"logs\" title=\"实时日志\">\n            <span class=\"nav-icon\"><svg viewBox=\"0 0 24 24\"><path d=\"M4 6h16M4 12h16M4 18h10\"/></svg></span>\n            <span class=\"nav-label\">实时日志</span>\n            <span id=\"nav-badge-logs\" class=\"nav-badge\" hidden></span>\n          </a>\n        </div>\n\n        <div class=\"nav-group-divider\"></div>\n        <div class=\"nav-group\">\n          <div class=\"nav-group-label\">凭证与调度</div>\n          <a class=\"nav-item\" href=\"#accounts\" data-nav=\"accounts\" title=\"账号凭据\">\n            <span class=\"nav-icon\"><svg viewBox=\"0 0 24 24\"><path d=\"M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2\"/><circle cx=\"9\" cy=\"7\" r=\"4\"/><path d=\"M22 21v-2a4 4 0 0 0-3-3.87\"/><path d=\"M16 3.13a4 4 0 0 1 0 7.75\"/></svg></span>\n            <span class=\"nav-label\">账号凭据</span>\n            <span id=\"nav-badge-accounts\" class=\"nav-badge\" hidden></span>\n          </a>\n          <a class=\"nav-item\" href=\"#routing\" data-nav=\"routing\" title=\"路由调度\">\n            <span class=\"nav-icon\"><svg viewBox=\"0 0 24 24\"><circle cx=\"6\" cy=\"6\" r=\"3\"/><circle cx=\"18\" cy=\"18\" r=\"3\"/><path d=\"M13 6h3a2 2 0 0 1 2 2v7\"/><path d=\"M6 9v12\"/></svg></span>\n            <span class=\"nav-label\">路由调度</span>\n            <span id=\"nav-badge-routing\" class=\"nav-badge warn\" hidden></span>\n          </a>\n        </div>\n\n        <div class=\"nav-group-divider\"></div>\n        <div class=\"nav-group\">\n          <div class=\"nav-group-label\">洞察</div>\n          <a class=\"nav-item\" href=\"#usage\" data-nav=\"usage\" title=\"用量分析\">\n            <span class=\"nav-icon\"><svg viewBox=\"0 0 24 24\"><path d=\"M3 3v18h18\"/><path d=\"M18 17V9M13 17V5M8 17v-3\"/></svg></span>\n            <span class=\"nav-label\">用量分析</span>\n          </a>\n          <a class=\"nav-item\" href=\"#sessions\" data-nav=\"sessions\" title=\"会话监控\">\n            <span class=\"nav-icon\"><svg viewBox=\"0 0 24 24\"><path d=\"M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z\"/></svg></span>\n            <span class=\"nav-label\">会话监控</span>\n            <span id=\"nav-badge-sessions\" class=\"nav-badge live\" hidden></span>\n          </a>\n        </div>\n\n        <div class=\"nav-group-divider\"></div>\n        <div class=\"nav-group\">\n          <div class=\"nav-group-label\">管理</div>\n          <a class=\"nav-item\" href=\"#models\" data-nav=\"models\" title=\"配置管理\">\n            <span class=\"nav-icon\"><svg viewBox=\"0 0 24 24\"><path d=\"M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/></svg></span>\n            <span class=\"nav-label\">配置管理</span>\n          </a>\n          <a class=\"nav-item\" href=\"#system\" data-nav=\"system\" title=\"系统状态\">\n            <span class=\"nav-icon\"><svg viewBox=\"0 0 24 24\"><rect x=\"2\" y=\"3\" width=\"20\" height=\"14\" rx=\"2\"/><path d=\"M8 21h8M12 17v4\"/></svg></span>\n            <span class=\"nav-label\">系统状态</span>\n            <span id=\"nav-badge-system\" class=\"nav-badge warn\" hidden></span>\n          </a>\n        </div>\n      </nav>\n\n      <div class=\"sidebar-foot\">\n        <button id=\"me-card\" class=\"sidebar-account\" type=\"button\" title=\"当前登录账号\">\n          <span id=\"me-avatar\" class=\"cx-avatar sm active\">·</span>\n          <span class=\"sidebar-account-info\">\n            <strong id=\"me-email\">正在读取…</strong>\n            <span id=\"me-sub\">—</span>\n          </span>\n        </button>\n      </div>\n    </aside>\n\n    <div id=\"nav-scrim\" class=\"cx-scrim\" hidden></div>\n\n    <div id=\"scroller\" class=\"content\">\n      <main id=\"main\" class=\"main-content\">\n        <section id=\"page-overview\" class=\"cx-page\" data-page-view=\"overview\" aria-label=\"总览\"></section>\n        <section id=\"page-logs\" class=\"cx-page\" data-page-view=\"logs\" aria-label=\"实时日志\"></section>\n        <section id=\"page-accounts\" class=\"cx-page\" data-page-view=\"accounts\" aria-label=\"账号管理与切换\"></section>\n        <section id=\"page-routing\" class=\"cx-page\" data-page-view=\"routing\" aria-label=\"路由调度\"></section>\n        <section id=\"page-usage\" class=\"cx-page\" data-page-view=\"usage\" aria-label=\"用量分析\"></section>\n        <section id=\"page-sessions\" class=\"cx-page\" data-page-view=\"sessions\" aria-label=\"会话监控\"></section>\n        <section id=\"page-models\" class=\"cx-page\" data-page-view=\"models\" aria-label=\"配置管理\"></section>\n        <section id=\"page-system\" class=\"cx-page\" data-page-view=\"system\" aria-label=\"系统状态\"></section>\n      </main>\n    </div>\n  </div>\n</div>\n\n<div id=\"drawer-scrim\" class=\"cx-scrim\" hidden></div>\n<aside id=\"drawer\" class=\"cx-drawer\" role=\"dialog\" aria-modal=\"true\" aria-hidden=\"true\" aria-labelledby=\"drawer-title\">\n  <div class=\"cx-drawer-head\">\n    <div class=\"grow\">\n      <span id=\"drawer-eyebrow\" class=\"cx-eyebrow\"></span>\n      <h2 id=\"drawer-title\"></h2>\n    </div>\n    <button id=\"drawer-close\" class=\"cx-icon-btn\" type=\"button\" aria-label=\"关闭\">\n      <svg viewBox=\"0 0 24 24\"><path d=\"M18 6 6 18M6 6l12 12\"/></svg>\n    </button>\n  </div>\n  <div id=\"drawer-body\" class=\"cx-drawer-body\"></div>\n  <div id=\"drawer-foot\" class=\"cx-drawer-foot\" hidden></div>\n</aside>\n\n<dialog id=\"dialog\" class=\"cx-dialog\" aria-labelledby=\"dialog-title\">\n  <div class=\"cx-dialog-head\">\n    <h2 id=\"dialog-title\"></h2>\n    <button id=\"dialog-close\" class=\"cx-icon-btn\" type=\"button\" aria-label=\"关闭\">\n      <svg viewBox=\"0 0 24 24\"><path d=\"M18 6 6 18M6 6l12 12\"/></svg>\n    </button>\n  </div>\n  <div id=\"dialog-body\" class=\"cx-dialog-body\"></div>\n</dialog>\n\n<dialog id=\"confirm-dialog\" class=\"cx-dialog sm\" aria-labelledby=\"confirm-title\">\n  <div class=\"cx-dialog-head\"><h2 id=\"confirm-title\">确认操作</h2></div>\n  <div class=\"cx-dialog-body\">\n    <p id=\"confirm-message\" class=\"cx-confirm-msg\"></p>\n    <pre id=\"confirm-detail\" class=\"cx-confirm-detail\" hidden></pre>\n    <div class=\"cx-dialog-actions\">\n      <button id=\"confirm-cancel\" class=\"cx-btn\" type=\"button\">取消</button>\n      <button id=\"confirm-ok\" class=\"cx-btn primary\" type=\"button\">确认</button>\n    </div>\n  </div>\n</dialog>\n\n<div id=\"floatbar-host\"></div>\n<div id=\"toasts\" class=\"cx-toasts\" aria-live=\"polite\"></div>\n";
exports.managementStyles = "/* ==========================================================================\n   agy CLI 管理台 · 视觉与组件系统\n   骨白羊皮纸 / 纯白 / 墨色深色三套主题 · 普鲁士蓝强调 · 翡翠绿活态流量\n   ========================================================================== */\n\n/* 1. 浅色主题（默认）：骨白羊皮纸 + 普鲁士蓝 */\n:root,\n:root[data-theme=\"light\"] {\n  color-scheme: light;\n  --bg-secondary: #efece5;\n  --bg-primary: #fbfaf6;\n  --bg-tertiary: #e9e6de;\n  --bg-hover: #e3dfd6;\n  --bg-quinary: #f5f3ee;\n  --bg-error-light: rgba(196, 58, 44, 0.08);\n  --sidebar-bg: #e8e5dd;\n  --floating-surface: #ffffff;\n  --floating-shadow: 0 12px 28px rgb(22 22 26 / 0.12);\n\n  --text-primary: #16161a;\n  --text-secondary: #4d4c52;\n  --text-tertiary: #6a6970;\n  --text-quaternary: #a09ea4;\n  --text-muted: var(--text-tertiary);\n\n  --border-color: #e0dcd2;\n  --border-primary: #cdc8bc;\n  --border-hover: #bdb7aa;\n\n  --primary-color: #0e3f66;\n  --primary-hover: #15507f;\n  --primary-active: #0a3051;\n  --primary-solid: #0e3f66;\n  --primary-solid-hover: #15507f;\n  --primary-contrast: #ffffff;\n\n  --success-color: #1b7d52;\n  --quota-medium-color: #e0aa14;\n  --warning-color: #b45309;\n  --error-color: #c43a2c;\n  --danger-color: var(--error-color);\n\n  --warning-bg: rgba(180, 83, 9, 0.1);\n  --warning-border: rgba(180, 83, 9, 0.32);\n  --warning-text: #8a4005;\n\n  --success-badge-bg: rgba(27, 125, 82, 0.1);\n  --success-badge-text: #165f3f;\n  --success-badge-border: rgba(27, 125, 82, 0.32);\n\n  --failure-badge-bg: rgba(196, 58, 44, 0.1);\n  --failure-badge-text: #9e2e22;\n  --failure-badge-border: rgba(196, 58, 44, 0.32);\n\n  --count-badge-bg: color-mix(in srgb, var(--primary-color) 10%, transparent);\n  --count-badge-text: var(--primary-color);\n\n  --primary-8: color-mix(in srgb, var(--primary-color) 8%, transparent);\n  --primary-10: color-mix(in srgb, var(--primary-color) 10%, transparent);\n  --primary-30: color-mix(in srgb, var(--primary-color) 30%, transparent);\n  --amber-color: #d97706;\n  --amber-text: #92400e;\n  --amber-10: color-mix(in srgb, var(--amber-color) 10%, transparent);\n  --amber-30: color-mix(in srgb, var(--amber-color) 30%, transparent);\n  --destructive-10: color-mix(in srgb, var(--error-color) 10%, transparent);\n  --destructive-30: color-mix(in srgb, var(--error-color) 30%, transparent);\n\n  --shadow: 0 1px 2px 0 rgb(22 22 26 / 0.05);\n  --shadow-lg: 0 10px 20px -4px rgb(22 22 26 / 0.1);\n\n  --glass-blur: 12px;\n  --glass-backdrop-filter: blur(var(--glass-blur));\n  --glass-bg: color-mix(in srgb, var(--bg-primary) 82%, transparent);\n  --glass-bg-secondary: color-mix(in srgb, var(--bg-secondary) 82%, transparent);\n  --glass-border: color-mix(in srgb, var(--border-color) 60%, transparent);\n\n  --viz-success: #10b981;\n  --viz-failure: #c65746;\n\n  --ease-out-strong: cubic-bezier(0.23, 1, 0.32, 1);\n  --dur-press: 160ms;\n  --dur-hover: 200ms;\n}\n\n/* 2. 纯白主题 */\n:root[data-theme=\"white\"] {\n  color-scheme: light;\n  --bg-secondary: #ffffff;\n  --bg-primary: #ffffff;\n  --bg-tertiary: #f5f5f5;\n  --bg-hover: #efefef;\n  --bg-quinary: #ffffff;\n  --bg-error-light: rgba(196, 58, 44, 0.07);\n  --sidebar-bg: #ffffff;\n  --floating-surface: #ffffff;\n  --floating-shadow: 0 12px 28px rgb(22 22 26 / 0.1);\n\n  --border-color: #e6e6e6;\n  --border-primary: #d9d9d9;\n  --border-hover: #c6c6c6;\n  --shadow: 0 1px 2px 0 rgb(22 22 26 / 0.06);\n}\n\n/* 3. 深色主题：墨色底 + 深普鲁士蓝 */\n:root[data-theme=\"dark\"] {\n  color-scheme: dark;\n  --bg-secondary: #151412;\n  --bg-primary: #16171b;\n  --bg-tertiary: #1f2025;\n  --bg-hover: #26272e;\n  --bg-quinary: #121317;\n  --bg-error-light: rgba(238, 106, 88, 0.14);\n  --sidebar-bg: #0a0b0d;\n  --floating-surface: #1f2026;\n  --floating-shadow: 0 14px 32px rgba(0, 0, 0, 0.5);\n\n  --text-primary: #eeeef2;\n  --text-secondary: #adaeb8;\n  --text-tertiary: #858794;\n  --text-quaternary: #565865;\n  --text-muted: var(--text-tertiary);\n\n  --border-color: #2a2b32;\n  --border-primary: #383a44;\n  --border-hover: #4a4d59;\n\n  --primary-color: #5fa8de;\n  --primary-hover: #7bbbe8;\n  --primary-active: #9ccbee;\n  --primary-solid: #1d5f8f;\n  --primary-solid-hover: #246ea4;\n  --primary-contrast: #f1f7fc;\n\n  --success-color: #3fb67f;\n  --quota-medium-color: #ffd862;\n  --warning-color: #eda93a;\n  --error-color: #ee6a58;\n  --danger-color: var(--error-color);\n\n  --warning-bg: rgba(237, 169, 58, 0.14);\n  --warning-border: rgba(237, 169, 58, 0.4);\n  --warning-text: #f4c473;\n\n  --success-badge-bg: rgba(63, 182, 127, 0.14);\n  --success-badge-text: #73d0a4;\n  --success-badge-border: rgba(63, 182, 127, 0.4);\n\n  --failure-badge-bg: rgba(238, 106, 88, 0.16);\n  --failure-badge-text: #f59a8c;\n  --failure-badge-border: rgba(238, 106, 88, 0.42);\n\n  --count-badge-bg: color-mix(in srgb, var(--primary-color) 18%, transparent);\n  --count-badge-text: var(--primary-active);\n\n  --primary-8: color-mix(in srgb, var(--primary-color) 8%, transparent);\n  --primary-10: color-mix(in srgb, var(--primary-color) 10%, transparent);\n  --primary-30: color-mix(in srgb, var(--primary-color) 30%, transparent);\n  --amber-color: #f59e0b;\n  --amber-text: #fcd34d;\n  --amber-10: color-mix(in srgb, var(--amber-color) 14%, transparent);\n  --amber-30: color-mix(in srgb, var(--amber-color) 38%, transparent);\n  --destructive-10: color-mix(in srgb, var(--error-color) 14%, transparent);\n  --destructive-30: color-mix(in srgb, var(--error-color) 38%, transparent);\n\n  --shadow: 0 1px 3px 0 rgb(0 0 0 / 0.35);\n  --shadow-lg: 0 10px 20px -4px rgb(0 0 0 / 0.4);\n  --glass-border: color-mix(in srgb, var(--border-color) 55%, transparent);\n\n  --viz-success: #0fae78;\n  --viz-failure: #cf4b3a;\n}\n\n:root {\n  --font-sans: -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, \"PingFang SC\", \"Hiragino Sans GB\", \"Noto Sans CJK SC\", \"Microsoft YaHei\", sans-serif;\n  --font-mono: ui-monospace, \"SF Mono\", \"Cascadia Mono\", \"JetBrains Mono\", Menlo, Consolas, monospace;\n  --radius-sm: 4px;\n  --radius-md: 8px;\n  --radius-lg: 12px;\n  --radius-xl: 16px;\n  --radius-full: 9999px;\n  --header-height: 76px;\n  --shell-gutter: 24px;\n  --sidebar-panel-width: 216px;\n  --sidebar-collapsed-width: 60px;\n  --sidebar-active-width: var(--sidebar-panel-width);\n  --floating-control-size: 36px;\n  --content-center-x: calc(var(--sidebar-active-width) + (100vw - var(--sidebar-active-width)) / 2);\n}\n\n/* 基础重置 */\n*, *::before, *::after { box-sizing: border-box; }\n[hidden] { display: none !important; }\nhtml, body { margin: 0; height: 100%; }\nbody {\n  background: var(--bg-secondary);\n  color: var(--text-primary);\n  font: 14px/1.5 var(--font-sans);\n  -webkit-font-smoothing: antialiased;\n  text-rendering: optimizeLegibility;\n  overflow: hidden;\n}\nh1, h2, h3, h4, p { margin: 0; }\nbutton, input, select, textarea { font: inherit; color: inherit; }\nbutton { cursor: pointer; }\na { color: inherit; }\ncode, .mono { font-family: var(--font-mono); font-size: 0.92em; }\n.num { font-variant-numeric: tabular-nums; }\n.muted { color: var(--text-secondary); }\n.faint { color: var(--text-tertiary); }\n.ellipsis { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; }\n.grow { flex: 1 1 auto; min-width: 0; }\n.row { display: flex; align-items: center; gap: 8px; min-width: 0; }\n.row.wrap { flex-wrap: wrap; }\n.row.between { justify-content: space-between; }\n.stack { display: flex; flex-direction: column; gap: 12px; min-width: 0; }\n.stack.tight { gap: 6px; }\n.stack.loose { gap: 20px; }\n::selection { background: var(--primary-10); }\n:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }\n\n/* ==========================================================================\n   应用外壳：全高无缝侧栏 + 悬浮边栏拉手 + 右上角玻璃态浮动操作胶囊\n   ========================================================================== */\n.app-shell {\n  --sidebar-active-width: var(--sidebar-panel-width);\n  position: relative;\n  display: flex;\n  flex-direction: column;\n  height: 100vh;\n  height: 100dvh;\n  overflow: hidden;\n  background: var(--bg-secondary);\n  color: var(--text-primary);\n}\n.app-shell[data-collapsed=\"true\"] {\n  --sidebar-active-width: var(--sidebar-collapsed-width);\n}\n\n.main-header {\n  position: fixed;\n  top: 0;\n  left: 0;\n  right: 0;\n  z-index: 40;\n  height: var(--header-height);\n  pointer-events: none;\n  background: transparent;\n}\n\n/* 左侧边栏边缘垂直悬浮拉手 */\n.sidebar-toggle-floating {\n  position: fixed;\n  top: 50%;\n  left: calc(var(--sidebar-active-width) - 12px);\n  width: 24px;\n  height: 52px;\n  padding: 0;\n  border: 1px solid color-mix(in srgb, var(--border-color) 80%, transparent);\n  border-radius: 14px;\n  background: var(--bg-primary);\n  color: var(--text-secondary);\n  box-shadow: 4px 0 14px rgb(0 0 0 / 0.12), inset 0 1px 0 rgb(255 255 255 / 0.04);\n  pointer-events: auto;\n  display: inline-flex;\n  align-items: center;\n  justify-content: center;\n  transform: translateY(-50%);\n  transition: background 150ms ease, border-color 150ms ease, color 150ms ease, transform 150ms ease, left 260ms var(--ease-out-strong);\n}\n.sidebar-toggle-floating svg { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; transition: transform 220ms var(--ease-out-strong); }\n.app-shell[data-collapsed=\"true\"] .sidebar-toggle-floating svg { transform: rotate(180deg); }\n.sidebar-toggle-floating:hover { background: var(--bg-tertiary); border-color: var(--border-hover); color: var(--text-primary); transform: translateY(-50%) translateX(2px); }\n.sidebar-toggle-floating:active { transform: translateY(-50%); }\n\n/* 浮动玻璃操作栏（右上角 + 移动端左上角） */\n.mobile-sidebar-actions,\n.header-actions {\n  position: absolute;\n  top: 18px;\n  display: inline-flex;\n  align-items: center;\n  gap: 4px;\n  padding: 5px;\n  border: 1px solid color-mix(in srgb, var(--border-color) 72%, transparent);\n  border-radius: 16px;\n  background: color-mix(in srgb, var(--bg-primary) 78%, transparent);\n  color: var(--text-secondary);\n  box-shadow: 0 14px 36px rgb(0 0 0 / 0.14), inset 0 1px 0 rgb(255 255 255 / 0.04);\n  --glass-blur: 16px;\n  backdrop-filter: var(--glass-backdrop-filter);\n  -webkit-backdrop-filter: var(--glass-backdrop-filter);\n  pointer-events: auto;\n}\n.mobile-sidebar-actions { left: var(--shell-gutter); display: none; }\n.header-actions { right: var(--shell-gutter); }\n\n.hdr-btn {\n  width: var(--floating-control-size);\n  height: var(--floating-control-size);\n  min-width: var(--floating-control-size);\n  padding: 0;\n  border: 0;\n  border-radius: 11px;\n  background: transparent;\n  color: var(--text-secondary);\n  display: inline-flex;\n  align-items: center;\n  justify-content: center;\n  transition: background 150ms ease, color 150ms ease, transform var(--dur-press) var(--ease-out-strong);\n}\n.hdr-btn svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; display: block; }\n.hdr-btn:hover { background: color-mix(in srgb, var(--text-primary) 8%, transparent); color: var(--text-primary); }\n.hdr-btn:active { transform: scale(0.95); }\n\n.hdr-live {\n  height: var(--floating-control-size);\n  padding: 0 10px;\n  border-radius: 11px;\n  display: inline-flex;\n  align-items: center;\n  gap: 7px;\n  font-family: var(--font-mono);\n  font-size: 11.5px;\n  font-weight: 600;\n  font-variant-numeric: tabular-nums;\n  color: var(--text-secondary);\n  border: 0;\n  background: transparent;\n}\n.hdr-live i { width: 7px; height: 7px; border-radius: 50%; background: var(--text-quaternary); flex: none; }\n.hdr-live[data-state=\"live\"] i { background: var(--viz-success); animation: livePing 2s ease-out infinite; }\n.hdr-live[data-state=\"busy\"] i { background: var(--amber-color); }\n.hdr-live[data-state=\"error\"] i { background: var(--viz-failure); }\n\n.hdr-sep { width: 1px; height: 18px; background: var(--border-color); margin: 0 2px; }\n\n/* 主题切换弹出层（三套可视化布局缩略图卡片） */\n.theme-menu { position: relative; display: inline-flex; align-items: center; }\n.theme-menu-popover {\n  position: absolute;\n  top: calc(100% + 12px);\n  right: 0;\n  z-index: 60;\n  padding: 10px 10px 8px;\n  display: flex;\n  gap: 6px;\n  border-radius: 14px;\n  border: 1px solid color-mix(in srgb, var(--border-color) 78%, transparent);\n  background: color-mix(in srgb, var(--bg-primary) 92%, transparent);\n  box-shadow: 0 20px 48px rgb(0 0 0 / 0.22);\n  --glass-blur: 16px;\n  backdrop-filter: var(--glass-backdrop-filter);\n  -webkit-backdrop-filter: var(--glass-backdrop-filter);\n}\n.theme-card {\n  border: 2px solid transparent;\n  border-radius: 10px;\n  background: transparent;\n  padding: 6px 6px 4px;\n  display: flex;\n  flex-direction: column;\n  align-items: center;\n  gap: 5px;\n  transition: border-color 150ms ease, background 150ms ease;\n}\n.theme-card:hover { background: color-mix(in srgb, var(--text-primary) 7%, transparent); }\n.theme-card.active { border-color: var(--primary-color); }\n.theme-card-preview {\n  width: 76px;\n  height: 52px;\n  border-radius: 6px;\n  overflow: hidden;\n  display: flex;\n  border: 1px solid rgba(128, 128, 128, 0.25);\n}\n.theme-card-sidebar { width: 18px; flex: none; }\n.theme-card-content { flex: 1; padding: 6px 7px; display: flex; flex-direction: column; gap: 5px; justify-content: center; }\n.theme-card-line { height: 4px; border-radius: 2px; }\n.theme-card-line.short { width: 58%; }\n.theme-card-label { font-size: 11px; font-weight: 600; color: var(--text-primary); white-space: nowrap; }\n\n/* 主体布局与侧边栏 */\n.main-body {\n  position: relative;\n  display: flex;\n  flex: 1;\n  min-height: 0;\n  height: 100%;\n  overflow: hidden;\n}\n\n.sidebar {\n  position: relative;\n  z-index: 30;\n  width: var(--sidebar-active-width);\n  height: 100%;\n  padding: 14px 10px;\n  display: flex;\n  flex-direction: column;\n  gap: 8px;\n  flex-shrink: 0;\n  overflow-y: auto;\n  overflow-x: hidden;\n  background: var(--sidebar-bg);\n  border-right: 1px solid color-mix(in srgb, var(--border-color) 82%, transparent);\n  scrollbar-width: none;\n  transition: width 260ms var(--ease-out-strong), transform 260ms var(--ease-out-strong), padding 260ms var(--ease-out-strong);\n}\n.sidebar::-webkit-scrollbar { display: none; }\n.app-shell[data-collapsed=\"true\"] .sidebar { padding: 14px 8px; }\n\n.sidebar-header {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  min-height: 36px;\n  padding: 2px 4px 12px;\n  margin-bottom: 4px;\n  border-bottom: 1px solid color-mix(in srgb, var(--border-color) 65%, transparent);\n  flex-shrink: 0;\n}\n.sidebar-brand {\n  display: flex;\n  align-items: center;\n  gap: 10px;\n  min-width: 0;\n  flex: 1;\n  padding: 0 4px;\n  text-decoration: none;\n  color: var(--text-primary);\n}\n.sidebar-brand-logo {\n  width: 28px;\n  height: 28px;\n  border-radius: 8px;\n  flex-shrink: 0;\n  display: inline-grid;\n  place-items: center;\n  background: var(--primary-solid);\n  color: var(--primary-contrast);\n  font-family: var(--font-mono);\n  font-size: 13px;\n  font-weight: 800;\n  letter-spacing: -0.02em;\n}\n.sidebar-brand-text { display: flex; flex-direction: column; min-width: 0; line-height: 1.15; }\n.sidebar-brand-title { font-size: 14.5px; font-weight: 800; color: var(--text-primary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\n.sidebar-brand-sub { font-family: var(--font-mono); font-size: 10px; color: var(--text-tertiary); white-space: nowrap; margin-top: 1px; }\n\n.nav-section { display: flex; flex-direction: column; gap: 12px; flex: 1; }\n.nav-group { display: flex; flex-direction: column; gap: 3px; }\n.nav-group-label {\n  padding: 0 10px 2px;\n  font-size: 10px;\n  font-weight: 700;\n  letter-spacing: 0.08em;\n  text-transform: uppercase;\n  color: color-mix(in srgb, var(--text-primary) 42%, transparent);\n  user-select: none;\n  white-space: nowrap;\n}\n.nav-group-divider { display: none; height: 1px; width: 24px; margin: 4px auto; background: color-mix(in srgb, var(--border-color) 70%, transparent); }\n\n.nav-item {\n  position: relative;\n  padding: 7px 10px;\n  border-radius: 9px;\n  border: 1px solid transparent;\n  color: var(--text-primary);\n  font-size: 13px;\n  font-weight: 600;\n  text-decoration: none;\n  display: flex;\n  align-items: center;\n  gap: 10px;\n  white-space: nowrap;\n  transition: background 150ms ease, border-color 150ms ease, color 150ms ease, transform 150ms ease;\n}\n.nav-icon { width: 18px; height: 18px; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; color: color-mix(in srgb, var(--text-primary) 58%, transparent); transition: color 150ms ease; }\n.nav-icon svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.85; stroke-linecap: round; stroke-linejoin: round; display: block; }\n.nav-label { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.nav-badge {\n  min-width: 18px;\n  height: 18px;\n  margin-left: auto;\n  padding: 0 5px;\n  display: inline-flex;\n  align-items: center;\n  justify-content: center;\n  flex-shrink: 0;\n  border-radius: var(--radius-full);\n  background: color-mix(in srgb, var(--text-primary) 9%, transparent);\n  color: var(--text-primary);\n  font-family: var(--font-mono);\n  font-size: 10.5px;\n  font-weight: 700;\n  line-height: 1;\n}\n.nav-badge.warn { background: var(--amber-10); color: var(--amber-text); border: 1px solid var(--amber-30); }\n.nav-badge.danger { background: var(--failure-badge-bg); color: var(--failure-badge-text); border: 1px solid var(--failure-badge-border); }\n.nav-badge.live { background: var(--success-badge-bg); color: var(--success-badge-text); border: 1px solid var(--success-badge-border); }\n\n.nav-item:hover { background: color-mix(in srgb, var(--text-primary) 6%, transparent); border-color: color-mix(in srgb, var(--border-color) 55%, transparent); transform: translateX(1px); }\n.nav-item:hover .nav-icon { color: color-mix(in srgb, var(--text-primary) 84%, transparent); }\n.nav-item.active {\n  background: color-mix(in srgb, var(--primary-color) 11%, transparent);\n  color: var(--primary-active);\n  border-color: color-mix(in srgb, var(--primary-color) 20%, transparent);\n}\n.nav-item.active .nav-icon { color: var(--primary-active); }\n\n.sidebar-foot {\n  margin-top: auto;\n  padding-top: 10px;\n  border-top: 1px solid color-mix(in srgb, var(--border-color) 65%, transparent);\n  flex-shrink: 0;\n}\n.sidebar-account {\n  width: 100%;\n  display: flex;\n  align-items: center;\n  gap: 9px;\n  padding: 7px 8px;\n  border: 1px solid transparent;\n  border-radius: 10px;\n  background: transparent;\n  text-align: left;\n  transition: background 150ms ease, border-color 150ms ease;\n}\n.sidebar-account:hover { background: color-mix(in srgb, var(--text-primary) 6%, transparent); border-color: var(--border-color); }\n.sidebar-account-info { min-width: 0; flex: 1; }\n.sidebar-account-info strong { display: block; font-size: 12px; font-weight: 650; color: var(--text-primary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.sidebar-account-info span { display: block; font-family: var(--font-mono); font-size: 10.5px; color: var(--text-tertiary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n\n.app-shell[data-collapsed=\"true\"] .sidebar-header { justify-content: center; padding: 2px 0 12px; }\n.app-shell[data-collapsed=\"true\"] .sidebar-brand { justify-content: center; padding: 0; }\n.app-shell[data-collapsed=\"true\"] .sidebar-brand-text,\n.app-shell[data-collapsed=\"true\"] .nav-group-label,\n.app-shell[data-collapsed=\"true\"] .nav-label,\n.app-shell[data-collapsed=\"true\"] .sidebar-account-info { display: none; }\n.app-shell[data-collapsed=\"true\"] .nav-group-divider { display: block; }\n.app-shell[data-collapsed=\"true\"] .nav-item { justify-content: center; padding: 9px; }\n.app-shell[data-collapsed=\"true\"] .nav-badge { position: absolute; top: 1px; right: 1px; min-width: 15px; height: 15px; padding: 0 3px; font-size: 9px; }\n.app-shell[data-collapsed=\"true\"] .sidebar-account { justify-content: center; padding: 6px; }\n\n/* 主内容滚动容器 */\n.content {\n  flex: 1;\n  display: flex;\n  flex-direction: column;\n  min-width: 0;\n  height: 100%;\n  overflow-y: auto;\n  overflow-x: hidden;\n  scrollbar-gutter: stable;\n}\n.main-content {\n  flex: 1 0 auto;\n  min-height: 100%;\n  padding: 72px clamp(20px, 3vw, 44px) 92px;\n  display: flex;\n  flex-direction: column;\n  min-width: 0;\n}\n\n.cx-page { display: none; width: 100%; max-width: 1280px; margin: 0 auto; min-width: 0; }\n.cx-page.active { display: flex; flex-direction: column; gap: 22px; animation: pageFadeIn 220ms var(--ease-out-strong) both; }\n.cx-page[data-page-view=\"overview\"] { max-width: 1120px; }\n@keyframes pageFadeIn { from { opacity: 0; transform: translateY(5px); } to { opacity: 1; transform: none; } }\n\n/* 页头与区块标题 */\n.cx-page-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px 24px; flex-wrap: wrap; }\n.cx-page-head h1 { font-size: clamp(24px, 3vw, 28px); line-height: 1.2; font-weight: 700; letter-spacing: -0.025em; color: var(--text-primary); }\n.cx-page-head p { margin-top: 5px; font-size: 13.5px; color: var(--text-secondary); max-width: 760px; }\n.cx-page-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }\n\n.cx-section { display: flex; flex-direction: column; gap: 14px; min-width: 0; }\n.cx-section-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px 16px; flex-wrap: wrap; }\n.cx-section-head h2 { font-size: 18px; font-weight: 700; letter-spacing: -0.015em; color: var(--text-primary); }\n.cx-section-head p { margin-top: 2px; font-size: 12.5px; color: var(--text-tertiary); }\n\n/* 终端光标眉标 ▍ EYEBROW */\n.cx-eyebrow {\n  display: inline-flex;\n  align-items: center;\n  gap: 7px;\n  font-family: var(--font-mono);\n  font-size: 11px;\n  font-weight: 700;\n  letter-spacing: 0.12em;\n  text-transform: uppercase;\n  color: var(--text-tertiary);\n}\n.cx-eyebrow.bar::before {\n  content: \"▍\";\n  color: var(--viz-success);\n  font-size: 11px;\n  line-height: 1;\n}\n\n/* ==========================================================================\n   通用组件（按钮、输入、分段、页签、卡片、StatTile、表格、徽标、进度条）\n   ========================================================================== */\n.cx-btn {\n  height: 36px;\n  padding: 0 14px;\n  display: inline-flex;\n  align-items: center;\n  justify-content: center;\n  gap: 7px;\n  border: 1px solid var(--border-color);\n  border-radius: var(--radius-md);\n  background: var(--bg-primary);\n  color: var(--text-primary);\n  font-size: 13px;\n  font-weight: 600;\n  white-space: nowrap;\n  transition: background 150ms ease, border-color 150ms ease, color 150ms ease, transform var(--dur-press) var(--ease-out-strong), box-shadow var(--dur-hover) var(--ease-out-strong);\n}\n.cx-btn:hover:not(:disabled) { background: var(--bg-tertiary); border-color: var(--border-hover); }\n.cx-btn:active:not(:disabled) { transform: scale(0.97); }\n.cx-btn:disabled { opacity: 0.5; cursor: not-allowed; }\n.cx-btn svg { width: 15px; height: 15px; fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; flex: none; }\n.cx-btn.sm { height: 30px; padding: 0 11px; font-size: 12.5px; }\n.cx-btn.lg { height: 42px; padding: 0 20px; font-size: 14px; }\n.cx-btn.pill { border-radius: var(--radius-full); padding-inline: 18px; }\n.cx-btn.primary, .cx-btn.accent {\n  background: var(--primary-solid);\n  border-color: var(--primary-solid);\n  color: var(--primary-contrast);\n}\n.cx-btn.primary:hover:not(:disabled), .cx-btn.accent:hover:not(:disabled) {\n  background: var(--primary-solid-hover);\n  border-color: var(--primary-solid-hover);\n}\n.cx-btn.ghost { background: transparent; border-color: transparent; color: var(--text-secondary); }\n.cx-btn.ghost:hover:not(:disabled) { background: var(--bg-tertiary); color: var(--text-primary); border-color: transparent; }\n.cx-btn.danger { color: var(--danger-color); border-color: var(--failure-badge-border); background: transparent; }\n.cx-btn.danger:hover:not(:disabled) { background: var(--failure-badge-bg); }\n.cx-btn.danger-solid { background: var(--danger-color); border-color: var(--danger-color); color: #ffffff; }\n.cx-btn.danger-solid:hover:not(:disabled) { filter: brightness(0.92); }\n.cx-btn.block { width: 100%; }\n.cx-btn.is-loading { pointer-events: none; opacity: 0.72; }\n.cx-btn.is-loading::before {\n  content: \"\"; width: 13px; height: 13px; border-radius: 50%;\n  border: 2px solid color-mix(in srgb, currentColor 25%, transparent);\n  border-top-color: currentColor;\n  animation: spin 750ms linear infinite;\n}\n@keyframes spin { to { transform: rotate(360deg); } }\n\n.cx-icon-btn {\n  width: 32px;\n  height: 32px;\n  flex: none;\n  display: inline-grid;\n  place-items: center;\n  border: 1px solid transparent;\n  border-radius: var(--radius-md);\n  background: transparent;\n  color: var(--text-secondary);\n  transition: background 150ms ease, color 150ms ease, transform var(--dur-press) var(--ease-out-strong);\n}\n.cx-icon-btn:hover { background: var(--bg-tertiary); color: var(--text-primary); }\n.cx-icon-btn:active { transform: scale(0.95); }\n.cx-icon-btn svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }\n.cx-icon-btn.sm { width: 26px; height: 26px; }\n.cx-icon-btn.sm svg { width: 14px; height: 14px; }\n\n.cx-link { border: 0; background: none; padding: 0; color: var(--primary-active); font-size: 13px; font-weight: 600; text-decoration: none; display: inline-flex; align-items: center; gap: 4px; }\n.cx-link:hover { text-decoration: underline; text-underline-offset: 3px; }\n\n/* 表单控件（严格遵循无外圈选定框聚焦规范） */\n.cx-input, .cx-select, .cx-textarea {\n  height: 36px;\n  padding: 0 12px;\n  min-width: 0;\n  border: 1px solid var(--border-color);\n  border-radius: var(--radius-md);\n  background: var(--bg-primary);\n  color: var(--text-primary);\n  font-size: 13px;\n  transition: border-color 150ms ease, background 150ms ease;\n}\n.cx-input:hover, .cx-select:hover, .cx-textarea:hover { border-color: var(--border-hover); }\n.cx-input:focus, .cx-input:focus-visible,\n.cx-textarea:focus, .cx-textarea:focus-visible,\n.cx-select:focus, .cx-select:focus-visible { outline: none !important; box-shadow: none !important; border-color: var(--border-hover); }\n.cx-input::placeholder, .cx-textarea::placeholder { color: var(--text-tertiary); }\n.cx-input.sm, .cx-select.sm { height: 32px; font-size: 12.5px; padding: 0 10px; }\n.cx-select {\n  padding-right: 28px;\n  appearance: none;\n  background-image: linear-gradient(45deg, transparent 50%, var(--text-tertiary) 50%), linear-gradient(135deg, var(--text-tertiary) 50%, transparent 50%);\n  background-position: calc(100% - 15px) 50%, calc(100% - 10px) 50%;\n  background-size: 5px 5px;\n  background-repeat: no-repeat;\n}\n.cx-select.sm { padding-right: 26px; }\n.cx-textarea { height: auto; padding: 10px 12px; line-height: 1.55; resize: vertical; }\n.cx-textarea.code { font: 12.5px/1.6 var(--font-mono); tab-size: 2; }\n\n.cx-search { position: relative; display: inline-flex; align-items: center; }\n.cx-search svg { position: absolute; left: 11px; width: 15px; height: 15px; fill: none; stroke: var(--text-tertiary); stroke-width: 1.8; pointer-events: none; }\n.cx-search .cx-input { padding-left: 34px; width: 250px; border-radius: 10px; }\n\n.cx-field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }\n.cx-field > label, .cx-field-label { font-size: 13px; font-weight: 600; color: var(--text-primary); }\n.cx-field-hint { font-size: 12px; color: var(--text-tertiary); line-height: 1.45; }\n.cx-field .cx-input, .cx-field .cx-select, .cx-field .cx-textarea { width: 100%; }\n.cx-form-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px 18px; }\n.cx-form-grid .full { grid-column: 1 / -1; }\n.cx-form-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }\n\n.cx-check { display: inline-flex; align-items: center; gap: 7px; font-size: 13px; color: var(--text-secondary); cursor: pointer; user-select: none; }\n.cx-check input { width: 15px; height: 15px; margin: 0; accent-color: var(--primary-solid); cursor: pointer; }\n\n.cx-switch { position: relative; display: inline-flex; align-items: center; gap: 10px; cursor: pointer; user-select: none; font-size: 13px; color: var(--text-primary); }\n.cx-switch input { position: absolute; opacity: 0; pointer-events: none; }\n.cx-switch i { width: 38px; height: 22px; border-radius: var(--radius-full); background: var(--bg-tertiary); border: 1px solid var(--border-primary); position: relative; transition: background 200ms var(--ease-out-strong), border-color 200ms ease; flex: none; }\n.cx-switch i::after { content: \"\"; position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%; background: var(--floating-surface); box-shadow: var(--shadow); transition: transform 200ms var(--ease-out-strong); }\n.cx-switch input:checked + i { background: var(--primary-solid); border-color: var(--primary-solid); }\n.cx-switch input:checked + i::after { transform: translateX(16px); background: #ffffff; }\n\n/* 分段控件 & 页签 */\n.cx-seg { display: inline-flex; align-items: center; gap: 3px; padding: 3px; border-radius: 10px; background: var(--bg-tertiary); border: 1px solid color-mix(in srgb, var(--border-color) 70%, transparent); }\n.cx-seg button {\n  height: 28px; padding: 0 12px; border: 0; border-radius: 7px; background: transparent;\n  color: var(--text-secondary); font-size: 12.5px; font-weight: 600; white-space: nowrap;\n  transition: background 150ms ease, color 150ms ease, box-shadow 150ms ease;\n}\n.cx-seg button:hover { color: var(--text-primary); }\n.cx-seg button.active { background: var(--floating-surface); color: var(--text-primary); box-shadow: 0 1px 3px color-mix(in srgb, var(--border-color) 85%, transparent); }\n.cx-seg.sm button { height: 24px; padding: 0 10px; font-size: 12px; }\n.cx-seg.pill { border-radius: var(--radius-full); }\n.cx-seg.pill button { border-radius: var(--radius-full); }\n\n.cx-tabs { display: flex; align-items: center; gap: 22px; border-bottom: 1px solid var(--border-color); overflow-x: auto; scrollbar-width: none; }\n.cx-tabs button {\n  position: relative; height: 40px; padding: 0 2px; border: 0; background: none;\n  color: var(--text-secondary); font-size: 13.5px; font-weight: 600; white-space: nowrap;\n  display: inline-flex; align-items: center; gap: 7px;\n  transition: color 150ms ease;\n}\n.cx-tabs button:hover { color: var(--text-primary); }\n.cx-tabs button.active { color: var(--primary-active); }\n.cx-tabs button.active::after { content: \"\"; position: absolute; left: 0; right: 0; bottom: -1px; height: 2px; border-radius: 2px; background: var(--primary-color); }\n.cx-count { min-width: 19px; height: 18px; padding: 0 6px; border-radius: var(--radius-full); background: var(--bg-tertiary); color: var(--text-secondary); font-family: var(--font-mono); font-size: 11px; font-weight: 650; line-height: 18px; text-align: center; }\n.cx-tabs button.active .cx-count { background: var(--count-badge-bg); color: var(--count-badge-text); }\n\n/* 卡片与透感纸面面板（82% 配方） */\n.cx-card {\n  background: color-mix(in srgb, var(--bg-primary) 86%, transparent);\n  border: 1px solid var(--border-color);\n  border-radius: 14px;\n  min-width: 0;\n  transition: border-color 160ms var(--ease-out-strong);\n}\n.cx-card.flat { background: color-mix(in srgb, var(--bg-secondary) 70%, transparent); }\n.cx-card.pad { padding: 20px; }\n.cx-card-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 16px 20px 0; flex-wrap: wrap; }\n.cx-card-head h3 { font-size: 16px; font-weight: 700; letter-spacing: -0.01em; color: var(--text-primary); }\n.cx-card-body { padding: 16px 20px 20px; }\n.cx-card-foot { padding: 12px 20px; border-top: 1px solid var(--border-color); display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }\n.cx-card.interactive:hover { border-color: var(--border-hover); }\n\n.cx-grid { display: grid; gap: 16px; }\n.cx-grid.c2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }\n.cx-grid.c3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }\n.cx-grid.c4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }\n.cx-grid.main-side { grid-template-columns: minmax(0, 1.65fr) minmax(300px, 1fr); }\n\n/* StatTile 指标卡（带左上角 28×3px 语义色签） */\n.cx-stat-strip { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }\n.cx-stat {\n  display: flex;\n  flex-direction: column;\n  gap: 6px;\n  padding: 18px 20px;\n  border-radius: 14px;\n  border: 1px solid var(--border-color);\n  background: color-mix(in srgb, var(--bg-primary) 86%, transparent);\n  min-width: 0;\n  transition: border-color 150ms ease;\n}\n.cx-stat:hover { border-color: var(--border-hover); }\n.cx-stat::before {\n  content: \"\";\n  width: 28px;\n  height: 3px;\n  margin-bottom: 2px;\n  border-radius: var(--radius-full);\n  background: var(--tile-accent, var(--border-hover));\n}\n.cx-stat.tone-ok { --tile-accent: var(--viz-success); }\n.cx-stat.tone-warn { --tile-accent: var(--amber-color); }\n.cx-stat.tone-bad { --tile-accent: var(--viz-failure); }\n.cx-stat.tone-primary { --tile-accent: var(--primary-color); }\n.cx-stat-label { font-size: 12px; font-weight: 600; color: var(--text-secondary); }\n.cx-stat-value { font-family: var(--font-mono); font-size: 26px; font-weight: 650; line-height: 1.1; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; color: var(--text-primary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.cx-stat-value.sm { font-size: 18px; }\n.cx-stat-value small { font-size: 13px; color: var(--text-tertiary); font-weight: 500; margin-left: 3px; }\n.cx-stat-sub { font-size: 11.5px; color: var(--text-tertiary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n\n/* 徽标 & 标签 */\n.cx-badge {\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  height: 22px;\n  padding: 0 9px;\n  border-radius: var(--radius-full);\n  background: var(--bg-tertiary);\n  border: 1px solid transparent;\n  color: var(--text-secondary);\n  font-size: 11.5px;\n  font-weight: 600;\n  white-space: nowrap;\n  line-height: 1;\n}\n.cx-badge.dot::before { content: \"\"; width: 6px; height: 6px; border-radius: 50%; background: currentColor; flex: none; }\n.cx-badge.ok { background: var(--success-badge-bg); color: var(--success-badge-text); border-color: var(--success-badge-border); }\n.cx-badge.warn { background: var(--warning-bg); color: var(--warning-text); border-color: var(--warning-border); }\n.cx-badge.bad { background: var(--failure-badge-bg); color: var(--failure-badge-text); border-color: var(--failure-badge-border); }\n.cx-badge.info, .cx-badge.accent { background: var(--primary-10); color: var(--primary-color); border-color: var(--primary-30); }\n.cx-badge.outline { background: transparent; border-color: var(--border-color); }\n.cx-badge.sm { height: 19px; padding: 0 7px; font-size: 11px; }\n.cx-tag { display: inline-flex; align-items: center; height: 21px; padding: 0 7px; border-radius: 6px; border: 1px solid var(--border-color); color: var(--text-secondary); font-family: var(--font-mono); font-size: 11px; font-weight: 500; white-space: nowrap; background: var(--bg-secondary); }\n\n.cx-avatar {\n  width: 32px;\n  height: 32px;\n  border-radius: 9px;\n  flex: none;\n  display: inline-grid;\n  place-items: center;\n  background: var(--bg-tertiary);\n  color: var(--text-secondary);\n  font-family: var(--font-mono);\n  font-size: 13px;\n  font-weight: 700;\n  text-transform: uppercase;\n  border: 1px solid var(--border-color);\n}\n.cx-avatar.sm { width: 26px; height: 26px; font-size: 11.5px; border-radius: 7px; }\n.cx-avatar.lg { width: 40px; height: 40px; font-size: 16px; border-radius: 11px; }\n.cx-avatar.active { background: var(--primary-solid); color: var(--primary-contrast); border-color: var(--primary-solid); }\n\n/* 额度计量条（Meter 6px 轨道 + 填充色淡化轨道） */\n.cx-meter { display: flex; flex-direction: column; gap: 5px; min-width: 0; }\n.cx-meter-top { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; font-size: 12px; }\n.cx-meter-top span { font-weight: 600; color: var(--text-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.cx-meter-top strong { font-family: var(--font-mono); font-weight: 650; font-variant-numeric: tabular-nums; flex: none; color: var(--text-primary); }\n.cx-meter-track { position: relative; height: 6px; border-radius: var(--radius-full); background: color-mix(in srgb, var(--viz-success) 16%, transparent); overflow: hidden; }\n.cx-meter-track > i { position: absolute; left: 0; top: 0; bottom: 0; border-radius: inherit; background: var(--viz-success); transition: width 360ms var(--ease-out-strong); }\n.cx-meter.warn .cx-meter-track { background: color-mix(in srgb, var(--quota-medium-color) 18%, transparent); }\n.cx-meter.warn .cx-meter-track > i { background: var(--quota-medium-color); }\n.cx-meter.warn .cx-meter-top strong { color: var(--warning-text); }\n.cx-meter.bad .cx-meter-track { background: color-mix(in srgb, var(--viz-failure) 16%, transparent); }\n.cx-meter.bad .cx-meter-track > i { background: var(--viz-failure); }\n.cx-meter.bad .cx-meter-top strong { color: var(--failure-badge-text); }\n.cx-meter.none .cx-meter-track { background: color-mix(in srgb, var(--text-primary) 8%, transparent); }\n.cx-meter.none .cx-meter-track > i { background: var(--text-quaternary); }\n.cx-meter-sub { display: flex; justify-content: space-between; gap: 8px; font-family: var(--font-mono); font-size: 11px; color: var(--text-tertiary); font-variant-numeric: tabular-nums; }\n.cx-meter-sub .bad { color: var(--failure-badge-text); font-weight: 600; }\n.cx-meter-sub .warn { color: var(--warning-text); font-weight: 600; }\n.cx-meter.lg .cx-meter-track { height: 7px; }\n.cx-meter.lg .cx-meter-top { font-size: 12.5px; }\n.cx-meter.lg .cx-meter-top strong { font-size: 14px; }\n\n/* 表格 & 列表 & 键值表 */\n.cx-table-wrap { overflow-x: auto; }\n.cx-table { width: 100%; border-collapse: collapse; font-size: 13px; }\n.cx-table th { padding: 10px 16px; text-align: left; font-family: var(--font-mono); font-size: 11px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; color: var(--text-tertiary); white-space: nowrap; border-bottom: 1px solid var(--border-color); }\n.cx-table td { padding: 11px 16px; border-bottom: 1px solid var(--border-color); vertical-align: middle; }\n.cx-table tbody tr:last-child td { border-bottom: 0; }\n.cx-table tbody tr { transition: background 140ms ease; }\n.cx-table tbody tr:hover { background: color-mix(in srgb, var(--bg-tertiary) 55%, transparent); }\n.cx-table tbody tr.clickable { cursor: pointer; }\n.cx-table .r, .cx-table th.r { text-align: right; }\n.cx-table .c { text-align: center; }\n.cx-cell-title { font-weight: 600; color: var(--text-primary); max-width: 380px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.cx-cell-sub { margin-top: 2px; font-size: 11.5px; color: var(--text-tertiary); max-width: 380px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n\n.cx-list { display: flex; flex-direction: column; }\n.cx-list-item { display: flex; align-items: center; gap: 12px; padding: 12px 18px; border-top: 1px solid var(--border-color); min-width: 0; }\n.cx-list-item:first-child { border-top: 0; }\n.cx-list-item.clickable { cursor: pointer; transition: background 140ms ease; }\n.cx-list-item.clickable:hover { background: color-mix(in srgb, var(--bg-tertiary) 55%, transparent); }\n\n.cx-kv { display: grid; grid-template-columns: minmax(120px, max-content) minmax(0, 1fr); margin: 0; }\n.cx-kv > dt, .cx-kv > dd { margin: 0; padding: 9px 0; border-bottom: 1px solid var(--border-color); font-size: 13px; }\n.cx-kv > dt { color: var(--text-secondary); padding-right: 18px; }\n.cx-kv > dd { color: var(--text-primary); font-weight: 600; text-align: right; overflow-wrap: anywhere; font-variant-numeric: tabular-nums; }\n.cx-kv > dt:last-of-type, .cx-kv > dd:last-of-type { border-bottom: 0; }\n\n/* 提示条 & 告警 */\n.cx-note { padding: 11px 14px; border-radius: 10px; background: color-mix(in srgb, var(--bg-tertiary) 65%, transparent); border: 1px solid var(--border-color); color: var(--text-secondary); font-size: 13px; line-height: 1.55; }\n.cx-note.accent { background: var(--primary-8); border-color: var(--primary-30); color: var(--text-primary); }\n.cx-note.warn { background: var(--warning-bg); border-color: var(--warning-border); color: var(--warning-text); }\n.cx-note.bad { background: var(--failure-badge-bg); border-color: var(--failure-badge-border); color: var(--failure-badge-text); }\n\n.cx-alert { display: flex; align-items: flex-start; gap: 12px; padding: 13px 16px; border-top: 1px solid var(--border-color); }\n.cx-alert:first-child { border-top: 0; }\n.cx-alert-icon { width: 22px; height: 22px; border-radius: 50%; flex: none; display: grid; place-items: center; margin-top: 1px; }\n.cx-alert-icon svg { width: 13px; height: 13px; fill: none; stroke: currentColor; stroke-width: 2.2; stroke-linecap: round; }\n.cx-alert.critical .cx-alert-icon { background: var(--failure-badge-bg); color: var(--failure-badge-text); }\n.cx-alert.warning .cx-alert-icon { background: var(--warning-bg); color: var(--warning-text); }\n.cx-alert.info .cx-alert-icon { background: var(--primary-10); color: var(--primary-color); }\n.cx-alert-body { flex: 1; min-width: 0; }\n.cx-alert-body strong { display: block; font-weight: 650; font-size: 13px; color: var(--text-primary); }\n.cx-alert-body p { margin-top: 2px; font-size: 12.5px; color: var(--text-secondary); }\n\n.cx-empty { padding: 36px 20px; text-align: center; color: var(--text-tertiary); font-size: 13px; }\n.cx-empty strong { display: block; margin-bottom: 4px; font-size: 15px; font-weight: 650; color: var(--text-secondary); }\n.cx-empty.sm { padding: 20px 12px; font-size: 12.5px; }\n.cx-skel { display: block; height: 12px; border-radius: 6px; background: linear-gradient(90deg, var(--bg-tertiary) 0%, var(--bg-hover) 50%, var(--bg-tertiary) 100%); background-size: 200% 100%; animation: shimmer 1.3s ease-in-out infinite; }\n.cx-skel.h24 { height: 24px; }\n.cx-skel.h60 { height: 60px; }\n.cx-skel.w40 { width: 40%; }\n.cx-skel.w60 { width: 60%; }\n@keyframes shimmer { from { background-position: 200% 0; } to { background-position: -200% 0; } }\n.cx-pager { display: flex; align-items: center; gap: 10px; font-family: var(--font-mono); font-size: 12px; color: var(--text-tertiary); }\n\n.cx-dot { width: 7px; height: 7px; border-radius: 50%; flex: none; background: var(--text-quaternary); display: inline-block; }\n.cx-dot.ok { background: var(--viz-success); }\n.cx-dot.warn { background: var(--amber-color); }\n.cx-dot.bad { background: var(--viz-failure); }\n.cx-dot.info, .cx-dot.accent { background: var(--primary-color); }\n\n/* ==========================================================================\n   浮层：右侧 Sheet 抽屉 · 模态弹窗 · 确认弹窗 · 底部玻璃悬浮栏 · Toast · 登录页\n   ========================================================================== */\n.cx-scrim { position: fixed; inset: 0; z-index: 70; background: rgba(0, 0, 0, 0.42); backdrop-filter: blur(2px); -webkit-backdrop-filter: blur(2px); opacity: 0; transition: opacity 240ms var(--ease-out-strong); }\n.cx-scrim.open { opacity: 1; }\n\n.cx-drawer {\n  position: fixed;\n  top: 0;\n  right: 0;\n  bottom: 0;\n  z-index: 75;\n  width: min(640px, 100vw);\n  background: var(--bg-primary);\n  border-left: 1px solid var(--border-color);\n  box-shadow: -8px 0 32px rgba(0, 0, 0, 0.16), var(--floating-shadow);\n  display: flex;\n  flex-direction: column;\n  transform: translate3d(100%, 0, 0);\n  transition: transform 300ms cubic-bezier(0.16, 1, 0.3, 1);\n}\n.cx-drawer.wide { width: min(780px, 100vw); }\n.cx-drawer.open { transform: translate3d(0, 0, 0); }\n.cx-drawer-head { padding: 20px 24px 18px; display: flex; align-items: flex-start; gap: 12px; border-bottom: 1px solid var(--border-color); flex: none; }\n.cx-drawer-head h2 { font-size: 18px; font-weight: 700; line-height: 1.3; letter-spacing: -0.015em; overflow-wrap: anywhere; }\n.cx-drawer-head .cx-eyebrow { margin-bottom: 4px; }\n.cx-drawer-body { flex: 1; min-height: 0; overflow-y: auto; padding: 22px 24px 36px; display: flex; flex-direction: column; gap: 20px; }\n.cx-drawer-foot { padding: 14px 24px; border-top: 1px solid var(--border-color); display: flex; justify-content: flex-end; gap: 10px; flex: none; background: var(--bg-primary); }\n\n.cx-dialog {\n  width: min(560px, calc(100vw - 32px));\n  max-height: calc(100dvh - 48px);\n  padding: 0;\n  border: 1px solid var(--border-color);\n  border-radius: 16px;\n  background: var(--bg-primary);\n  color: var(--text-primary);\n  box-shadow: var(--floating-shadow);\n  overflow: hidden;\n}\n.cx-dialog[open] { animation: modalPop 220ms var(--ease-out-strong) both; }\n.cx-dialog.wide { width: min(900px, calc(100vw - 32px)); }\n.cx-dialog.sm { width: min(440px, calc(100vw - 32px)); }\n.cx-dialog::backdrop { background: rgba(0, 0, 0, 0.38); backdrop-filter: blur(2px); }\n@keyframes modalPop { from { opacity: 0; transform: scale(0.95) translateY(8px); } to { opacity: 1; transform: none; } }\n.cx-dialog-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 16px 20px; border-bottom: 1px solid var(--border-color); }\n.cx-dialog-head h2 { font-size: 16.5px; font-weight: 700; }\n.cx-dialog-body { padding: 18px 20px 20px; overflow-y: auto; max-height: calc(100dvh - 132px); display: flex; flex-direction: column; gap: 14px; }\n.cx-dialog-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 4px; }\n.cx-confirm-msg { font-size: 13.5px; line-height: 1.6; color: var(--text-secondary); }\n.cx-confirm-detail { margin: 0; padding: 10px 12px; max-height: 220px; overflow: auto; border-radius: var(--radius-md); background: var(--bg-secondary); border: 1px solid var(--border-color); font: 12px/1.55 var(--font-mono); white-space: pre-wrap; word-break: break-word; color: var(--text-secondary); }\n\n/* 底部居中玻璃悬浮工具栏（BatchActionBar / FloatingSaveBar） */\n.cx-floatbar {\n  position: fixed;\n  left: var(--content-center-x);\n  bottom: 16px;\n  z-index: 55;\n  transform: translateX(-50%);\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 14px;\n  padding: 10px 14px;\n  border-radius: 16px;\n  --glass-blur: 14px;\n  border: 1px solid var(--glass-border);\n  background: var(--glass-bg);\n  backdrop-filter: var(--glass-backdrop-filter);\n  -webkit-backdrop-filter: var(--glass-backdrop-filter);\n  box-shadow: var(--shadow-lg);\n  max-width: min(920px, calc(100vw - 24px));\n  animation: floatUp 240ms var(--ease-out-strong) both;\n}\n.cx-floatbar-label { font-family: var(--font-mono); font-size: 12.5px; font-weight: 650; color: var(--text-primary); white-space: nowrap; }\n.cx-floatbar-actions { display: flex; align-items: center; gap: 6px; flex-wrap: nowrap; }\n.cx-floatbar-actions .cx-btn.sm { padding: 0 9px; font-size: 12px; }\n@media (max-width: 820px) { .cx-floatbar-actions { flex-wrap: wrap; } }\n@keyframes floatUp { from { opacity: 0; transform: translate(-50%, 16px); } to { opacity: 1; transform: translate(-50%, 0); } }\n\n.cx-toasts { position: fixed; right: 20px; bottom: 20px; z-index: 90; display: flex; flex-direction: column; gap: 8px; max-width: 380px; pointer-events: none; }\n.cx-toast {\n  pointer-events: auto;\n  display: flex;\n  align-items: flex-start;\n  gap: 10px;\n  padding: 11px 14px;\n  border-radius: 12px;\n  background: var(--floating-surface);\n  border: 1px solid var(--border-color);\n  border-left: 3px solid var(--primary-color);\n  color: var(--text-primary);\n  font-size: 13px;\n  font-weight: 500;\n  box-shadow: var(--floating-shadow);\n  animation: toastIn 220ms var(--ease-out-strong) both;\n}\n.cx-toast.leaving { animation: toastOut 180ms ease forwards; }\n.cx-toast i { width: 7px; height: 7px; border-radius: 50%; margin-top: 6px; flex: none; background: var(--primary-color); }\n.cx-toast.success { border-left-color: var(--viz-success); }\n.cx-toast.success i { background: var(--viz-success); }\n.cx-toast.error { border-left-color: var(--viz-failure); }\n.cx-toast.error i { background: var(--viz-failure); }\n.cx-toast.warn { border-left-color: var(--amber-color); }\n.cx-toast.warn i { background: var(--amber-color); }\n.cx-toast span { flex: 1; }\n.cx-toast button { border: 0; background: none; color: var(--text-tertiary); padding: 0 2px; font-size: 16px; line-height: 1; }\n.cx-toast button:hover { color: var(--text-primary); }\n@keyframes toastIn { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }\n@keyframes toastOut { to { opacity: 0; transform: translateY(6px); } }\n\n/* 命令面板 */\n.cx-palette-input { width: 100%; height: 42px; padding: 0 14px; border: 1px solid var(--border-color); border-radius: 10px; background: var(--bg-secondary); font-size: 14px; }\n.cx-palette-input:focus, .cx-palette-input:focus-visible { outline: none !important; box-shadow: none !important; border-color: var(--border-hover); }\n.cx-palette-list { display: flex; flex-direction: column; gap: 3px; max-height: 360px; overflow-y: auto; }\n.cx-palette-item { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 9px 12px; border: 1px solid transparent; border-radius: 8px; background: transparent; text-align: left; font-size: 13.5px; font-weight: 500; }\n.cx-palette-item small { font-family: var(--font-mono); color: var(--text-tertiary); font-size: 11px; }\n.cx-palette-item:hover, .cx-palette-item.sel { background: var(--bg-tertiary); border-color: var(--border-color); }\n\n/* 登录解锁页（左右分栏点阵 Hero） */\n.cx-unlock { position: fixed; inset: 0; z-index: 100; display: flex; background: var(--bg-secondary); overflow: hidden; }\n.cx-unlock-hero {\n  position: relative;\n  flex: 1.1 1 0;\n  background: radial-gradient(circle at 35% 35%, color-mix(in srgb, var(--primary-color) 16%, transparent), transparent 60%),\n    radial-gradient(circle at 70% 70%, color-mix(in srgb, var(--viz-success) 14%, transparent), transparent 55%),\n    var(--sidebar-bg);\n  border-right: 1px solid var(--border-color);\n  display: flex;\n  flex-direction: column;\n  justify-content: flex-end;\n  padding: 48px;\n  overflow: hidden;\n}\n.cx-unlock-hero::before {\n  content: \"\";\n  position: absolute;\n  inset: 0;\n  background-image: radial-gradient(color-mix(in srgb, var(--text-primary) 16%, transparent) 1.2px, transparent 1.2px);\n  background-size: 22px 22px;\n  mask-image: radial-gradient(ellipse 80% 75% at 50% 45%, #000 10%, transparent 82%);\n  -webkit-mask-image: radial-gradient(ellipse 80% 75% at 50% 45%, #000 10%, transparent 82%);\n}\n.cx-unlock-hero-copy { position: relative; z-index: 1; max-width: 420px; }\n.cx-unlock-hero-copy h2 { font-size: 32px; font-weight: 750; letter-spacing: -0.03em; line-height: 1.15; }\n.cx-unlock-hero-copy p { margin-top: 10px; font-size: 14px; color: var(--text-secondary); line-height: 1.6; }\n.cx-unlock-form-wrap { flex: 1 1 0; max-width: 560px; display: flex; align-items: center; justify-content: center; padding: 32px; background: var(--bg-primary); }\n.cx-unlock-card { width: min(360px, 100%); display: flex; flex-direction: column; gap: 20px; }\n.cx-unlock-card h1 { font-size: 28px; font-weight: 700; letter-spacing: -0.025em; line-height: 1.15; }\n.cx-unlock-card p { color: var(--text-secondary); font-size: 13.5px; }\n.cx-error-text { color: var(--danger-color); font-size: 12.5px; font-weight: 500; }\n\n/* ==========================================================================\n   核心可视化组件：LiveWire · VaultPulse · ThroughputChart · QuotaTimeline · Diff\n   ========================================================================== */\n.lw-wire {\n  --wire-color: var(--viz-success);\n  --wire-stroke: color-mix(in srgb, var(--wire-color) 88%, var(--text-primary));\n  position: relative;\n  width: 100%;\n  height: 100%;\n  mask-image: linear-gradient(to right, transparent, #000 4%, #000 96%, transparent);\n  -webkit-mask-image: linear-gradient(to right, transparent, #000 4%, #000 96%, transparent);\n}\n.lw-wire svg { display: block; width: 100%; height: 100%; overflow: visible; }\n.lw-line { stroke: var(--wire-stroke); stroke-width: 2px; stroke-linecap: round; stroke-linejoin: round; fill: none; animation: wireReveal 1.05s cubic-bezier(0.25, 0.6, 0.35, 1) 0.15s backwards; }\n.lw-area { animation: wireFade 0.8s ease-out 0.55s backwards; }\n.lw-idle { stroke: var(--text-quaternary); stroke-width: 1.5px; stroke-dasharray: 4 6; fill: none; }\n.lw-pulse {\n  position: absolute;\n  right: 4%;\n  width: 8px;\n  height: 8px;\n  border-radius: 50%;\n  transform: translate(50%, -50%);\n  background: var(--wire-stroke);\n  box-shadow: 0 0 0 0 color-mix(in srgb, var(--wire-color) 45%, transparent);\n  animation: wirePulse 2.4s ease-out 1.1s infinite;\n  transition: top 400ms var(--ease-out-strong);\n}\n@keyframes wireReveal { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(0 0 0 0); } }\n@keyframes wireFade { from { opacity: 0; } to { opacity: 1; } }\n@keyframes wirePulse { 0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--wire-color) 45%, transparent); } 70% { box-shadow: 0 0 0 10px transparent; } 100% { box-shadow: 0 0 0 0 transparent; } }\n@keyframes livePing { 0% { box-shadow: 0 0 0 0 color-mix(in srgb, var(--viz-success) 42%, transparent); } 70% { box-shadow: 0 0 0 6px transparent; } 100% { box-shadow: 0 0 0 0 transparent; } }\n\n/* VaultPulse 凭证健康谱条 */\n.vp-pulse { display: flex; align-items: flex-end; gap: 10px; height: 34px; user-select: none; }\n.vp-bars {\n  display: flex;\n  align-items: flex-end;\n  gap: 3px;\n  flex: 1;\n  min-width: 0;\n  height: 100%;\n  padding-bottom: 3px;\n  border-bottom: 1px solid color-mix(in srgb, var(--border-color) 85%, transparent);\n  mask-image: linear-gradient(to right, transparent, #000 2%, #000 98%, transparent);\n}\n.vp-bar {\n  flex: 1 1 0;\n  min-width: 4px;\n  max-width: 14px;\n  padding: 0;\n  border: 0;\n  border-radius: 2px 2px 1px 1px;\n  transform-origin: bottom;\n  cursor: pointer;\n  animation: vpBarIn 420ms var(--ease-out-strong) var(--d, 0ms) both;\n  transition: opacity 150ms ease, filter 150ms ease;\n}\n.vp-bar:hover { filter: brightness(1.12); }\n.vp-bar.live { height: 100%; background: var(--viz-success); }\n.vp-bar.warn { height: 72%; background: var(--amber-color); }\n.vp-bar.bad { height: 56%; background: var(--viz-failure); }\n.vp-bar.idle { height: 42%; background: color-mix(in srgb, var(--text-quaternary) 55%, transparent); }\n.vp-bar.disabled { height: 30%; background: var(--text-quaternary); opacity: 0.34; }\n.vp-bar.active { box-shadow: 0 0 0 1.5px var(--bg-primary), 0 0 0 3px var(--primary-color); }\n@keyframes vpBarIn { from { transform: scaleY(0); } }\n\n/* ThroughputChart 堆叠柱状图 + 峰值直标 + 玻璃悬停提示 */\n.tp-chart { display: flex; flex-direction: column; gap: 12px; }\n.tp-legend { display: flex; flex-wrap: wrap; align-items: center; gap: 16px; font-size: 12.5px; color: var(--text-secondary); }\n.tp-legend-item { display: inline-flex; align-items: center; gap: 6px; }\n.tp-legend-item b { font-family: var(--font-mono); font-weight: 650; color: var(--text-primary); font-variant-numeric: tabular-nums; }\n.tp-swatch { width: 9px; height: 9px; border-radius: 3px; flex: none; }\n.tp-swatch.ok { background: var(--viz-success); }\n.tp-swatch.bad { background: var(--viz-failure); }\n.tp-swatch.primary { background: var(--primary-color); }\n\n.tp-plot { display: flex; gap: 8px; padding-top: 22px; }\n.tp-yaxis { position: relative; width: 46px; flex: none; }\n.tp-ytick { position: absolute; right: 0; transform: translateY(-50%); font-family: var(--font-mono); font-size: 11px; color: var(--text-tertiary); font-variant-numeric: tabular-nums; white-space: nowrap; }\n.tp-canvas { position: relative; flex: 1; min-width: 0; }\n.tp-gridlines { position: absolute; inset: 0; pointer-events: none; }\n.tp-gridline { position: absolute; left: 0; right: 0; height: 1px; background: var(--border-color); }\n.tp-gridline:last-child { background: var(--border-primary); }\n.tp-cols { position: absolute; inset: 0; display: flex; align-items: flex-end; gap: 3px; }\n.tp-col { position: relative; flex: 1 1 0; min-width: 0; height: 100%; border: 0; padding: 0; background: transparent; display: flex; align-items: flex-end; cursor: pointer; }\n.tp-stack { width: 100%; max-width: 24px; height: 100%; margin: 0 auto; display: flex; flex-direction: column; justify-content: flex-end; transform-origin: bottom center; transition: filter 140ms ease; }\n.tp-chart.animate .tp-stack { animation: tpGrow 380ms cubic-bezier(0.4, 0, 0.2, 1) var(--d, 0ms) both; }\n@keyframes tpGrow { from { transform: scaleY(0.03); opacity: 0.4; } to { transform: scaleY(1); opacity: 1; } }\n.tp-col:hover .tp-stack, .tp-col.hot .tp-stack { filter: brightness(1.08); }\n.tp-seg { display: block; width: 100%; border-radius: 4px 4px 0 0; }\n.tp-seg.ok { background: var(--viz-success); }\n.tp-seg.bad { background: var(--viz-failure); }\n.tp-seg.primary { background: var(--primary-color); }\n.tp-seg.gap { margin-bottom: 2px; }\n.tp-seg.sq { border-radius: 0; }\n.tp-idle { display: block; width: 100%; height: 2px; border-radius: var(--radius-full); background: var(--border-primary); }\n.tp-peak { position: absolute; left: 50%; transform: translateX(-50%); margin-bottom: 5px; font-family: var(--font-mono); font-size: 11px; font-weight: 650; color: var(--text-secondary); white-space: nowrap; pointer-events: none; }\n.tp-tooltip {\n  position: absolute;\n  top: 4px;\n  z-index: 4;\n  min-width: 148px;\n  padding: 8px 12px;\n  border-radius: 10px;\n  --glass-blur: 10px;\n  border: 1px solid var(--glass-border);\n  background: var(--glass-bg);\n  backdrop-filter: var(--glass-backdrop-filter);\n  -webkit-backdrop-filter: var(--glass-backdrop-filter);\n  box-shadow: var(--shadow-lg);\n  font-size: 12px;\n  color: var(--text-secondary);\n  pointer-events: none;\n  display: flex;\n  flex-direction: column;\n  gap: 3px;\n  transition: left 180ms var(--ease-out-strong), transform 180ms var(--ease-out-strong), opacity 140ms ease;\n}\n.tp-tooltip b { font-family: var(--font-mono); color: var(--text-primary); font-variant-numeric: tabular-nums; }\n.tp-xaxis { display: flex; gap: 3px; margin-left: 54px; height: 18px; align-items: flex-end; }\n.tp-xaxis span { flex: 1 1 0; min-width: 0; text-align: center; font-family: var(--font-mono); font-size: 10.5px; color: var(--text-tertiary); white-space: nowrap; overflow: visible; }\n.cx-readout { font-family: var(--font-mono); font-size: 12px; color: var(--text-secondary); font-variant-numeric: tabular-nums; min-height: 18px; }\n.cx-readout strong { color: var(--text-primary); font-weight: 650; }\n\n/* 堆叠占比条 */\n.cx-stack-bar { display: flex; gap: 2px; height: 9px; border-radius: 4px; overflow: hidden; background: var(--bg-tertiary); }\n.cx-stack-bar i { display: block; height: 100%; border-radius: 3px; min-width: 3px; }\n.cx-legend { display: flex; flex-wrap: wrap; gap: 8px 16px; font-size: 12px; color: var(--text-secondary); }\n.cx-legend span { display: inline-flex; align-items: center; gap: 6px; }\n.cx-legend i { width: 8px; height: 8px; border-radius: 2px; }\n\n/* QuotaTimeline 配额恢复时间线 */\n.cx-tl { border: 1px solid var(--border-color); border-radius: 12px; background: var(--bg-primary); overflow: hidden; }\n.cx-tl-axis, .cx-tl-row { display: grid; grid-template-columns: 210px minmax(0, 1fr); align-items: stretch; }\n.cx-tl-axis { height: 36px; border-bottom: 1px solid var(--border-color); background: color-mix(in srgb, var(--bg-secondary) 60%, transparent); font-family: var(--font-mono); font-size: 11px; color: var(--text-tertiary); }\n.cx-tl-row + .cx-tl-row { border-top: 1px solid var(--border-color); }\n.cx-tl-label { display: flex; align-items: center; gap: 9px; padding: 0 14px; min-height: 48px; border: 0; border-right: 1px solid var(--border-color); background: transparent; text-align: left; font-size: 12.5px; font-weight: 600; color: var(--text-primary); min-width: 0; }\n.cx-tl-label.head { min-height: 36px; font-family: var(--font-mono); font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.06em; color: var(--text-tertiary); cursor: default; }\n.cx-tl-label:not(.head):hover { background: var(--bg-tertiary); }\n.cx-tl-label span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.cx-tl-track, .cx-tl-ticks { position: relative; margin: 0 22px; min-height: 36px; }\n.cx-tl-tick { position: absolute; top: 50%; transform: translate(-50%, -50%); white-space: nowrap; font-variant-numeric: tabular-nums; }\n.cx-tl-now { position: absolute; left: 0; top: 6px; bottom: 6px; width: 2px; border-radius: 2px; background: var(--viz-success); }\n.cx-tl-pin { position: absolute; top: 50%; transform: translate(-50%, -50%); height: 22px; padding: 0 8px; border-radius: var(--radius-full); border: 1px solid var(--border-color); background: var(--bg-primary); font-family: var(--font-mono); font-size: 11px; font-weight: 650; white-space: nowrap; cursor: pointer; transition: transform 150ms var(--ease-out-strong), box-shadow 150ms ease; }\n.cx-tl-pin:hover { transform: translate(-50%, -50%) scale(1.08); box-shadow: var(--shadow); z-index: 3; }\n.cx-tl-pin.ok { background: var(--success-badge-bg); border-color: var(--success-badge-border); color: var(--success-badge-text); }\n.cx-tl-pin.warn { background: var(--warning-bg); border-color: var(--warning-border); color: var(--warning-text); }\n.cx-tl-pin.bad { background: var(--failure-badge-bg); border-color: var(--failure-badge-border); color: var(--failure-badge-text); }\n.cx-tl-pin.up { top: 29%; }\n.cx-tl-pin.down { top: 71%; }\n.cx-tl-row.tall .cx-tl-label, .cx-tl-row.tall .cx-tl-track { min-height: 58px; }\n.cx-tl-none { position: absolute; left: 12px; top: 50%; transform: translateY(-50%); font-size: 12px; color: var(--text-quaternary); }\n\n/* Unified Diff */\n.cx-diff { border: 1px solid var(--border-color); border-radius: 10px; overflow: auto; max-height: 440px; background: var(--bg-secondary); }\n.cx-diff table { width: 100%; border-collapse: collapse; font: 12px/1.6 var(--font-mono); }\n.cx-diff td { padding: 0 10px; white-space: pre; }\n.cx-diff td.ln { width: 44px; text-align: right; color: var(--text-quaternary); user-select: none; border-right: 1px solid var(--border-color); }\n.cx-diff td.sg { width: 18px; text-align: center; user-select: none; padding: 0; font-weight: 700; }\n.cx-diff tr.add { background: var(--success-badge-bg); color: var(--success-badge-text); }\n.cx-diff tr.del { background: var(--failure-badge-bg); color: var(--failure-badge-text); }\n\n/* 紧凑密度与无障碍降动效 */\n:root[data-density=\"compact\"] .main-content { padding-top: 64px; }\n:root[data-density=\"compact\"] .cx-table td { padding: 8px 14px; }\n:root[data-density=\"compact\"] .cx-stat { padding: 14px 16px; }\n@media (prefers-reduced-motion: reduce) {\n  *, *::before, *::after { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }\n}\n\n/* ==========================================================================\n   响应式断点（含 620px 移动端适配）\n   ========================================================================== */\n@media (max-width: 1120px) {\n  .cx-grid.c4, .cx-stat-strip { grid-template-columns: repeat(2, minmax(0, 1fr)); }\n  .cx-grid.main-side { grid-template-columns: minmax(0, 1fr); }\n}\n@media (max-width: 820px) {\n  :root {\n    --shell-gutter: 12px;\n    --sidebar-panel-width: min(272px, calc(100vw - 24px));\n    --floating-control-size: 36px;\n    --content-center-x: 50%;\n  }\n  .sidebar-toggle-floating { display: none; }\n  .mobile-sidebar-actions { display: inline-flex; top: 12px; left: 12px; padding: 5px; border-radius: 14px; }\n  .header-actions { top: 12px; right: 12px; padding: 5px; border-radius: 14px; }\n  .sidebar { position: fixed; top: 0; bottom: 0; left: 0; z-index: 65; width: var(--sidebar-panel-width); transform: translateX(-104%); box-shadow: var(--floating-shadow); }\n  .app-shell[data-open=\"true\"] .sidebar { transform: none; }\n  .app-shell[data-collapsed=\"true\"] .sidebar-brand-text,\n  .app-shell[data-collapsed=\"true\"] .nav-group-label,\n  .app-shell[data-collapsed=\"true\"] .nav-label,\n  .app-shell[data-collapsed=\"true\"] .sidebar-account-info { display: block; }\n  .app-shell[data-collapsed=\"true\"] .nav-item { justify-content: flex-start; padding: 7px 10px; }\n  .app-shell[data-collapsed=\"true\"] .nav-badge { position: static; margin-left: auto; }\n  .cx-grid.c2, .cx-grid.c3, .cx-form-grid { grid-template-columns: minmax(0, 1fr); }\n  .cx-tl-axis, .cx-tl-row { grid-template-columns: 128px minmax(0, 1fr); }\n  .cx-unlock-hero { display: none; }\n  .cx-unlock-form-wrap { max-width: none; }\n}\n@media (max-width: 620px) {\n  body { overflow: auto; }\n  .app-shell { height: auto; min-height: 100dvh; overflow: visible; }\n  .main-body { height: auto; overflow: visible; }\n  .content { height: auto; overflow: visible; }\n  .main-content { padding: 68px 14px 96px; }\n  .cx-grid.c4, .cx-stat-strip { grid-template-columns: minmax(0, 1fr); }\n  .hdr-live span { display: none; }\n  .cx-search { flex: 1 1 100%; }\n  .cx-search .cx-input { width: 100%; }\n  .cx-floatbar { left: 12px; right: 12px; transform: none; width: auto; flex-direction: column; align-items: stretch; gap: 8px; animation: none; }\n}\n\n/* ==========================================================================\n   总览 Dashboard：Ambient 网格 + 巨型判词 Hero + 玻璃遥测卡 + LiveWire + 4 KPI + ThroughputChart + 凭据健康与系统参数 + 快捷入口\n   ========================================================================== */\n.db-page {\n  position: relative;\n  width: 100%;\n  display: flex;\n  flex-direction: column;\n  gap: clamp(32px, 5vh, 52px);\n}\n\n/* 环境层：淡绿顶部 wash + 72px 建筑网格 */\n.db-ambient {\n  position: absolute;\n  inset: -40px 0 auto;\n  height: 520px;\n  z-index: 0;\n  overflow: hidden;\n  pointer-events: none;\n}\n.db-wash {\n  position: absolute;\n  top: 0;\n  left: 50%;\n  width: min(960px, 96vw);\n  height: 460px;\n  transform: translateX(-50%);\n  background: radial-gradient(ellipse 75% 70% at 50% 18%, color-mix(in srgb, var(--viz-success) 10%, transparent), transparent 70%);\n  mask-image: linear-gradient(to bottom, transparent, #000 24%, #000 62%, transparent);\n  -webkit-mask-image: linear-gradient(to bottom, transparent, #000 24%, #000 62%, transparent);\n}\n.db-grid-wash {\n  position: absolute;\n  inset: 0;\n  background-image:\n    linear-gradient(to right, var(--border-color) 1px, transparent 1px),\n    linear-gradient(to bottom, var(--border-color) 1px, transparent 1px);\n  background-size: 72px 72px;\n  opacity: 0.26;\n  mask-image: linear-gradient(to bottom, transparent, #000 56px), radial-gradient(ellipse 70% 60% at 50% 0%, #000 0%, transparent 78%);\n  -webkit-mask-image: linear-gradient(to bottom, transparent, #000 56px), radial-gradient(ellipse 70% 60% at 50% 0%, #000 0%, transparent 78%);\n  mask-composite: intersect;\n  -webkit-mask-composite: source-in;\n}\n\n/* Hero 区域 */\n.db-hero {\n  position: relative;\n  z-index: 1;\n  display: grid;\n  grid-template-columns: minmax(0, 1.12fr) minmax(300px, 0.88fr);\n  gap: clamp(24px, 4vw, 52px);\n  align-items: center;\n  padding-top: clamp(8px, 2vh, 24px);\n  padding-bottom: clamp(68px, 10vh, 112px);\n}\n.db-hero-wire {\n  position: absolute;\n  left: 0;\n  right: 0;\n  bottom: -6px;\n  height: clamp(84px, 13vh, 136px);\n  z-index: 0;\n  pointer-events: none;\n}\n.db-hero-copy {\n  position: relative;\n  z-index: 1;\n  display: flex;\n  flex-direction: column;\n  align-items: flex-start;\n  gap: 14px;\n  min-width: 0;\n}\n.db-hero-title {\n  margin: 0;\n  font-size: clamp(40px, 5.4vw, 72px);\n  line-height: 1.05;\n  font-weight: 750;\n  letter-spacing: -0.035em;\n  color: var(--text-primary);\n  text-wrap: balance;\n}\n.db-hero-dot {\n  display: inline;\n  margin-inline-start: 4px;\n  letter-spacing: 0;\n}\n.db-hero-dot.live { animation: periodBreath 3.2s ease-in-out 1.4s infinite; }\n@keyframes periodBreath { 0%, 100% { opacity: 1; } 50% { opacity: 0.42; } }\n\n.db-hero-meta {\n  font-family: var(--font-mono);\n  font-size: 13px;\n  letter-spacing: 0.015em;\n  color: var(--text-secondary);\n  font-variant-numeric: tabular-nums;\n}\n.db-hero-desc {\n  font-size: 14px;\n  line-height: 1.6;\n  color: var(--text-secondary);\n  max-width: 540px;\n}\n.db-hero-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-top: 2px; }\n.db-primary-pill {\n  display: inline-flex;\n  align-items: center;\n  gap: 7px;\n  padding: 11px 22px;\n  border-radius: var(--radius-full);\n  border: 1px solid transparent;\n  background: var(--primary-solid);\n  color: var(--primary-contrast);\n  font-size: 14px;\n  font-weight: 600;\n  text-decoration: none;\n  transition: transform var(--dur-press) var(--ease-out-strong), background 150ms ease, box-shadow var(--dur-hover) var(--ease-out-strong);\n}\n.db-primary-pill:hover { transform: translateY(-1px); background: var(--primary-solid-hover); box-shadow: 0 12px 26px color-mix(in srgb, var(--primary-solid) 24%, transparent); }\n.db-primary-pill:active { transform: translateY(0) scale(0.97); }\n.db-ghost-link {\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  padding: 10px 8px;\n  border: 0;\n  background: transparent;\n  color: var(--text-secondary);\n  font-size: 14px;\n  font-weight: 600;\n  text-decoration: none;\n  transition: color 150ms ease;\n}\n.db-ghost-link:hover { color: var(--text-primary); }\n.db-ghost-link .arr { display: inline-block; transition: transform var(--dur-hover) var(--ease-out-strong); }\n.db-ghost-link:hover .arr { transform: translateX(3px); }\n\n/* 右侧悬浮玻璃遥测卡 */\n.db-hero-panel {\n  --glass-blur: 14px;\n  position: relative;\n  z-index: 1;\n  display: flex;\n  flex-direction: column;\n  gap: 6px;\n  padding: clamp(20px, 2.4vw, 26px);\n  border-radius: 20px;\n  border: 1px solid var(--glass-border);\n  background: linear-gradient(145deg, color-mix(in srgb, var(--bg-primary) 92%, transparent), color-mix(in srgb, var(--bg-secondary) 76%, transparent));\n  backdrop-filter: var(--glass-backdrop-filter);\n  -webkit-backdrop-filter: var(--glass-backdrop-filter);\n  box-shadow: var(--shadow-lg);\n}\n.db-panel-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; }\n.db-panel-label { font-family: var(--font-mono); font-size: 11px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: var(--text-tertiary); }\n.db-live-pill {\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  padding: 3px 9px;\n  border-radius: var(--radius-full);\n  border: 1px solid color-mix(in srgb, var(--viz-success) 35%, transparent);\n  background: color-mix(in srgb, var(--viz-success) 9%, transparent);\n  font-family: var(--font-mono);\n  font-size: 10px;\n  font-weight: 700;\n  letter-spacing: 0.12em;\n  text-transform: uppercase;\n  color: var(--success-badge-text);\n}\n.db-live-pill i { width: 6px; height: 6px; border-radius: 50%; background: var(--viz-success); animation: livePing 2s ease-out infinite; }\n.db-hero-figure { font-family: var(--font-mono); font-size: clamp(38px, 4.8vw, 56px); line-height: 1.05; font-weight: 650; letter-spacing: -0.025em; color: var(--text-primary); font-variant-numeric: tabular-nums; }\n.db-hero-sub { font-family: var(--font-mono); font-size: 12px; color: var(--text-secondary); }\n.db-ratio-bar { display: flex; gap: 2px; height: 6px; margin-top: 8px; border-radius: 4px; overflow: hidden; }\n.db-ratio-seg { display: block; min-width: 4px; border-radius: 3px; }\n.db-ratio-seg.ok { background: var(--viz-success); }\n.db-ratio-seg.bad { background: var(--viz-failure); }\n.db-hero-split {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 10px 18px;\n  padding-top: 10px;\n  margin-top: 4px;\n  border-top: 1px solid var(--border-color);\n  font-size: 12px;\n  color: var(--text-secondary);\n}\n.db-split-item { display: inline-flex; align-items: center; gap: 6px; }\n.db-split-item b { font-family: var(--font-mono); color: var(--text-primary); font-variant-numeric: tabular-nums; }\n\n/* 区块面板 */\n.db-panel {\n  display: flex;\n  flex-direction: column;\n  gap: 16px;\n  padding: clamp(18px, 2.2vw, 24px);\n  border-radius: 16px;\n  border: 1px solid var(--border-color);\n  background: color-mix(in srgb, var(--bg-primary) 86%, transparent);\n}\n.db-panel-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; }\n.db-panel-title { font-size: 17px; font-weight: 700; letter-spacing: -0.015em; color: var(--text-primary); }\n\n/* 当前账号 4 窗口配额条 */\n.db-quota-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px 20px; }\n\n/* 健康分段条与开关胶囊 */\n.db-health-bar { display: flex; gap: 2px; height: 10px; }\n.db-health-seg { display: block; min-width: 4px; border-radius: 3px; }\n.db-health-seg.ok { background: var(--viz-success); }\n.db-health-seg.warn { background: var(--amber-color); }\n.db-health-seg.bad { background: var(--viz-failure); }\n.db-health-seg.off { background: var(--text-quaternary); }\n\n.db-toggle-list { display: flex; flex-wrap: wrap; gap: 6px; }\n.db-toggle-pill {\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  padding: 5px 10px;\n  border-radius: var(--radius-full);\n  border: 1px solid var(--border-color);\n  background: color-mix(in srgb, var(--bg-secondary) 65%, transparent);\n  font-size: 12px;\n  color: var(--text-secondary);\n}\n.db-toggle-pill b { font-family: var(--font-mono); font-weight: 650; color: var(--text-primary); }\n.db-toggle-pill.on { border-color: color-mix(in srgb, var(--viz-success) 40%, transparent); background: color-mix(in srgb, var(--viz-success) 10%, transparent); }\n.db-toggle-pill.on b { color: var(--success-badge-text); }\n.db-toggle-pill.warn { border-color: var(--warning-border); background: var(--warning-bg); }\n.db-toggle-pill.warn b { color: var(--warning-text); }\n\n/* 快捷入口 3 列 CTA 卡片 */\n.db-cta-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; }\n.db-cta-card {\n  display: flex;\n  align-items: center;\n  gap: 14px;\n  padding: 15px 18px;\n  border-radius: 14px;\n  border: 1px solid var(--border-color);\n  background: color-mix(in srgb, var(--bg-primary) 80%, transparent);\n  text-decoration: none;\n  color: var(--text-primary);\n  transition: transform var(--dur-press) var(--ease-out-strong), border-color 150ms ease, box-shadow var(--dur-hover) var(--ease-out-strong);\n}\n.db-cta-card:hover { transform: translateY(-2px); border-color: var(--border-hover); box-shadow: 0 12px 26px rgb(0 0 0 / 0.1); }\n.db-cta-card:active { transform: translateY(0) scale(0.985); }\n.db-cta-icon {\n  width: 36px;\n  height: 36px;\n  border-radius: 9px;\n  border: 1px solid var(--border-color);\n  background: color-mix(in srgb, var(--text-primary) 5%, transparent);\n  display: inline-grid;\n  place-items: center;\n  flex: none;\n  color: var(--text-primary);\n}\n.db-cta-icon svg { width: 18px; height: 18px; fill: none; stroke: currentColor; stroke-width: 1.85; stroke-linecap: round; stroke-linejoin: round; }\n.db-cta-title { flex: 1; min-width: 0; font-size: 14.5px; font-weight: 650; }\n.db-cta-sub { display: block; font-size: 11.5px; font-weight: 400; color: var(--text-tertiary); margin-top: 1px; }\n.db-cta-arr { font-size: 15px; color: var(--text-tertiary); opacity: 0.6; transition: transform var(--dur-hover) var(--ease-out-strong), opacity 150ms ease; }\n.db-cta-card:hover .db-cta-arr { transform: translateX(3px); opacity: 1; }\n\n@media (max-width: 900px) {\n  .db-hero { grid-template-columns: minmax(0, 1fr); padding-bottom: 12px; }\n  .db-hero-wire { position: relative; left: auto; right: auto; bottom: auto; height: 64px; margin-top: 2px; }\n  .db-cta-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }\n}\n@media (max-width: 620px) {\n  .db-quota-grid, .db-cta-grid { grid-template-columns: minmax(0, 1fr); }\n  .db-hero-title { font-size: 38px; }\n}\n\n/* 实时日志页 */\n.lg-head { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 12px 24px; }\n.lg-head h1 { font-size: 26px; font-weight: 700; letter-spacing: -0.025em; }\n.lg-card {\n  display: flex;\n  flex-direction: column;\n  border: 1px solid var(--border-color);\n  border-radius: 12px;\n  background: var(--bg-primary);\n  overflow: hidden;\n  min-height: min(620px, calc(100dvh - 190px));\n}\n.lg-filters {\n  display: flex;\n  align-items: center;\n  flex-wrap: wrap;\n  gap: 10px;\n  padding: 14px 16px;\n  border-bottom: 1px solid var(--border-color);\n}\n.lg-stream {\n  flex: 1;\n  overflow-y: auto;\n  max-height: min(640px, calc(100dvh - 260px));\n  padding: 10px 14px;\n  background: color-mix(in srgb, var(--bg-secondary) 55%, var(--bg-primary));\n  font: 12.5px/1.65 var(--font-mono);\n  display: flex;\n  flex-direction: column;\n  gap: 2px;\n}\n.lg-line {\n  display: grid;\n  grid-template-columns: 74px 58px 82px minmax(0, 1fr);\n  gap: 10px;\n  padding: 4px 8px;\n  border-radius: 6px;\n  align-items: baseline;\n}\n.lg-line:hover { background: var(--bg-tertiary); }\n.lg-ts { color: var(--text-tertiary); font-variant-numeric: tabular-nums; }\n.lg-lvl { font-size: 10.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; }\n.lg-lvl.audit { color: var(--primary-color); }\n.lg-lvl.info { color: var(--viz-success); }\n.lg-lvl.warn { color: var(--amber-color); }\n.lg-lvl.error { color: var(--viz-failure); }\n.lg-cat { color: var(--text-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\n.lg-msg { color: var(--text-primary); word-break: break-word; font-family: var(--font-sans); }\n@media (max-width: 620px) {\n  .lg-line { grid-template-columns: 62px 46px minmax(0, 1fr); }\n  .lg-cat { display: none; }\n}\n\n/* ==========================================================================\n   账号与凭证池（VaultPulse 谱条 · 卡片网格 / 列表双视图 · 详情抽屉 · 导入与 OAuth）\n   ========================================================================== */\n\n.ac-head-title {\n  margin-top: 4px;\n}\n\n/* 预约 / 占用提示横幅 */\n.ac-banner {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 12px 16px;\n  flex-wrap: wrap;\n  padding: 13px 16px;\n  border-radius: 14px;\n  border: 1px solid var(--border-color);\n  background: color-mix(in srgb, var(--bg-primary) 86%, transparent);\n  font-size: 13px;\n  line-height: 1.55;\n  color: var(--text-secondary);\n}\n.ac-banner.pending {\n  border-color: var(--amber-30);\n  background: color-mix(in srgb, var(--amber-10) 72%, var(--bg-primary));\n  color: var(--text-primary);\n}\n.ac-banner.busy {\n  border-color: var(--primary-30);\n  background: color-mix(in srgb, var(--primary-8) 70%, var(--bg-primary));\n  color: var(--text-primary);\n}\n.ac-banner-body {\n  display: flex;\n  align-items: center;\n  gap: 10px;\n  flex: 1 1 320px;\n  min-width: 0;\n}\n.ac-banner-dot {\n  width: 8px;\n  height: 8px;\n  border-radius: 50%;\n  flex: none;\n  background: var(--primary-color);\n}\n.ac-banner.pending .ac-banner-dot {\n  background: var(--amber-color);\n  box-shadow: 0 0 0 4px var(--amber-10);\n}\n.ac-banner-actions {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  flex-wrap: wrap;\n  flex: none;\n}\n\n/* VaultPulse 账号池健康谱条卡 */\n.ac-vault-card {\n  display: flex;\n  flex-direction: column;\n  gap: 12px;\n  padding: 15px 18px;\n  border-radius: 14px;\n  border: 1px solid var(--border-color);\n  background: color-mix(in srgb, var(--bg-primary) 86%, transparent);\n}\n.ac-vault-head {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 10px 16px;\n  flex-wrap: wrap;\n}\n.ac-vault-title-wrap {\n  display: flex;\n  align-items: center;\n  gap: 10px;\n  flex-wrap: wrap;\n}\n.ac-vault-total {\n  font-family: var(--font-mono);\n  font-size: 11.5px;\n  font-weight: 600;\n  color: var(--text-tertiary);\n  font-variant-numeric: tabular-nums;\n}\n.ac-vault-pills {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  flex-wrap: wrap;\n}\n.ac-vault-pill {\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  height: 24px;\n  padding: 0 9px;\n  border-radius: var(--radius-full);\n  border: 1px solid var(--border-color);\n  background: color-mix(in srgb, var(--bg-secondary) 70%, transparent);\n  color: var(--text-secondary);\n  font-size: 11.5px;\n  font-weight: 600;\n  transition: border-color 150ms ease, background-color 150ms ease, color 150ms ease;\n}\n.ac-vault-pill:hover {\n  border-color: var(--border-hover);\n  color: var(--text-primary);\n}\n.ac-vault-pill.active {\n  border-color: var(--primary-30);\n  background: var(--primary-10);\n  color: var(--primary-active);\n}\n.ac-vault-pill b {\n  font-family: var(--font-mono);\n  font-weight: 700;\n  font-variant-numeric: tabular-nums;\n  color: var(--text-primary);\n}\n\n/* 筛选与操作工具栏 */\n.ac-toolbar {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 10px 12px;\n  flex-wrap: wrap;\n}\n.ac-toolbar-left,\n.ac-toolbar-right {\n  display: flex;\n  align-items: center;\n  gap: 10px;\n  flex-wrap: wrap;\n  min-width: 0;\n}\n.ac-select-all {\n  padding: 0 2px;\n}\n\n.ac-filter-group {\n  display: inline-flex;\n  align-items: center;\n  gap: 2px;\n  padding: 3px;\n  border-radius: var(--radius-full);\n  border: 1px solid var(--border-color);\n  background: var(--bg-tertiary);\n  flex-wrap: wrap;\n}\n.ac-filter-pill {\n  display: inline-flex;\n  align-items: center;\n  gap: 5px;\n  height: 28px;\n  padding: 0 11px;\n  border: 0;\n  border-radius: var(--radius-full);\n  background: transparent;\n  color: var(--text-secondary);\n  font-size: 12px;\n  font-weight: 600;\n  white-space: nowrap;\n  transition: background-color 150ms ease, color 150ms ease, box-shadow 150ms ease, transform var(--dur-press) var(--ease-out-strong);\n}\n.ac-filter-pill:hover:not(.active) {\n  color: var(--text-primary);\n}\n.ac-filter-pill:active {\n  transform: scale(0.97);\n}\n.ac-filter-pill.active {\n  background: var(--floating-surface);\n  color: var(--text-primary);\n  box-shadow: 0 1px 3px rgb(0 0 0 / 0.1), 0 1px 2px rgb(0 0 0 / 0.06);\n}\n.ac-filter-pill .cx-count {\n  min-width: 17px;\n  height: 16px;\n  line-height: 16px;\n  padding: 0 5px;\n  font-size: 10.5px;\n}\n.ac-filter-pill.active .cx-count {\n  background: var(--count-badge-bg);\n  color: var(--count-badge-text);\n}\n\n.ac-sort {\n  min-width: 142px;\n  border-radius: 10px;\n}\n.ac-view-seg button {\n  display: inline-flex;\n  align-items: center;\n  gap: 5px;\n}\n.ac-view-seg svg {\n  width: 13px;\n  height: 13px;\n  fill: none;\n  stroke: currentColor;\n  stroke-width: 1.9;\n  stroke-linecap: round;\n  stroke-linejoin: round;\n}\n\n/* 卡片网格视图（默认） */\n.ac-grid {\n  display: grid;\n  grid-template-columns: repeat(auto-fill, minmax(340px, 1fr));\n  gap: 16px;\n  align-items: stretch;\n}\n\n.ac-card {\n  position: relative;\n  display: flex;\n  flex-direction: column;\n  gap: 12px;\n  padding: 16px;\n  border-radius: 14px;\n  border: 1px solid var(--border-color);\n  background: color-mix(in srgb, var(--bg-primary) 88%, transparent);\n  min-width: 0;\n  transition: border-color 160ms ease, box-shadow 160ms ease, background-color 160ms ease, opacity 160ms ease;\n}\n.ac-card:hover {\n  border-color: var(--border-hover);\n}\n.ac-card.is-active {\n  border-color: color-mix(in srgb, var(--viz-success) 55%, var(--border-color));\n  box-shadow: 0 0 0 1px color-mix(in srgb, var(--viz-success) 20%, transparent);\n}\n.ac-card.is-pending {\n  border-color: color-mix(in srgb, var(--amber-color) 55%, var(--border-color));\n  box-shadow: 0 0 0 1px color-mix(in srgb, var(--amber-color) 18%, transparent);\n}\n.ac-card.is-selected {\n  border-color: var(--primary-color);\n  background: color-mix(in srgb, var(--primary-8) 70%, var(--bg-primary));\n}\n.ac-card.is-disabled {\n  opacity: 0.65;\n  background: color-mix(in srgb, var(--bg-primary) 60%, var(--bg-tertiary));\n}\n.ac-card.is-disabled:hover {\n  opacity: 0.85;\n}\n\n/* 卡片顶部：勾选 + 身份徽标/邮箱 + 快捷图标按钮 */\n.ac-card-head {\n  display: flex;\n  align-items: flex-start;\n  gap: 10px;\n  min-width: 0;\n}\n.ac-card-check {\n  margin-top: 3px;\n  flex: none;\n}\n.ac-card-ident {\n  flex: 1;\n  min-width: 0;\n  display: flex;\n  flex-direction: column;\n  gap: 6px;\n}\n.ac-card-badges {\n  display: flex;\n  align-items: center;\n  gap: 5px;\n  flex-wrap: wrap;\n}\n.ac-prio {\n  display: inline-flex;\n  align-items: center;\n  height: 19px;\n  padding: 0 6px;\n  border-radius: var(--radius-full);\n  border: 1px solid color-mix(in srgb, var(--text-quaternary) 28%, transparent);\n  background: color-mix(in srgb, var(--text-quaternary) 10%, transparent);\n  color: var(--text-secondary);\n  font-family: var(--font-mono);\n  font-size: 10.5px;\n  font-weight: 700;\n  font-variant-numeric: tabular-nums;\n  line-height: 1;\n}\n.ac-card-email {\n  border: 0;\n  padding: 0;\n  background: none;\n  text-align: left;\n  font-size: 14.5px;\n  font-weight: 650;\n  line-height: 1.35;\n  letter-spacing: -0.005em;\n  color: var(--text-primary);\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n  max-width: 100%;\n  transition: color 140ms ease;\n}\n.ac-card-email:hover {\n  color: var(--primary-active);\n}\n.ac-card-quick {\n  display: flex;\n  align-items: center;\n  gap: 4px;\n  flex: none;\n}\n.ac-icon-outline {\n  width: 28px;\n  height: 28px;\n  padding: 0;\n  display: inline-flex;\n  align-items: center;\n  justify-content: center;\n  border-radius: var(--radius-md);\n  border: 1px solid var(--border-color);\n  background: transparent;\n  color: var(--text-secondary);\n  transition: background-color 150ms ease, border-color 150ms ease, color 150ms ease, transform var(--dur-press) var(--ease-out-strong);\n}\n.ac-icon-outline:hover:not(:disabled) {\n  background: var(--bg-tertiary);\n  border-color: var(--border-hover);\n  color: var(--text-primary);\n}\n.ac-icon-outline:active:not(:disabled) {\n  transform: scale(0.95);\n}\n.ac-icon-outline:disabled {\n  opacity: 0.45;\n  cursor: not-allowed;\n}\n.ac-icon-outline svg {\n  width: 14px;\n  height: 14px;\n  fill: none;\n  stroke: currentColor;\n  stroke-width: 1.9;\n  stroke-linecap: round;\n  stroke-linejoin: round;\n}\n\n/* 验活异常提示行 */\n.ac-card-warn {\n  display: flex;\n  align-items: center;\n  gap: 7px;\n  padding: 6px 9px;\n  border-radius: var(--radius-md);\n  border: 1px solid var(--warning-border);\n  background: var(--warning-bg);\n  color: var(--warning-text);\n  font-size: 12px;\n  line-height: 1.4;\n}\n.ac-card-warn svg {\n  width: 14px;\n  height: 14px;\n  flex: none;\n  fill: none;\n  stroke: currentColor;\n  stroke-width: 2;\n  stroke-linecap: round;\n}\n\n/* 下沉配额盒（4 窗口） */\n.ac-quota-box {\n  background: color-mix(in srgb, var(--bg-tertiary) 55%, transparent);\n  border: 1px solid color-mix(in srgb, var(--border-color) 80%, transparent);\n  border-radius: 10px;\n  padding: 12px;\n}\n.ac-quota-grid {\n  display: grid;\n  grid-template-columns: repeat(2, minmax(0, 1fr));\n  gap: 10px 14px;\n}\n.ac-quota-box .cx-meter {\n  gap: 4px;\n}\n.ac-quota-box .cx-meter-top {\n  font-size: 11.5px;\n}\n.ac-quota-box .cx-meter-sub {\n  font-size: 10.5px;\n}\n\n/* 遥测元数据行 */\n.ac-meta-strip {\n  display: flex;\n  align-items: center;\n  flex-wrap: wrap;\n  gap: 4px 7px;\n  font-family: var(--font-mono);\n  font-size: 11.5px;\n  font-variant-numeric: tabular-nums;\n  color: var(--text-tertiary);\n}\n.ac-meta-sep {\n  color: var(--text-quaternary);\n  user-select: none;\n}\n.ac-meta-val {\n  color: var(--text-secondary);\n  font-weight: 600;\n}\n\n/* 卡片底部动作栏 */\n.ac-card-foot {\n  margin-top: auto;\n  padding-top: 11px;\n  border-top: 1px solid color-mix(in srgb, var(--border-color) 75%, transparent);\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px 10px;\n  flex-wrap: wrap;\n}\n.ac-card-tags {\n  display: flex;\n  align-items: center;\n  gap: 5px;\n  flex-wrap: wrap;\n  min-width: 0;\n  flex: 1 1 120px;\n}\n.ac-card-note {\n  max-width: 170px;\n  font-size: 11.5px;\n  color: var(--text-tertiary);\n}\n.ac-card-actions {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  flex-shrink: 0;\n  margin-left: auto;\n}\n.ac-active-pill {\n  background: var(--success-badge-bg);\n  border-color: var(--success-badge-border);\n  color: var(--success-badge-text);\n  opacity: 1 !important;\n  cursor: default !important;\n}\n.ac-mini-switch i {\n  width: 32px;\n  height: 19px;\n}\n.ac-mini-switch i::after {\n  width: 13px;\n  height: 13px;\n}\n.ac-mini-switch input:checked + i::after {\n  transform: translateX(13px);\n}\n\n/* 列表（表格）视图 */\n.ac-table-card {\n  overflow: hidden;\n}\n.ac-table tbody tr.is-active {\n  background: color-mix(in srgb, var(--viz-success) 7%, transparent);\n}\n.ac-table tbody tr.is-selected {\n  background: color-mix(in srgb, var(--primary-8) 70%, transparent);\n}\n.ac-table tbody tr.is-disabled {\n  opacity: 0.65;\n}\n.ac-table-ident {\n  display: flex;\n  align-items: center;\n  gap: 10px;\n  min-width: 200px;\n}\n.ac-table-email {\n  font-size: 13.5px;\n  font-weight: 650;\n  color: var(--text-primary);\n  max-width: 230px;\n}\n.ac-table-meters {\n  display: grid;\n  grid-template-columns: repeat(2, minmax(120px, 1fr));\n  gap: 8px 14px;\n  min-width: 260px;\n}\n.ac-table-meters .cx-meter {\n  gap: 3px;\n}\n.ac-table-meters .cx-meter-top {\n  font-size: 11px;\n}\n.ac-table-actions {\n  display: inline-flex;\n  align-items: center;\n  justify-content: flex-end;\n  gap: 6px;\n}\n\n/* 详情抽屉 */\n.ac-drawer-strip {\n  grid-template-columns: repeat(4, minmax(0, 1fr));\n  gap: 10px;\n}\n.ac-drawer-strip .cx-stat {\n  padding: 13px 14px;\n}\n.ac-drawer-strip .cx-stat-value {\n  font-size: 19px;\n}\n.ac-drawer-sec {\n  display: flex;\n  flex-direction: column;\n  gap: 10px;\n}\n.ac-drawer-sec-head {\n  display: flex;\n  align-items: baseline;\n  justify-content: space-between;\n  gap: 12px;\n  flex-wrap: wrap;\n}\n.ac-drawer-sec-head h3 {\n  font-size: 15.5px;\n  font-weight: 700;\n  letter-spacing: -0.01em;\n  color: var(--text-primary);\n}\n.ac-drawer-sec-head span {\n  font-family: var(--font-mono);\n  font-size: 11.5px;\n  color: var(--text-tertiary);\n}\n\n.ac-drawer-meters {\n  display: grid;\n  grid-template-columns: repeat(2, minmax(0, 1fr));\n  gap: 16px 22px;\n}\n.ac-forecast-list {\n  display: flex;\n  flex-direction: column;\n  gap: 6px;\n  margin-top: 14px;\n  padding-top: 12px;\n  border-top: 1px solid var(--border-color);\n}\n.ac-forecast-line {\n  font-size: 12.5px;\n  line-height: 1.55;\n  color: var(--text-secondary);\n  padding: 8px 11px;\n  border-radius: var(--radius-md);\n  border: 1px solid var(--border-color);\n  background: color-mix(in srgb, var(--bg-secondary) 70%, transparent);\n}\n.ac-forecast-line.warn {\n  border-color: var(--warning-border);\n  background: var(--warning-bg);\n  color: var(--warning-text);\n}\n.ac-forecast-line.bad {\n  border-color: var(--failure-badge-border);\n  background: var(--failure-badge-bg);\n  color: var(--failure-badge-text);\n}\n\n.ac-diff-delta {\n  font-family: var(--font-mono);\n  font-weight: 650;\n  font-variant-numeric: tabular-nums;\n}\n.ac-diff-delta.up { color: var(--success-badge-text); }\n.ac-diff-delta.down { color: var(--warning-text); }\n.ac-diff-delta.drop { color: var(--failure-badge-text); }\n.ac-diff-delta.flat { color: var(--text-tertiary); }\n\n.ac-usage-periods {\n  display: grid;\n  grid-template-columns: repeat(3, minmax(0, 1fr));\n  border-bottom: 1px solid var(--border-color);\n}\n.ac-period-cell {\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n  padding: 14px 16px;\n  min-width: 0;\n}\n.ac-period-cell + .ac-period-cell {\n  border-left: 1px solid var(--border-color);\n}\n.ac-period-label {\n  font-size: 12px;\n  font-weight: 600;\n  color: var(--text-secondary);\n}\n.ac-period-value {\n  font-family: var(--font-mono);\n  font-size: 20px;\n  font-weight: 650;\n  line-height: 1.15;\n  font-variant-numeric: tabular-nums;\n  color: var(--text-primary);\n}\n.ac-period-sub {\n  font-family: var(--font-mono);\n  font-size: 11.5px;\n  color: var(--text-tertiary);\n}\n.ac-usage-chart-wrap {\n  padding: 14px 16px 16px;\n  display: flex;\n  flex-direction: column;\n  gap: 10px;\n}\n\n.ac-cooldown-box {\n  margin-top: 16px;\n  padding-top: 14px;\n  border-top: 1px solid var(--border-color);\n  display: flex;\n  flex-direction: column;\n  gap: 10px;\n}\n.ac-cooldown-chips {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  flex-wrap: wrap;\n}\n.ac-ops-row {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  flex-wrap: wrap;\n}\n.ac-ops-row .ac-remove-btn {\n  margin-left: auto;\n}\n.ac-verify-box {\n  margin-bottom: 12px;\n  padding: 9px 12px;\n  border-radius: var(--radius-md);\n  border: 1px solid var(--border-color);\n  background: color-mix(in srgb, var(--bg-secondary) 70%, transparent);\n  font-size: 12.5px;\n  color: var(--text-secondary);\n}\n.ac-verify-box.bad {\n  border-color: var(--failure-badge-border);\n  background: var(--failure-badge-bg);\n  color: var(--failure-badge-text);\n}\n.ac-verify-box.ok {\n  border-color: var(--success-badge-border);\n  background: var(--success-badge-bg);\n  color: var(--success-badge-text);\n}\n\n/* 导入与 OAuth 对话框 */\n.ac-dropzone {\n  padding: 20px 16px;\n  border: 1.5px dashed var(--border-primary);\n  border-radius: var(--radius-lg);\n  background: color-mix(in srgb, var(--bg-secondary) 70%, transparent);\n  color: var(--text-secondary);\n  text-align: center;\n  font-size: 13px;\n  cursor: pointer;\n  transition: border-color 150ms ease, background-color 150ms ease, color 150ms ease;\n}\n.ac-dropzone:hover,\n.ac-dropzone.over {\n  border-color: var(--primary-color);\n  background: var(--primary-8);\n  color: var(--text-primary);\n}\n.ac-import-list {\n  display: flex;\n  flex-direction: column;\n  max-height: 280px;\n  overflow-y: auto;\n  border: 1px solid var(--border-color);\n  border-radius: var(--radius-md);\n  background: var(--bg-primary);\n}\n.ac-import-item {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 10px;\n  padding: 10px 12px;\n  border-top: 1px solid var(--border-color);\n  cursor: pointer;\n  transition: background-color 140ms ease;\n}\n.ac-import-item:first-child { border-top: 0; }\n.ac-import-item:hover { background: var(--bg-tertiary); }\n.ac-import-item input {\n  width: 15px;\n  height: 15px;\n  accent-color: var(--primary-solid);\n  margin: 0;\n  flex: none;\n}\n.ac-oauth-url {\n  padding: 10px 12px;\n  border-radius: var(--radius-md);\n  background: color-mix(in srgb, var(--bg-secondary) 75%, transparent);\n  border: 1px solid var(--border-color);\n  font-size: 12px;\n  color: var(--text-secondary);\n  word-break: break-all;\n}\n\n/* 紧凑密度 */\n:root[data-density=\"compact\"] .ac-card {\n  padding: 13px 14px;\n  gap: 10px;\n}\n:root[data-density=\"compact\"] .ac-quota-box {\n  padding: 10px;\n}\n\n/* 响应式 */\n@media (max-width: 820px) {\n  .ac-drawer-strip {\n    grid-template-columns: repeat(2, minmax(0, 1fr));\n  }\n}\n@media (max-width: 620px) {\n  .ac-grid {\n    grid-template-columns: minmax(0, 1fr);\n  }\n  .ac-filter-group {\n    width: 100%;\n    border-radius: 12px;\n  }\n  .ac-toolbar-left,\n  .ac-toolbar-right {\n    width: 100%;\n  }\n  .ac-toolbar-right {\n    justify-content: space-between;\n  }\n  .ac-sort {\n    flex: 1;\n  }\n  .ac-quota-grid,\n  .ac-drawer-meters {\n    grid-template-columns: minmax(0, 1fr);\n    gap: 10px;\n  }\n  .ac-usage-periods {\n    grid-template-columns: minmax(0, 1fr);\n  }\n  .ac-period-cell + .ac-period-cell {\n    border-left: 0;\n    border-top: 1px solid var(--border-color);\n  }\n  .ac-ops-row .ac-remove-btn {\n    margin-left: 0;\n  }\n}\n\n/* ==========================================================================\n   智能路由与配额编排（优先级阶梯 Tier Ladder · 右侧粘性策略控制台 · 切换锁 · 恢复时间线）\n   ========================================================================== */\n\n.rt-head-title {\n  margin-top: 4px;\n}\n\n/* 预约切换琥珀玻璃横幅 */\n.rt-pending-banner {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 12px 18px;\n  flex-wrap: wrap;\n  padding: 14px 18px;\n  border-radius: 14px;\n  border: 1px solid var(--amber-30);\n  background: color-mix(in srgb, var(--amber-10) 78%, var(--bg-primary));\n  --glass-blur: 12px;\n  backdrop-filter: var(--glass-backdrop-filter);\n  -webkit-backdrop-filter: var(--glass-backdrop-filter);\n}\n.rt-pending-body {\n  display: flex;\n  align-items: flex-start;\n  gap: 11px;\n  flex: 1 1 320px;\n  min-width: 0;\n}\n.rt-pending-dot {\n  width: 9px;\n  height: 9px;\n  margin-top: 6px;\n  border-radius: 50%;\n  flex: none;\n  background: var(--amber-color);\n  box-shadow: 0 0 0 4px var(--amber-10);\n}\n.rt-pending-title {\n  font-size: 13.5px;\n  font-weight: 650;\n  color: var(--text-primary);\n  line-height: 1.45;\n}\n.rt-pending-sub {\n  margin-top: 2px;\n  font-size: 12px;\n  color: var(--text-secondary);\n}\n.rt-pending-actions {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  flex-wrap: wrap;\n  flex: none;\n}\n\n/* 主双栏布局：左侧阶梯与运行面板 + 右侧 320px 粘性策略控制台 */\n.rt-layout {\n  display: grid;\n  grid-template-columns: minmax(0, 1fr) 320px;\n  gap: 20px;\n  align-items: start;\n}\n.rt-main {\n  display: flex;\n  flex-direction: column;\n  gap: 20px;\n  min-width: 0;\n}\n\n/* ---------- 1. 优先级阶梯卡片（Tier Ladder） ---------- */\n.rt-ladder-card {\n  display: flex;\n  flex-direction: column;\n  gap: 16px;\n  padding: 18px 20px 20px;\n  border-radius: 14px;\n  border: 1px solid var(--border-color);\n  background: color-mix(in srgb, var(--bg-primary) 86%, transparent);\n  min-width: 0;\n}\n.rt-ladder-head {\n  display: flex;\n  align-items: flex-start;\n  justify-content: space-between;\n  gap: 10px 16px;\n  flex-wrap: wrap;\n}\n.rt-ladder-legend {\n  display: flex;\n  align-items: center;\n  gap: 10px;\n  flex-wrap: wrap;\n  font-family: var(--font-mono);\n  font-size: 11px;\n  color: var(--text-tertiary);\n}\n.rt-legend-item {\n  display: inline-flex;\n  align-items: center;\n  gap: 5px;\n  white-space: nowrap;\n}\n.rt-legend-swatch {\n  width: 10px;\n  height: 10px;\n  border-radius: 3px;\n  border: 1.5px solid var(--border-primary);\n  background: var(--bg-secondary);\n  flex: none;\n}\n.rt-legend-swatch.serving {\n  border-color: var(--viz-success);\n  background: color-mix(in srgb, var(--viz-success) 16%, transparent);\n}\n.rt-legend-swatch.pending {\n  border-color: var(--amber-color);\n  background: var(--amber-10);\n}\n.rt-legend-swatch.unavailable {\n  border-style: dashed;\n  border-color: var(--text-quaternary);\n  background: transparent;\n}\n\n/* 顶部评估结论简报条 */\n.rt-verdict-strip {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 12px 16px;\n  flex-wrap: wrap;\n  padding: 12px 14px;\n  border-radius: 11px;\n  border: 1px solid var(--border-color);\n  background: color-mix(in srgb, var(--bg-secondary) 72%, transparent);\n}\n.rt-verdict-strip.ok {\n  border-color: var(--success-badge-border);\n  background: color-mix(in srgb, var(--success-badge-bg) 65%, var(--bg-primary));\n}\n.rt-verdict-strip.warn {\n  border-color: var(--warning-border);\n  background: color-mix(in srgb, var(--warning-bg) 65%, var(--bg-primary));\n}\n.rt-verdict-strip.bad {\n  border-color: var(--failure-badge-border);\n  background: color-mix(in srgb, var(--failure-badge-bg) 65%, var(--bg-primary));\n}\n.rt-verdict-strip.accent {\n  border-color: var(--primary-30);\n  background: color-mix(in srgb, var(--primary-8) 70%, var(--bg-primary));\n}\n.rt-verdict-copy {\n  display: flex;\n  flex-direction: column;\n  gap: 3px;\n  min-width: 0;\n  flex: 1 1 280px;\n}\n.rt-verdict-top {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  flex-wrap: wrap;\n}\n.rt-verdict-headline {\n  font-size: 14px;\n  font-weight: 700;\n  color: var(--text-primary);\n}\n.rt-verdict-meta {\n  font-family: var(--font-mono);\n  font-size: 11.5px;\n  color: var(--text-tertiary);\n  font-variant-numeric: tabular-nums;\n}\n.rt-verdict-reason {\n  font-size: 12.5px;\n  line-height: 1.5;\n  color: var(--text-secondary);\n}\n.rt-verdict-actions {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  flex-wrap: wrap;\n  flex: none;\n}\n\n/* 垂直导轨与阶梯几何 */\n.rt-ladder {\n  --rt-tier-pad: 16px;\n  --rt-index-size: 22px;\n  --rt-rail-x: 28px;\n  --rt-label-x: 49px;\n  display: flex;\n  flex-direction: column;\n  margin: 0;\n  padding: 0;\n  list-style: none;\n}\n\n.rt-entry,\n.rt-exhausted {\n  position: relative;\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  flex-wrap: wrap;\n  gap: 6px 14px;\n  min-height: 34px;\n  padding-left: var(--rt-label-x);\n}\n.rt-entry-dot,\n.rt-exhausted-dot {\n  position: absolute;\n  left: calc(var(--rt-rail-x) - 5px);\n  top: 12px;\n  width: 10px;\n  height: 10px;\n  border-radius: 50%;\n}\n.rt-entry-dot {\n  background: var(--viz-success);\n  box-shadow: 0 0 0 4px color-mix(in srgb, var(--viz-success) 18%, transparent);\n}\n.rt-exhausted-dot {\n  border: 1.5px solid var(--viz-failure);\n  background: color-mix(in srgb, var(--viz-failure) 18%, var(--bg-primary));\n}\n.rt-exhausted-dot.quiet {\n  border-color: var(--text-tertiary);\n  background: var(--bg-secondary);\n}\n.rt-entry-label {\n  font-family: var(--font-mono);\n  font-size: 11.5px;\n  font-weight: 700;\n  letter-spacing: 0.08em;\n  text-transform: uppercase;\n  color: var(--text-primary);\n}\n.rt-exhausted-label {\n  font-family: var(--font-mono);\n  font-size: 11.5px;\n  font-weight: 700;\n  letter-spacing: 0.08em;\n  text-transform: uppercase;\n  color: var(--text-secondary);\n}\n.rt-entry-sub,\n.rt-exhausted-sub {\n  font-family: var(--font-mono);\n  font-size: 11.5px;\n  color: var(--text-tertiary);\n  font-variant-numeric: tabular-nums;\n}\n\n/* 阶梯间导轨段 */\n.rt-gap {\n  position: relative;\n  min-height: 18px;\n}\n.rt-rail {\n  position: absolute;\n  left: var(--rt-rail-x);\n  top: 0;\n  bottom: 0;\n  width: 1px;\n  margin-left: -0.5px;\n  background: var(--border-primary);\n}\n\n/* 单个优先级阶梯框 */\n.rt-tier {\n  position: relative;\n  display: flex;\n  flex-direction: column;\n  gap: 12px;\n  padding: 14px var(--rt-tier-pad) var(--rt-tier-pad);\n  border: 1px solid var(--border-color);\n  border-radius: 14px;\n  background: var(--bg-primary);\n  transition: border-color var(--dur-hover) var(--ease-out-strong), background-color var(--dur-hover) var(--ease-out-strong);\n}\n.rt-tier.is-active {\n  border-color: color-mix(in srgb, var(--viz-success) 42%, var(--border-color));\n}\n.rt-tier.is-pending {\n  border-color: color-mix(in srgb, var(--amber-color) 42%, var(--border-color));\n}\n.rt-tier.is-skipped {\n  border-style: dashed;\n  background: color-mix(in srgb, var(--bg-secondary) 45%, transparent);\n}\n.rt-tier-head {\n  display: flex;\n  align-items: center;\n  flex-wrap: wrap;\n  gap: 6px 10px;\n  min-width: 0;\n  min-height: var(--rt-index-size);\n}\n.rt-tier-index {\n  display: inline-flex;\n  align-items: center;\n  justify-content: center;\n  flex-shrink: 0;\n  width: var(--rt-index-size);\n  height: var(--rt-index-size);\n  border-radius: 50%;\n  background: var(--bg-tertiary);\n  font-family: var(--font-mono);\n  font-size: 11.5px;\n  font-weight: 700;\n  font-variant-numeric: tabular-nums;\n  color: var(--text-secondary);\n}\n.rt-tier.is-active .rt-tier-index {\n  background: var(--viz-success);\n  color: #ffffff;\n}\n.rt-tier.is-pending .rt-tier-index {\n  background: var(--amber-color);\n  color: #ffffff;\n}\n.rt-tier.is-skipped .rt-tier-index {\n  background: transparent;\n  box-shadow: inset 0 0 0 1px var(--border-primary);\n  color: var(--text-tertiary);\n}\n.rt-tier-name {\n  font-size: 13.5px;\n  font-weight: 700;\n  letter-spacing: -0.005em;\n  color: var(--text-primary);\n}\n.rt-tier-meta {\n  font-family: var(--font-mono);\n  font-size: 11px;\n  color: var(--text-tertiary);\n  font-variant-numeric: tabular-nums;\n}\n.rt-tier-strat {\n  display: inline-flex;\n  align-items: center;\n  height: 20px;\n  padding: 0 7px;\n  border-radius: var(--radius-full);\n  border: 1px solid var(--border-color);\n  background: color-mix(in srgb, var(--bg-secondary) 70%, transparent);\n  font-size: 11px;\n  font-weight: 600;\n  color: var(--text-secondary);\n}\n.rt-tier-state {\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  margin-left: auto;\n  font-size: 12px;\n  font-weight: 600;\n  color: var(--text-tertiary);\n}\n.rt-tier-state::before {\n  content: \"\";\n  width: 6px;\n  height: 6px;\n  border-radius: 50%;\n  background: currentColor;\n  flex: none;\n}\n.rt-tier.is-active .rt-tier-state { color: var(--viz-success); }\n.rt-tier.is-pending .rt-tier-state { color: var(--amber-color); }\n.rt-tier.is-standby .rt-tier-state::before {\n  background: transparent;\n  box-shadow: inset 0 0 0 1.25px currentColor;\n}\n.rt-tier.is-skipped .rt-tier-state::before {\n  background: var(--text-quaternary);\n}\n\n/* 阶梯内候选成员胶囊（MemberCard 风格） */\n.rt-members {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 8px;\n  min-width: 0;\n  padding-left: calc(var(--rt-index-size) + 10px);\n}\n.rt-member {\n  position: relative;\n  display: inline-flex;\n  align-items: center;\n  gap: 9px;\n  min-width: 0;\n  max-width: 100%;\n  min-height: 48px;\n  padding: 6px 8px 6px 10px;\n  border: 1px solid var(--border-color);\n  border-radius: 10px;\n  background: var(--bg-secondary);\n  color: var(--text-primary);\n  cursor: pointer;\n  transition: border-color var(--dur-hover) var(--ease-out-strong), box-shadow var(--dur-hover) var(--ease-out-strong), background-color var(--dur-hover) var(--ease-out-strong), opacity var(--dur-hover) var(--ease-out-strong);\n}\n.rt-member:hover {\n  border-color: var(--border-hover);\n}\n.rt-member.serving {\n  border-color: color-mix(in srgb, var(--viz-success) 58%, var(--border-color));\n  background: color-mix(in srgb, var(--viz-success) 8%, var(--bg-primary));\n  box-shadow: 0 0 0 1px color-mix(in srgb, var(--viz-success) 18%, transparent);\n}\n.rt-member.pending {\n  border-color: color-mix(in srgb, var(--amber-color) 58%, var(--border-color));\n  background: color-mix(in srgb, var(--amber-color) 9%, var(--bg-primary));\n  box-shadow: 0 0 0 1px color-mix(in srgb, var(--amber-color) 18%, transparent);\n}\n.rt-member.unavailable {\n  border-style: dashed;\n  background: transparent;\n  opacity: 0.64;\n}\n.rt-member.unavailable:hover {\n  opacity: 0.9;\n}\n\n.rt-member-body {\n  display: flex;\n  flex-direction: column;\n  gap: 2px;\n  min-width: 0;\n  max-width: 210px;\n}\n.rt-member-email {\n  font-size: 13px;\n  font-weight: 650;\n  line-height: 1.25;\n  color: var(--text-primary);\n}\n.rt-member-quota {\n  font-family: var(--font-mono);\n  font-size: 11px;\n  line-height: 1.25;\n  color: var(--text-tertiary);\n  font-variant-numeric: tabular-nums;\n  white-space: nowrap;\n  overflow: hidden;\n  text-overflow: ellipsis;\n}\n.rt-member-score {\n  flex-shrink: 0;\n  padding: 2px 7px;\n  border-radius: var(--radius-full);\n  background: var(--bg-tertiary);\n  font-family: var(--font-mono);\n  font-size: 11px;\n  font-weight: 700;\n  font-variant-numeric: tabular-nums;\n  color: var(--text-secondary);\n}\n.rt-member.serving .rt-member-score {\n  background: var(--success-badge-bg);\n  color: var(--success-badge-text);\n}\n.rt-member-ops {\n  display: inline-flex;\n  align-items: center;\n  gap: 3px;\n  flex-shrink: 0;\n  margin-left: 2px;\n  padding-left: 6px;\n  border-left: 1px solid color-mix(in srgb, var(--border-color) 75%, transparent);\n}\n.rt-step-btn {\n  width: 24px;\n  height: 24px;\n  padding: 0;\n  border: 1px solid transparent;\n  border-radius: 6px;\n  background: transparent;\n  color: var(--text-tertiary);\n  font-family: var(--font-mono);\n  font-size: 12px;\n  font-weight: 700;\n  display: inline-flex;\n  align-items: center;\n  justify-content: center;\n  transition: background-color 140ms ease, color 140ms ease, border-color 140ms ease;\n}\n.rt-step-btn:hover:not(:disabled) {\n  background: var(--bg-tertiary);\n  border-color: var(--border-color);\n  color: var(--text-primary);\n}\n.rt-step-btn:disabled {\n  opacity: 0.35;\n  cursor: not-allowed;\n}\n.rt-mini-act {\n  height: 24px;\n  padding: 0 8px;\n  border-radius: 6px;\n  border: 1px solid var(--border-color);\n  background: var(--bg-primary);\n  color: var(--text-primary);\n  font-size: 11.5px;\n  font-weight: 600;\n  white-space: nowrap;\n  transition: background-color 140ms ease, border-color 140ms ease, color 140ms ease;\n}\n.rt-mini-act:hover:not(:disabled) {\n  background: var(--bg-tertiary);\n  border-color: var(--border-hover);\n}\n.rt-mini-act.primary {\n  background: var(--primary-solid);\n  border-color: var(--primary-solid);\n  color: var(--primary-contrast);\n}\n.rt-mini-act.primary:hover:not(:disabled) {\n  background: var(--primary-solid-hover);\n}\n.rt-mini-act:disabled {\n  opacity: 0.45;\n  cursor: not-allowed;\n}\n\n.rt-exhausted-box {\n  margin-top: 8px;\n  margin-left: var(--rt-label-x);\n  padding: 12px 14px;\n  border: 1px dashed var(--border-primary);\n  border-radius: 12px;\n  background: color-mix(in srgb, var(--bg-secondary) 45%, transparent);\n}\n.rt-exhausted-box .rt-members {\n  padding-left: 0;\n}\n\n/* ---------- 2. 进程锁与活跃会话卡片 ---------- */\n.rt-lock-banner {\n  display: flex;\n  align-items: flex-start;\n  gap: 10px;\n  padding: 12px 14px;\n  border-radius: 10px;\n  border: 1px solid var(--border-color);\n  background: color-mix(in srgb, var(--bg-secondary) 70%, transparent);\n  font-size: 13px;\n  line-height: 1.55;\n}\n.rt-lock-banner.ok {\n  border-color: var(--success-badge-border);\n  background: var(--success-badge-bg);\n}\n.rt-lock-banner.warn {\n  border-color: var(--warning-border);\n  background: var(--warning-bg);\n}\n.rt-lock-banner svg {\n  width: 16px;\n  height: 16px;\n  flex: none;\n  margin-top: 2px;\n  fill: none;\n  stroke: currentColor;\n  stroke-width: 2;\n  stroke-linecap: round;\n  stroke-linejoin: round;\n}\n.rt-lock-banner.ok svg { color: var(--success-badge-text); }\n.rt-lock-banner.warn svg { color: var(--warning-text); }\n.rt-lock-banner strong {\n  display: block;\n  font-weight: 650;\n  color: var(--text-primary);\n}\n.rt-lock-banner p {\n  margin-top: 2px;\n  font-size: 12.5px;\n  color: var(--text-secondary);\n}\n\n.rt-proc-list {\n  display: grid;\n  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));\n  gap: 10px;\n  margin-top: 14px;\n}\n.rt-proc-item {\n  padding: 11px 12px;\n  border-radius: 10px;\n  border: 1px solid var(--border-color);\n  background: color-mix(in srgb, var(--bg-secondary) 70%, transparent);\n  display: flex;\n  flex-direction: column;\n  gap: 7px;\n  min-width: 0;\n}\n.rt-proc-top {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  flex-wrap: wrap;\n}\n.rt-proc-cwd {\n  font-size: 11.5px;\n  color: var(--text-tertiary);\n}\n.rt-proc-session {\n  width: 100%;\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  padding: 7px 9px;\n  border-radius: var(--radius-md);\n  border: 1px solid var(--border-color);\n  background: var(--bg-primary);\n  color: var(--text-primary);\n  text-align: left;\n  font-size: 12.5px;\n  font-weight: 500;\n  transition: border-color 140ms ease, background-color 140ms ease;\n}\n.rt-proc-session:hover {\n  border-color: var(--border-hover);\n  background: var(--bg-tertiary);\n}\n.rt-proc-session svg {\n  width: 14px;\n  height: 14px;\n  flex: none;\n  fill: none;\n  stroke: var(--text-tertiary);\n  stroke-width: 1.9;\n  stroke-linecap: round;\n  stroke-linejoin: round;\n}\n\n/* ---------- 3. 配额恢复时间线 ---------- */\n.rt-reset-banner {\n  margin-bottom: 12px;\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 10px 16px;\n  flex-wrap: wrap;\n}\n\n/* ---------- 4. 决策日志与评分明细 ---------- */\n.rt-history-tabs {\n  padding: 0 20px;\n}\n.rt-path {\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  flex-wrap: wrap;\n  font-size: 13px;\n}\n.rt-path-arrow {\n  color: var(--text-tertiary);\n}\n.rt-history-reason {\n  max-width: 420px;\n  font-size: 13px;\n  color: var(--text-primary);\n}\n.rt-history-detail {\n  margin-top: 2px;\n  font-size: 12px;\n  color: var(--text-tertiary);\n}\n.rt-score-pair {\n  font-family: var(--font-mono);\n  font-size: 12px;\n  font-variant-numeric: tabular-nums;\n  white-space: nowrap;\n}\n.rt-score-pair .bad { color: var(--failure-badge-text); font-weight: 650; }\n.rt-score-pair .warn { color: var(--warning-text); font-weight: 650; }\n.rt-score-pair .ok { color: var(--success-badge-text); font-weight: 650; }\n\n/* ---------- 5. 右侧粘性策略控制台（PolicyPanel 配方） ---------- */\n.rt-policy-panel {\n  position: sticky;\n  top: 82px;\n  display: flex;\n  flex-direction: column;\n  padding: 18px 20px 20px;\n  border-radius: 14px;\n  border: 1px solid var(--border-color);\n  background: color-mix(in srgb, var(--bg-primary) 88%, transparent);\n  --glass-blur: 12px;\n  backdrop-filter: var(--glass-backdrop-filter);\n  -webkit-backdrop-filter: var(--glass-backdrop-filter);\n  min-width: 0;\n}\n.rt-policy-head {\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n  padding-bottom: 14px;\n}\n.rt-policy-title {\n  font-size: 16px;\n  font-weight: 700;\n  letter-spacing: -0.015em;\n  color: var(--text-primary);\n}\n\n.rt-pol-sec {\n  display: flex;\n  flex-direction: column;\n  gap: 10px;\n  padding: 14px 0;\n  border-top: 1px solid var(--border-color);\n}\n.rt-pol-label {\n  font-size: 11.5px;\n  font-weight: 700;\n  letter-spacing: 0.03em;\n  color: var(--text-tertiary);\n}\n.rt-mode-seg {\n  width: 100%;\n  display: grid;\n  grid-template-columns: repeat(3, minmax(0, 1fr));\n}\n.rt-mode-desc {\n  padding: 8px 10px;\n  border-radius: var(--radius-md);\n  background: color-mix(in srgb, var(--bg-secondary) 75%, transparent);\n  border: 1px solid color-mix(in srgb, var(--border-color) 70%, transparent);\n  color: var(--text-secondary);\n  font-size: 12px;\n  line-height: 1.5;\n}\n\n/* 垂直分段策略选择器（PolicyPanel 三点视觉符号） */\n.rt-strategy-group {\n  display: flex;\n  flex-direction: column;\n  gap: 2px;\n  padding: 3px;\n  border-radius: 11px;\n  background: color-mix(in srgb, var(--text-primary) 5%, transparent);\n  border: 1px solid color-mix(in srgb, var(--border-color) 65%, transparent);\n}\n.rt-strategy-opt {\n  display: flex;\n  align-items: center;\n  gap: 10px;\n  height: 34px;\n  padding: 0 10px;\n  border: 0;\n  border-radius: 8px;\n  background: transparent;\n  color: var(--text-secondary);\n  font-size: 12.5px;\n  font-weight: 600;\n  text-align: left;\n  transition: background-color var(--dur-hover) var(--ease-out-strong), box-shadow var(--dur-hover) var(--ease-out-strong), color var(--dur-hover) var(--ease-out-strong);\n}\n.rt-strategy-opt:hover {\n  color: var(--text-primary);\n}\n.rt-strategy-opt.active {\n  background: var(--floating-surface);\n  color: var(--text-primary);\n  box-shadow: 0 0 0 1px color-mix(in srgb, var(--text-primary) 6%, transparent), 0 1px 2px rgb(0 0 0 / 0.08);\n}\n.rt-strategy-opt svg {\n  flex: none;\n  color: currentColor;\n}\n\n.rt-pol-subgrid {\n  display: flex;\n  flex-direction: column;\n  gap: 8px;\n}\n.rt-pol-subgrid .cx-seg {\n  width: 100%;\n  display: grid;\n  grid-template-columns: repeat(3, minmax(0, 1fr));\n}\n\n/* 数值行与开关行 */\n.rt-num-row {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 12px;\n}\n.rt-num-row label {\n  font-size: 12.5px;\n  font-weight: 600;\n  color: var(--text-primary);\n  min-width: 0;\n}\n.rt-num-row small {\n  display: block;\n  font-size: 11px;\n  font-weight: 400;\n  color: var(--text-tertiary);\n}\n.rt-num-input {\n  width: 74px !important;\n  height: 32px !important;\n  padding: 0 8px !important;\n  text-align: center;\n  font-family: var(--font-mono);\n  font-variant-numeric: tabular-nums;\n  flex: none;\n}\n\n.rt-toggle-row {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 12px;\n}\n.rt-toggle-copy {\n  min-width: 0;\n}\n.rt-toggle-copy strong {\n  display: block;\n  font-size: 12.5px;\n  font-weight: 600;\n  color: var(--text-primary);\n}\n.rt-toggle-copy span {\n  display: block;\n  margin-top: 2px;\n  font-size: 11px;\n  color: var(--text-tertiary);\n  line-height: 1.4;\n}\n\n.rt-ar-fields {\n  display: flex;\n  flex-direction: column;\n  gap: 9px;\n  padding-top: 4px;\n  transition: opacity 160ms ease;\n}\n.rt-ar-fields.is-dim {\n  opacity: 0.45;\n}\n\n/* 底部脏态提示与保存按钮 */\n.rt-pol-foot {\n  display: flex;\n  flex-direction: column;\n  gap: 10px;\n  padding-top: 14px;\n  border-top: 1px solid var(--border-color);\n}\n.rt-dirty-indicator {\n  display: inline-flex;\n  align-items: center;\n  gap: 7px;\n  font-size: 12px;\n  color: var(--text-tertiary);\n}\n.rt-dirty-indicator.is-dirty {\n  color: var(--text-primary);\n  font-weight: 600;\n}\n.rt-pol-actions {\n  display: grid;\n  grid-template-columns: auto minmax(0, 1fr);\n  gap: 8px;\n}\n\n/* 策略面板底部的运行态摘要 */\n.rt-pol-summary {\n  margin-top: 14px;\n  padding-top: 12px;\n  border-top: 1px solid var(--border-color);\n}\n.rt-pol-summary .cx-kv {\n  grid-template-columns: minmax(90px, max-content) minmax(0, 1fr);\n}\n.rt-pol-summary .cx-kv > dt,\n.rt-pol-summary .cx-kv > dd {\n  padding: 6px 0;\n  font-size: 12px;\n}\n\n/* 响应式 */\n@media (max-width: 1040px) {\n  .rt-layout {\n    grid-template-columns: minmax(0, 1fr);\n  }\n  .rt-policy-panel {\n    position: static;\n  }\n}\n@media (max-width: 620px) {\n  .rt-ladder-card {\n    padding: 14px;\n  }\n  .rt-members {\n    padding-left: 0;\n  }\n  .rt-exhausted-box {\n    margin-left: 0;\n  }\n  .rt-tier-state {\n    flex-basis: 100%;\n    margin-left: calc(var(--rt-index-size) + 10px);\n  }\n  .rt-member {\n    width: 100%;\n    flex-wrap: wrap;\n    row-gap: 8px;\n    padding: 8px 10px;\n  }\n  .rt-member-body {\n    flex: 1 1 150px;\n    max-width: none;\n  }\n  .rt-member-ops {\n    width: 100%;\n    justify-content: flex-end;\n    padding-left: 0;\n    padding-top: 6px;\n    border-left: 0;\n    border-top: 1px solid color-mix(in srgb, var(--border-color) 70%, transparent);\n  }\n  .rt-proc-list {\n    grid-template-columns: minmax(0, 1fr);\n  }\n}\n\n/* ==========================================================================\n   用量与成本分析页（Analytics）\n   ========================================================================== */\n.usg-head-meta {\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n  min-width: 0;\n}\n\n.usg-filters {\n  display: flex;\n  align-items: center;\n  gap: 10px;\n  flex-wrap: wrap;\n}\n.usg-filters .cx-search .cx-input {\n  width: 240px;\n}\n.usg-range-hint {\n  margin-left: auto;\n  font-family: var(--font-mono);\n  font-size: 11.5px;\n  color: var(--text-tertiary);\n}\n\n/* 指标卡内迷你进度条 */\n.usg-stat-meter {\n  margin-top: auto;\n  padding-top: 4px;\n}\n\n/* 主吞吐图卡片与构成条 */\n.usg-chart-panel {\n  display: flex;\n  flex-direction: column;\n  gap: 14px;\n  padding: clamp(18px, 2.2vw, 24px);\n  border-radius: 14px;\n  border: 1px solid var(--border-color);\n  background: color-mix(in srgb, var(--bg-primary) 86%, transparent);\n}\n.usg-chart-top {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 10px 16px;\n  flex-wrap: wrap;\n}\n.usg-breakdown {\n  display: flex;\n  flex-direction: column;\n  gap: 10px;\n  padding-top: 14px;\n  border-top: 1px solid var(--border-color);\n}\n.usg-breakdown-head {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 10px;\n  flex-wrap: wrap;\n  font-size: 12px;\n  color: var(--text-secondary);\n}\n.usg-breakdown-head strong {\n  font-family: var(--font-mono);\n  font-weight: 650;\n  color: var(--text-primary);\n}\n\n/* 占比条 */\n.usg-share {\n  display: inline-flex;\n  align-items: center;\n  gap: 8px;\n  min-width: 116px;\n  justify-content: flex-end;\n}\n.usg-share-bar {\n  width: 64px;\n  height: 6px;\n  border-radius: var(--radius-full);\n  background: color-mix(in srgb, var(--primary-color) 14%, transparent);\n  overflow: hidden;\n  flex: none;\n}\n.usg-share-bar > i {\n  display: block;\n  height: 100%;\n  border-radius: inherit;\n  background: var(--primary-color);\n  transition: width 360ms var(--ease-out-strong);\n}\n.usg-share-bar.muted-bar {\n  background: color-mix(in srgb, var(--text-quaternary) 20%, transparent);\n}\n.usg-share-bar.muted-bar > i {\n  background: var(--text-quaternary);\n}\n.usg-share-pct {\n  min-width: 44px;\n  text-align: right;\n  font-family: var(--font-mono);\n  font-size: 12px;\n  color: var(--text-secondary);\n}\n\n/* 来源分布侧栏 */\n.usg-source-title {\n  font-size: 16px;\n  font-weight: 700;\n  letter-spacing: -0.01em;\n  color: var(--text-primary);\n  margin: 4px 0 12px;\n}\n.usg-source-list {\n  display: flex;\n  flex-direction: column;\n  gap: 10px;\n  margin-top: 14px;\n}\n.usg-source-row {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 10px;\n  font-size: 13px;\n}\n.usg-source-name {\n  display: inline-flex;\n  align-items: center;\n  gap: 8px;\n  color: var(--text-secondary);\n  min-width: 0;\n}\n.usg-source-swatch {\n  width: 8px;\n  height: 8px;\n  border-radius: 2px;\n  flex: none;\n}\n.usg-source-val {\n  display: inline-flex;\n  align-items: baseline;\n  gap: 8px;\n  flex: none;\n  font-family: var(--font-mono);\n  font-size: 12.5px;\n}\n.usg-source-val strong {\n  color: var(--text-primary);\n  font-weight: 650;\n}\n\n/* 账号归属 */\n.usg-attr-card {\n  margin-bottom: 16px;\n}\n.usg-attr-card .cx-legend {\n  margin-top: 12px;\n}\n.usg-attr-title {\n  font-size: 16px;\n  font-weight: 700;\n  letter-spacing: -0.01em;\n  color: var(--text-primary);\n  margin-top: 3px;\n}\n.usg-acc-cell {\n  display: flex;\n  align-items: center;\n  gap: 10px;\n  min-width: 0;\n}\n.usg-acc-meta {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  min-width: 0;\n  flex-wrap: wrap;\n}\n.usg-unattr-row td {\n  color: var(--text-secondary);\n  background: color-mix(in srgb, var(--bg-tertiary) 52%, transparent);\n}\n.usg-attr-note {\n  margin-top: 14px;\n}\n\n/* 调用明细 */\n.usg-calls-bar {\n  display: flex;\n  align-items: center;\n  gap: 10px;\n  flex-wrap: wrap;\n  margin-bottom: 14px;\n}\n.usg-calls-bar .cx-search .cx-input {\n  width: 280px;\n}\n.usg-calls-count {\n  margin-left: auto;\n  font-family: var(--font-mono);\n  font-size: 12px;\n  color: var(--text-tertiary);\n}\n\n/* 抽屉内 2x2 指标 */\n.usg-drawer-strip {\n  display: grid;\n  grid-template-columns: repeat(2, minmax(0, 1fr));\n  gap: 12px;\n}\n.usg-drawer-strip .cx-stat {\n  padding: 14px 16px;\n}\n.usg-drawer-strip .cx-stat-value {\n  font-size: 18px;\n}\n.usg-err-pre {\n  margin: 0;\n  padding: 12px 14px;\n  border-radius: var(--radius-md);\n  background: var(--failure-badge-bg);\n  border: 1px solid var(--failure-badge-border);\n  color: var(--failure-badge-text);\n  font: 12px/1.6 var(--font-mono);\n  white-space: pre-wrap;\n  word-break: break-word;\n  overflow-x: auto;\n}\n.usg-copy-inline {\n  display: inline-flex;\n  align-items: center;\n  justify-content: flex-end;\n  gap: 6px;\n  max-width: 100%;\n}\n\n@media (max-width: 899px) {\n  .usg-range-hint,\n  .usg-calls-count {\n    margin-left: 0;\n    width: 100%;\n  }\n}\n@media (max-width: 620px) {\n  .usg-filters .cx-search .cx-input,\n  .usg-calls-bar .cx-search .cx-input {\n    width: 100%;\n  }\n  .usg-drawer-strip {\n    grid-template-columns: minmax(0, 1fr);\n  }\n  .usg-share {\n    min-width: 88px;\n  }\n  .usg-share-bar {\n    width: 42px;\n  }\n}\n\n/* ==========================================================================\n   会话管理与上下文检查页（Sessions & Inspector）\n   ========================================================================== */\n.ses-head-meta {\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n  min-width: 0;\n}\n\n.ses-toolbar {\n  display: flex;\n  align-items: center;\n  gap: 10px;\n  flex-wrap: wrap;\n}\n.ses-toolbar .cx-search {\n  flex: 1 1 240px;\n  max-width: 340px;\n}\n.ses-toolbar .cx-search .cx-input {\n  width: 100%;\n}\n.ses-toolbar-selects {\n  display: inline-flex;\n  align-items: center;\n  gap: 8px;\n  flex-wrap: wrap;\n  margin-left: auto;\n}\n\n/* 运行中会话卡片网格 */\n.ses-run-grid {\n  display: grid;\n  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));\n  gap: 14px;\n}\n.ses-run-card {\n  display: flex;\n  flex-direction: column;\n  cursor: pointer;\n  overflow: hidden;\n  transition: border-color var(--dur-hover) var(--ease-out-strong), transform var(--dur-press) var(--ease-out-strong), box-shadow var(--dur-hover) var(--ease-out-strong);\n}\n.ses-run-card:hover {\n  border-color: var(--border-hover);\n  box-shadow: var(--shadow);\n}\n.ses-run-head {\n  display: flex;\n  align-items: flex-start;\n  justify-content: space-between;\n  gap: 10px;\n  padding: 16px 18px 0;\n}\n.ses-run-title-wrap {\n  display: flex;\n  flex-direction: column;\n  gap: 5px;\n  min-width: 0;\n  flex: 1;\n}\n.ses-run-badges {\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  flex-wrap: wrap;\n}\n.ses-live-pill {\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  height: 20px;\n  padding: 0 8px;\n  border-radius: var(--radius-full);\n  border: 1px solid color-mix(in srgb, var(--viz-success) 38%, transparent);\n  background: color-mix(in srgb, var(--viz-success) 10%, transparent);\n  font-family: var(--font-mono);\n  font-size: 10px;\n  font-weight: 700;\n  letter-spacing: 0.1em;\n  text-transform: uppercase;\n  color: var(--success-badge-text);\n  flex: none;\n}\n.ses-live-pill i {\n  width: 6px;\n  height: 6px;\n  border-radius: 50%;\n  background: var(--viz-success);\n  animation: livePing 2s ease-out infinite;\n}\n.ses-live-pill.started {\n  border-color: var(--primary-30);\n  background: var(--primary-10);\n  color: var(--primary-color);\n}\n.ses-live-pill.started i {\n  background: var(--primary-color);\n  animation: none;\n}\n\n.ses-run-title {\n  font-size: 15px;\n  font-weight: 650;\n  line-height: 1.35;\n  color: var(--text-primary);\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n.ses-run-meta {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  flex-wrap: wrap;\n  min-width: 0;\n}\n.ses-cwd-tag {\n  max-width: 100%;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n  display: inline-block;\n  vertical-align: middle;\n}\n.ses-run-body {\n  padding: 14px 18px 16px;\n  flex: 1;\n  display: flex;\n  flex-direction: column;\n  gap: 12px;\n}\n.ses-run-foot {\n  padding: 10px 18px;\n  border-top: 1px solid var(--border-color);\n  background: color-mix(in srgb, var(--bg-secondary) 62%, transparent);\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 10px;\n  font-size: 12px;\n  color: var(--text-secondary);\n  flex-wrap: wrap;\n}\n\n/* 表格内上下文条 */\n.ses-title-row {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  min-width: 0;\n}\n.ses-ctx {\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n  min-width: 124px;\n}\n.ses-ctx-top {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n}\n.ses-ctx-bar {\n  width: 68px;\n  height: 6px;\n  border-radius: var(--radius-full);\n  background: color-mix(in srgb, var(--viz-success) 16%, transparent);\n  overflow: hidden;\n  flex: none;\n}\n.ses-ctx-bar > i {\n  display: block;\n  height: 100%;\n  border-radius: inherit;\n  background: var(--viz-success);\n  transition: width 360ms var(--ease-out-strong);\n}\n.ses-ctx-bar.warn {\n  background: color-mix(in srgb, var(--quota-medium-color) 18%, transparent);\n}\n.ses-ctx-bar.warn > i {\n  background: var(--quota-medium-color);\n}\n.ses-ctx-bar.bad {\n  background: color-mix(in srgb, var(--viz-failure) 16%, transparent);\n}\n.ses-ctx-bar.bad > i {\n  background: var(--viz-failure);\n}\n.ses-ctx-pct {\n  font-family: var(--font-mono);\n  font-size: 12px;\n  font-weight: 650;\n  color: var(--text-primary);\n}\n.ses-ctx-pct.warn {\n  color: var(--warning-text);\n}\n.ses-ctx-pct.bad {\n  color: var(--failure-badge-text);\n}\n\n.ses-row-actions {\n  display: inline-flex;\n  align-items: center;\n  justify-content: flex-end;\n  gap: 5px;\n  flex-wrap: nowrap;\n}\n\n/* 会话详情抽屉 */\n.ses-det-id {\n  display: flex;\n  flex-direction: column;\n  gap: 8px;\n  padding: 12px 14px;\n  border-radius: var(--radius-md);\n  background: color-mix(in srgb, var(--bg-secondary) 72%, transparent);\n  border: 1px solid var(--border-color);\n  font-size: 12.5px;\n  color: var(--text-secondary);\n}\n.ses-det-id-row {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  min-width: 0;\n}\n.ses-det-id-label {\n  color: var(--text-tertiary);\n  flex: none;\n  min-width: 52px;\n}\n.ses-det-id-val {\n  flex: 1;\n  min-width: 0;\n  overflow-wrap: anywhere;\n  color: var(--text-primary);\n}\n\n.ses-det-strip {\n  display: grid;\n  grid-template-columns: repeat(2, minmax(0, 1fr));\n  gap: 12px;\n}\n.ses-det-strip .cx-stat {\n  padding: 14px 16px;\n}\n.ses-det-strip .cx-stat-value {\n  font-size: 18px;\n}\n\n.ses-chips {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  flex-wrap: wrap;\n}\n\n.ses-action-bar {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 12px;\n  flex-wrap: wrap;\n}\n.ses-action-group {\n  display: inline-flex;\n  align-items: center;\n  gap: 8px;\n  flex-wrap: wrap;\n}\n\n.ses-turn-preview {\n  max-width: 340px;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n  font-weight: 500;\n  color: var(--text-primary);\n}\n\n.ses-breakdown-list {\n  display: flex;\n  flex-direction: column;\n  gap: 8px;\n  margin-top: 12px;\n}\n.ses-breakdown-row {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 10px;\n  font-size: 12.5px;\n  color: var(--text-secondary);\n}\n\n@media (max-width: 899px) {\n  .ses-toolbar .cx-search {\n    max-width: none;\n  }\n  .ses-toolbar-selects {\n    margin-left: 0;\n    width: 100%;\n  }\n}\n@media (max-width: 620px) {\n  .ses-run-grid {\n    grid-template-columns: minmax(0, 1fr);\n  }\n  .ses-det-strip {\n    grid-template-columns: minmax(0, 1fr);\n  }\n  .ses-turn-preview {\n    max-width: 200px;\n  }\n  .ses-action-bar {\n    flex-direction: column;\n    align-items: flex-start;\n  }\n}\n\n/* ==========================================================================\n   模型目录与 settings.json 配置页（Config）\n   ========================================================================== */\n.cfg-head-meta {\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n  min-width: 0;\n}\n\n.cfg-etag-pill {\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  height: 30px;\n  padding: 0 11px;\n  border-radius: var(--radius-full);\n  border: 1px solid var(--border-color);\n  background: color-mix(in srgb, var(--bg-primary) 82%, transparent);\n  font-family: var(--font-mono);\n  font-size: 11.5px;\n  font-weight: 600;\n  color: var(--text-secondary);\n  white-space: nowrap;\n}\n.cfg-etag-pill i {\n  width: 6px;\n  height: 6px;\n  border-radius: 50%;\n  background: var(--viz-success);\n}\n.cfg-etag-pill.dirty i {\n  background: var(--amber-color);\n}\n.cfg-etag-pill.conflict i {\n  background: var(--viz-failure);\n}\n\n/* 顶部模式切换工具栏 */\n.cfg-toolbar {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 10px 14px;\n  flex-wrap: wrap;\n  min-width: 0;\n}\n.cfg-meta-inline {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  min-width: 0;\n  flex: 1 1 280px;\n  padding: 7px 12px;\n  border: 1px solid var(--border-color);\n  border-radius: 10px;\n  background: color-mix(in srgb, var(--bg-primary) 78%, transparent);\n  font-size: 12.5px;\n  color: var(--text-secondary);\n}\n.cfg-meta-inline code {\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n  color: var(--text-primary);\n  min-width: 0;\n  flex: 1;\n}\n\n.cfg-banner {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 12px;\n  flex-wrap: wrap;\n}\n.cfg-banner-actions {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  flex-wrap: wrap;\n}\n\n/* 可视化分区卡片 */\n.cfg-section-card {\n  display: flex;\n  flex-direction: column;\n  gap: clamp(16px, 2vw, 20px);\n  padding: clamp(18px, 2.2vw, 24px);\n  border: 1px solid var(--border-color);\n  border-radius: 14px;\n  background: color-mix(in srgb, var(--bg-primary) 86%, transparent);\n  min-width: 0;\n}\n.cfg-section-head {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 12px;\n  flex-wrap: wrap;\n  padding-bottom: 14px;\n  border-bottom: 1px solid var(--border-color);\n}\n.cfg-section-title-group {\n  display: flex;\n  align-items: center;\n  gap: 10px;\n  min-width: 0;\n}\n.cfg-index-badge {\n  display: inline-flex;\n  align-items: center;\n  justify-content: center;\n  min-width: 32px;\n  height: 28px;\n  padding: 0 8px;\n  border: 1px solid var(--border-color);\n  border-radius: 8px;\n  background: color-mix(in srgb, var(--bg-secondary) 70%, transparent);\n  color: var(--text-secondary);\n  font-family: var(--font-mono);\n  font-size: 11px;\n  font-weight: 700;\n  letter-spacing: 0.08em;\n  flex: none;\n}\n.cfg-section-head h3 {\n  font-size: 17px;\n  font-weight: 700;\n  letter-spacing: -0.012em;\n  color: var(--text-primary);\n}\n.cfg-section-head p {\n  margin-top: 2px;\n  font-size: 12.5px;\n  color: var(--text-tertiary);\n}\n\n/* 预设胶囊 */\n.cfg-presets {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  flex-wrap: wrap;\n  margin-top: 2px;\n}\n.cfg-chip-btn {\n  height: 26px;\n  padding: 0 10px;\n  border: 1px solid var(--border-primary);\n  border-radius: var(--radius-full);\n  background: var(--bg-primary);\n  color: var(--text-secondary);\n  font-family: var(--font-mono);\n  font-size: 11.5px;\n  font-weight: 600;\n  font-variant-numeric: tabular-nums;\n  transition: background 150ms ease, border-color 150ms ease, color 150ms ease;\n}\n.cfg-chip-btn:hover {\n  background: var(--bg-tertiary);\n  border-color: var(--border-hover);\n  color: var(--text-primary);\n}\n.cfg-chip-btn.active {\n  background: var(--primary-10);\n  border-color: var(--primary-30);\n  color: var(--primary-active);\n}\n\n/* 工作区白名单芯片 */\n.cfg-ws-chips {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 8px;\n  min-height: 30px;\n  align-items: center;\n}\n.cfg-ws-chip {\n  display: inline-flex;\n  align-items: center;\n  gap: 6px;\n  max-width: 100%;\n  padding: 4px 8px 4px 10px;\n  border: 1px solid var(--border-primary);\n  border-radius: var(--radius-md);\n  background: color-mix(in srgb, var(--bg-secondary) 75%, transparent);\n  font-size: 12.5px;\n  color: var(--text-primary);\n}\n.cfg-ws-chip span {\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n.cfg-ws-chip button {\n  width: 20px;\n  height: 20px;\n  padding: 0;\n  border: 0;\n  border-radius: 50%;\n  background: transparent;\n  color: var(--text-tertiary);\n  display: inline-grid;\n  place-items: center;\n  flex: none;\n  font-size: 15px;\n  line-height: 1;\n  transition: background 150ms ease, color 150ms ease;\n}\n.cfg-ws-chip button:hover {\n  background: var(--failure-badge-bg);\n  color: var(--failure-badge-text);\n}\n\n.cfg-ws-add {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  flex-wrap: wrap;\n  margin-top: 12px;\n}\n.cfg-ws-add .cx-input {\n  flex: 1 1 240px;\n}\n\n/* JSON 源码编辑器面板（带行号槽，无输入聚焦光圈） */\n.cfg-source-shell {\n  display: flex;\n  flex-direction: column;\n  border: 1px solid var(--border-color);\n  border-radius: 14px;\n  background: color-mix(in srgb, var(--bg-primary) 90%, transparent);\n  overflow: hidden;\n}\n.cfg-source-bar {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 10px 14px;\n  flex-wrap: wrap;\n  padding: 12px 16px;\n  border-bottom: 1px solid var(--border-color);\n  background: color-mix(in srgb, var(--bg-secondary) 64%, transparent);\n}\n.cfg-editor-frame {\n  display: grid;\n  grid-template-columns: 48px minmax(0, 1fr);\n  height: clamp(380px, 56vh, 680px);\n  background: var(--bg-primary);\n  overflow: hidden;\n}\n.cfg-editor-gutter {\n  padding: 14px 10px 14px 6px;\n  border-right: 1px solid var(--border-color);\n  background: color-mix(in srgb, var(--bg-secondary) 82%, transparent);\n  color: var(--text-quaternary);\n  font: 12.5px/1.65 var(--font-mono);\n  text-align: right;\n  user-select: none;\n  overflow: hidden;\n  white-space: pre;\n}\n.cfg-raw-editor {\n  width: 100%;\n  height: 100%;\n  border: 0;\n  border-radius: 0;\n  padding: 14px 16px;\n  margin: 0;\n  background: transparent;\n  color: var(--text-primary);\n  font: 12.5px/1.65 var(--font-mono);\n  tab-size: 2;\n  resize: none;\n  overflow: auto;\n  white-space: pre;\n  outline: none !important;\n  box-shadow: none !important;\n}\n.cfg-raw-editor:focus,\n.cfg-raw-editor:focus-visible {\n  outline: none !important;\n  box-shadow: none !important;\n  border-color: transparent;\n}\n.cfg-raw-banner {\n  padding: 10px 16px;\n  border-top: 1px solid var(--failure-badge-border);\n  background: var(--failure-badge-bg);\n  color: var(--failure-badge-text);\n  font-family: var(--font-mono);\n  font-size: 12px;\n}\n.cfg-source-foot {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 10px;\n  flex-wrap: wrap;\n  padding: 10px 16px;\n  border-top: 1px solid var(--border-color);\n  background: color-mix(in srgb, var(--bg-secondary) 55%, transparent);\n  font-size: 12px;\n  color: var(--text-tertiary);\n}\n\n/* 模型目录与上下文上限 */\n.cfg-catalog-toolbar {\n  display: flex;\n  align-items: center;\n  gap: 10px;\n  flex-wrap: wrap;\n  padding: 14px 20px;\n  border-bottom: 1px solid var(--border-color);\n}\n.cfg-catalog-toolbar .cx-search {\n  flex: 1 1 200px;\n}\n.cfg-catalog-toolbar .cx-search .cx-input {\n  width: 100%;\n}\n.cfg-model-row.selected {\n  background: var(--primary-8);\n}\n.cfg-model-row.selected:hover {\n  background: var(--primary-10);\n}\n.cfg-model-tags {\n  display: inline-flex;\n  align-items: center;\n  gap: 5px;\n  flex-wrap: wrap;\n  margin-top: 3px;\n}\n.cfg-ctx-summary {\n  padding: 11px 13px;\n  border-radius: var(--radius-md);\n  background: color-mix(in srgb, var(--bg-secondary) 78%, transparent);\n  border: 1px solid var(--border-color);\n  font-size: 12.5px;\n  color: var(--text-secondary);\n}\n.cfg-ctx-summary strong {\n  color: var(--text-primary);\n  font-weight: 650;\n}\n\n/* Diff 弹窗概要 */\n.cfg-diff-summary {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  flex-wrap: wrap;\n}\n.cfg-diff-keys {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  flex-wrap: wrap;\n  font-size: 12.5px;\n  color: var(--text-secondary);\n}\n\n@media (max-width: 620px) {\n  .cfg-section-card {\n    padding: 16px;\n  }\n  .cfg-catalog-toolbar {\n    padding: 12px 16px;\n  }\n  .cfg-editor-frame {\n    grid-template-columns: 38px minmax(0, 1fr);\n    height: 320px;\n  }\n}\n\n/* ==========================================================================\n   系统运行与偏好设置页（System）\n   ========================================================================== */\n.sys-head-meta {\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n  min-width: 0;\n}\n\n/* 诊断项与运行时信息 */\n.sys-diag-row {\n  align-items: flex-start;\n  gap: 12px;\n}\n.sys-diag-row .cx-dot {\n  margin-top: 6px;\n}\n.sys-diag-main {\n  flex: 1 1 auto;\n  min-width: 0;\n}\n.sys-diag-title {\n  font-weight: 600;\n  font-size: 13.5px;\n  color: var(--text-primary);\n}\n.sys-diag-detail {\n  margin-top: 2px;\n  font-size: 12.5px;\n  color: var(--text-secondary);\n  overflow-wrap: anywhere;\n}\n.sys-diag-msg {\n  margin-top: 2px;\n  font-size: 12px;\n  color: var(--text-tertiary);\n  overflow-wrap: anywhere;\n}\n\n.sys-proc-note {\n  margin: 16px 20px 0;\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 12px;\n  flex-wrap: wrap;\n}\n.sys-proc-cmd {\n  max-width: 300px;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n  display: block;\n}\n.sys-proc-cwd {\n  max-width: 240px;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n  display: block;\n}\n.sys-session-link {\n  text-align: left;\n  max-width: 240px;\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n  display: inline-block;\n  vertical-align: bottom;\n}\n\n.sys-kv-val {\n  display: inline-flex;\n  align-items: center;\n  justify-content: flex-end;\n  gap: 6px;\n  max-width: 100%;\n  flex-wrap: wrap;\n}\n.sys-kv-val code {\n  overflow-wrap: anywhere;\n}\n\n.sys-quick-actions {\n  display: flex;\n  flex-wrap: wrap;\n  gap: 8px;\n  padding: 12px 20px 16px;\n  border-top: 1px solid var(--border-color);\n}\n\n/* 终端命令参考 */\n.sys-term-layout {\n  display: grid;\n  grid-template-columns: 248px minmax(0, 1fr);\n  gap: 16px;\n  align-items: start;\n}\n.sys-term-nav-head {\n  display: flex;\n  align-items: center;\n  gap: 6px;\n  padding: 12px;\n  border-bottom: 1px solid var(--border-color);\n}\n.sys-term-nav-head .cx-input {\n  flex: 1 1 auto;\n  width: 0;\n}\n.sys-term-list {\n  display: flex;\n  flex-direction: column;\n  gap: 2px;\n  padding: 8px;\n  max-height: 600px;\n  overflow-y: auto;\n}\n.sys-cmd-item {\n  width: 100%;\n  border: 1px solid transparent;\n  border-radius: var(--radius-md);\n  background: transparent;\n  padding: 8px 10px;\n  text-align: left;\n  display: flex;\n  flex-direction: column;\n  gap: 2px;\n  color: var(--text-secondary);\n  transition: background 150ms ease, border-color 150ms ease, color 150ms ease;\n}\n.sys-cmd-item:hover {\n  background: var(--bg-tertiary);\n  color: var(--text-primary);\n}\n.sys-cmd-item[aria-current=\"true\"] {\n  background: var(--primary-10);\n  border-color: var(--primary-30);\n  color: var(--primary-active);\n}\n.sys-cmd-item strong {\n  font-family: var(--font-mono);\n  font-size: 13px;\n  font-weight: 600;\n}\n.sys-cmd-item span {\n  font-size: 11.5px;\n  color: var(--text-tertiary);\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n}\n.sys-term-detail-body {\n  display: flex;\n  flex-direction: column;\n  gap: 18px;\n}\n.sys-code-block {\n  margin: 0;\n  padding: 12px 14px;\n  border-radius: var(--radius-md);\n  border: 1px solid var(--border-color);\n  background: color-mix(in srgb, var(--bg-secondary) 72%, transparent);\n  color: var(--text-primary);\n  font: 12px/1.6 var(--font-mono);\n  white-space: pre-wrap;\n  word-break: break-word;\n  overflow: auto;\n  max-height: 360px;\n}\n.sys-term-builder {\n  border: 1px solid var(--border-color);\n  border-radius: var(--radius-md);\n  padding: 10px 14px;\n  background: color-mix(in srgb, var(--bg-secondary) 64%, transparent);\n}\n.sys-term-builder summary {\n  cursor: pointer;\n  font-size: 13px;\n  font-weight: 600;\n  color: var(--text-secondary);\n}\n.sys-term-builder[open] summary {\n  margin-bottom: 10px;\n  color: var(--text-primary);\n}\n.sys-res-create {\n  display: flex;\n  align-items: center;\n  gap: 8px;\n  flex-wrap: wrap;\n  margin-top: 12px;\n}\n.sys-res-create .cx-input {\n  flex: 1 1 180px;\n}\n.sys-conv-wrap {\n  max-height: 380px;\n  overflow: auto;\n  border: 1px solid var(--border-color);\n  border-radius: var(--radius-md);\n}\n\n/* 原生查看器设置（#native-region） */\n.sys-native-bar {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 12px;\n  flex-wrap: wrap;\n  padding: 12px 20px;\n  border-bottom: 1px solid var(--border-color);\n  background: color-mix(in srgb, var(--bg-secondary) 72%, transparent);\n  border-radius: 14px 14px 0 0;\n}\n.sys-native-bar-left {\n  display: flex;\n  align-items: center;\n  gap: 10px;\n  flex-wrap: wrap;\n  min-width: 0;\n  font-size: 12.5px;\n}\n.sys-native-region {\n  min-height: 520px;\n  border-radius: 0 0 14px 14px;\n  overflow: hidden;\n}\n\n/* 外观与偏好：三套可视化布局缩略图主题卡 */\n.sys-theme-grid {\n  display: grid;\n  grid-template-columns: repeat(3, minmax(0, 1fr));\n  gap: 14px;\n}\n.sys-theme-card {\n  display: flex;\n  flex-direction: column;\n  gap: 12px;\n  padding: 16px;\n  border: 2px solid var(--border-color);\n  border-radius: 14px;\n  background: color-mix(in srgb, var(--bg-primary) 86%, transparent);\n  text-align: left;\n  transition: border-color var(--dur-hover) var(--ease-out-strong), transform var(--dur-press) var(--ease-out-strong), box-shadow var(--dur-hover) var(--ease-out-strong);\n}\n.sys-theme-card:hover {\n  border-color: var(--border-hover);\n  transform: translateY(-1px);\n  box-shadow: var(--shadow);\n}\n.sys-theme-card:active {\n  transform: translateY(0) scale(0.99);\n}\n.sys-theme-card.active {\n  border-color: var(--primary-color);\n  box-shadow: 0 8px 20px color-mix(in srgb, var(--primary-color) 16%, transparent);\n}\n.sys-theme-preview {\n  height: 92px;\n  border-radius: 10px;\n  border: 1px solid rgba(128, 128, 128, 0.24);\n  display: grid;\n  grid-template-columns: 28% 1fr;\n  overflow: hidden;\n}\n.sys-theme-preview-side {\n  padding: 10px 8px;\n  display: flex;\n  flex-direction: column;\n  gap: 6px;\n}\n.sys-theme-preview-main {\n  padding: 10px 11px;\n  display: flex;\n  flex-direction: column;\n  gap: 7px;\n}\n.sys-theme-preview-bar {\n  height: 5px;\n  border-radius: var(--radius-full);\n  width: 72%;\n}\n.sys-theme-preview-card {\n  flex: 1;\n  border-radius: 6px;\n  padding: 7px 8px;\n  display: flex;\n  flex-direction: column;\n  justify-content: space-between;\n}\n.sys-theme-preview-foot {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 6px;\n}\n.sys-theme-preview-accent {\n  height: 5px;\n  width: 44%;\n  border-radius: var(--radius-full);\n}\n.sys-theme-preview-signal {\n  width: 7px;\n  height: 7px;\n  border-radius: 50%;\n}\n\n/* 羊皮纸主题缩略图 */\n.sys-theme-preview[data-preview=\"light\"] {\n  background: #efece5;\n}\n.sys-theme-preview[data-preview=\"light\"] .sys-theme-preview-side {\n  background: #e8e5dd;\n  border-right: 1px solid #e0dcd2;\n}\n.sys-theme-preview[data-preview=\"light\"] .sys-theme-preview-bar {\n  background: #cdc8bc;\n}\n.sys-theme-preview[data-preview=\"light\"] .sys-theme-preview-card {\n  background: #fbfaf6;\n  border: 1px solid #e0dcd2;\n}\n.sys-theme-preview[data-preview=\"light\"] .sys-theme-preview-accent {\n  background: #0e3f66;\n}\n.sys-theme-preview[data-preview=\"light\"] .sys-theme-preview-signal {\n  background: #10b981;\n}\n\n/* 纯白主题缩略图 */\n.sys-theme-preview[data-preview=\"white\"] {\n  background: #ffffff;\n}\n.sys-theme-preview[data-preview=\"white\"] .sys-theme-preview-side {\n  background: #f5f5f5;\n  border-right: 1px solid #e6e6e6;\n}\n.sys-theme-preview[data-preview=\"white\"] .sys-theme-preview-bar {\n  background: #d9d9d9;\n}\n.sys-theme-preview[data-preview=\"white\"] .sys-theme-preview-card {\n  background: #ffffff;\n  border: 1px solid #e6e6e6;\n}\n.sys-theme-preview[data-preview=\"white\"] .sys-theme-preview-accent {\n  background: #0e3f66;\n}\n.sys-theme-preview[data-preview=\"white\"] .sys-theme-preview-signal {\n  background: #10b981;\n}\n\n/* 墨色深色主题缩略图 */\n.sys-theme-preview[data-preview=\"dark\"] {\n  background: #151412;\n  border-color: #2a2b32;\n}\n.sys-theme-preview[data-preview=\"dark\"] .sys-theme-preview-side {\n  background: #0a0b0d;\n  border-right: 1px solid #2a2b32;\n}\n.sys-theme-preview[data-preview=\"dark\"] .sys-theme-preview-bar {\n  background: #383a44;\n}\n.sys-theme-preview[data-preview=\"dark\"] .sys-theme-preview-card {\n  background: #16171b;\n  border: 1px solid #2a2b32;\n}\n.sys-theme-preview[data-preview=\"dark\"] .sys-theme-preview-accent {\n  background: #5fa8de;\n}\n.sys-theme-preview[data-preview=\"dark\"] .sys-theme-preview-signal {\n  background: #0fae78;\n}\n\n.sys-theme-meta {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n}\n.sys-theme-meta strong {\n  font-size: 14.5px;\n  font-weight: 700;\n  color: var(--text-primary);\n}\n.sys-theme-desc {\n  font-size: 12px;\n  color: var(--text-tertiary);\n  line-height: 1.5;\n}\n\n.sys-pref-row {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 16px;\n  flex-wrap: wrap;\n  padding: 15px 20px;\n  border-top: 1px solid var(--border-color);\n}\n.sys-pref-row:first-child {\n  border-top: 0;\n}\n.sys-pref-copy {\n  flex: 1 1 240px;\n  min-width: 0;\n}\n.sys-pref-copy strong {\n  display: block;\n  font-size: 14px;\n  font-weight: 600;\n  color: var(--text-primary);\n}\n.sys-pref-copy p {\n  margin-top: 2px;\n  font-size: 12.5px;\n  color: var(--text-tertiary);\n}\n\n@media (max-width: 899px) {\n  .sys-term-layout {\n    grid-template-columns: minmax(0, 1fr);\n  }\n  .sys-term-list {\n    max-height: 240px;\n  }\n  .sys-theme-grid {\n    grid-template-columns: minmax(0, 1fr);\n  }\n}\n@media (max-width: 620px) {\n  .sys-native-bar,\n  .sys-pref-row {\n    padding-left: 16px;\n    padding-right: 16px;\n  }\n  .sys-proc-note {\n    margin: 12px 16px 0;\n  }\n}\n";
exports.managementClient = function () {
  'use strict';
/* ---- cli-console-core.js ---- */
/* ==========================================================================
   agy CLI 管理台 · 核心运行时
   所有 cli-console-*.js 会被按顺序拼接进同一个函数作用域：
   core → charts → page-* → boot。页面文件只依赖本文件导出的标识符。
   ========================================================================== */

/* ---------- 1. DOM 与字符串工具 ---------- */
const byId = id => document.getElementById(id);
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const setText = (id, value) => { const el = typeof id === 'string' ? byId(id) : id; if (el) el.textContent = value == null ? '' : String(value); };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const debounce = (fn, ms = 200) => { let t = null; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

const ICONS = {
  refresh: '<path d="M20 11a8 8 0 0 0-14.3-4.9L4 8"/><path d="M4 4v4h4"/><path d="M4 13a8 8 0 0 0 14.3 4.9L20 16"/><path d="M20 20v-4h-4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  swap: '<path d="M4 8h13l-3-3M20 16H7l3 3"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 8v4l2.5 2.5"/>',
  more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  alert: '<path d="M12 8v5M12 16.5v.01"/>',
  info: '<path d="M12 11v5M12 7.5v.01"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5M4 20h16"/>',
  download: '<path d="M12 4v12M7 11l5 5 5-5M4 20h16"/>',
  shield: '<path d="M12 3 5 6v6c0 4.2 3 7.4 7 9 4-1.6 7-4.8 7-9V6z"/><path d="m9 12 2 2 4-4"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/>',
  moon: '<path d="M20.5 13.5A8.5 8.5 0 1 1 10.5 3.5a6.6 6.6 0 0 0 10 10z"/>',
  paper: '<rect x="5" y="3.5" width="14" height="17" rx="2"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4"/>'
};
const icon = (name, cls = '') => '<svg viewBox="0 0 24 24"' + (cls ? ' class="' + cls + '"' : '') + ' aria-hidden="true">' + (ICONS[name] || '') + '</svg>';

/* ---------- 2. 格式化 ---------- */
const pad2 = x => String(x).padStart(2, '0');
const toMs = v => (typeof v === 'number' ? v : Date.parse(v || ''));
const fmt = {
  token(n) {
    const v = Number(n);
    if (!Number.isFinite(v)) return '—';
    const a = Math.abs(v);
    if (a >= 1e9) return (v / 1e9).toFixed(2) + 'B';
    if (a >= 1e6) return (v / 1e6).toFixed(a >= 1e8 ? 0 : 1) + 'M';
    if (a >= 1e3) return (v / 1e3).toFixed(a >= 1e5 ? 0 : 1) + 'K';
    return String(Math.round(v));
  },
  int(n) { const v = Number(n); return Number.isFinite(v) ? Math.round(v).toLocaleString('en-US') : '—'; },
  usd(n) {
    const v = Number(n);
    if (!Number.isFinite(v)) return '—';
    if (v >= 1000) return '$' + v.toLocaleString('en-US', { maximumFractionDigits: 0 });
    if (v >= 1) return '$' + v.toFixed(2);
    if (v === 0) return '$0';
    return '$' + v.toFixed(v < 0.01 ? 4 : 3);
  },
  pct(frac, digits = 0) {
    if (frac == null || !Number.isFinite(Number(frac))) return '—';
    const p = Number(frac) * 100;
    if (p > 0 && p < 1 && digits === 0) return '<1%';
    return p.toFixed(digits) + '%';
  },
  date(v) {
    const t = toMs(v);
    if (!Number.isFinite(t)) return '—';
    const d = new Date(t);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  },
  shortDate(v) {
    const t = toMs(v);
    if (!Number.isFinite(t)) return '—';
    const d = new Date(t);
    const today = new Date();
    const sameDay = d.toDateString() === today.toDateString();
    const tomorrow = new Date(today.getTime() + 86400000).toDateString() === d.toDateString();
    const hm = pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    if (sameDay) return '今天 ' + hm;
    if (tomorrow) return '明天 ' + hm;
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + hm;
  },
  time(v) { const t = toMs(v); if (!Number.isFinite(t)) return '—'; const d = new Date(t); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); },
  clock(v) { const d = new Date(Number.isFinite(toMs(v)) ? toMs(v) : Date.now()); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds()); },
  rel(v) {
    const t = toMs(v);
    if (!Number.isFinite(t) || t <= 0) return '—';
    const diff = Date.now() - t;
    if (diff < 0) return fmt.until(v);
    if (diff < 45000) return '刚刚';
    if (diff < 3600000) return Math.max(1, Math.round(diff / 60000)) + ' 分钟前';
    if (diff < 86400000) return Math.round(diff / 3600000) + ' 小时前';
    if (diff < 30 * 86400000) return Math.round(diff / 86400000) + ' 天前';
    return fmt.date(t).slice(0, 10);
  },
  dur(ms) {
    const v = Math.max(0, Number(ms) || 0);
    const m = Math.round(v / 60000);
    if (m < 1) return '不到 1 分钟';
    if (m < 60) return m + ' 分钟';
    const h = Math.floor(m / 60);
    if (h < 24) return h + ' 小时' + (m % 60 ? ' ' + (m % 60) + ' 分' : '');
    const d = Math.floor(h / 24);
    return d + ' 天' + (h % 24 ? ' ' + (h % 24) + ' 小时' : '');
  },
  until(v) {
    const t = toMs(v);
    if (!Number.isFinite(t)) return '—';
    const diff = t - Date.now();
    if (diff <= 0) return '已到时间';
    const sec = Math.floor(diff / 1000);
    if (sec < 3600) return Math.floor(sec / 60) + ' 分 ' + pad2(sec % 60) + ' 秒';
    return fmt.dur(diff);
  },
  bytes(n) {
    const v = Number(n);
    if (!Number.isFinite(v) || v <= 0) return '—';
    if (v >= 1073741824) return (v / 1073741824).toFixed(2) + ' GB';
    if (v >= 1048576) return (v / 1048576).toFixed(1) + ' MB';
    if (v >= 1024) return (v / 1024).toFixed(0) + ' KB';
    return v + ' B';
  },
  tps(n) { const v = Number(n); return Number.isFinite(v) && v > 0 ? (v >= 100 ? Math.round(v) : v.toFixed(1)) + ' tok/s' : '—'; },
  sec(n) { const v = Number(n); return Number.isFinite(v) ? (v >= 10 ? v.toFixed(1) : v.toFixed(2)) + ' s' : '—'; }
};

/* ---------- 3. 全局状态与偏好 ---------- */
const state = {
  key: '',
  page: 'overview',
  params: {},
  data: { overview: null, routing: null, alerts: null },
  loaded: {},
  hideEmail: localStorage.getItem('agy-management-mask') === 'yes',
  sseConnected: false,
  sseAbort: null,
  busyAccounts: new Set()
};

/* ---------- 4. 事件总线 ---------- */
const bus = (() => {
  const map = new Map();
  return {
    on(evt, fn) { if (!map.has(evt)) map.set(evt, new Set()); map.get(evt).add(fn); return () => map.get(evt)?.delete(fn); },
    emit(evt, payload) { for (const fn of [...(map.get(evt) || [])]) { try { fn(payload); } catch (err) { console.warn('[bus]', evt, err); } } }
  };
})();

/* ---------- 5. 接口访问 ---------- */
function showUnlock(visible, message = '') {
  byId('unlock').hidden = !visible;
  const err = byId('unlock-error');
  err.textContent = message;
  err.hidden = !message;
  if (visible) setTimeout(() => byId('unlock-key')?.focus(), 30);
}

async function api(route, opts = {}) {
  const headers = { 'X-AGY-Panel-Token': state.key, ...(opts.headers || {}) };
  if (opts.method === 'POST' && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
  let res;
  try { res = await fetch(route, { ...opts, headers }); }
  catch { const e = new Error('无法连接管理服务，请检查网络或服务状态。'); e.code = 'NETWORK'; throw e; }
  let body = null;
  try { body = await res.json(); } catch {}
  if (res.status === 401) {
    state.key = '';
    sessionStorage.removeItem('agy-account-ui-key');
    stopEvents();
    showUnlock(true, '访问密钥无效或已变更，请重新输入。');
    throw new Error(body?.error || '访问密钥无效。');
  }
  if (!res.ok || body?.ok === false) {
    const e = new Error(body?.error || ('请求失败（' + res.status + '）'));
    e.code = body?.code; e.status = res.status; e.body = body;
    throw e;
  }
  return body;
}
const post = (route, payload = {}) => api(route, { method: 'POST', body: JSON.stringify(payload) });

/* 带去重与订阅的数据资源 */
const RESOURCES = { overview: '/api/accounts', routing: '/api/routing', alerts: '/api/alerts' };
const inflight = new Map();
/* 返回最新数据；失败时回落到已有缓存（不抛出），页面据此渲染降级态 */
function load(name, { force = false, silent = true } = {}) {
  if (inflight.has(name)) return inflight.get(name);
  if (!force && state.data[name] && state.loaded[name] && Date.now() - state.loaded[name] < 4000) {
    return Promise.resolve(state.data[name]);
  }
  const p = api(RESOURCES[name])
    .then(value => { setData(name, value); return value; })
    .catch(err => {
      if (!silent) toast(err.message, 'error');
      if (err.status === 404 && !state.data[name]) { state.loaded[name] = Date.now(); bus.emit('data:' + name, null); }
      return state.data[name];
    })
    .finally(() => inflight.delete(name));
  inflight.set(name, p);
  return p;
}
function setData(name, value) {
  state.data[name] = value;
  state.loaded[name] = Date.now();
  bus.emit('data:' + name, value);
}
const refreshAll = () => Promise.all([load('overview', { force: true }), load('routing', { force: true }), load('alerts', { force: true })]);

/* ---------- 6. 实时推送（Header 鉴权的 SSE 流） ---------- */
function setLive(mode, label) {
  const el = byId('live');
  if (el) el.dataset.state = mode;
  setText('live-text', label);
  bus.emit('live', { mode, label });
}
function stopEvents() {
  if (state.sseAbort) { try { state.sseAbort.abort(); } catch {} }
  state.sseAbort = null;
  state.sseConnected = false;
}
async function connectEvents() {
  stopEvents();
  if (!state.key) return;
  const ctrl = new AbortController();
  state.sseAbort = ctrl;
  try {
    const res = await fetch('/api/events', { headers: { 'X-AGY-Panel-Token': state.key, Accept: 'text/event-stream' }, signal: ctrl.signal });
    if (!res.ok || !res.body) throw new Error('SSE unavailable');
    state.sseConnected = true;
    setLive('live', '实时');
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = '';
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let idx;
      while ((idx = buf.indexOf('\n\n')) !== -1) {
        const chunk = buf.slice(0, idx);
        buf = buf.slice(idx + 2);
        let evt = 'message'; let raw = '';
        for (const line of chunk.split('\n')) {
          if (line.startsWith('event:')) evt = line.slice(6).trim();
          else if (line.startsWith('data:')) raw += line.slice(5).trim();
        }
        if (!raw) continue;
        let payload = null;
        try { payload = JSON.parse(raw); } catch { continue; }
        handleServerEvent(evt, payload);
      }
    }
    throw new Error('closed');
  } catch {
    if (ctrl.signal.aborted) return;
    state.sseConnected = false;
    setLive('busy', '重连中');
    setTimeout(() => { if (state.key && state.sseAbort === ctrl) void connectEvents(); }, 4000);
  }
}
const reloadAccountsSoon = debounce(() => { void load('overview', { force: true }); void load('alerts', { force: true }); }, 350);
const reloadRoutingSoon = debounce(() => { void load('routing', { force: true }); }, 350);
const reloadAlertsSoon = debounce(() => { void load('alerts', { force: true }); }, 350);
function handleServerEvent(evt, payload) {
  if (evt === 'connected' || evt === 'heartbeat') { setLive('live', '实时 · ' + fmt.time(Date.now())); return; }
  if (evt === 'accounts-changed') { reloadAccountsSoon(); reloadRoutingSoon(); }
  else if (evt === 'routing-changed') reloadRoutingSoon();
  else if (evt === 'alerts-changed') reloadAlertsSoon();
  bus.emit('sse:' + evt, payload);
}

/* ---------- 7. 浮层：提示 / 对话框 / 确认 / 抽屉 / 悬浮栏 ---------- */
function toast(message, tone = 'info', ms) {
  if (!message) return;
  const host = byId('toasts');
  const el = document.createElement('div');
  el.className = 'cx-toast ' + tone;
  el.setAttribute('role', tone === 'error' ? 'alert' : 'status');
  el.innerHTML = '<i></i><span>' + esc(message) + '</span><button type="button" aria-label="关闭">×</button>';
  const close = () => { el.classList.add('leaving'); setTimeout(() => el.remove(), 200); };
  el.querySelector('button').onclick = close;
  host.append(el);
  while (host.children.length > 4) host.firstElementChild.remove();
  setTimeout(close, ms || (tone === 'error' ? 7000 : 3600));
}

const dialogEl = () => byId('dialog');
let dialogCleanup = null;
function openDialog({ title = '', body = '', wide = false, size = '', onClose = null } = {}) {
  const dlg = dialogEl();
  if (dialogCleanup) { try { dialogCleanup(); } catch {} }
  dialogCleanup = onClose;
  dlg.className = 'cx-dialog' + (wide ? ' wide' : '') + (size ? ' ' + size : '');
  setText('dialog-title', title);
  const bodyEl = byId('dialog-body');
  if (typeof body === 'string') bodyEl.innerHTML = body; else { bodyEl.replaceChildren(body); }
  if (!dlg.open) dlg.showModal();
  return { el: bodyEl, close: () => dlg.open && dlg.close() };
}
function closeDialog() { const dlg = dialogEl(); if (dlg.open) dlg.close(); }

function confirmAction({ title = '确认操作', message = '', detail = '', confirmText = '确认', cancelText = '取消', danger = false } = {}) {
  return new Promise(resolve => {
    const dlg = byId('confirm-dialog');
    setText('confirm-title', title);
    setText('confirm-message', message);
    const det = byId('confirm-detail');
    det.textContent = detail || '';
    det.hidden = !detail;
    const ok = byId('confirm-ok');
    const cancel = byId('confirm-cancel');
    ok.textContent = confirmText;
    cancel.textContent = cancelText;
    ok.className = 'cx-btn ' + (danger ? 'danger-solid' : 'primary');
    let settled = false;
    const done = v => { if (settled) return; settled = true; if (dlg.open) dlg.close(); resolve(v); };
    ok.onclick = () => done(true);
    cancel.onclick = () => done(false);
    dlg.oncancel = e => { e.preventDefault(); done(false); };
    dlg.showModal();
    (danger ? cancel : ok).focus();
  });
}

const drawer = (() => {
  let onCloseFn = null;
  let token = 0;
  const el = () => byId('drawer');
  function open({ eyebrow = '', title = '', body = '', foot = '', wide = false, onClose = null } = {}) {
    token += 1;
    if (onCloseFn) { const f = onCloseFn; onCloseFn = null; try { f(); } catch {} }
    onCloseFn = onClose;
    setText('drawer-eyebrow', eyebrow);
    setText('drawer-title', title);
    setBody(body);
    setFoot(foot);
    const d = el();
    d.classList.toggle('wide', Boolean(wide));
    const scrim = byId('drawer-scrim');
    scrim.hidden = false;
    d.setAttribute('aria-hidden', 'false');
    requestAnimationFrame(() => { scrim.classList.add('open'); d.classList.add('open'); });
    return token;
  }
  function setBody(body) { const b = byId('drawer-body'); if (typeof body === 'string') b.innerHTML = body; else b.replaceChildren(body); b.scrollTop = 0; }
  function setFoot(foot) { const f = byId('drawer-foot'); if (!foot) { f.hidden = true; f.innerHTML = ''; } else { f.hidden = false; if (typeof foot === 'string') f.innerHTML = foot; else f.replaceChildren(foot); } }
  function setTitle(title, eyebrow) { setText('drawer-title', title); if (eyebrow != null) setText('drawer-eyebrow', eyebrow); }
  function close() {
    const d = el();
    if (!d.classList.contains('open')) return;
    d.classList.remove('open');
    d.setAttribute('aria-hidden', 'true');
    const scrim = byId('drawer-scrim');
    scrim.classList.remove('open');
    setTimeout(() => { if (!d.classList.contains('open')) scrim.hidden = true; }, 260);
    if (onCloseFn) { const f = onCloseFn; onCloseFn = null; try { f(); } catch {} }
  }
  const isOpen = () => el().classList.contains('open');
  const current = () => token;
  return { open, close, setBody, setFoot, setTitle, isOpen, current, body: () => byId('drawer-body') };
})();

/* 悬浮操作栏：按插槽管理（例如 batch / save），同一时间最多展示一个 */
const floatbar = (() => {
  const slots = new Map();
  function render() {
    const host = byId('floatbar-host');
    const entry = [...slots.values()].pop();
    if (!entry) { host.innerHTML = ''; return; }
    if (host.firstElementChild?.dataset.slot === entry.slot && host.firstElementChild.dataset.sig === entry.sig) return;
    host.innerHTML = '<div class="cx-floatbar" data-slot="' + esc(entry.slot) + '" data-sig="' + esc(entry.sig) + '" role="region" aria-label="' + esc(entry.label) + '">' +
      '<span class="cx-floatbar-label">' + esc(entry.label) + '</span><div class="cx-floatbar-actions">' + entry.actions + '</div></div>';
    entry.bind?.(host.firstElementChild);
  }
  return {
    show(slot, { label, actions, bind }) { slots.delete(slot); slots.set(slot, { slot, label, actions, bind, sig: label + '|' + actions.length }); render(); },
    hide(slot) { if (slots.delete(slot)) render(); }
  };
})();

async function withBusy(btn, fn, busyText) {
  if (btn?.disabled) return undefined;
  const prev = btn ? btn.innerHTML : '';
  if (btn) { btn.disabled = true; btn.classList.add('is-loading'); if (busyText) btn.textContent = busyText; }
  try { return await fn(); }
  finally { if (btn && btn.isConnected) { btn.disabled = false; btn.classList.remove('is-loading'); btn.innerHTML = prev; } }
}

async function copyText(str, okMsg = '已复制到剪贴板。') {
  try {
    if (window.isSecureContext && navigator.clipboard) await navigator.clipboard.writeText(str);
    else {
      const ta = document.createElement('textarea');
      ta.value = str; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.append(ta); ta.select();
      const ok = document.execCommand('copy'); ta.remove();
      if (!ok) throw new Error('copy');
    }
    toast(okMsg, 'success');
  } catch { toast('浏览器未授予剪贴板权限，请手动复制。', 'error'); }
}

function downloadText(filename, content, type = 'text/plain;charset=utf-8') {
  const href = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = href; a.download = filename;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 1500);
}

/* ---------- 8. 领域辅助：账号、额度、健康状态 ---------- */
const HEALTH = {
  healthy: { label: '健康', tone: 'ok' },
  warning: { label: '余量偏低', tone: 'warn' },
  exhausted: { label: '已耗尽', tone: 'bad' },
  cooldown: { label: '冷却中', tone: 'info' },
  disabled: { label: '已停用', tone: '' },
  unknown: { label: '待刷新', tone: '' }
};
const healthMeta = s => HEALTH[s] || HEALTH.unknown;
const healthBadge = s => { const m = healthMeta(s); return '<span class="cx-badge dot ' + m.tone + '">' + esc(m.label) + '</span>'; };

function displayEmail(row) {
  const email = typeof row === 'string' ? row : row?.email;
  if (!email) return '未登录';
  if (!state.hideEmail) return email;
  return (typeof row === 'object' && row.maskedEmail) || String(email).replace(/^(.).*?@/, '$1•••@');
}
function avatarHtml(row, size = '') {
  const label = displayEmail(row);
  return '<span class="cx-avatar ' + size + (row?.isActive ? ' active' : '') + '" aria-hidden="true">' + esc(label.charAt(0).toUpperCase() || '·') + '</span>';
}

const WINDOW_DEFS = [
  { key: 'gemini5h', pool: 'gemini', win: '5h', label: 'Gemini 5 小时' },
  { key: 'gemini7d', pool: 'gemini', win: '7d', label: 'Gemini 本周' },
  { key: 'thirdParty5h', pool: 'thirdParty', win: '5h', label: 'Claude / GPT 5 小时' },
  { key: 'thirdParty7d', pool: 'thirdParty', win: '7d', label: 'Claude / GPT 本周' }
];
function poolOfGroup(name) { const n = String(name || ''); if (/gemini/i.test(n)) return 'gemini'; if (/claude|gpt/i.test(n)) return 'thirdParty'; return 'other'; }
function quotaWindows(account) {
  const found = {};
  for (const g of account?.quota?.groups || []) {
    const pool = poolOfGroup(g.name);
    for (const b of g.buckets || []) {
      const key = pool + (b.windowKey === '5h' ? '5h' : b.windowKey === '7d' ? '7d' : '');
      if (!WINDOW_DEFS.some(w => w.key === key)) continue;
      const eff = b.effectiveFraction != null ? Number(b.effectiveFraction) : (b.remainingFraction != null ? Number(b.remainingFraction) : null);
      const prev = found[key];
      if (!prev || (eff != null && (prev.frac == null || eff < prev.frac))) {
        found[key] = { frac: Number.isFinite(eff) ? eff : null, raw: b.remainingFraction, resetTime: b.resetTime || null, blocked: Boolean(b.blockedByWeekly) };
      }
    }
  }
  return WINDOW_DEFS.map(def => ({ ...def, ...(found[def.key] || { frac: null, resetTime: null, blocked: false }) }));
}
const toneForFrac = frac => frac == null ? 'none' : frac <= 0.001 ? 'bad' : frac <= 0.2 ? 'warn' : '';

/* 额度条：win = quotaWindows() 项；forecast 为可选的同 key 预测 */
function meterHtml(win, { size = '', forecast = null, showReset = true, label } = {}) {
  const tone = win.blocked ? 'bad' : toneForFrac(win.frac);
  const pctText = win.blocked ? '受周限制' : win.frac == null ? '—' : fmt.pct(win.frac);
  const width = win.frac == null ? 0 : clamp(win.frac * 100, 0, 100);
  let sub = '';
  if (showReset) {
    let left = win.frac == null ? '暂无数据' : '';
    if (win.resetTime) {
      const u = fmt.until(win.resetTime);
      left = '<span data-countdown="' + esc(win.resetTime) + '" data-countdown-suffix=" 后重置">' + esc(u === '已到时间' ? '即将重置' : u + ' 后重置') + '</span>';
    }
    let right = '';
    if (forecast && forecast.etaExhaustAt && forecast.confidence !== 'none') {
      const cls = forecast.exhaustBeforeReset ? 'bad' : '';
      right = '<span class="' + cls + '">' + (forecast.exhaustBeforeReset ? '预计 ' + esc(fmt.shortDate(forecast.etaExhaustAt)) + ' 耗尽' : '可撑到重置') + '</span>';
    } else if (forecast && forecast.burnPctPerHour === 0) {
      right = '<span>暂无消耗</span>';
    }
    sub = '<div class="cx-meter-sub"><span>' + left + '</span>' + right + '</div>';
  }
  return '<div class="cx-meter ' + tone + (size ? ' ' + size : '') + '">' +
    '<div class="cx-meter-top"><span>' + esc(label || win.label) + '</span><strong>' + esc(pctText) + '</strong></div>' +
    '<div class="cx-meter-track"><i style="width:' + width.toFixed(1) + '%"></i></div>' + sub + '</div>';
}

function availableAccounts() { return state.data.overview?.accounts || []; }
function findAccount(id) { return availableAccounts().find(a => a.accountId === id || a.email === id) || null; }
function activeAccount() { return availableAccounts().find(a => a.isActive) || null; }

/* 跨页面共用的账号动作 */
const actions = {
  /* 切换或预约切换：无 agy 进程时立即生效，否则进入预约，进程全部退出后自动切换 */
  async schedule(accountId, { reason = '', btn = null, quiet = false } = {}) {
    const acc = findAccount(accountId);
    const label = acc ? displayEmail(acc) : '目标账号';
    return withBusy(btn, async () => {
      try {
        const res = await post('/api/routing/schedule', { accountId, reason });
        if (res.overview) setData('overview', res.overview);
        if (res.state) setData('routing', res.state);
        void load('alerts', { force: true });
        if (!quiet) toast(res.applied ? '已切换到 ' + label + '。' : '已预约切换到 ' + label + '，agy 进程全部退出后自动生效。', 'success');
        return res;
      } catch (err) {
        if (err.status === 404) {
          const ov = await post('/api/accounts/switch', { accountId });
          setData('overview', ov);
          toast('已切换到 ' + label + '。', 'success');
          return { applied: true, overview: ov };
        }
        toast(err.message, 'error');
        throw err;
      }
    });
  },
  async cancelPending(btn) {
    return withBusy(btn, async () => {
      try { const st = await post('/api/routing/cancel', {}); setData('routing', st?.state || st); toast('已取消预约切换。', 'success'); }
      catch (err) { toast(err.message, 'error'); }
    });
  },
  async refresh(accountId, btn) {
    return withBusy(btn, async () => {
      try {
        state.busyAccounts.add(accountId);
        const ov = await post('/api/accounts/refresh', { accountId });
        setData('overview', ov);
        void load('routing', { force: true }); void load('alerts', { force: true });
        toast('额度已更新。', 'success');
      } catch (err) { toast(err.message, 'error'); }
      finally { state.busyAccounts.delete(accountId); }
    });
  },
  async importCurrent(btn) {
    return withBusy(btn, async () => {
      try { const ov = await post('/api/accounts/import-current', {}); setData('overview', ov); void load('alerts', { force: true }); toast('已备份当前登录账号。', 'success'); }
      catch (err) { toast(err.message, 'error'); }
    });
  }
};

/* 告警动作按钮 → 统一执行 */
function alertActionHtml(item) {
  const a = item?.action;
  if (!a || !a.kind) return '';
  return '<button class="cx-btn sm" type="button" data-alert-action="' + esc(a.kind) + '" data-account="' + esc(a.accountId || '') + '">' + esc(a.label || '处理') + '</button>';
}
async function runAlertAction(btn) {
  const kind = btn.dataset.alertAction;
  const id = btn.dataset.account;
  if (kind === 'schedule' && id) return actions.schedule(id, { btn, reason: '告警处理' });
  if (kind === 'refresh') return actions.refresh(id || activeAccount()?.accountId, btn);
  if (kind === 'import-current') return actions.importCurrent(btn);
  if (kind === 'open-account' && id) return navigate('accounts', { id });
  if (kind === 'open-routing') return navigate('routing');
  return undefined;
}
function alertsHtml(items, { limit = 0 } = {}) {
  const list = (items || []).slice(0, limit || undefined);
  if (!list.length) return '<div class="cx-empty sm"><strong>一切正常</strong>当前没有需要处理的事项。</div>';
  return list.map(it => '<div class="cx-alert ' + esc(it.level || 'info') + '">' +
    '<span class="cx-alert-icon">' + icon(it.level === 'info' ? 'info' : 'alert') + '</span>' +
    '<div class="cx-alert-body"><strong>' + esc(it.title) + '</strong>' + (it.detail ? '<p>' + esc(it.detail) + '</p>' : '') + '</div>' +
    alertActionHtml(it) + '</div>').join('');
}
document.addEventListener('click', e => {
  const btn = e.target.closest('[data-alert-action]');
  if (btn) { e.preventDefault(); void runAlertAction(btn); }
});

/* ---------- 9. 页面注册与路由 ---------- */
const PAGES = {};
/* 跨页面钩子：页面文件可注册 hooks.openAccount(id) / hooks.openSession(id, source) 等 */
const hooks = {};
const PAGE_ORDER = ['overview', 'logs', 'accounts', 'routing', 'usage', 'sessions', 'models', 'system'];
const PAGE_ALIASES = { home: 'overview', runtime: 'system', terminal: 'system', settings: 'system', appearance: 'system', config: 'models' };
function definePage(id, def) { PAGES[id] = { id, mounted: false, ...def }; }

function parseHash() {
  const raw = decodeURIComponent((location.hash || '').replace(/^#\/?/, ''));
  const [pathPart, query = ''] = raw.split('?');
  const segs = pathPart.split('/').filter(Boolean);
  let id = segs[0] || 'overview';
  const params = Object.fromEntries(new URLSearchParams(query));
  if (PAGE_ALIASES[id]) { if (!params.tab && id !== 'home' && id !== 'config') params.tab = id; id = PAGE_ALIASES[id]; }
  if (segs[1]) params.sub = segs.slice(1).join('/');
  if (!PAGES[id]) id = 'overview';
  return { id, params };
}
function buildHash(id, params = {}) {
  const { sub, ...rest } = params || {};
  const qs = new URLSearchParams(Object.entries(rest).filter(([, v]) => v != null && v !== '')).toString();
  return '#' + id + (sub ? '/' + sub : '') + (qs ? '?' + qs : '');
}
function navigate(id, params = {}, { replace = false } = {}) {
  const hash = buildHash(id, params);
  if (location.hash === hash) { route(); return; }
  if (replace) { history.replaceState(null, '', hash); route(); }
  else location.hash = hash;
}
/* 页面内更新参数而不触发重新渲染 */
function setParams(params, { merge = true } = {}) {
  state.params = merge ? { ...state.params, ...params } : { ...params };
  history.replaceState(null, '', buildHash(state.page, state.params));
}
function route() {
  const { id, params } = parseHash();
  const prev = state.page;
  const page = PAGES[id];
  state.params = params;
  if (prev !== id && PAGES[prev]?.mounted) { try { PAGES[prev].hide?.(); } catch (err) { console.warn(err); } }
  state.page = id;
  for (const sec of $$('.cx-page')) sec.classList.toggle('active', sec.dataset.pageView === id);
  for (const a of $$('[data-nav]')) a.classList.toggle('active', a.dataset.nav === id);
  document.title = (page.title || '管理台') + ' · agy CLI 管理台';
  const root = byId('page-' + id);
  if (!page.mounted) {
    page.mounted = true;
    try { page.mount?.(root, params); } catch (err) { console.error(err); root.innerHTML = '<div class="cx-empty"><strong>页面加载失败</strong>' + esc(err.message) + '</div>'; }
  }
  try { page.show?.(params, prev !== id); } catch (err) { console.error(err); }
  if (prev !== id) byId('scroller').scrollTop = 0;
  closeNavDrawer();
}

/* 页头 */
function pageHead({ title, subtitle = '', actions: acts = '' }) {
  return '<header class="cx-page-head"><div><h1>' + esc(title) + '</h1>' + (subtitle ? '<p data-subtitle>' + subtitle + '</p>' : '') + '</div>' +
    (acts ? '<div class="cx-page-actions">' + acts + '</div>' : '') + '</header>';
}
/* 下划线页签：items = [{id,label,count?}] */
function tabsHtml(items, activeId, attr = 'data-tab') {
  return '<div class="cx-tabs" role="tablist">' + items.map(it =>
    '<button type="button" role="tab" ' + attr + '="' + esc(it.id) + '" class="' + (it.id === activeId ? 'active' : '') + '" aria-selected="' + (it.id === activeId) + '">' +
    esc(it.label) + (it.count != null ? ' <span class="cx-count">' + esc(it.count) + '</span>' : '') + '</button>').join('') + '</div>';
}
function segHtml(items, activeId, attr = 'data-seg', cls = '') {
  return '<div class="cx-seg ' + cls + '" role="group">' + items.map(it =>
    '<button type="button" ' + attr + '="' + esc(it.id) + '" class="' + (String(it.id) === String(activeId) ? 'active' : '') + '">' + esc(it.label) + '</button>').join('') + '</div>';
}
function setActiveIn(container, attr, value) {
  for (const b of $$('[' + attr + ']', container)) {
    const on = b.getAttribute(attr) === String(value);
    b.classList.toggle('active', on);
    if (b.getAttribute('role') === 'tab') b.setAttribute('aria-selected', String(on));
  }
}

/* ---------- 10. 外壳：侧栏 / 主题 / 掩码 / 倒计时 ---------- */
const THEMES = ['light', 'white', 'dark'];
const THEME_LABEL = { light: '羊皮纸', white: '纯白', dark: '墨色深色' };
function applyTheme(theme) {
  const next = THEMES.includes(theme) ? theme : 'light';
  document.documentElement.dataset.theme = next;
  localStorage.setItem('agy-account-ui-theme-v2', next);
  const ic = byId('theme-icon');
  if (ic) ic.innerHTML = next === 'dark' ? ICONS.moon : next === 'white' ? ICONS.paper : ICONS.sun;
  const btn = byId('theme-toggle');
  if (btn) btn.title = '主题：' + THEME_LABEL[next];
  for (const card of $$('[data-theme-pick]')) {
    const active = card.dataset.themePick === next;
    card.classList.toggle('active', active);
    card.setAttribute('aria-checked', String(active));
  }
  bus.emit('theme', next);
}
function applyDensity(density) {
  const next = density === 'compact' ? 'compact' : 'standard';
  document.documentElement.dataset.density = next;
  localStorage.setItem('agy-account-ui-density-v1', next);
  bus.emit('density', next);
}
function applyMask(masked) {
  state.hideEmail = Boolean(masked);
  localStorage.setItem('agy-management-mask', state.hideEmail ? 'yes' : 'no');
  bus.emit('mask', state.hideEmail);
  renderMe();
}

const narrowMq = matchMedia('(max-width: 820px)');
function closeNavDrawer() {
  const app = byId('app');
  if (!app) return;
  app.dataset.open = 'false';
  byId('nav-scrim').hidden = true;
}
function syncNavLayout() {
  const app = byId('app');
  const stored = localStorage.getItem('agy-management-nav');
  app.dataset.collapsed = String(!narrowMq.matches && (stored === null ? innerWidth < 1100 : stored === 'closed'));
  closeNavDrawer();
}
function toggleNav() {
  const app = byId('app');
  if (narrowMq.matches) {
    const open = app.dataset.open !== 'true';
    app.dataset.open = String(open);
    byId('nav-scrim').hidden = !open;
  } else {
    const next = app.dataset.collapsed !== 'true';
    app.dataset.collapsed = String(next);
    localStorage.setItem('agy-management-nav', next ? 'closed' : 'open');
  }
}

function renderMe() {
  const ov = state.data.overview;
  const acc = activeAccount();
  const avatar = byId('me-avatar');
  if (!ov) return;
  if (!acc) { setText('me-email', '未登录 agy'); setText('me-sub', '请在终端完成登录'); if (avatar) avatar.textContent = '?'; return; }
  setText('me-email', displayEmail(acc));
  const wins = quotaWindows(acc);
  const g = wins.find(w => w.key === 'gemini7d');
  setText('me-sub', healthMeta(acc.healthState).label + (g?.frac != null ? ' · Gemini 本周 ' + fmt.pct(g.frac) : ''));
  if (avatar) avatar.textContent = displayEmail(acc).charAt(0).toUpperCase();
}

function renderNavBadges() {
  const alerts = state.data.alerts?.items || [];
  const critical = alerts.filter(a => a.level === 'critical').length;
  const warn = alerts.filter(a => a.level === 'warning').length;
  const ob = byId('nav-badge-overview');
  if (ob) { const n = critical + warn; ob.hidden = n === 0; ob.textContent = String(n); ob.className = 'nav-badge ' + (critical ? 'danger' : 'warn'); }
  const ab = byId('nav-badge-accounts');
  const count = (state.data.overview?.accounts || []).filter(a => a.hasCredential).length;
  if (ab) { ab.hidden = !count; ab.textContent = String(count); }
  const rb = byId('nav-badge-routing');
  if (rb) { const pending = state.data.routing?.pendingSwitch; rb.hidden = !pending; rb.textContent = '预约'; }
}
bus.on('data:overview', () => { renderMe(); renderNavBadges(); });
bus.on('data:alerts', renderNavBadges);
bus.on('data:routing', renderNavBadges);

/* 每秒刷新 [data-countdown] 倒计时 */
setInterval(() => {
  if (document.hidden) return;
  for (const el of $$('[data-countdown]')) {
    const v = el.getAttribute('data-countdown');
    let next;
    if (el.dataset.countdownMode === 'rel') next = fmt.rel(v);
    else {
      const u = fmt.until(v);
      const suffix = el.dataset.countdownSuffix || '';
      next = suffix ? (u === '已到时间' ? '即将重置' : u + suffix) : u;
    }
    if (el.textContent !== next) el.textContent = next;
  }
}, 1000);

/* ---------- 11. 命令面板 ---------- */
const paletteCommands = [];
function registerCommands(list) { paletteCommands.push(...list); }
function openPalette() {
  const pageCmds = PAGE_ORDER.map(id => ({ id: 'go-' + id, title: '前往 ' + (PAGES[id]?.title || id), hint: PAGES[id]?.group || '', run: () => navigate(id) }));
  const accountCmds = availableAccounts().filter(a => !a.isActive && a.hasCredential).map(a => ({
    id: 'sw-' + a.accountId, title: '切换到 ' + displayEmail(a), hint: '账号 · ' + healthMeta(a.healthState).label, run: () => actions.schedule(a.accountId, { reason: '命令面板' })
  }));
  const base = [
    ...pageCmds,
    { id: 'theme', title: '切换主题', hint: '外观', run: () => applyTheme(THEMES[(THEMES.indexOf(document.documentElement.dataset.theme) + 1) % THEMES.length]) },
    { id: 'mask', title: state.hideEmail ? '显示完整邮箱' : '隐藏邮箱', hint: '隐私', run: () => applyMask(!state.hideEmail) },
    { id: 'refresh', title: '刷新全部数据', hint: '数据', run: () => refreshAll() },
    ...paletteCommands,
    ...accountCmds
  ];
  const { el, close } = openDialog({
    title: '搜索页面与操作',
    body: '<input id="palette-input" class="cx-palette-input" type="search" placeholder="输入页面、账号或操作…" autocomplete="off"><div id="palette-list" class="cx-palette-list" role="listbox"></div>'
  });
  const input = $('#palette-input', el);
  const list = $('#palette-list', el);
  let sel = 0; let shown = [];
  const draw = () => {
    const q = input.value.trim().toLowerCase();
    shown = base.filter(c => !q || (c.title + ' ' + (c.hint || '')).toLowerCase().includes(q)).slice(0, 40);
    sel = clamp(sel, 0, Math.max(0, shown.length - 1));
    list.innerHTML = shown.length ? shown.map((c, i) => '<button type="button" class="cx-palette-item' + (i === sel ? ' sel' : '') + '" data-i="' + i + '"><span>' + esc(c.title) + '</span><small>' + esc(c.hint || '') + '</small></button>').join('') : '<div class="cx-empty sm">没有匹配的结果</div>';
  };
  const run = i => { const c = shown[i]; if (!c) return; close(); setTimeout(() => c.run(), 30); };
  input.oninput = () => { sel = 0; draw(); };
  input.onkeydown = e => {
    if (e.key === 'ArrowDown') { sel = Math.min(shown.length - 1, sel + 1); draw(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); draw(); e.preventDefault(); }
    else if (e.key === 'Enter') { run(sel); e.preventDefault(); }
  };
  list.onclick = e => { const b = e.target.closest('[data-i]'); if (b) run(Number(b.dataset.i)); };
  draw();
  setTimeout(() => input.focus(), 20);
}

/* ---- cli-console-charts.js ---- */
/* ==========================================================================
   agy CLI 管理台 · 可视化组件（零依赖 SVG / DOM）
   liveWireHtml · vaultPulseHtml · mountThroughput · mountBars · timelineHtml · diffHtml · stackBarHtml
   ========================================================================== */

function buildSmoothCurve(pts, minY, maxY) {
  if (!pts.length) return '';
  if (pts.length === 1) return 'M' + pts[0].x.toFixed(2) + ' ' + pts[0].y.toFixed(2);
  const cy = y => Math.max(minY, Math.min(maxY, y));
  let d = 'M' + pts[0].x.toFixed(2) + ' ' + pts[0].y.toFixed(2);
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = cy(p1.y + (p2.y - p0.y) / 6);
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = cy(p2.y - (p3.y - p1.y) / 6);
    d += ' C' + c1x.toFixed(2) + ' ' + c1y.toFixed(2) + ', ' + c2x.toFixed(2) + ' ' + c2y.toFixed(2) + ', ' + p2.x.toFixed(2) + ' ' + p2.y.toFixed(2);
  }
  return d;
}

/* 1. Hero 签名元素 LiveWire：平滑脉搏曲线 + 渐隐面积 + 末端呼吸光点 */
let lwGradSeq = 0;
function liveWireHtml(values, { live = true, height = null, ariaLabel = '实时流量趋势' } = {}) {
  const vals = (values || []).map(v => Number(v) || 0);
  const max = Math.max(0, ...vals);
  const W = 100, H = 40, topPad = 6, botPad = 4;
  const styleAttr = height ? ' style="height:' + height + 'px"' : '';
  if (vals.length < 2 || max <= 0) {
    return '<div class="lw-wire"' + styleAttr + '><svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" role="img" aria-label="' + esc(ariaLabel) + '">' +
      '<path class="lw-idle" d="M0 ' + (H - botPad) + ' L' + W + ' ' + (H - botPad) + '" vector-effect="non-scaling-stroke"/></svg></div>';
  }
  const usable = H - topPad - botPad;
  const stepX = W / (vals.length - 1);
  const pts = vals.map((v, i) => ({ x: i * stepX, y: (H - botPad) - (v / max) * usable }));
  const line = buildSmoothCurve(pts, topPad, H - botPad);
  const area = line + ' L' + W + ' ' + H + ' L0 ' + H + ' Z';
  const last = pts[pts.length - 1];
  const gid = 'lw-g-' + (++lwGradSeq);
  return '<div class="lw-wire"' + styleAttr + '>' +
    '<svg viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" role="img" aria-label="' + esc(ariaLabel) + '">' +
      '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1">' +
        '<stop offset="0%" stop-color="var(--wire-color)" stop-opacity="0.22"/>' +
        '<stop offset="100%" stop-color="var(--wire-color)" stop-opacity="0"/>' +
      '</linearGradient></defs>' +
      '<path class="lw-area" d="' + area + '" fill="url(#' + gid + ')"/>' +
      '<path class="lw-line" d="' + line + '" vector-effect="non-scaling-stroke"/>' +
    '</svg>' +
    (live ? '<span class="lw-pulse" style="top:' + ((last.y / H) * 100).toFixed(2) + '%" aria-hidden="true"></span>' : '') +
  '</div>';
}
const sparkHtml = (values, opts = {}) => liveWireHtml(values, opts);

/* 2. VaultPulse 凭证谱条（颜色 + 高度双通道编码，点击直达详情抽屉） */
function vaultPulseHtml(accounts) {
  const list = Array.isArray(accounts) ? accounts : [];
  if (!list.length) {
    return '<div class="vp-pulse"><div class="vp-bars"><span style="flex:1;border-bottom:2px dashed var(--text-quaternary);opacity:.6;margin-bottom:6px"></span></div></div>';
  }
  const shown = list.slice(0, 64);
  const step = shown.length > 1 ? Math.min(24, 300 / (shown.length - 1)) : 0;
  const clsFor = a => {
    if (a.disabled) return 'disabled';
    if (a.healthState === 'healthy') return 'live';
    if (a.healthState === 'warning' || a.healthState === 'cooldown') return 'warn';
    if (a.healthState === 'exhausted') return 'bad';
    return 'idle';
  };
  return '<div class="vp-pulse" role="list" aria-label="账号池健康谱">' +
    '<div class="vp-bars">' + shown.map((a, i) => {
      const tip = displayEmail(a) + ' · ' + healthMeta(a.healthState).label + ' · 评分 ' + (a.effectiveScore ?? 0);
      return '<button type="button" class="vp-bar ' + clsFor(a) + (a.isActive ? ' active' : '') + '" style="--d:' + Math.round(i * step) + 'ms" data-open-account="' + esc(a.accountId) + '" title="' + esc(tip) + '" aria-label="' + esc(tip) + '"></button>';
    }).join('') + '</div>' +
    (list.length > 64 ? '<span class="mono faint" style="font-size:11px;font-weight:650">+' + (list.length - 64) + '</span>' : '') +
  '</div>';
}

function niceCeil(v) {
  if (!Number.isFinite(v) || v <= 0) return 1;
  const e = Math.pow(10, Math.floor(Math.log10(v)));
  const f = v / e;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * e;
}

/* 3. ThroughputChart 堆叠柱状图（成功翡翠绿 / 失败砖红，带峰值直标 + 滑动玻璃悬停提示） */
function mountThroughput(host, rows, {
  height = 208,
  format = v => fmt.token(v),
  legend = null,
  tooltip = null,
  readout = null,
  readoutEl = null,
  tone = 'ok',
  emptyText = '当前时间窗口内暂无流量数据。'
} = {}) {
  if (!host) return;
  const list = Array.isArray(rows) ? rows : [];
  const totals = list.map(r => (Number(r.value) || 0) + (Number(r.errorValue) || 0));
  const peak = Math.max(0, ...totals);
  if (!list.length || peak <= 0) {
    host.innerHTML = '<div class="cx-empty sm">' + esc(emptyText) + '</div>';
    if (readoutEl) readoutEl.innerHTML = '';
    return;
  }
  const top = niceCeil(peak);
  const peakIdx = totals.indexOf(peak);
  const sig = list.length + ':' + (list[0]?.label || '') + ':' + tone;
  const animate = host.dataset.sig !== sig;
  host.dataset.sig = sig;
  const delay = list.length > 1 ? Math.min(18, 280 / (list.length - 1)) : 0;
  const xStep = Math.max(1, Math.ceil(list.length / 7));

  const yTicks = [1, 0.5, 0].map(r => '<span class="tp-ytick" style="top:' + ((1 - r) * 100) + '%">' + esc(format(top * r)) + '</span>').join('');
  const gridlines = [0, 50, 100].map(p => '<span class="tp-gridline" style="top:' + p + '%"></span>').join('');

  const colsHtml = list.map((r, i) => {
    const okV = Number(r.value) || 0;
    const errV = Number(r.errorValue) || 0;
    const sum = okV + errV;
    const hPct = sum > 0 ? Math.max(2, (sum / top) * 100) : 0;
    const errPct = sum > 0 && errV > 0 ? Math.max(2, (errV / top) * 100) : 0;
    const okPct = sum > 0 && okV > 0 ? Math.max(2, hPct - errPct) : 0;
    let segs = '';
    if (sum <= 0) {
      segs = '<i class="tp-idle"></i>';
    } else {
      if (errPct > 0) segs += '<i class="tp-seg bad' + (okPct > 0 ? ' gap' : '') + '" style="height:' + errPct.toFixed(2) + '%"></i>';
      if (okPct > 0) segs += '<i class="tp-seg ' + (r.error ? 'bad' : tone) + (errPct > 0 ? ' sq' : '') + '" style="height:' + okPct.toFixed(2) + '%"></i>';
    }
    const peakTag = i === peakIdx ? '<span class="tp-peak" style="bottom:' + Math.min(100, hPct).toFixed(1) + '%">' + esc(format(sum)) + '</span>' : '';
    return '<button type="button" class="tp-col" data-i="' + i + '" style="--d:' + Math.round(i * delay) + 'ms" aria-label="' + esc((r.label || '') + ' ' + format(sum)) + '">' +
      peakTag + '<span class="tp-stack">' + segs + '</span></button>';
  }).join('');

  const xTicks = list.map((r, i) => '<span>' + (i === 0 || i === list.length - 1 || i % xStep === 0 ? esc(r.label || '') : '') + '</span>').join('');

  host.innerHTML = '<div class="tp-chart' + (animate ? ' animate' : '') + '">' +
    (legend ? '<div class="tp-legend">' + legend + '</div>' : '') +
    '<div class="tp-plot">' +
      '<div class="tp-yaxis" style="height:' + height + 'px">' + yTicks + '</div>' +
      '<div class="tp-canvas" style="height:' + height + 'px">' +
        '<div class="tp-gridlines">' + gridlines + '</div>' +
        '<div class="tp-cols">' + colsHtml + '</div>' +
        '<div class="tp-tooltip" hidden></div>' +
      '</div>' +
    '</div>' +
    '<div class="tp-xaxis">' + xTicks + '</div>' +
  '</div>';

  const tipEl = $('.tp-tooltip', host);
  const colsEl = $('.tp-cols', host);
  const showReadout = i => {
    if (!readoutEl) return;
    const r = list[i];
    if (!r) return;
    readoutEl.innerHTML = readout ? readout(r) : '<strong>' + esc(r.label || '') + '</strong> · ' + esc(format((Number(r.value) || 0) + (Number(r.errorValue) || 0)));
  };
  showReadout(peakIdx);

  const onEnter = e => {
    const col = e.target.closest('.tp-col');
    if (!col) return;
    const i = Number(col.dataset.i);
    for (const x of $$('.tp-col.hot', colsEl)) x.classList.remove('hot');
    col.classList.add('hot');
    showReadout(i);
    if (tipEl) {
      const r = list[i];
      tipEl.innerHTML = tooltip ? tooltip(r) : '<b>' + esc(r.label || '') + '</b><span>' + esc(format((Number(r.value) || 0) + (Number(r.errorValue) || 0))) + '</span>';
      const pct = ((i + 0.5) / Math.max(1, list.length)) * 100;
      tipEl.style.left = pct.toFixed(1) + '%';
      tipEl.style.transform = pct > 72 ? 'translateX(-100%)' : pct < 28 ? 'translateX(0)' : 'translateX(-50%)';
      tipEl.hidden = false;
    }
  };
  colsEl.onmouseover = onEnter;
  colsEl.onfocusin = onEnter;
  colsEl.onclick = onEnter;
  colsEl.onmouseleave = () => {
    for (const x of $$('.tp-col.hot', colsEl)) x.classList.remove('hot');
    if (tipEl) tipEl.hidden = true;
    showReadout(peakIdx);
  };
}

/* 兼容 mountBars 签名（内部复用 ThroughputChart 渲染） */
function mountBars(host, rows, opts = {}) {
  return mountThroughput(host, rows, {
    height: opts.height || 196,
    format: opts.format || (v => fmt.token(v)),
    readout: opts.readout || null,
    readoutEl: opts.readoutEl || null,
    tooltip: opts.readout ? (r => '<div>' + opts.readout(r) + '</div>') : null,
    tone: 'primary',
    emptyText: opts.emptyText || '当前范围内暂无数据。'
  });
}

/* 4. 堆叠占比条 */
function stackBarHtml(parts) {
  const total = parts.reduce((s, p) => s + (Number(p.value) || 0), 0);
  if (total <= 0) return '<div class="cx-stack-bar"></div>';
  return '<div class="cx-stack-bar">' + parts.filter(p => Number(p.value) > 0).map(p =>
    '<i style="width:' + ((Number(p.value) || 0) / total * 100).toFixed(2) + '%;background:' + esc(p.color) + '" title="' + esc(p.label || '') + '"></i>'
  ).join('') + '</div>';
}
const SERIES_COLORS = ['var(--primary-color)', 'var(--viz-success)', 'var(--amber-color)', '#6366f1', 'var(--viz-failure)', 'var(--text-quaternary)'];

/* 5. QuotaTimeline 配额恢复时间线 */
function timelineHtml(lanes, { spanHours = 24 } = {}) {
  const now = Date.now();
  const span = spanHours * 3600000;
  const ticks = spanHours <= 24 ? 6 : 7;
  const tickHtml = Array.from({ length: ticks + 1 }, (_, i) => {
    const r = i / ticks;
    const d = new Date(now + r * span);
    const label = i === 0 ? '现在' : spanHours <= 24 ? pad2(d.getHours()) + ':' + pad2(d.getMinutes()) : (d.getMonth() + 1) + '/' + d.getDate();
    return '<span class="cx-tl-tick" style="left:' + (r * 100).toFixed(2) + '%">' + esc(label) + '</span>';
  }).join('');
  const rows = (lanes || []).map(lane => {
    const pins = (lane.pins || []).filter(p => p.atMs >= now - 60000 && p.atMs <= now + span)
      .map(p => ({ ...p, r: clamp((p.atMs - now) / span, 0.035, 0.965) })).sort((a, b) => a.r - b.r);
    let tall = false;
    const html = pins.map((p, i) => {
      const near = (pins[i - 1] && p.r - pins[i - 1].r < 0.075) || (pins[i + 1] && pins[i + 1].r - p.r < 0.075);
      if (near) tall = true;
      return '<button type="button" class="cx-tl-pin ' + esc(p.tone || '') + (near ? (i % 2 ? ' down' : ' up') : '') + '" style="left:' + (p.r * 100).toFixed(2) + '%" data-open-account="' + esc(lane.accountId) + '" title="' + esc(p.title || '') + '">' + esc(p.text) + '</button>';
    }).join('');
    return '<div class="cx-tl-row' + (tall ? ' tall' : '') + '"' + (lane.muted ? ' style="opacity:.52"' : '') + '>' +
      '<button type="button" class="cx-tl-label" data-open-account="' + esc(lane.accountId) + '"><i class="cx-dot ' + esc(lane.dotTone || '') + '"></i><span>' + esc(lane.label) + '</span></button>' +
      '<div class="cx-tl-track"><i class="cx-tl-now"></i>' + (html || '<span class="cx-tl-none">此时间窗口内无重置</span>') + '</div></div>';
  }).join('');
  return '<div class="cx-tl"><div class="cx-tl-axis"><div class="cx-tl-label head">账号</div><div class="cx-tl-ticks">' + tickHtml + '</div></div>' +
    (rows || '<div class="cx-empty sm">暂无账号配额时间线</div>') + '</div>';
}

/* 6. 行级 Unified Diff */
function diffHtml(lines) {
  const list = Array.isArray(lines) ? lines : [];
  if (!list.length) return '<div class="cx-empty sm">无文本差异。</div>';
  return '<div class="cx-diff"><table><tbody>' + list.map(l => {
    const sign = l.type === 'add' ? '+' : l.type === 'del' ? '-' : '';
    return '<tr class="' + (l.type === 'add' ? 'add' : l.type === 'del' ? 'del' : '') + '"><td class="ln">' + (l.oldLine ?? '') + '</td><td class="ln">' + (l.newLine ?? '') + '</td><td class="sg">' + sign + '</td><td>' + esc(l.text) + '</td></tr>';
  }).join('') + '</tbody></table></div>';
}

/* ---- cli-console-overview.js ---- */
/* ==========================================================================
   总览 Dashboard（Ambient + Hero 判词/LiveWire + 4 StatTiles + ThroughputChart + 凭据健康/运行参数 + 快捷入口）
   ========================================================================== */
(() => {
  const ov = {
    root: null,
    windowMin: Number(localStorage.getItem('agy-console-home-window')) || 180,
    metric: 'requests',
    telemetry: null,
    today: null,
    forecast: null,
    runtime: null,
    timer: null
  };

  const WIN_LABELS = { 60: '1 小时', 180: '3 小时', 1440: '24 小时', 10080: '7 天' };
  const winName = () => WIN_LABELS[ov.windowMin] || (ov.windowMin + ' 分钟');

  function mount(root) {
    ov.root = root;
    root.innerHTML =
      '<div class="db-page">' +
        '<div class="db-ambient" aria-hidden="true"><span class="db-wash"></span><span class="db-grid-wash"></span></div>' +

        /* 1. Hero + Floating Telemetry Panel + LiveWire */
        '<section class="db-hero">' +
          '<div class="db-hero-copy" id="db-hero-copy">' +
            '<h1 class="db-hero-title">正在连接<span class="db-hero-dot" style="color:var(--text-quaternary)">.</span></h1>' +
            '<p class="db-hero-meta">正在读取 agy CLI 状态与遥测数据…</p>' +
          '</div>' +
          '<div class="db-hero-panel" id="db-hero-panel">' +
            '<div class="db-panel-top"><span class="db-panel-label">模型调用吞吐</span><span class="db-live-pill"><i></i>LIVE</span></div>' +
            '<strong class="db-hero-figure">—</strong>' +
            '<span class="db-hero-sub">正在汇总时间窗口…</span>' +
          '</div>' +
          '<div class="db-hero-wire" id="db-hero-wire"></div>' +
        '</section>' +

        /* 2. 4-Column StatTiles */
        '<section class="cx-stat-strip" id="db-stats" aria-label="关键运行指标">' +
          Array(4).fill('<article class="cx-stat"><span class="cx-skel w40"></span><span class="cx-skel h24 w60"></span></article>').join('') +
        '</section>' +

        /* 3. Alerts banner (if any) */
        '<section class="cx-section" id="db-alerts-sec" hidden>' +
          '<div class="cx-section-head"><div><span class="cx-eyebrow bar">ALERTS</span><h2>需要处理</h2></div><span class="faint mono" id="db-alerts-meta" style="font-size:12px"></span></div>' +
          '<div class="cx-card" id="db-alerts"></div>' +
        '</section>' +

        /* 4. ThroughputChart */
        '<section class="cx-section">' +
          '<div class="cx-section-head">' +
            '<div><span class="cx-eyebrow bar">TRAFFIC</span><h2>实时请求与吞吐分布</h2></div>' +
            '<div class="row wrap">' +
              segHtml([{ id: 'requests', label: '调用次数' }, { id: 'tokens', label: 'Token' }, { id: 'cost', label: '费用' }], ov.metric, 'data-db-metric', 'sm') +
              segHtml([{ id: 60, label: '1h' }, { id: 180, label: '3h' }, { id: 1440, label: '24h' }, { id: 10080, label: '7d' }], ov.windowMin, 'data-db-win', 'sm') +
            '</div>' +
          '</div>' +
          '<div class="db-panel">' +
            '<div class="cx-readout" id="db-tp-readout">等待流量数据…</div>' +
            '<div id="db-tp-chart"></div>' +
          '</div>' +
        '</section>' +

        /* 5. Two-column Detail Grid: Active Account & Fleet Health | Routing Decision & Runtime Specs */
        '<section class="cx-grid c2">' +
          '<div class="db-panel" id="db-fleet-panel"></div>' +
          '<div class="db-panel" id="db-runtime-panel"></div>' +
        '</section>' +

        /* 6. Quick Action CTA Cards */
        '<section class="cx-section">' +
          '<div class="cx-section-head"><div><span class="cx-eyebrow bar">WORKSPACE</span><h2>快捷入口</h2></div></div>' +
          '<div class="db-cta-grid">' +
            ctaCard('#accounts', '账号凭据', '配额余量、验活与多账号管理', '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/>') +
            ctaCard('#routing', '路由调度', '优先级阶梯、预约切换与恢复时间线', '<circle cx="6" cy="6" r="3"/><circle cx="18" cy="18" r="3"/><path d="M13 6h3a2 2 0 0 1 2 2v7"/><path d="M6 9v12"/>') +
            ctaCard('#usage', '用量分析', '按账号归属、模型消耗与参考费用', '<path d="M3 3v18h18"/><path d="M18 17V9M13 17V5M8 17v-3"/>') +
            ctaCard('#sessions', '会话监控', '实时上下文水位、轮次与导出清理', '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>') +
            ctaCard('#models', '配置管理', 'settings.json 双模编辑、Diff 与回滚', '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>') +
            ctaCard('#logs', '实时日志', 'SSE 审计事件流与近期模型调用明细', '<path d="M4 6h16M4 12h16M4 18h10"/>') +
          '</div>' +
        '</section>' +
      '</div>';

    root.addEventListener('click', e => {
      const w = e.target.closest('[data-db-win]');
      if (w) {
        ov.windowMin = Number(w.dataset.dbWin);
        localStorage.setItem('agy-console-home-window', String(ov.windowMin));
        setActiveIn(root, 'data-db-win', ov.windowMin);
        void loadActivity();
        return;
      }
      const m = e.target.closest('[data-db-metric]');
      if (m) {
        ov.metric = m.dataset.dbMetric;
        setActiveIn(root, 'data-db-metric', ov.metric);
        renderThroughput();
        return;
      }
      const sw = e.target.closest('[data-home-switch]');
      if (sw) { e.preventDefault(); void actions.schedule(sw.dataset.homeSwitch, { btn: sw, reason: '总览调度建议' }); return; }
      const cancel = e.target.closest('[data-home-cancel]');
      if (cancel) { e.preventDefault(); void actions.cancelPending(cancel); return; }
      const rf = e.target.closest('[data-home-refresh-acc]');
      if (rf) { e.preventDefault(); void actions.refresh(rf.dataset.homeRefreshAcc, rf).then(loadForecast); }
    });

    bus.on('data:overview', () => { if (state.page === 'overview') renderAll(); });
    bus.on('data:routing', () => { if (state.page === 'overview') renderAll(); });
    bus.on('data:alerts', () => { if (state.page === 'overview') renderAlerts(); });
    bus.on('live', () => { if (state.page === 'overview') renderHero(); });
    bus.on('mask', () => { if (state.page === 'overview') renderAll(); });
    bus.on('header:refresh', page => { if (page === 'overview') { void loadActivity(); void loadForecast(); void loadRuntime(); } });
    const soon = debounce(() => { if (state.page === 'overview') { void loadActivity(); void loadForecast(); } }, 1500);
    bus.on('sse:sessions-changed', soon);
    bus.on('sse:accounts-changed', soon);
  }

  function ctaCard(href, title, sub, svgBody) {
    return '<a class="db-cta-card" href="' + href + '">' +
      '<span class="db-cta-icon"><svg viewBox="0 0 24 24">' + svgBody + '</svg></span>' +
      '<span class="db-cta-title">' + esc(title) + '<span class="db-cta-sub">' + esc(sub) + '</span></span>' +
      '<span class="db-cta-arr" aria-hidden="true">→</span></a>';
  }

  async function loadActivity() {
    try {
      const [tele, today] = await Promise.all([
        api('/api/telemetry/live?window=' + ov.windowMin),
        ov.today && Date.now() - ov.today._at < 60000 ? Promise.resolve(ov.today) : api('/api/usage?period=today&source=cli').then(r => ({ ...r, _at: Date.now() }))
      ]);
      ov.telemetry = tele;
      ov.today = today;
    } catch {}
    if (state.page === 'overview') { renderHero(); renderStats(); renderThroughput(); }
  }

  async function loadForecast() {
    try { ov.forecast = await api('/api/insights/forecast'); } catch { ov.forecast = null; }
    if (state.page === 'overview') { renderHero(); renderFleetPanel(); }
  }

  async function loadRuntime() {
    try { ov.runtime = await api('/api/runtime'); } catch {}
    if (state.page === 'overview') { renderHero(); renderRuntimePanel(); }
  }

  function forecastFor(accountId) {
    const hit = (ov.forecast?.accounts || []).find(a => a.accountId === accountId);
    if (hit) return hit.windows || [];
    const r = state.data.routing;
    if (r?.forecast && (!r.forecast.accountId || r.forecast.accountId === accountId)) return r.forecast.windows || [];
    return [];
  }

  function renderAll() {
    renderHero();
    renderStats();
    renderAlerts();
    renderThroughput();
    renderFleetPanel();
    renderRuntimePanel();
  }

  function renderHero() {
    const copyEl = byId('db-hero-copy');
    const panelEl = byId('db-hero-panel');
    const wireEl = byId('db-hero-wire');
    if (!copyEl || !panelEl) return;
    const acc = activeAccount();
    const r = state.data.routing;
    const d = r?.decision || {};
    const pending = r?.pendingSwitch;
    const busyN = r?.busy?.processCount ?? state.data.overview?.runningProcesses?.length ?? 0;
    const tele = ov.telemetry;
    const sum = tele?.summary || {};
    const alive = (sum.requests || 0) > 0 || (tele?.inFlight?.activeSessionCount || 0) > 0;

    let verdict = '运行正常';
    let dotColor = 'var(--viz-success)';
    if (!acc) { verdict = '尚未登录'; dotColor = 'var(--text-quaternary)'; }
    else if (pending) { verdict = '已预约切换'; dotColor = 'var(--primary-color)'; }
    else if (d.action === 'wait' || acc.healthState === 'exhausted') { verdict = '配额耗尽'; dotColor = 'var(--viz-failure)'; }
    else if (d.action === 'switch') { verdict = '建议切换'; dotColor = 'var(--amber-color)'; }
    else if (acc.healthState === 'warning') { verdict = '余量偏低'; dotColor = 'var(--amber-color)'; }

    const ver = ov.runtime?.version ? 'agy v' + ov.runtime.version : 'agy CLI';
    const metaParts = [ver, state.sseConnected ? '实时已连接' : '连接中'];
    if (acc) metaParts.push(displayEmail(acc));
    if (busyN > 0) metaParts.push(busyN + ' 个运行进程');

    const fc = acc ? forecastFor(acc.accountId) : [];
    const risky = fc.filter(w => w.exhaustBeforeReset && w.etaExhaustAt).sort((a, b) => toMs(a.etaExhaustAt) - toMs(b.etaExhaustAt))[0];
    let desc = '';
    if (pending) {
      desc = '已预约切换到 ' + displayEmail(pending) + '，' + (busyN > 0 ? '等待当前 ' + busyN + ' 个 agy 进程全部退出后自动生效。' : '即将生效。');
    } else if (d.action === 'switch' && d.target) {
      desc = d.reason || ('建议切换到 ' + displayEmail(d.target));
    } else if (risky) {
      desc = '按当前消耗速率，' + (risky.label || risky.key) + ' 预计 ' + fmt.shortDate(risky.etaExhaustAt) + ' 耗尽，早于重置时间。';
    } else if (d.reason) {
      desc = d.reason;
    }

    let primaryCta = '<a class="db-primary-pill" href="#accounts">管理账号凭据</a>';
    if (pending) {
      primaryCta = '<button class="db-primary-pill" type="button" data-home-cancel>取消预约切换</button>';
    } else if (d.action === 'switch' && d.target) {
      primaryCta = '<button class="db-primary-pill" type="button" data-home-switch="' + esc(d.target.accountId) + '">' + (busyN > 0 ? '预约切换到 ' : '立即切换到 ') + esc(displayEmail(d.target).split('@')[0]) + '</button>';
    }

    copyEl.innerHTML =
      '<h1 class="db-hero-title">' + esc(verdict) + '<span class="db-hero-dot' + (alive ? ' live' : '') + '" style="color:' + dotColor + '">.</span></h1>' +
      '<p class="db-hero-meta">' + esc(metaParts.join(' · ')) + '</p>' +
      (desc ? '<p class="db-hero-desc">' + esc(desc) + '</p>' : '') +
      '<div class="db-hero-actions">' + primaryCta +
        '<a class="db-ghost-link" href="#logs">查看实时日志 <span class="arr" aria-hidden="true">→</span></a>' +
      '</div>';

    const reqTotal = Number(sum.requests || 0);
    const reqErr = Number(sum.errors || 0);
    const reqOk = Math.max(0, reqTotal - reqErr);
    panelEl.innerHTML =
      '<div class="db-panel-top"><span class="db-panel-label">近 ' + esc(winName()) + ' 调用</span>' +
        '<span class="db-live-pill"><i></i>' + (alive ? 'LIVE' : 'IDLE') + '</span></div>' +
      '<strong class="db-hero-figure">' + esc(fmt.int(reqTotal)) + '</strong>' +
      '<span class="db-hero-sub">Token ' + esc(fmt.token(sum.totalTokens || 0)) + ' · 今日参考费用 ' + esc(ov.today?.referenceCostUSD != null ? fmt.usd(ov.today.referenceCostUSD) : '—') + '</span>' +
      (reqTotal > 0
        ? '<div class="db-ratio-bar" aria-hidden="true">' +
            (reqOk > 0 ? '<span class="db-ratio-seg ok" style="flex-grow:' + reqOk + '"></span>' : '') +
            (reqErr > 0 ? '<span class="db-ratio-seg bad" style="flex-grow:' + reqErr + '"></span>' : '') +
          '</div>'
        : '') +
      '<div class="db-hero-split">' +
        '<span class="db-split-item"><i class="tp-swatch ok"></i>成功 <b>' + esc(fmt.int(reqOk)) + '</b></span>' +
        '<span class="db-split-item"><i class="tp-swatch bad"></i>异常 <b>' + esc(fmt.int(reqErr)) + '</b></span>' +
        '<span class="db-split-item">均速 <b>' + esc(sum.avgTps != null ? Math.round(sum.avgTps) + ' tok/s' : '—') + '</b></span>' +
        '<span class="db-split-item">缓存 <b>' + esc(sum.cacheHitPct != null ? sum.cacheHitPct + '%' : '—') + '</b></span>' +
      '</div>';

    if (wireEl) {
      const pts = (tele?.buckets || []).map(b => Number(b.totalTokens || b.requests || 0));
      wireEl.innerHTML = liveWireHtml(pts, { live: alive, ariaLabel: '近 ' + winName() + ' 实时吞吐曲线' });
    }
  }

  function renderStats() {
    const host = byId('db-stats');
    if (!host) return;
    const accs = availableAccounts();
    const acc = activeAccount();
    const healthy = accs.filter(a => !a.disabled && a.healthState === 'healthy').length;
    const sum = ov.telemetry?.summary || {};
    const inFlight = ov.telemetry?.inFlight || {};
    const r = state.data.routing;
    const availPct = r?.decision?.activeAvailablePct;
    const availTone = availPct == null ? '' : availPct <= 10 ? 'tone-bad' : availPct <= 30 ? 'tone-warn' : 'tone-ok';
    const rate = sum.successRatePct;
    const rateTone = rate == null ? '' : rate >= 95 ? 'tone-ok' : rate >= 80 ? 'tone-warn' : 'tone-bad';
    const modeName = { manual: '手动', assist: '建议', auto: '自动' }[r?.policy?.mode] || '建议';

    const miniMeter = (pct, cls) => '<div class="cx-meter ' + cls + '" style="margin-top:auto;padding-top:4px"><div class="cx-meter-track"><i style="width:' + clamp(pct || 0, 0, 100).toFixed(1) + '%"></i></div></div>';

    host.innerHTML =
      '<article class="cx-stat ' + availTone + '">' +
        '<span class="cx-stat-label">当前账号主池可用度</span>' +
        '<strong class="cx-stat-value">' + esc(availPct != null ? Math.round(availPct) + '%' : '—') + '</strong>' +
        '<span class="cx-stat-sub">' + esc(acc ? displayEmail(acc) : '未登录') + '</span>' +
        (availPct != null ? miniMeter(availPct, availPct <= 10 ? 'bad' : availPct <= 30 ? 'warn' : '') : '') +
      '</article>' +
      '<article class="cx-stat ' + rateTone + '">' +
        '<span class="cx-stat-label">调用成功率（' + esc(winName()) + '）</span>' +
        '<strong class="cx-stat-value">' + esc(rate != null ? rate + '%' : '—') + '</strong>' +
        '<span class="cx-stat-sub">首字延迟 ' + esc(sum.avgTtftSec != null ? sum.avgTtftSec + ' s' : '—') + '</span>' +
        (rate != null ? miniMeter(rate, rate < 80 ? 'bad' : rate < 95 ? 'warn' : '') : '') +
      '</article>' +
      '<article class="cx-stat tone-primary">' +
        '<span class="cx-stat-label">健康账号 / 账号池</span>' +
        '<strong class="cx-stat-value">' + esc(healthy + ' / ' + accs.length) + '</strong>' +
        '<span class="cx-stat-sub">后台巡检自动刷新</span>' +
        (accs.length ? miniMeter((healthy / accs.length) * 100, healthy === 0 ? 'bad' : '') : '') +
      '</article>' +
      '<article class="cx-stat">' +
        '<span class="cx-stat-label">活跃会话 / 调度模式</span>' +
        '<strong class="cx-stat-value">' + esc(String(inFlight.activeSessionCount || 0)) + '<small>· ' + esc(modeName) + '</small></strong>' +
        '<span class="cx-stat-sub">' + esc((r?.busy?.processCount || 0) ? r.busy.processCount + ' 个进程占锁（自动预约）' : '切号空闲可立即执行') + '</span>' +
      '</article>';
  }

  function renderAlerts() {
    const sec = byId('db-alerts-sec');
    if (!sec) return;
    const items = state.data.alerts?.items || [];
    sec.hidden = items.length === 0;
    if (!items.length) return;
    byId('db-alerts').innerHTML = alertsHtml(items, { limit: 5 });
    const crit = items.filter(i => i.level === 'critical').length;
    setText('db-alerts-meta', items.length + ' 项提醒' + (crit ? ' · ' + crit + ' 项紧急' : ''));
  }

  function renderThroughput() {
    const host = byId('db-tp-chart');
    const readout = byId('db-tp-readout');
    if (!host) return;
    const buckets = ov.telemetry?.buckets || [];
    const m = ov.metric;
    const rows = buckets.map(b => {
      if (m === 'tokens') return { label: b.label, value: Number(b.totalTokens || 0), errorValue: 0, raw: b };
      if (m === 'cost') return { label: b.label, value: Number(b.costUSD || 0), errorValue: 0, raw: b };
      return { label: b.label, value: Number(b.success || 0), errorValue: Number(b.error || 0), raw: b };
    });
    const format = v => m === 'cost' ? fmt.usd(v) : m === 'tokens' ? fmt.token(v) : fmt.int(v);
    const sum = ov.telemetry?.summary || {};
    const legend = m === 'requests'
      ? '<span class="tp-legend-item"><i class="tp-swatch ok"></i>成功 <b>' + esc(fmt.int(Math.max(0, (sum.requests || 0) - (sum.errors || 0)))) + '</b></span>' +
        '<span class="tp-legend-item"><i class="tp-swatch bad"></i>异常 <b>' + esc(fmt.int(sum.errors || 0)) + '</b></span>'
      : '<span class="tp-legend-item"><i class="tp-swatch ok"></i>窗口合计 <b>' + esc(m === 'cost' ? fmt.usd(sum.costUSD || 0) : fmt.token(sum.totalTokens || 0)) + '</b></span>';
    mountThroughput(host, rows, {
      height: 208,
      format,
      legend,
      tone: 'ok',
      readoutEl: readout,
      readout: r => '<strong>' + esc(r.label) + '</strong> · 调用 ' + esc(fmt.int(r.raw.requests)) + ' 次 · Token ' + esc(fmt.token(r.raw.totalTokens)) +
        (r.raw.costUSD > 0 ? ' · ' + esc(fmt.usd(r.raw.costUSD)) : '') + (r.raw.avgTps ? ' · ' + esc(Math.round(r.raw.avgTps)) + ' tok/s' : ''),
      tooltip: r => '<b>' + esc(r.label) + '</b>' +
        '<div>调用：<b>' + esc(fmt.int(r.raw.requests)) + '</b>（异常 ' + esc(fmt.int(r.raw.error || 0)) + '）</div>' +
        '<div>Token：<b>' + esc(fmt.token(r.raw.totalTokens)) + '</b></div>' +
        (r.raw.costUSD > 0 ? '<div>参考费用：<b>' + esc(fmt.usd(r.raw.costUSD)) + '</b></div>' : '')
    });
  }

  function renderFleetPanel() {
    const host = byId('db-fleet-panel');
    if (!host) return;
    const accs = availableAccounts();
    const acc = activeAccount();
    const counts = { ok: 0, warn: 0, bad: 0, off: 0 };
    for (const a of accs) {
      if (a.disabled) counts.off++;
      else if (a.healthState === 'healthy') counts.ok++;
      else if (a.healthState === 'warning' || a.healthState === 'cooldown') counts.warn++;
      else counts.bad++;
    }
    const wins = acc ? quotaWindows(acc) : [];
    const fc = acc ? forecastFor(acc.accountId) : [];
    const fcMap = Object.fromEntries(fc.map(w => [w.key, w]));

    host.innerHTML =
      '<div class="db-panel-head">' +
        '<div><span class="cx-eyebrow bar">CREDENTIALS</span><h3 class="db-panel-title" style="margin-top:4px">当前账号额度与舰队健康</h3></div>' +
        (acc ? '<button class="cx-btn sm" type="button" data-home-refresh-acc="' + esc(acc.accountId) + '">' + icon('refresh') + '刷新</button>' : '') +
      '</div>' +
      (acc
        ? '<div class="db-quota-grid">' + wins.map(w => meterHtml(w, { forecast: fcMap[w.key] || null })).join('') + '</div>'
        : '<div class="cx-empty sm">未检测到当前登录账号</div>') +
      '<div style="padding-top:12px;border-top:1px solid var(--border-color);display:flex;flex-direction:column;gap:10px">' +
        '<div class="row between"><span class="faint mono" style="font-size:11px">VAULT PULSE · ' + accs.length + ' 个账号</span><a class="cx-link" href="#accounts">查看全部 →</a></div>' +
        vaultPulseHtml(accs) +
        (accs.length
          ? '<div class="db-health-bar">' +
              (counts.ok ? '<span class="db-health-seg ok" style="flex-grow:' + counts.ok + '"></span>' : '') +
              (counts.warn ? '<span class="db-health-seg warn" style="flex-grow:' + counts.warn + '"></span>' : '') +
              (counts.bad ? '<span class="db-health-seg bad" style="flex-grow:' + counts.bad + '"></span>' : '') +
              (counts.off ? '<span class="db-health-seg off" style="flex-grow:' + counts.off + '"></span>' : '') +
            '</div>' +
            '<div class="row wrap" style="gap:14px;font-size:12px;color:var(--text-secondary)">' +
              '<span><i class="cx-dot ok"></i> 健康 <b class="mono">' + counts.ok + '</b></span>' +
              '<span><i class="cx-dot warn"></i> 偏低/冷却 <b class="mono">' + counts.warn + '</b></span>' +
              '<span><i class="cx-dot bad"></i> 耗尽 <b class="mono">' + counts.bad + '</b></span>' +
              '<span><i class="cx-dot"></i> 停用 <b class="mono">' + counts.off + '</b></span>' +
            '</div>'
          : '') +
      '</div>';
  }

  function renderRuntimePanel() {
    const host = byId('db-runtime-panel');
    if (!host) return;
    const r = state.data.routing;
    const pol = r?.policy || {};
    const busy = r?.busy || {};
    const stratLabel = { balanced: '综合评分均衡', 'fill-first': '优先级优先', 'round-robin': '轮换调度' }[pol.strategy] || '综合评分均衡';
    const modeLabel = { manual: '手动', assist: '建议', auto: '自动' }[pol.mode] || '建议';
    const nextAct = r?.nextRefresh?.activeAt;
    const pending = r?.pendingSwitch;

    host.innerHTML =
      '<div class="db-panel-head">' +
        '<div><span class="cx-eyebrow bar">RUNTIME</span><h3 class="db-panel-title" style="margin-top:4px">调度参数与切号守卫</h3></div>' +
        '<a class="cx-link" href="#routing">调度配置 →</a>' +
      '</div>' +
      '<dl class="cx-kv">' +
        '<dt>调度策略</dt><dd>' + esc(modeLabel + ' · ' + stratLabel) + '</dd>' +
        '<dt>触发阈值 / 驻留</dt><dd class="mono">' + esc((pol.switchBelowPct ?? 10) + '% · ' + (pol.minDwellMinutes ?? 15) + ' 分钟') + '</dd>' +
        '<dt>预约切换队列</dt><dd>' + (pending ? '<span class="cx-badge accent sm">' + esc(displayEmail(pending)) + '</span>' : '无预约') + '</dd>' +
        '<dt>下次自动巡检</dt><dd class="mono">' + (nextAct ? '<span data-countdown="' + esc(new Date(nextAct).toISOString()) + '">' + esc(fmt.until(nextAct)) + '</span>' : '—') + '</dd>' +
        '<dt>agy 版本</dt><dd class="mono">' + esc(ov.runtime?.version || '—') + '</dd>' +
      '</dl>' +
      '<div class="db-toggle-list">' +
        '<span class="db-toggle-pill ' + (pol.autoRefresh?.enabled !== false ? 'on' : '') + '">后台巡检 <b>' + (pol.autoRefresh?.enabled !== false ? 'ON' : 'OFF') + '</b></span>' +
        '<span class="db-toggle-pill ' + (pol.deferWhenBusy !== false ? 'on' : '') + '">忙碌预约 <b>' + (pol.deferWhenBusy !== false ? 'ON' : 'OFF') + '</b></span>' +
        '<span class="db-toggle-pill ' + ((busy.processCount || 0) > 0 ? 'warn' : 'on') + '">切号锁 <b>' + ((busy.processCount || 0) > 0 ? busy.processCount + ' 进程' : '空闲') + '</b></span>' +
        '<span class="db-toggle-pill ' + (ov.runtime?.adapter?.statusLineConfigured ? 'on' : '') + '">状态栏 <b>' + (ov.runtime?.adapter?.statusLineConfigured ? 'ON' : 'OFF') + '</b></span>' +
      '</div>';
  }

  definePage('overview', {
    title: '总览',
    group: '监控',
    mount,
    show() {
      renderAll();
      void loadActivity();
      void loadForecast();
      void loadRuntime();
      clearInterval(ov.timer);
      ov.timer = setInterval(() => { if (!document.hidden && state.page === 'overview') void loadActivity(); }, 30000);
    },
    hide() { clearInterval(ov.timer); ov.timer = null; }
  });
})();

/* ---- cli-console-logs.js ---- */
/* ==========================================================================
   实时日志 LogsPage（SSE 系统与审计日志流 + 近期模型调用流 + 调用明细抽屉）
   ========================================================================== */
(() => {
  const lg = {
    root: null,
    tab: 'requests',
    auditLogs: [],
    auditLevel: 'all',
    auditQuery: '',
    auditPaused: false,
    calls: [],
    callStatus: 'all',
    callQuery: ''
  };

  function updateNavBadge() {
    const b = byId('nav-badge-logs');
    if (!b) return;
    const n = lg.auditLogs.length;
    b.hidden = n === 0;
    b.textContent = n > 99 ? '99+' : String(n);
  }

  function mount(root) {
    lg.root = root;
    root.innerHTML =
      '<header class="lg-head">' +
        '<div><h1>实时日志</h1></div>' +
        segHtml([{ id: 'requests', label: '模型调用流' }, { id: 'audit', label: '系统与审计日志 (SSE)' }], lg.tab, 'data-lg-tab') +
      '</header>' +

      /* Tab 1: 模型调用流 */
      '<div class="lg-card" id="lg-pane-requests">' +
        '<div class="lg-filters">' +
          '<div class="cx-search"><svg viewBox="0 0 24 24">' + ICONS.search + '</svg><input id="lg-call-q" class="cx-input" type="search" placeholder="搜索会话标题、模型或调用 ID…"></div>' +
          segHtml([{ id: 'all', label: '全部' }, { id: 'ok', label: '正常' }, { id: 'err', label: '异常' }], lg.callStatus, 'data-lg-cstat', 'sm') +
          '<span class="grow"></span>' +
          '<span id="lg-call-meta" class="mono faint" style="font-size:12px"></span>' +
          '<button id="lg-call-refresh" class="cx-btn sm" type="button">' + icon('refresh') + '刷新</button>' +
        '</div>' +
        '<div class="cx-table-wrap"><table class="cx-table"><thead><tr>' +
          '<th>时间</th><th>所属会话与模型</th><th>状态</th><th class="r">Token / 缓存</th><th class="r">首字 / 速度</th><th class="r">费用</th><th class="r">详情</th>' +
        '</tr></thead><tbody id="lg-calls-body"><tr><td colspan="7" class="cx-empty sm">正在读取近期模型调用…</td></tr></tbody></table></div>' +
      '</div>' +

      /* Tab 2: SSE 实时系统与审计日志 */
      '<div class="lg-card" id="lg-pane-audit" hidden>' +
        '<div class="lg-filters">' +
          '<div class="cx-search"><svg viewBox="0 0 24 24">' + ICONS.search + '</svg><input id="lg-audit-q" class="cx-input" type="search" placeholder="过滤分类、动作或消息关键词…"></div>' +
          segHtml([{ id: 'all', label: '全部' }, { id: 'audit', label: '审计' }, { id: 'info', label: '信息' }, { id: 'warn', label: '告警' }, { id: 'error', label: '错误' }], lg.auditLevel, 'data-lg-lvl', 'sm') +
          '<span class="grow"></span>' +
          '<button id="lg-audit-pause" class="cx-btn sm" type="button">暂停滚动</button>' +
          '<button id="lg-audit-export" class="cx-btn sm" type="button">' + icon('download') + '导出 .log</button>' +
          '<button id="lg-audit-clear" class="cx-btn sm danger" type="button">清空缓冲</button>' +
        '</div>' +
        '<div id="lg-audit-stream" class="lg-stream" role="log" aria-live="polite"><div class="cx-empty sm">等待实时日志事件…</div></div>' +
      '</div>';

    root.addEventListener('click', e => {
      const tab = e.target.closest('[data-lg-tab]');
      if (tab) { switchTab(tab.dataset.lgTab); return; }
      const cs = e.target.closest('[data-lg-cstat]');
      if (cs) { lg.callStatus = cs.dataset.lgCstat; setActiveIn(root, 'data-lg-cstat', lg.callStatus); renderCalls(); return; }
      const lv = e.target.closest('[data-lg-lvl]');
      if (lv) { lg.auditLevel = lv.dataset.lgLvl; setActiveIn(root, 'data-lg-lvl', lg.auditLevel); renderAudit(); return; }
      const row = e.target.closest('[data-lg-call-idx]');
      if (row) { const call = lg._shownCalls?.[Number(row.dataset.lgCallIdx)]; if (call) openCallDrawer(call); }
    });

    byId('lg-call-q').oninput = debounce(e => { lg.callQuery = e.target.value.trim().toLowerCase(); renderCalls(); }, 150);
    byId('lg-audit-q').oninput = debounce(e => { lg.auditQuery = e.target.value.trim().toLowerCase(); renderAudit(); }, 150);
    byId('lg-call-refresh').onclick = e => withBusy(e.currentTarget, loadCalls);
    byId('lg-audit-pause').onclick = e => {
      lg.auditPaused = !lg.auditPaused;
      e.currentTarget.textContent = lg.auditPaused ? '恢复滚动' : '暂停滚动';
    };
    byId('lg-audit-export').onclick = () => {
      const lines = lg.auditLogs.map(r => r.timestamp + ' [' + String(r.level || 'info').toUpperCase() + '] ' + (r.category || '-') + ' ' + (r.message || '') + (r.detail ? ' (' + r.detail + ')' : ''));
      downloadText('agy-console-' + new Date().toISOString().slice(0, 10) + '.log', lines.join('\n') + '\n');
    };
    byId('lg-audit-clear').onclick = async () => {
      const ok = await confirmAction({ title: '清空实时日志缓冲', message: '清空后仅清除当前内存缓冲中的日志显示，不影响磁盘审计与会话数据。', confirmText: '清空缓冲', danger: true });
      if (!ok) return;
      try { await post('/api/logs/clear', {}); lg.auditLogs = []; updateNavBadge(); renderAudit(); toast('日志缓冲已清空。', 'success'); }
      catch (err) { toast(err.message, 'error'); }
    };

    bus.on('sse:log', entry => {
      if (!entry || lg.auditLogs.some(x => x.seq === entry.seq)) return;
      lg.auditLogs.push(entry);
      if (lg.auditLogs.length > 500) lg.auditLogs.shift();
      updateNavBadge();
      if (state.page === 'logs' && lg.tab === 'audit') renderAudit();
    });
    bus.on('header:refresh', p => { if (p === 'logs') { void loadCalls(); void loadAudit(); } });
  }

  function switchTab(next) {
    lg.tab = next === 'audit' ? 'audit' : 'requests';
    setActiveIn(lg.root, 'data-lg-tab', lg.tab);
    byId('lg-pane-requests').hidden = lg.tab !== 'requests';
    byId('lg-pane-audit').hidden = lg.tab !== 'audit';
    if (lg.tab === 'audit') renderAudit();
    else renderCalls();
  }

  async function loadCalls() {
    try {
      const res = await api('/api/telemetry/live?window=10080');
      lg.calls = Array.isArray(res.recentRequests) ? res.recentRequests : [];
    } catch (err) { toast(err.message, 'error'); }
    renderCalls();
  }

  async function loadAudit() {
    try {
      const res = await api('/api/logs?limit=300');
      lg.auditLogs = Array.isArray(res.items) ? res.items : [];
      updateNavBadge();
    } catch {}
    renderAudit();
  }

  function renderCalls() {
    const tbody = byId('lg-calls-body');
    if (!tbody) return;
    const filtered = lg.calls.filter(c => {
      const err = c.outcomeStatus === 'error' || Boolean(c.error);
      if (lg.callStatus === 'ok' && err) return false;
      if (lg.callStatus === 'err' && !err) return false;
      if (lg.callQuery && !(String(c.sessionTitle || '') + ' ' + String(c.modelLabel || '') + ' ' + String(c.callId || '') + ' ' + String(c.error || '')).toLowerCase().includes(lg.callQuery)) return false;
      return true;
    });
    lg._shownCalls = filtered;
    setText('lg-call-meta', '显示 ' + filtered.length + ' / ' + lg.calls.length + ' 条');
    if (!filtered.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="cx-empty sm">没有符合条件的调用记录。</td></tr>';
      return;
    }
    tbody.innerHTML = filtered.map((c, idx) => {
      const err = c.outcomeStatus === 'error' || Boolean(c.error);
      return '<tr class="clickable" data-lg-call-idx="' + idx + '">' +
        '<td class="mono faint">' + esc(fmt.clock(c.timestamp || c.createdAt)) + '</td>' +
        '<td><div class="cx-cell-title">' + esc(c.sessionTitle || c.sessionId?.slice(0, 8) || '未知会话') + '</div><div class="cx-cell-sub mono">' + esc(c.modelLabel) + '</div></td>' +
        '<td><span class="cx-badge dot ' + (err ? 'bad' : 'ok') + '">' + (err ? '异常' : '成功') + '</span></td>' +
        '<td class="r"><div class="mono" style="font-weight:600">' + esc(fmt.token(c.totalTokens)) + '</div><div class="cx-cell-sub mono">' + (c.cacheReadPct != null ? '缓存 ' + c.cacheReadPct + '%' : '—') + '</div></td>' +
        '<td class="r"><div class="mono">' + esc(c.ttftSec != null ? c.ttftSec + 's' : '—') + '</div><div class="cx-cell-sub mono">' + esc(c.tps != null ? c.tps + ' tok/s' : '—') + '</div></td>' +
        '<td class="r mono">' + esc(c.costUSD != null ? fmt.usd(c.costUSD) : '—') + '</td>' +
        '<td class="r"><button class="cx-btn sm" type="button">查看</button></td>' +
      '</tr>';
    }).join('');
  }

  function renderAudit() {
    const host = byId('lg-audit-stream');
    if (!host) return;
    const list = lg.auditLogs.filter(r => {
      if (lg.auditLevel !== 'all' && r.level !== lg.auditLevel) return false;
      if (lg.auditQuery && !(String(r.message || '') + ' ' + String(r.detail || '') + ' ' + String(r.category || '') + ' ' + String(r.action || '')).toLowerCase().includes(lg.auditQuery)) return false;
      return true;
    });
    if (!list.length) {
      host.innerHTML = '<div class="cx-empty sm">暂无符合条件的实时日志。</div>';
      return;
    }
    host.innerHTML = list.map(r =>
      '<div class="lg-line">' +
        '<span class="lg-ts">' + esc(fmt.clock(r.timestamp)) + '</span>' +
        '<span class="lg-lvl ' + esc(r.level || 'info') + '">' + esc(r.level || 'info') + '</span>' +
        '<span class="lg-cat">' + esc(r.category || '-') + '</span>' +
        '<span class="lg-msg">' + esc(r.message || '') + (r.detail ? ' <span class="faint">(' + esc(r.detail) + ')</span>' : '') + '</span>' +
      '</div>'
    ).join('');
    if (!lg.auditPaused) host.scrollTop = host.scrollHeight;
  }

  function openCallDrawer(call) {
    const err = call.outcomeStatus === 'error' || Boolean(call.error);
    const body =
      '<div class="cx-grid c2">' +
        '<div class="cx-stat"><span class="cx-stat-label">模型</span><strong class="cx-stat-value sm">' + esc(call.modelLabel) + '</strong></div>' +
        '<div class="cx-stat ' + (err ? 'tone-bad' : 'tone-ok') + '"><span class="cx-stat-label">执行结果</span><strong class="cx-stat-value sm">' + (err ? '异常' : '成功') + '</strong></div>' +
        '<div class="cx-stat"><span class="cx-stat-label">总 Token</span><strong class="cx-stat-value sm">' + esc(fmt.token(call.totalTokens)) + '</strong></div>' +
        '<div class="cx-stat"><span class="cx-stat-label">参考费用</span><strong class="cx-stat-value sm">' + esc(call.costUSD != null ? fmt.usd(call.costUSD) : '—') + '</strong></div>' +
      '</div>' +
      '<dl class="cx-kv">' +
        '<dt>调用 ID</dt><dd class="mono">' + esc(call.callId || '—') + '</dd>' +
        '<dt>时间</dt><dd class="mono">' + esc(fmt.date(call.timestamp || call.createdAt)) + '</dd>' +
        '<dt>输入 Token</dt><dd class="mono">' + esc(fmt.token(call.inputTokens)) + '</dd>' +
        '<dt>缓存读取</dt><dd class="mono">' + esc(fmt.token(call.cacheReadTokens) + (call.cacheReadPct != null ? ' (' + call.cacheReadPct + '%)' : '')) + '</dd>' +
        '<dt>输出 Token</dt><dd class="mono">' + esc(fmt.token(call.outputTokens)) + '</dd>' +
        '<dt>首字延迟 / 速度</dt><dd class="mono">' + esc((call.ttftSec != null ? call.ttftSec + 's' : '—') + ' · ' + (call.tps != null ? call.tps + ' tok/s' : '—')) + '</dd>' +
      '</dl>' +
      (call.error ? '<pre class="cx-confirm-detail" style="color:var(--failure-badge-text)">' + esc(call.error) + '</pre>' : '');
    const foot = call.sessionId ? '<button id="lg-open-ses" class="cx-btn primary" type="button">打开所属完整会话</button>' : '';
    drawer.open({ eyebrow: 'REQUEST INSPECTOR', title: call.sessionTitle || call.sessionId?.slice(0, 8) || '调用详情', body, foot });
    const btn = byId('lg-open-ses');
    if (btn) btn.onclick = () => { if (hooks.openSession) hooks.openSession(call.sessionId, call.source || 'cli'); else navigate('sessions', { id: call.sessionId }); };
  }

  definePage('logs', {
    title: '实时日志',
    group: '监控',
    mount,
    show(params) {
      if (params?.tab === 'audit' || params?.tab === 'requests') switchTab(params.tab);
      void loadCalls();
      void loadAudit();
    }
  });
})();

/* ---- cli-console-accounts.js ---- */
/* ==========================================================================
   账号与凭证池：VaultPulse 健康谱 · 卡片网格 / 列表视图 · 批量操作 · 详情抽屉
   ========================================================================== */
(() => {
  const accPage = {
    root: null,
    query: '',
    status: 'all',
    sort: 'recommended',
    view: localStorage.getItem('agy-console-accounts-view') === 'list' ? 'list' : 'cards',
    selected: new Set(),
    forecast: null,
    attr: { today: null, week: null, month: null },
    attrAt: {},
    refreshAllJob: null,
    drawerId: null,
    drawerToken: 0,
    policyDirty: false,
    pendingDeepLinkId: null
  };

  const COMPACT_WIN_LABELS = {
    gemini5h: 'Gemini 5H',
    gemini7d: 'Gemini 本周',
    thirdParty5h: 'Claude / GPT 5H',
    thirdParty7d: 'Claude / GPT 本周'
  };

  const VIEW_ICONS = {
    cards: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/></svg>',
    list: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/></svg>',
    details: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 10v6M12 7.5v.01"/></svg>'
  };

  function busyProcessCount() {
    const r = state.data.routing;
    if (r?.busy && typeof r.busy.processCount === 'number') return r.busy.processCount;
    return state.data.overview?.runningProcesses?.length || 0;
  }

  function forecastFor(accountId) {
    const list = accPage.forecast?.accounts || [];
    const hit = list.find(a => a.accountId === accountId);
    if (hit) return hit.windows || [];
    const r = state.data.routing;
    if (r?.forecast && r.forecast.accountId === accountId) return r.forecast.windows || [];
    return [];
  }

  function fcByKey(list, key) {
    return (list || []).find(w => w.key === key) || null;
  }

  function attributionFor(period, accountId) {
    const bundle = accPage.attr[period];
    if (!bundle || !Array.isArray(bundle.accounts)) return null;
    return bundle.accounts.find(a => a.accountId === accountId) || null;
  }

  function windowFrac(account, key) {
    const w = quotaWindows(account).find(x => x.key === key);
    if (!w || w.frac == null) return -1;
    return w.blocked ? 0 : w.frac;
  }

  function loadForecast() {
    return api('/api/insights/forecast')
      .then(res => { accPage.forecast = res; })
      .catch(() => { accPage.forecast = null; })
      .finally(() => {
        if (state.page === 'accounts') renderList();
        if (accPage.drawerId && drawer.isOpen()) renderDrawerQuota();
      });
  }

  function loadAttribution(period, { force = false } = {}) {
    if (!force && accPage.attr[period] && accPage.attrAt[period] && Date.now() - accPage.attrAt[period] < 30000) {
      return Promise.resolve(accPage.attr[period]);
    }
    return api('/api/insights/attribution?period=' + encodeURIComponent(period))
      .then(res => {
        accPage.attr[period] = res;
        accPage.attrAt[period] = Date.now();
        return res;
      })
      .catch(() => {
        if (!accPage.attr[period]) accPage.attr[period] = null;
        return accPage.attr[period];
      });
  }

  async function loadPageInsights(force = false) {
    await Promise.all([
      loadForecast(),
      loadAttribution('today', { force }).then(() => {
        if (state.page === 'accounts') renderList();
      })
    ]);
  }

  async function loadDrawerAttribution(force = false) {
    await Promise.all([
      loadAttribution('today', { force }),
      loadAttribution('week', { force }),
      loadAttribution('month', { force })
    ]);
    if (accPage.drawerId && drawer.isOpen()) renderDrawerUsage();
  }

  async function refreshPage() {
    await Promise.all([
      load('overview', { force: true }),
      load('routing', { force: true }),
      load('alerts', { force: true }),
      loadPageInsights(true)
    ]);
  }

  function matchesStatus(a, status) {
    const isDisabled = Boolean(a.disabled || a.healthState === 'disabled');
    if (status === 'all') return true;
    if (status === 'disabled') return isDisabled;
    if (isDisabled) return false;
    if (status === 'healthy') return a.healthState === 'healthy';
    if (status === 'low') return a.healthState === 'warning' || a.healthState === 'cooldown';
    if (status === 'exhausted') return a.healthState === 'exhausted';
    return true;
  }

  function countStatuses(list) {
    const counts = { all: list.length, healthy: 0, low: 0, exhausted: 0, disabled: 0, creds: 0 };
    for (const a of list) {
      if (a.hasCredential || a.isActive) counts.creds++;
      if (a.disabled || a.healthState === 'disabled') counts.disabled++;
      else if (a.healthState === 'healthy') counts.healthy++;
      else if (a.healthState === 'warning' || a.healthState === 'cooldown') counts.low++;
      else if (a.healthState === 'exhausted') counts.exhausted++;
    }
    return counts;
  }

  function filterAndSort(list) {
    const q = accPage.query.trim().toLowerCase();
    const out = (list || []).filter(a => {
      if (!matchesStatus(a, accPage.status)) return false;
      if (!q) return true;
      const hay = [
        a.email,
        a.maskedEmail,
        a.note,
        a.tier,
        ...(Array.isArray(a.tags) ? a.tags : [])
      ].filter(Boolean).join(' ').toLowerCase();
      return hay.includes(q);
    });
    const sorters = {
      recommended: (a, b) =>
        Number(Boolean(b.isActive)) - Number(Boolean(a.isActive)) ||
        Number(Boolean(a.disabled)) - Number(Boolean(b.disabled)) ||
        (Number(b.effectiveScore) || 0) - (Number(a.effectiveScore) || 0) ||
        (Number(b.priority) || 50) - (Number(a.priority) || 50),
      gemini5h: (a, b) =>
        windowFrac(b, 'gemini5h') - windowFrac(a, 'gemini5h') ||
        (Number(b.effectiveScore) || 0) - (Number(a.effectiveScore) || 0),
      thirdParty5h: (a, b) =>
        windowFrac(b, 'thirdParty5h') - windowFrac(a, 'thirdParty5h') ||
        (Number(b.effectiveScore) || 0) - (Number(a.effectiveScore) || 0),
      today: (a, b) => {
        const ta = attributionFor('today', a.accountId)?.totalTokens || 0;
        const tb = attributionFor('today', b.accountId)?.totalTokens || 0;
        return tb - ta || (Number(b.effectiveScore) || 0) - (Number(a.effectiveScore) || 0);
      },
      priority: (a, b) =>
        (Number(b.priority) || 50) - (Number(a.priority) || 50) ||
        (Number(b.weight) || 10) - (Number(a.weight) || 10) ||
        (Number(b.effectiveScore) || 0) - (Number(a.effectiveScore) || 0)
    };
    return out.sort(sorters[accPage.sort] || sorters.recommended);
  }

  function buildSubtitle() {
    const ov = state.data.overview;
    if (!ov) return '正在读取账号池状态…';
    const list = ov.accounts || [];
    if (!list.length) return '账号池暂未保存凭证。添加新账号、导入凭据，或先备份当前 agy 登录。';
    const credCount = list.filter(a => a.hasCredential || a.isActive).length;
    const active = activeAccount();
    const pending = state.data.routing?.pendingSwitch;
    const parts = [credCount + ' 个有效凭证'];
    parts.push(active ? '当前激活 ' + displayEmail(active) : '当前未检测到登录账号');
    if (pending) {
      parts.push('已预约切至 ' + displayEmail(pending));
    } else if (ov.activeAccountId && ov.currentAccountSaved === false) {
      parts.push('当前账号尚未备份，建议先备份');
    }
    return parts.join(' · ');
  }

  function renderSubtitle() {
    const el = accPage.root && $('[data-subtitle]', accPage.root);
    if (el) el.textContent = buildSubtitle();
    const saveBtn = byId('save-current');
    if (saveBtn && state.data.overview) {
      const unsaved = Boolean(state.data.overview.activeAccountId && state.data.overview.currentAccountSaved === false);
      saveBtn.className = unsaved ? 'cx-btn accent' : 'cx-btn';
    }
    const maskBtn = byId('acc-mask');
    if (maskBtn) {
      maskBtn.textContent = state.hideEmail ? '显示邮箱' : '隐藏邮箱';
      maskBtn.setAttribute('aria-pressed', String(state.hideEmail));
    }
  }

  function renderBanner() {
    const host = byId('acc-banner');
    if (!host) return;
    const routing = state.data.routing;
    const pending = routing?.pendingSwitch;
    const busyN = busyProcessCount();
    if (pending) {
      host.hidden = false;
      host.innerHTML =
        '<div class="ac-banner pending">' +
          '<div class="ac-banner-body"><span class="ac-banner-dot" aria-hidden="true"></span><span>已预约切换到 <strong>' + esc(displayEmail(pending)) + '</strong>。' +
            (busyN > 0 ? '还有 ' + busyN + ' 个 agy 进程运行中，退出后将自动生效。' : '当前无阻塞进程，即将完成切换…') +
            (pending.reason ? ' <span class="muted">（' + esc(pending.reason) + '）</span>' : '') +
            '</span></div>' +
          '<div class="ac-banner-actions">' +
            '<button class="cx-btn sm" type="button" data-acc-cancel-pending>取消预约</button>' +
            '<button class="cx-btn sm ghost" type="button" data-route="routing">查看占用进程</button>' +
          '</div>' +
        '</div>';
      return;
    }
    if (busyN > 0) {
      host.hidden = false;
      host.innerHTML =
        '<div class="ac-banner busy">' +
          '<div class="ac-banner-body"><span class="ac-banner-dot" aria-hidden="true"></span><span>当前有 ' + busyN + ' 个 agy 进程正在运行，点击切换会自动预约并在进程退出后生效。</span></div>' +
          '<div class="ac-banner-actions"><button class="cx-btn sm ghost" type="button" data-route="routing">查看占用进程</button></div>' +
        '</div>';
      return;
    }
    host.hidden = true;
    host.innerHTML = '';
  }

  function renderVaultAndFilters() {
    const accs = availableAccounts();
    const counts = countStatuses(accs);
    const vaultHost = byId('acc-vault');
    if (vaultHost) {
      const pill = (status, dotCls, label, count) =>
        '<button type="button" class="ac-vault-pill' + (accPage.status === status ? ' active' : '') + '" data-acc-status="' + status + '">' +
          '<i class="cx-dot ' + dotCls + '"></i>' + esc(label) + ' <b>' + count + '</b>' +
        '</button>';
      vaultHost.innerHTML =
        '<div class="ac-vault-head">' +
          '<div class="ac-vault-title-wrap">' +
            '<span class="cx-eyebrow bar">VAULT PULSE · 凭证健康谱</span>' +
            '<span class="ac-vault-total">' + counts.creds + ' / ' + counts.all + ' 可调度凭证</span>' +
          '</div>' +
          '<div class="ac-vault-pills">' +
            pill('healthy', 'ok', '健康', counts.healthy) +
            pill('low', 'warn', '低余量', counts.low) +
            pill('exhausted', 'bad', '耗尽', counts.exhausted) +
            pill('disabled', '', '已停用', counts.disabled) +
          '</div>' +
        '</div>' +
        vaultPulseHtml(accs);
    }

    const filterHost = byId('acc-filter-group');
    if (filterHost) {
      const items = [
        { id: 'all', label: '全部', count: counts.all },
        { id: 'healthy', label: '可用', count: counts.healthy },
        { id: 'low', label: '低余量', count: counts.low },
        { id: 'exhausted', label: '耗尽', count: counts.exhausted },
        { id: 'disabled', label: '停用', count: counts.disabled }
      ];
      filterHost.innerHTML = items.map(it =>
        '<button type="button" class="ac-filter-pill' + (accPage.status === it.id ? ' active' : '') + '" data-acc-status="' + it.id + '">' +
          esc(it.label) + '<span class="cx-count">' + it.count + '</span>' +
        '</button>'
      ).join('');
    }
  }

  function pruneSelection() {
    const ids = new Set(availableAccounts().map(a => a.accountId));
    for (const id of [...accPage.selected]) {
      if (!ids.has(id)) accPage.selected.delete(id);
    }
  }

  function syncFloatbar() {
    if (state.page !== 'accounts' || accPage.selected.size === 0) {
      floatbar.hide('accounts-batch');
      return;
    }
    const n = accPage.selected.size;
    floatbar.show('accounts-batch', {
      label: '已选 ' + n + ' 个账号',
      actions:
        '<button class="cx-btn sm" type="button" data-batch="refresh">批量刷新</button>' +
        '<button class="cx-btn sm" type="button" data-batch="verify">验活</button>' +
        '<button class="cx-btn sm" type="button" data-batch="enable">启用</button>' +
        '<button class="cx-btn sm" type="button" data-batch="disable">停用</button>' +
        '<button class="cx-btn sm" type="button" data-batch="cooldown">冷却 2h</button>' +
        '<button class="cx-btn sm" type="button" data-batch="clear_cooldown">清冷却</button>' +
        '<button class="cx-btn sm danger" type="button" data-batch="remove">移除</button>' +
        '<button class="cx-btn sm ghost" type="button" data-batch-clear>取消选择</button>',
      bind(bar) {
        bar.onclick = e => {
          if (e.target.closest('[data-batch-clear]')) {
            accPage.selected.clear();
            renderList();
            syncFloatbar();
            return;
          }
          const btn = e.target.closest('[data-batch]');
          if (btn) void runBatchAction(btn.dataset.batch, btn);
        };
      }
    });
  }

  async function runBatchAction(action, btn) {
    const accountIds = [...accPage.selected];
    if (!accountIds.length) return;
    if (action === 'disable' || action === 'remove') {
      const isRemove = action === 'remove';
      const ok = await confirmAction({
        title: isRemove ? '批量移除已保存账号' : '批量停用账号',
        message: isRemove
          ? '确认从本机备份库中移除已选的 ' + accountIds.length + ' 个账号？不影响远端 Google 账号，当前活跃账号会被跳过。'
          : '确认停用已选的 ' + accountIds.length + ' 个账号？停用后它们不会参与自动或推荐调度。',
        confirmText: isRemove ? '确认移除' : '确认停用',
        danger: isRemove
      });
      if (!ok) return;
    }
    const payload = { action, accountIds };
    if (action === 'cooldown') {
      payload.cooldownMinutes = 120;
      payload.reason = '批量冷却 2 小时';
    }
    await withBusy(btn, async () => {
      try {
        const res = await post('/api/accounts/batch', payload);
        if (res.overview) setData('overview', res.overview);
        if (action === 'remove') accPage.selected.clear();
        void load('routing', { force: true });
        void load('alerts', { force: true });
        void loadForecast();
        syncFloatbar();
        const failed = res.failed || 0;
        const firstErr = (res.results || []).find(r => !r.ok)?.error;
        toast(
          '批量操作完成：成功 ' + res.succeeded + ' / ' + res.total + (failed ? '，失败 ' + failed + (firstErr ? '（' + firstErr + '）' : '') : '') + '。',
          failed ? 'warn' : 'success'
        );
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  async function toggleAccountEnabled(accountId, enabled, inputEl) {
    if (inputEl) inputEl.disabled = true;
    try {
      const ov = await post('/api/accounts/policy', { accountId, disabled: !enabled });
      setData('overview', ov);
      void load('routing', { force: true });
      toast(enabled ? '账号已启用。' : '账号已停用。', 'success');
    } catch (err) {
      if (inputEl) inputEl.checked = !enabled;
      toast(err.message, 'error');
    } finally {
      if (inputEl && inputEl.isConnected) inputEl.disabled = false;
    }
  }

  function renderCardHtml(a, ctx) {
    const wins = quotaWindows(a);
    const fc = forecastFor(a.accountId);
    const attrToday = attributionFor('today', a.accountId);
    const checked = accPage.selected.has(a.accountId);
    const isPending = ctx.pendingId && ctx.pendingId === a.accountId;
    const isRec = !isPending && ctx.recId && ctx.recId === a.accountId;
    const cardCls = [
      'ac-card',
      a.isActive ? 'is-active' : '',
      isPending ? 'is-pending' : '',
      checked ? 'is-selected' : '',
      a.disabled ? 'is-disabled' : ''
    ].filter(Boolean).join(' ');

    const badges = [];
    if (a.isActive) badges.push('<span class="cx-badge ok dot sm">当前激活</span>');
    else if (isPending) badges.push('<span class="cx-badge warn dot sm">已预约</span>');
    else if (isRec) badges.push('<span class="cx-badge accent sm">建议切入</span>');
    if (!a.isActive || a.healthState !== 'healthy') {
      badges.push(healthBadge(a.healthState).replace('cx-badge', 'cx-badge sm'));
    }
    badges.push('<span class="ac-prio" title="调度优先级 / 权重">P' + esc(a.priority ?? 50) + '</span>');
    if (!a.hasCredential) badges.push('<span class="cx-badge warn sm">未备份</span>');
    if (a.tier && a.tier !== '套餐未知') badges.push('<span class="cx-badge outline sm">' + esc(a.tier) + '</span>');

    const updatedMs = a.quota?.updatedAtMs;
    const updatedHtml = updatedMs
      ? '刷新于 <span class="ac-meta-val" data-countdown="' + esc(new Date(updatedMs).toISOString()) + '" data-countdown-mode="rel">' + esc(fmt.rel(updatedMs)) + '</span>'
      : '尚未刷新';
    const scoreVal = a.effectiveScore != null ? String(Math.round(a.effectiveScore)) : '—';
    const todayTok = attrToday && attrToday.totalTokens > 0 ? fmt.token(attrToday.totalTokens) : '0';
    const todayCost = attrToday && attrToday.costUSD > 0 ? fmt.usd(attrToday.costUSD) : '$0';

    const footTags = [];
    if (a.inCooldown && a.cooldownUntilMs) {
      footTags.push('<span class="cx-badge info sm">冷却剩 <span data-countdown="' + esc(new Date(a.cooldownUntilMs).toISOString()) + '">' + esc(fmt.until(a.cooldownUntilMs)) + '</span></span>');
    }
    for (const tag of (a.tags || []).slice(0, 3)) {
      footTags.push('<span class="cx-tag">' + esc(tag) + '</span>');
    }
    if ((a.tags || []).length > 3) footTags.push('<span class="faint mono" style="font-size:11px">+' + (a.tags.length - 3) + '</span>');
    if (a.note) footTags.push('<span class="ac-card-note ellipsis" title="' + esc(a.note) + '">' + esc(a.note) + '</span>');

    let primaryBtn = '';
    if (a.isActive) {
      primaryBtn =
        (a.hasCredential ? '' : '<button class="cx-btn sm accent" type="button" data-action="save-current">备份</button>') +
        '<button class="cx-btn sm ac-active-pill" type="button" disabled>当前使用中</button>';
    } else {
      const swLabel = isPending ? '已预约' : (ctx.busyN > 0 ? '预约切换' : '切换账号');
      const swCls = isRec ? 'cx-btn sm primary' : 'cx-btn sm';
      const swDisabled = !a.hasCredential || a.disabled;
      const swTitle = !a.hasCredential ? '缺少本地凭据' : (a.disabled ? '账号已停用' : '');
      primaryBtn =
        '<button class="' + swCls + '" type="button" data-action="switch" data-id="' + esc(a.accountId) + '"' +
          (swDisabled ? ' disabled title="' + esc(swTitle) + '"' : '') + '>' + esc(swLabel) + '</button>';
    }

    return (
      '<article class="' + cardCls + '" data-account-card="' + esc(a.accountId) + '">' +
        '<header class="ac-card-head">' +
          '<label class="cx-check ac-card-check" data-stop aria-label="选择 ' + esc(displayEmail(a)) + '">' +
            '<input type="checkbox" data-acc-select="' + esc(a.accountId) + '"' + (checked ? ' checked' : '') + '>' +
          '</label>' +
          '<div class="ac-card-ident">' +
            '<div class="ac-card-badges">' + badges.join('') + '</div>' +
            '<button type="button" class="ac-card-email" data-open-account="' + esc(a.accountId) + '" title="' + esc(displayEmail(a)) + '">' +
              esc(displayEmail(a)) +
            '</button>' +
          '</div>' +
          '<div class="ac-card-quick">' +
            '<button type="button" class="ac-icon-outline" data-action="refresh" data-id="' + esc(a.accountId) + '" title="刷新额度" aria-label="刷新额度"' + (a.hasCredential || a.isActive ? '' : ' disabled') + '>' + icon('refresh') + '</button>' +
            '<button type="button" class="ac-icon-outline" data-open-account="' + esc(a.accountId) + '" title="账号详情" aria-label="账号详情">' + VIEW_ICONS.details + '</button>' +
          '</div>' +
        '</header>' +
        (a.lastVerifyOk === false
          ? '<div class="ac-card-warn">' + icon('alert') + '<span class="ellipsis">上次隔离验活失败' + (a.lastVerifyMessage ? '：' + esc(a.lastVerifyMessage) : '，请进入详情核查') + '</span></div>'
          : '') +
        '<div class="ac-quota-box">' +
          '<div class="ac-quota-grid">' +
            wins.map(w => meterHtml(w, { forecast: fcByKey(fc, w.key), label: COMPACT_WIN_LABELS[w.key] || w.label })).join('') +
          '</div>' +
        '</div>' +
        '<div class="ac-meta-strip">' +
          '<span>评分 <span class="ac-meta-val">' + esc(scoreVal) + '</span></span>' +
          '<span class="ac-meta-sep" aria-hidden="true">·</span>' +
          '<span>今日 <span class="ac-meta-val">' + esc(todayTok) + '</span> tok</span>' +
          '<span class="ac-meta-sep" aria-hidden="true">·</span>' +
          '<span>费用 <span class="ac-meta-val">' + esc(todayCost) + '</span></span>' +
          '<span class="ac-meta-sep" aria-hidden="true">·</span>' +
          '<span>' + updatedHtml + '</span>' +
        '</div>' +
        '<footer class="ac-card-foot">' +
          '<div class="ac-card-tags">' + (footTags.length ? footTags.join('') : '<span class="faint" style="font-size:11.5px">无备注</span>') + '</div>' +
          '<div class="ac-card-actions" data-stop>' +
            '<label class="cx-switch ac-mini-switch" title="' + (a.disabled ? '点击启用参与调度' : '点击停用此账号') + '">' +
              '<input type="checkbox" data-acc-toggle="' + esc(a.accountId) + '"' + (a.disabled ? '' : ' checked') + '><i></i>' +
            '</label>' +
            primaryBtn +
          '</div>' +
        '</footer>' +
      '</article>'
    );
  }

  function renderTableHtml(rows, ctx) {
    return (
      '<div class="cx-card ac-table-card"><div class="cx-table-wrap"><table class="cx-table ac-table"><thead><tr>' +
        '<th style="width:36px"></th>' +
        '<th>账号与状态</th>' +
        '<th>4 窗口配额</th>' +
        '<th class="r">评分</th>' +
        '<th class="r">今日用量 / 费用</th>' +
        '<th class="r">操作</th>' +
      '</tr></thead><tbody>' +
      rows.map(a => {
        const wins = quotaWindows(a);
        const attrToday = attributionFor('today', a.accountId);
        const checked = accPage.selected.has(a.accountId);
        const isPending = ctx.pendingId && ctx.pendingId === a.accountId;
        const isRec = !isPending && ctx.recId && ctx.recId === a.accountId;
        const trCls = [
          'clickable',
          a.isActive ? 'is-active' : '',
          checked ? 'is-selected' : '',
          a.disabled ? 'is-disabled' : ''
        ].filter(Boolean).join(' ');

        const badges = [];
        if (a.isActive) badges.push('<span class="cx-badge ok dot sm">当前激活</span>');
        else if (isPending) badges.push('<span class="cx-badge warn dot sm">已预约</span>');
        else if (isRec) badges.push('<span class="cx-badge accent sm">建议切入</span>');
        badges.push(healthBadge(a.healthState).replace('cx-badge', 'cx-badge sm'));
        badges.push('<span class="ac-prio">P' + esc(a.priority ?? 50) + '</span>');
        if (!a.hasCredential) badges.push('<span class="cx-badge warn sm">未备份</span>');

        let swBtn = '';
        if (a.isActive) {
          swBtn = '<button class="cx-btn sm ac-active-pill" type="button" data-stop disabled>当前使用中</button>';
        } else {
          const swLabel = isPending ? '已预约' : (ctx.busyN > 0 ? '预约切换' : '切换账号');
          const swDisabled = !a.hasCredential || a.disabled;
          swBtn = '<button class="cx-btn sm' + (isRec ? ' primary' : '') + '" type="button" data-stop data-action="switch" data-id="' + esc(a.accountId) + '"' + (swDisabled ? ' disabled' : '') + '>' + esc(swLabel) + '</button>';
        }

        const todayTok = attrToday && attrToday.totalTokens > 0 ? fmt.token(attrToday.totalTokens) + ' tok' : '—';
        const todayCost = attrToday && attrToday.costUSD > 0 ? fmt.usd(attrToday.costUSD) : '';

        return (
          '<tr class="' + trCls + '" data-open-account="' + esc(a.accountId) + '">' +
            '<td data-stop><label class="cx-check" aria-label="选择 ' + esc(displayEmail(a)) + '"><input type="checkbox" data-acc-select="' + esc(a.accountId) + '"' + (checked ? ' checked' : '') + '></label></td>' +
            '<td><div class="ac-table-ident">' + avatarHtml(a, 'sm') + '<div style="min-width:0">' +
              '<div class="ac-table-email ellipsis">' + esc(displayEmail(a)) + '</div>' +
              '<div class="ac-card-badges" style="margin-top:4px">' + badges.join('') + '</div>' +
            '</div></div></td>' +
            '<td><div class="ac-table-meters">' +
              wins.map(w => meterHtml(w, { showReset: false, label: COMPACT_WIN_LABELS[w.key] || w.label })).join('') +
            '</div></td>' +
            '<td class="r mono num" style="font-weight:650">' + esc(a.effectiveScore != null ? Math.round(a.effectiveScore) : '—') + '</td>' +
            '<td class="r mono num"><div>' + esc(todayTok) + '</div>' + (todayCost ? '<div class="faint" style="font-size:11px">' + esc(todayCost) + '</div>' : '') + '</td>' +
            '<td class="r"><div class="ac-table-actions">' +
              swBtn +
              '<button type="button" class="ac-icon-outline" data-stop data-action="refresh" data-id="' + esc(a.accountId) + '" title="刷新额度"' + (a.hasCredential || a.isActive ? '' : ' disabled') + '>' + icon('refresh') + '</button>' +
              '<button type="button" class="cx-btn sm ghost" data-open-account="' + esc(a.accountId) + '">详情</button>' +
            '</div></td>' +
          '</tr>'
        );
      }).join('') +
      '</tbody></table></div></div>'
    );
  }

  function renderList() {
    const host = byId('acc-list');
    if (!host) return;
    renderVaultAndFilters();
    const ov = state.data.overview;
    if (!ov) {
      host.innerHTML =
        '<div class="ac-grid">' +
          Array(3).fill('<div class="ac-card"><span class="cx-skel h24 w60"></span><span class="cx-skel h60"></span><span class="cx-skel w40"></span></div>').join('') +
        '</div>';
      return;
    }
    pruneSelection();
    const all = availableAccounts();
    const rows = filterAndSort(all);

    const selAll = byId('acc-select-all');
    if (selAll) {
      const checkedCount = rows.filter(a => accPage.selected.has(a.accountId)).length;
      selAll.disabled = rows.length === 0;
      selAll.checked = rows.length > 0 && checkedCount === rows.length;
      selAll.indeterminate = checkedCount > 0 && checkedCount < rows.length;
    }

    if (!all.length) {
      host.innerHTML =
        '<div class="cx-card"><div class="cx-empty"><strong>账号池还是空的</strong>添加 Google 账号、导入已有凭据，或直接备份当前 agy 登录。' +
        '<div class="row wrap" style="justify-content:center;margin-top:14px">' +
          '<button class="cx-btn primary pill" type="button" data-acc-empty-add>添加账号</button>' +
          '<button class="cx-btn" type="button" data-acc-empty-import>导入凭据</button>' +
        '</div></div></div>';
      syncFloatbar();
      return;
    }

    if (!rows.length) {
      host.innerHTML =
        '<div class="cx-card"><div class="cx-empty"><strong>没有匹配的账号</strong>试试调整搜索关键字或状态筛选。' +
        '<div style="margin-top:12px"><button class="cx-btn sm" type="button" data-acc-clear-filter>清除筛选</button></div></div></div>';
      syncFloatbar();
      return;
    }

    const routing = state.data.routing;
    const ctx = {
      busyN: busyProcessCount(),
      pendingId: routing?.pendingSwitch?.accountId || null,
      recId: routing?.decision?.action === 'switch' ? routing.decision.target?.accountId : null
    };

    if (accPage.view === 'list') {
      host.innerHTML = renderTableHtml(rows, ctx);
    } else {
      host.innerHTML = '<div class="ac-grid">' + rows.map(a => renderCardHtml(a, ctx)).join('') + '</div>';
    }
    syncFloatbar();
  }

  /* ---------- 全部刷新（支持中途取消） ---------- */
  async function runRefreshAll() {
    const btn = byId('acc-refresh-all');
    if (accPage.refreshAllJob) {
      accPage.refreshAllJob.cancelled = true;
      return;
    }
    const targets = availableAccounts().filter(a => a.isActive || a.hasCredential);
    if (!targets.length) {
      toast('当前没有可刷新的账号。', 'info');
      return;
    }
    accPage.refreshAllJob = { cancelled: false };
    let done = 0;
    let failed = 0;
    let lastErr = '';
    try {
      for (const row of targets) {
        if (accPage.refreshAllJob.cancelled) break;
        if (btn) btn.innerHTML = icon('x') + '取消 ' + done + '/' + targets.length;
        try {
          const ov = await post('/api/accounts/refresh', { accountId: row.accountId });
          setData('overview', ov);
        } catch (err) {
          failed++;
          lastErr = err.message;
        }
        done++;
      }
      const cancelled = accPage.refreshAllJob.cancelled;
      void load('routing', { force: true });
      void load('alerts', { force: true });
      void loadForecast();
      toast(
        (cancelled ? '已停止刷新 · ' : '全部刷新完成：') +
          '成功 ' + (done - failed) + ' 个' + (failed ? '，失败 ' + failed + ' 个' + (lastErr ? '（' + lastErr + '）' : '') : '') + '。',
        failed ? 'warn' : 'success'
      );
    } finally {
      accPage.refreshAllJob = null;
      if (btn) btn.innerHTML = icon('refresh') + '全部刷新';
    }
  }

  /* ---------- 导入对话框（JSON / Tools / 桌面库） ---------- */
  function openImportDialog(initialTab = 'json') {
    let tab = initialTab;
    const { el, close } = openDialog({
      title: '导入账号凭据',
      body:
        tabsHtml([
          { id: 'json', label: 'JSON 凭据' },
          { id: 'tools', label: 'Tools 导入' },
          { id: 'desktop', label: '桌面账号库' }
        ], tab, 'data-import-tab') +
        '<div id="acc-import-pane"></div>'
    });

    function switchTab(next) {
      tab = next;
      setActiveIn(el, 'data-import-tab', tab);
      if (tab === 'json') renderJsonPane();
      else if (tab === 'tools') void renderToolsPane();
      else void renderDesktopPane();
    }

    function renderJsonPane() {
      const pane = $('#acc-import-pane', el);
      pane.innerHTML =
        '<div class="stack">' +
          '<p class="muted">拖放或粘贴来自其他机器的 <code>antigravity-oauth-token</code> JSON（单个对象或数组）。凭据仅写入本机账号备份库，不改变当前登录。</p>' +
          '<div id="acc-json-drop" class="ac-dropzone" role="button" tabindex="0">拖放 JSON 文件到此处，或点击选择文件<input id="acc-json-file" type="file" accept=".json,application/json" hidden></div>' +
          '<div class="cx-field"><label for="acc-json-paste">或直接粘贴 JSON 内容</label>' +
            '<textarea id="acc-json-paste" class="cx-textarea code" rows="6" placeholder=\'{"id_token_email":"user@example.com","token":{"refresh_token":"..."}}\'></textarea></div>' +
          '<p id="acc-import-err" class="cx-error-text" hidden></p>' +
          '<div class="cx-dialog-actions">' +
            '<button type="button" class="cx-btn ghost" data-close-dlg>取消</button>' +
            '<button id="acc-json-submit" type="button" class="cx-btn primary">验证并导入</button>' +
          '</div>' +
        '</div>';
      const dz = $('#acc-json-drop', pane);
      const fi = $('#acc-json-file', pane);
      const ta = $('#acc-json-paste', pane);
      const errEl = $('#acc-import-err', pane);
      const readFile = async f => { if (f) ta.value = await f.text(); };
      dz.onclick = () => fi.click();
      dz.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fi.click(); } };
      dz.ondragover = e => { e.preventDefault(); dz.classList.add('over'); };
      dz.ondragleave = () => dz.classList.remove('over');
      dz.ondrop = e => { e.preventDefault(); dz.classList.remove('over'); void readFile(e.dataTransfer?.files?.[0]); };
      fi.onchange = () => void readFile(fi.files?.[0]);
      $('#acc-json-submit', pane).onclick = e => {
        errEl.hidden = true;
        let parsed;
        try { parsed = JSON.parse(ta.value.trim()); }
        catch { errEl.textContent = 'JSON 格式无效，请检查括号与引号。'; errEl.hidden = false; return; }
        void withBusy(e.currentTarget, async () => {
          try {
            const res = await post('/api/accounts/import-json', Array.isArray(parsed) ? { credentials: parsed } : parsed);
            setData('overview', res);
            void load('routing', { force: true });
            void load('alerts', { force: true });
            close();
            toast('已导入 ' + res.imported + ' 个账号' + (res.skipped ? '，跳过 ' + res.skipped + ' 个' : '') + '。', 'success');
          } catch (err) {
            errEl.textContent = err.message;
            errEl.hidden = false;
          }
        }, '导入中…');
      };
    }

    async function renderToolsPane() {
      const pane = $('#acc-import-pane', el);
      pane.innerHTML = '<div class="cx-empty sm">正在扫描本机 Tools 账号索引…</div>';
      try {
        const res = await api('/api/accounts/tools');
        if (tab !== 'tools' || !pane.isConnected) return;
        const rows = Array.isArray(res?.accounts) ? res.accounts : [];
        if (!rows.length) {
          pane.innerHTML = '<div class="cx-empty sm"><strong>未发现可导入账号</strong>本机没有检测到 Antigravity Tools 或 Cockpit Tools 的凭据记录。</div>';
          return;
        }
        pane.innerHTML =
          '<div class="stack">' +
            '<p class="muted">发现 ' + rows.length + ' 个本机工具账号，勾选后导入到 agy 账号池。</p>' +
            '<div class="ac-import-list">' +
              rows.map((r, i) =>
                '<label class="ac-import-item">' +
                  '<span class="row grow"><input type="checkbox" data-tool-idx="' + i + '" checked>' +
                    '<span class="ellipsis">' + esc(displayEmail(r)) + '</span></span>' +
                  '<span class="cx-tag">' + esc(r.sourceLabel || 'Tools') + '</span>' +
                '</label>'
              ).join('') +
            '</div>' +
            '<p id="acc-import-err" class="cx-error-text" hidden></p>' +
            '<div class="cx-dialog-actions">' +
              '<button type="button" class="cx-btn ghost" data-close-dlg>取消</button>' +
              '<button id="acc-tools-submit" type="button" class="cx-btn primary">导入所选账号</button>' +
            '</div>' +
          '</div>';
        $('#acc-tools-submit', pane).onclick = e => {
          const errEl = $('#acc-import-err', pane);
          errEl.hidden = true;
          const emails = $$('[data-tool-idx]:checked', pane).map(box => rows[Number(box.dataset.toolIdx)].email);
          if (!emails.length) { errEl.textContent = '请至少选择一个账号。'; errEl.hidden = false; return; }
          void withBusy(e.currentTarget, async () => {
            try {
              const out = await post('/api/accounts/tools', { emails });
              setData('overview', out);
              void load('routing', { force: true });
              void load('alerts', { force: true });
              close();
              toast('已导入 ' + out.imported + ' 个账号' + (out.skipped ? '，跳过 ' + out.skipped + ' 个' : '') + '。', 'success');
            } catch (err) {
              errEl.textContent = err.message;
              errEl.hidden = false;
            }
          }, '导入中…');
        };
      } catch (err) {
        if (tab === 'tools' && pane.isConnected) {
          pane.innerHTML = '<div class="cx-note bad">' + esc(err.message) + '</div>';
        }
      }
    }

    async function renderDesktopPane() {
      const pane = $('#acc-import-pane', el);
      pane.innerHTML = '<div class="cx-empty sm">正在读取桌面账号库…</div>';
      try {
        const res = await post('/api/native/accounts-overview', {});
        if (tab !== 'desktop' || !pane.isConnected) return;
        const existing = new Set(availableAccounts().filter(a => a.hasCredential).map(a => String(a.email || '').toLowerCase()));
        const rows = (Array.isArray(res?.accounts) ? res.accounts : []).filter(r => r.hasRefreshToken && r.source !== 'agy_cli');
        if (!rows.length) {
          pane.innerHTML = '<div class="cx-empty sm"><strong>没有可导入的桌面账号</strong>桌面账号库中暂未找到带刷新凭据的账号。</div>';
          return;
        }
        pane.innerHTML =
          '<div class="stack">' +
            '<p class="muted">从桌面端 Context Viewer 账号库中复制 OAuth 凭据到 agy 账号池。</p>' +
            '<div class="ac-import-list">' +
              rows.map((r, i) => {
                const already = existing.has(String(r.email || '').toLowerCase());
                return '<label class="ac-import-item">' +
                  '<span class="row grow"><input type="checkbox" data-desk-idx="' + i + '"' + (already ? '' : ' checked') + '>' +
                    '<span class="ellipsis">' + esc(displayEmail(r)) + '</span></span>' +
                  (already ? '<span class="cx-badge sm">已在池中</span>' : '<span class="cx-badge ok sm">新凭据</span>') +
                '</label>';
              }).join('') +
            '</div>' +
            '<p id="acc-import-err" class="cx-error-text" hidden></p>' +
            '<div class="cx-dialog-actions">' +
              '<button type="button" class="cx-btn ghost" data-close-dlg>取消</button>' +
              '<button id="acc-desk-submit" type="button" class="cx-btn primary">导入到账号池</button>' +
            '</div>' +
          '</div>';
        $('#acc-desk-submit', pane).onclick = e => {
          const errEl = $('#acc-import-err', pane);
          errEl.hidden = true;
          const emails = $$('[data-desk-idx]:checked', pane).map(box => rows[Number(box.dataset.deskIdx)].email);
          if (!emails.length) { errEl.textContent = '请至少选择一个要导入的账号。'; errEl.hidden = false; return; }
          void withBusy(e.currentTarget, async () => {
            try {
              const out = await post('/api/native/import-desktop', { emails });
              setData('overview', out);
              void load('routing', { force: true });
              void load('alerts', { force: true });
              close();
              toast('已从桌面账号库导入 ' + out.imported + ' 个账号。', 'success');
            } catch (err) {
              errEl.textContent = err.message;
              errEl.hidden = false;
            }
          }, '导入中…');
        };
      } catch (err) {
        if (tab === 'desktop' && pane.isConnected) {
          pane.innerHTML = '<div class="cx-note bad">' + esc(err.message) + '</div>';
        }
      }
    }

    el.addEventListener('click', e => {
      const tb = e.target.closest('[data-import-tab]');
      if (tb) { switchTab(tb.dataset.importTab); return; }
      if (e.target.closest('[data-close-dlg]')) close();
    });
    switchTab(tab);
  }

  /* ---------- 添加账号 OAuth 对话框 ---------- */
  function openAddAccountDialog() {
    let jobId = null;
    let stopped = false;
    let pollTimer = null;

    const { el, close } = openDialog({
      title: '添加 agy 账号',
      body:
        '<div class="stack">' +
          '<p class="muted">通过独立隔离环境启动 Google OAuth 登录，不会影响或覆盖你当前正在使用的 agy 账号。</p>' +
          '<div id="acc-login-stage"></div>' +
          '<p id="acc-login-status" class="faint" role="status"></p>' +
          '<div id="acc-login-foot" class="cx-dialog-actions">' +
            '<button type="button" class="cx-btn ghost" data-close-dlg>取消</button>' +
            '<button id="acc-login-start" type="button" class="cx-btn primary">开始 Google 登录</button>' +
          '</div>' +
        '</div>',
      onClose() {
        stopped = true;
        clearTimeout(pollTimer);
        if (jobId) {
          const id = jobId;
          jobId = null;
          void post('/api/accounts/login/cancel', { id }).catch(() => {});
        }
      }
    });

    const setStatus = (msg, isError = false) => {
      const st = $('#acc-login-status', el);
      if (!st) return;
      st.textContent = msg || '';
      st.className = isError ? 'cx-error-text' : 'faint';
    };

    async function poll() {
      if (stopped || !jobId) return;
      try {
        const job = await api('/api/accounts/login?id=' + encodeURIComponent(jobId));
        if (stopped) return;
        if (job.phase === 'complete') {
          jobId = null;
          close();
          await load('overview', { force: true });
          void load('routing', { force: true });
          void load('alerts', { force: true });
          toast('新账号授权成功并已加入账号池。', 'success');
          return;
        }
        if (job.phase === 'failed' || job.phase === 'cancelled') {
          jobId = null;
          setStatus(job.message || '授权未完成，请重试。', true);
          const startBtn = $('#acc-login-start', el);
          if (startBtn) startBtn.disabled = false;
          return;
        }
        if (job.phase === 'awaiting-code' && !$('#acc-login-code', el)) {
          let parsedUrl;
          try { parsedUrl = new URL(job.url); } catch { throw new Error('登录链接格式无效。'); }
          if (parsedUrl.origin !== 'https://accounts.google.com') throw new Error('登录链接域名不受信任。');
          const stage = $('#acc-login-stage', el);
          const foot = $('#acc-login-foot', el);
          stage.innerHTML =
            '<div class="stack">' +
              '<div class="row wrap">' +
                '<a id="acc-google-link" class="cx-btn primary" target="_blank" rel="noopener noreferrer">打开 Google 授权页 ↗</a>' +
                '<button id="acc-copy-url" class="cx-btn" type="button">' + icon('copy') + '复制链接</button>' +
              '</div>' +
              '<div class="ac-oauth-url mono">' + esc(parsedUrl.href) + '</div>' +
              '<div class="cx-field"><label for="acc-login-code">粘贴授权码或回调内容</label>' +
                '<input id="acc-login-code" class="cx-input mono" type="text" autocomplete="off" spellcheck="false" placeholder="完成 Google 授权后将页面返回的授权码粘贴到此处"></div>' +
            '</div>';
          $('#acc-google-link', stage).href = parsedUrl.href;
          $('#acc-copy-url', stage).onclick = () => copyText(parsedUrl.href, '已复制 Google 授权链接。');
          foot.innerHTML =
            '<button type="button" class="cx-btn ghost" data-close-dlg>取消</button>' +
            '<button id="acc-login-finish" type="button" class="cx-btn primary">完成授权</button>';
          setStatus('请在浏览器完成 Google 授权，再将授权码粘贴到上方输入框。');
          const codeInput = $('#acc-login-code', stage);
          const finishBtn = $('#acc-login-finish', foot);
          const submitCode = () => {
            const code = codeInput.value.trim();
            if (!code) { setStatus('请先粘贴授权码。', true); codeInput.focus(); return; }
            void withBusy(finishBtn, async () => {
              try {
                await post('/api/accounts/login/finish', { id: jobId, code });
                codeInput.value = '';
                setStatus('正在核验并保存凭据…');
              } catch (err) {
                setStatus(err.message, true);
              }
            }, '验证中…');
          };
          finishBtn.onclick = submitCode;
          codeInput.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); submitCode(); } };
        }
        pollTimer = setTimeout(poll, 750);
      } catch (err) {
        if (!stopped) setStatus(err.message, true);
      }
    }

    el.addEventListener('click', e => {
      if (e.target.closest('[data-close-dlg]')) close();
    });

    $('#acc-login-start', el).onclick = async e => {
      const btn = e.currentTarget;
      btn.disabled = true;
      setStatus('正在启动独立 agy 登录流程…');
      try {
        const res = await post('/api/accounts/login/start', {});
        jobId = res.id;
        if (stopped) {
          await post('/api/accounts/login/cancel', { id: jobId }).catch(() => {});
          return;
        }
        await poll();
      } catch (err) {
        if (!stopped) {
          setStatus(err.message, true);
          btn.disabled = false;
        }
      }
    };
  }

  /* ---------- 账号详情抽屉 ---------- */
  function drawerAccount() {
    return accPage.drawerId ? findAccount(accPage.drawerId) : null;
  }

  function renderDrawerMetrics() {
    const host = byId('acc-dr-metrics');
    const a = drawerAccount();
    if (!host || !a) return;
    const all = availableAccounts();
    const ranked = [...all].sort((x, y) => (Number(y.effectiveScore) || 0) - (Number(x.effectiveScore) || 0));
    const rankIdx = ranked.findIndex(x => x.accountId === a.accountId);
    const healthTone = a.disabled ? '' : a.healthState === 'healthy' ? 'tone-ok' : (a.healthState === 'warning' || a.healthState === 'cooldown') ? 'tone-warn' : a.healthState === 'exhausted' ? 'tone-bad' : '';
    const healthSub = a.disabled
      ? '不参与自动调度'
      : a.inCooldown && a.cooldownUntilMs
        ? '冷却至 ' + fmt.shortDate(a.cooldownUntilMs)
        : a.hasCredential ? '可正常参与调度' : '未保存本地凭据';
    const verifySub = a.lastVerifyOk === true
      ? '验活通过 · ' + fmt.rel(a.lastVerifiedAtMs)
      : a.lastVerifyOk === false
        ? '上次验活失败'
        : '尚未验活';
    host.innerHTML =
      '<div class="cx-stat ' + healthTone + '">' +
        '<span class="cx-stat-label">健康状态</span>' +
        '<span class="cx-stat-value sm" style="margin-top:2px">' + healthBadge(a.healthState) + '</span>' +
        '<span class="cx-stat-sub">' + esc(healthSub) + '</span>' +
      '</div>' +
      '<div class="cx-stat tone-primary">' +
        '<span class="cx-stat-label">综合评分</span>' +
        '<span class="cx-stat-value num">' + esc(a.effectiveScore != null ? Math.round(a.effectiveScore) : '—') + '</span>' +
        '<span class="cx-stat-sub">' + (rankIdx >= 0 ? '账号池第 ' + (rankIdx + 1) + ' / ' + all.length : '—') + '</span>' +
      '</div>' +
      '<div class="cx-stat">' +
        '<span class="cx-stat-label">优先级 / 权重</span>' +
        '<span class="cx-stat-value num">P' + esc(a.priority ?? 50) + '<small>/ ' + esc(a.weight ?? 10) + '</small></span>' +
        '<span class="cx-stat-sub">调度排序参数</span>' +
      '</div>' +
      '<div class="cx-stat">' +
        '<span class="cx-stat-label">最近使用</span>' +
        '<span class="cx-stat-value sm">' + esc(a.lastUsedAtMs ? fmt.rel(a.lastUsedAtMs) : '暂无记录') + '</span>' +
        '<span class="cx-stat-sub">' + esc(verifySub) + '</span>' +
      '</div>';
  }

  function renderDrawerQuota() {
    const host = byId('acc-dr-quota');
    const meta = byId('acc-dr-quota-meta');
    const a = drawerAccount();
    if (!host || !a) return;
    const wins = quotaWindows(a);
    const fc = forecastFor(a.accountId);
    if (meta) {
      meta.innerHTML = a.quota?.updatedAtMs
        ? '更新于 ' + esc(fmt.date(a.quota.updatedAtMs)) + '（<span data-countdown="' + esc(new Date(a.quota.updatedAtMs).toISOString()) + '" data-countdown-mode="rel">' + esc(fmt.rel(a.quota.updatedAtMs)) + '</span>）'
        : '尚未读取额度';
    }
    const notes = [];
    for (const w of wins) {
      const f = fcByKey(fc, w.key);
      if (!f || f.confidence === 'none' || f.burnPctPerHour == null) continue;
      const rateText = '约 ' + f.burnPctPerHour + '% / 小时';
      if (f.exhaustBeforeReset && f.etaExhaustAt) {
        notes.push('<div class="ac-forecast-line bad">' +
          esc(w.label + ' 按当前速度（' + rateText + '），预计 ' + fmt.shortDate(f.etaExhaustAt) + ' 耗尽，早于 ' + fmt.shortDate(f.resetAt) + ' 的重置时间。') +
          '</div>');
      } else if (f.etaExhaustAt) {
        notes.push('<div class="ac-forecast-line">' +
          esc(w.label + ' 当前消耗 ' + rateText + '，预计可撑到 ' + fmt.shortDate(f.resetAt) + ' 重置（基于 ' + f.sampleCount + ' 次采样）。') +
          '</div>');
      }
    }
    const forecastHtml = notes.length
      ? '<div class="ac-forecast-list">' + notes.join('') + '</div>'
      : '<div class="ac-forecast-list"><div class="ac-forecast-line">持续刷新额度后，系统会基于周期内多次采样估算消耗速度与耗尽时刻。</div></div>';

    host.innerHTML =
      '<div class="ac-drawer-meters">' +
        wins.map(w => meterHtml(w, { size: 'lg', forecast: fcByKey(fc, w.key) })).join('') +
      '</div>' + forecastHtml;
  }

  function renderDrawerDiff() {
    const host = byId('acc-dr-diff');
    const meta = byId('acc-dr-diff-meta');
    const a = drawerAccount();
    if (!host || !a) return;
    if (!a.previousQuota?.groups?.length) {
      if (meta) meta.textContent = '';
      host.innerHTML = '<div class="cx-empty sm">还没有上一次额度快照，刷新一次后会在这里显示窗口变动。</div>';
      return;
    }
    if (meta) {
      meta.textContent = (a.previousQuota.updatedAtMs ? fmt.rel(a.previousQuota.updatedAtMs) : '上次') +
        ' → ' + (a.quota?.updatedAtMs ? fmt.rel(a.quota.updatedAtMs) : '当前');
    }
    const prevWins = quotaWindows({ quota: a.previousQuota });
    const curWins = quotaWindows(a);
    host.innerHTML =
      '<div class="cx-table-wrap"><table class="cx-table"><thead><tr>' +
        '<th>窗口</th><th class="r">上次</th><th class="r">当前</th><th class="r">变动</th>' +
      '</tr></thead><tbody>' +
      curWins.map((cur, i) => {
        const prev = prevWins[i];
        const prevText = prev.blocked ? '受周限制' : fmt.pct(prev.frac);
        const curText = cur.blocked ? '受周限制' : fmt.pct(cur.frac);
        let deltaHtml = '<span class="ac-diff-delta flat">—</span>';
        if (prev.frac != null && cur.frac != null) {
          const d = (cur.frac - prev.frac) * 100;
          if (Math.abs(d) < 0.05) deltaHtml = '<span class="ac-diff-delta flat">无变化</span>';
          else if (d > 0) deltaHtml = '<span class="ac-diff-delta up">+' + d.toFixed(1) + '%</span>';
          else deltaHtml = '<span class="ac-diff-delta ' + (d <= -15 ? 'drop' : 'down') + '">' + d.toFixed(1) + '%</span>';
        }
        return '<tr><td>' + esc(cur.label) + '</td><td class="r mono num muted">' + esc(prevText) + '</td><td class="r mono num">' + esc(curText) + '</td><td class="r">' + deltaHtml + '</td></tr>';
      }).join('') +
      '</tbody></table></div>';
  }

  function renderDrawerUsage() {
    const host = byId('acc-dr-usage');
    const meta = byId('acc-dr-usage-meta');
    const a = drawerAccount();
    if (!host || !a) return;
    const today = attributionFor('today', a.accountId);
    const week = attributionFor('week', a.accountId);
    const month = attributionFor('month', a.accountId);
    const bundle = accPage.attr.month || accPage.attr.week || accPage.attr.today;
    if (meta) {
      meta.textContent = bundle?.ledgerSinceMs ? '按台账自 ' + fmt.shortDate(bundle.ledgerSinceMs) + ' 起归属' : '';
    }
    const statCell = (title, row) =>
      '<div class="ac-period-cell">' +
        '<span class="ac-period-label">' + esc(title) + '</span>' +
        '<span class="ac-period-value">' + esc(row ? fmt.token(row.totalTokens) : '—') + '</span>' +
        '<span class="ac-period-sub">' + (row ? esc(fmt.int(row.requests) + ' 次 · ' + fmt.usd(row.costUSD)) : '暂无数据') + '</span>' +
      '</div>';

    host.innerHTML =
      '<div class="ac-usage-periods">' +
        statCell('今日归属', today) +
        statCell('近 7 天', week) +
        statCell('本月归属', month) +
      '</div>' +
      '<div class="ac-usage-chart-wrap">' +
        '<div id="acc-dr-usage-readout" class="cx-readout"></div>' +
        '<div id="acc-dr-usage-bars"></div>' +
      '</div>';

    const dailySrc = (accPage.attr.month?.daily?.length ? accPage.attr.month.daily : accPage.attr.week?.daily) || [];
    const barRows = dailySrc.slice(-30).map(d => ({
      label: String(d.date || '').slice(5),
      fullDate: d.date,
      value: Number(d.byAccount?.[a.accountId]) || 0
    }));
    mountBars(byId('acc-dr-usage-bars'), barRows, {
      height: 136,
      readoutEl: byId('acc-dr-usage-readout'),
      readout: r => '<strong>' + esc(r.fullDate) + '</strong> · ' + esc(fmt.token(r.value)) + ' Token',
      emptyText: '这个账号最近还没有按日归属的 CLI 用量记录。'
    });
  }

  function renderDrawerCooldown() {
    const host = byId('acc-dr-cooldown');
    const a = drawerAccount();
    if (!host || !a) return;
    const statusText = a.inCooldown && a.cooldownUntilMs
      ? '当前冷却中，将在 <strong data-countdown="' + esc(new Date(a.cooldownUntilMs).toISOString()) + '">' + esc(fmt.until(a.cooldownUntilMs)) + '</strong> 后解除（' + esc(fmt.shortDate(a.cooldownUntilMs)) + (a.cooldownReason ? ' · ' + esc(a.cooldownReason) : '') + '）。'
      : '临时暂停此账号参与自动调度，不影响当前登录与本地凭据。';
    host.innerHTML =
      '<div class="cx-field-label">手动冷却</div>' +
      '<p class="cx-field-hint">' + statusText + '</p>' +
      '<div class="ac-cooldown-chips">' +
        '<button class="cx-btn sm" type="button" data-dr-cd="30">冷却 30 分钟</button>' +
        '<button class="cx-btn sm" type="button" data-dr-cd="120">冷却 2 小时</button>' +
        '<button class="cx-btn sm" type="button" data-dr-cd="1440">冷却 24 小时</button>' +
        (a.inCooldown ? '<button class="cx-btn sm accent" type="button" data-dr-cd-clear>立即解除</button>' : '') +
      '</div>';
  }

  function renderDrawerOps() {
    const host = byId('acc-dr-ops');
    const a = drawerAccount();
    if (!host || !a) return;
    let verifyBanner = '';
    if (a.lastVerifiedAtMs) {
      const cls = a.lastVerifyOk ? 'ok' : 'bad';
      verifyBanner = '<div class="ac-verify-box ' + cls + '">' +
        '<strong>' + (a.lastVerifyOk ? '最近验活通过' : '最近验活失败') + '</strong> · ' +
        esc(fmt.rel(a.lastVerifiedAtMs)) + (a.lastVerifyMessage ? '：' + esc(a.lastVerifyMessage) : '') +
      '</div>';
    }
    host.innerHTML =
      verifyBanner +
      '<div class="ac-ops-row">' +
        '<button class="cx-btn sm" type="button" id="acc-dr-verify"' + (a.hasCredential || a.isActive ? '' : ' disabled') + '>' + icon('shield') + '隔离验活</button>' +
        '<button class="cx-btn sm" type="button" id="acc-dr-refresh"' + (a.hasCredential || a.isActive ? '' : ' disabled') + '>' + icon('refresh') + '立即刷新</button>' +
        (a.hasCredential || a.isActive ? '<button class="cx-btn sm" type="button" id="acc-dr-save-desk">复制到桌面库</button>' : '') +
        (a.isActive ? '' : '<button class="cx-btn sm danger ac-remove-btn" type="button" id="acc-dr-remove">移除备份</button>') +
      '</div>';

    const verifyBtn = byId('acc-dr-verify');
    if (verifyBtn) {
      verifyBtn.onclick = () => withBusy(verifyBtn, async () => {
        try {
          const res = await post('/api/accounts/verify', { accountId: a.accountId });
          if (res.overview) setData('overview', res.overview);
          void load('alerts', { force: true });
          toast(res.verified ? '凭据验活通过：' + displayEmail(a) : res.message, res.verified ? 'success' : 'error');
        } catch (err) { toast(err.message, 'error'); }
      }, '验活中…');
    }

    const refreshBtn = byId('acc-dr-refresh');
    if (refreshBtn) {
      refreshBtn.onclick = () => actions.refresh(a.accountId, refreshBtn).then(() => loadForecast());
    }

    const deskBtn = byId('acc-dr-save-desk');
    if (deskBtn) {
      deskBtn.onclick = async () => {
        const ok = await confirmAction({
          title: '复制到桌面账号库',
          message: '将 ' + displayEmail(a) + ' 的登录凭据复制到桌面端账号库？',
          confirmText: '确认复制'
        });
        if (!ok) return;
        await withBusy(deskBtn, async () => {
          try {
            await post('/api/native/save-to-desktop', { accountId: a.accountId });
            toast('已复制到桌面账号库。', 'success');
          } catch (err) { toast(err.message, 'error'); }
        }, '复制中…');
      };
    }

    const rmBtn = byId('acc-dr-remove');
    if (rmBtn) {
      rmBtn.onclick = async () => {
        const ok = await confirmAction({
          title: '移除已保存账号',
          message: '将从本机多账号备份库中移除 ' + displayEmail(a) + '，不会影响远端 Google 账号。',
          confirmText: '移除备份',
          danger: true
        });
        if (!ok) return;
        await withBusy(rmBtn, async () => {
          try {
            const ov = await post('/api/accounts/remove', { accountId: a.accountId });
            accPage.selected.delete(a.accountId);
            setData('overview', ov);
            void load('routing', { force: true });
            void load('alerts', { force: true });
            drawer.close();
            toast('账号备份已移除。', 'success');
          } catch (err) { toast(err.message, 'error'); }
        }, '移除中…');
      };
    }
  }

  function renderDrawerFoot() {
    const a = drawerAccount();
    if (!a) return;
    const busyN = busyProcessCount();
    const isPending = state.data.routing?.pendingSwitch?.accountId === a.accountId;
    let rightBtn = '';
    if (!a.isActive && a.hasCredential) {
      const label = isPending ? '取消预约' : (busyN > 0 ? '预约切换到此账号' : '切换到此账号');
      const cls = isPending ? 'cx-btn' : 'cx-btn primary';
      rightBtn = '<button id="acc-dr-primary" type="button" class="' + cls + '"' +
        (!isPending && a.disabled ? ' disabled title="请先启用此账号"' : '') + '>' + esc(label) + '</button>';
    } else if (a.isActive && !a.hasCredential) {
      rightBtn = '<button id="acc-dr-backup" type="button" class="cx-btn primary">备份当前账号</button>';
    }
    drawer.setFoot('<button id="acc-dr-close" type="button" class="cx-btn ghost">关闭</button>' + rightBtn);
    const closeBtn = byId('acc-dr-close');
    if (closeBtn) closeBtn.onclick = () => drawer.close();
    const primBtn = byId('acc-dr-primary');
    if (primBtn) {
      primBtn.onclick = () => {
        if (isPending) void actions.cancelPending(primBtn);
        else void actions.schedule(a.accountId, { btn: primBtn, reason: '账号详情切换' });
      };
    }
    const bkBtn = byId('acc-dr-backup');
    if (bkBtn) bkBtn.onclick = () => actions.importCurrent(bkBtn);
  }

  function syncDrawerPolicyForm() {
    const a = drawerAccount();
    if (!a || accPage.policyDirty) return;
    const enabledEl = byId('acc-pol-enabled');
    const prioEl = byId('acc-pol-prio');
    const weightEl = byId('acc-pol-weight');
    const tagsEl = byId('acc-pol-tags');
    const noteEl = byId('acc-pol-note');
    if (enabledEl) enabledEl.checked = !a.disabled;
    if (prioEl) prioEl.value = String(a.priority ?? 50);
    if (weightEl) weightEl.value = String(a.weight ?? 10);
    if (tagsEl) tagsEl.value = Array.isArray(a.tags) ? a.tags.join(', ') : '';
    if (noteEl) noteEl.value = a.note || '';
    const stateLabel = byId('acc-pol-enabled-text');
    if (stateLabel) stateLabel.textContent = a.disabled ? '已停用' : '参与调度';
  }

  function refreshDrawerLive() {
    const a = drawerAccount();
    if (!a) {
      if (drawer.isOpen()) drawer.close();
      return;
    }
    const eyebrow = (a.isActive ? '当前激活凭证' : '凭证详情') + (a.tier && a.tier !== '套餐未知' ? ' · ' + a.tier : '');
    drawer.setTitle(displayEmail(a), eyebrow);
    renderDrawerMetrics();
    renderDrawerQuota();
    renderDrawerDiff();
    renderDrawerCooldown();
    renderDrawerOps();
    renderDrawerFoot();
    syncDrawerPolicyForm();
  }

  async function openAccountDrawer(accountId) {
    if (!accountId) return;
    if (!state.data.overview) await load('overview');
    const a = findAccount(accountId);
    if (!a) {
      toast('找不到该账号信息。', 'warn');
      return;
    }
    accPage.drawerId = a.accountId;
    accPage.policyDirty = false;
    const eyebrow = (a.isActive ? '当前激活凭证' : '凭证详情') + (a.tier && a.tier !== '套餐未知' ? ' · ' + a.tier : '');
    const tok = drawer.open({
      eyebrow,
      title: displayEmail(a),
      wide: true,
      body:
        '<div id="acc-dr-metrics" class="cx-stat-strip ac-drawer-strip"></div>' +

        '<section class="ac-drawer-sec">' +
          '<div class="ac-drawer-sec-head"><h3>额度与消耗预测</h3><span id="acc-dr-quota-meta"></span></div>' +
          '<div class="cx-card pad" id="acc-dr-quota"></div>' +
        '</section>' +

        '<section class="ac-drawer-sec">' +
          '<div class="ac-drawer-sec-head"><h3>额度变动对比</h3><span id="acc-dr-diff-meta"></span></div>' +
          '<div class="cx-card" id="acc-dr-diff"></div>' +
        '</section>' +

        '<section class="ac-drawer-sec">' +
          '<div class="ac-drawer-sec-head"><h3>归属用量</h3><span id="acc-dr-usage-meta"></span></div>' +
          '<div class="cx-card" id="acc-dr-usage"><div class="cx-empty sm">正在统计归属用量…</div></div>' +
        '</section>' +

        '<section class="ac-drawer-sec">' +
          '<div class="ac-drawer-sec-head"><h3>调度策略与元数据</h3><span id="acc-pol-hint">调整优先级、权重、标签、备注与冷却</span></div>' +
          '<div class="cx-card pad">' +
            '<form id="acc-policy-form" class="cx-form-grid">' +
              '<div class="cx-field"><label>调度状态</label>' +
                '<label class="cx-switch" style="height:34px"><input id="acc-pol-enabled" type="checkbox"><i></i><span id="acc-pol-enabled-text">参与调度</span></label></div>' +
              '<div class="cx-field"><label for="acc-pol-tags">标签</label>' +
                '<input id="acc-pol-tags" class="cx-input" type="text" placeholder="主力, 备用（逗号分隔）"></div>' +
              '<div class="cx-field"><label for="acc-pol-prio">优先级（1–100）</label>' +
                '<input id="acc-pol-prio" class="cx-input num" type="number" min="1" max="100" step="1"></div>' +
              '<div class="cx-field"><label for="acc-pol-weight">权重（1–100）</label>' +
                '<input id="acc-pol-weight" class="cx-input num" type="number" min="1" max="100" step="1"></div>' +
              '<div class="cx-field full"><label for="acc-pol-note">备注</label>' +
                '<input id="acc-pol-note" class="cx-input" type="text" maxlength="240" placeholder="记录用途、套餐来源或提醒事项"></div>' +
              '<div class="cx-form-actions full">' +
                '<button id="acc-pol-save" type="submit" class="cx-btn primary sm">保存策略</button>' +
                '<span id="acc-pol-status" class="faint" style="font-size:12px"></span>' +
              '</div>' +
            '</form>' +
            '<div id="acc-dr-cooldown" class="ac-cooldown-box"></div>' +
          '</div>' +
        '</section>' +

        '<section class="ac-drawer-sec">' +
          '<div class="ac-drawer-sec-head"><h3>凭据与操作</h3></div>' +
          '<div class="cx-card pad" id="acc-dr-ops"></div>' +
        '</section>',
      onClose() {
        if (drawer.current() === tok) {
          accPage.drawerId = null;
          accPage.policyDirty = false;
          if (state.page === 'accounts' && state.params.id) setParams({ id: '' });
        }
      }
    });
    accPage.drawerToken = tok;
    if (state.page === 'accounts' && state.params.id !== a.accountId) setParams({ id: a.accountId });

    const bodyEl = drawer.body();
    const form = $('#acc-policy-form', bodyEl);
    const markDirty = () => {
      accPage.policyDirty = true;
      const st = byId('acc-pol-status');
      if (st) st.textContent = '有未保存更改';
      const enabledEl = byId('acc-pol-enabled');
      const lbl = byId('acc-pol-enabled-text');
      if (enabledEl && lbl) lbl.textContent = enabledEl.checked ? '参与调度' : '已停用';
    };
    form.addEventListener('input', markDirty);
    form.addEventListener('change', markDirty);
    form.onsubmit = e => {
      e.preventDefault();
      const cur = drawerAccount();
      if (!cur) return;
      const saveBtn = byId('acc-pol-save');
      const tags = (byId('acc-pol-tags')?.value || '').split(/[,，]/).map(s => s.trim()).filter(Boolean);
      const priority = clamp(Math.round(Number(byId('acc-pol-prio')?.value) || 50), 1, 100);
      const weight = clamp(Math.round(Number(byId('acc-pol-weight')?.value) || 10), 1, 100);
      const disabled = !byId('acc-pol-enabled')?.checked;
      const note = (byId('acc-pol-note')?.value || '').trim();
      void withBusy(saveBtn, async () => {
        try {
          const ov = await post('/api/accounts/policy', {
            accountId: cur.accountId,
            disabled,
            priority,
            weight,
            tags,
            note
          });
          accPage.policyDirty = false;
          setData('overview', ov);
          void load('routing', { force: true });
          const st = byId('acc-pol-status');
          if (st) st.textContent = '已保存';
          toast('账号策略已更新。', 'success');
        } catch (err) {
          toast(err.message, 'error');
        }
      }, '保存中…');
    };

    const cdHost = byId('acc-dr-cooldown');
    cdHost.onclick = e => {
      const cur = drawerAccount();
      if (!cur) return;
      const cdBtn = e.target.closest('[data-dr-cd]');
      if (cdBtn) {
        const mins = Number(cdBtn.dataset.drCd);
        void withBusy(cdBtn, async () => {
          try {
            const ov = await post('/api/accounts/policy', {
              accountId: cur.accountId,
              cooldownMinutes: mins,
              cooldownReason: '手动冷却保护'
            });
            setData('overview', ov);
            void load('routing', { force: true });
            toast('已进入冷却保护。', 'success');
          } catch (err) { toast(err.message, 'error'); }
        });
        return;
      }
      const clrBtn = e.target.closest('[data-dr-cd-clear]');
      if (clrBtn) {
        void withBusy(clrBtn, async () => {
          try {
            const ov = await post('/api/accounts/policy', { accountId: cur.accountId, clearCooldown: true });
            setData('overview', ov);
            void load('routing', { force: true });
            toast('已解除冷却。', 'success');
          } catch (err) { toast(err.message, 'error'); }
        });
      }
    };

    refreshDrawerLive();
    void loadForecast();
    void loadDrawerAttribution();
  }

  hooks.openAccount = openAccountDrawer;

  /* ---------- 挂载页面 ---------- */
  function mount(root) {
    accPage.root = root;
    root.innerHTML =
      '<header class="cx-page-head">' +
        '<div>' +
          '<div class="cx-eyebrow bar">CREDENTIALS · 凭证库</div>' +
          '<h1 class="ac-head-title">账号与凭证池</h1>' +
          '<p data-subtitle>正在读取账号池状态…</p>' +
        '</div>' +
        '<div class="cx-page-actions">' +
          '<button id="acc-add" class="cx-btn primary pill" type="button">' + icon('plus') + '添加账号</button>' +
          '<button id="save-current" class="cx-btn" type="button">备份当前</button>' +
          '<button id="acc-import" class="cx-btn" type="button">' + icon('upload') + '导入</button>' +
          '<button id="acc-refresh-all" class="cx-btn ghost" type="button">' + icon('refresh') + '全部刷新</button>' +
        '</div>' +
      '</header>' +

      '<div id="acc-banner" hidden></div>' +

      '<section class="ac-vault-card" id="acc-vault" aria-label="凭证健康谱"></section>' +

      '<div class="ac-toolbar">' +
        '<div class="ac-toolbar-left">' +
          '<label class="cx-check ac-select-all"><input id="acc-select-all" type="checkbox"><span>全选</span></label>' +
          '<div id="acc-filter-group" class="ac-filter-group" role="group" aria-label="状态筛选"></div>' +
          '<div class="cx-search">' + icon('search') +
            '<input id="acc-search" class="cx-input" type="search" placeholder="搜索邮箱、标签或备注…" autocomplete="off"></div>' +
        '</div>' +
        '<div class="ac-toolbar-right">' +
          '<select id="acc-sort" class="cx-select ac-sort" aria-label="排序方式">' +
            '<option value="recommended">综合评分</option>' +
            '<option value="gemini5h">Gemini 5h</option>' +
            '<option value="thirdParty5h">Claude/GPT 5h</option>' +
            '<option value="today">今日用量</option>' +
            '<option value="priority">优先级</option>' +
          '</select>' +
          '<button id="acc-mask" class="cx-btn ghost sm" type="button">' + (state.hideEmail ? '显示邮箱' : '隐藏邮箱') + '</button>' +
          '<div class="cx-seg sm ac-view-seg" role="group" aria-label="视图切换">' +
            '<button type="button" data-acc-view="cards" class="' + (accPage.view === 'cards' ? 'active' : '') + '">' + VIEW_ICONS.cards + '卡片</button>' +
            '<button type="button" data-acc-view="list" class="' + (accPage.view === 'list' ? 'active' : '') + '">' + VIEW_ICONS.list + '列表</button>' +
          '</div>' +
        '</div>' +
      '</div>' +

      '<div id="acc-list"></div>';

    byId('acc-add').onclick = () => openAddAccountDialog();
    byId('save-current').onclick = e => actions.importCurrent(e.currentTarget);
    byId('acc-import').onclick = () => openImportDialog('json');
    byId('acc-refresh-all').onclick = () => void runRefreshAll();
    byId('acc-mask').onclick = () => applyMask(!state.hideEmail);

    byId('acc-search').oninput = e => {
      accPage.query = e.target.value;
      renderList();
    };
    byId('acc-sort').onchange = e => {
      accPage.sort = e.target.value;
      renderList();
    };
    byId('acc-select-all').onchange = e => {
      const visible = filterAndSort(availableAccounts());
      for (const a of visible) {
        if (e.target.checked) accPage.selected.add(a.accountId);
        else accPage.selected.delete(a.accountId);
      }
      renderList();
    };

    root.addEventListener('change', e => {
      const box = e.target.closest('input[data-acc-select]');
      if (box) {
        const id = box.dataset.accSelect;
        if (box.checked) accPage.selected.add(id);
        else accPage.selected.delete(id);
        renderList();
        return;
      }
      const tog = e.target.closest('input[data-acc-toggle]');
      if (tog) {
        void toggleAccountEnabled(tog.dataset.accToggle, tog.checked, tog);
      }
    });

    root.addEventListener('click', e => {
      const stBtn = e.target.closest('[data-acc-status]');
      if (stBtn) {
        accPage.status = stBtn.dataset.accStatus;
        renderList();
        return;
      }
      const vwBtn = e.target.closest('[data-acc-view]');
      if (vwBtn) {
        accPage.view = vwBtn.dataset.accView === 'list' ? 'list' : 'cards';
        localStorage.setItem('agy-console-accounts-view', accPage.view);
        setActiveIn(root, 'data-acc-view', accPage.view);
        renderList();
        return;
      }
      const cancelBtn = e.target.closest('[data-acc-cancel-pending]');
      if (cancelBtn) { void actions.cancelPending(cancelBtn); return; }
      if (e.target.closest('[data-acc-empty-add]')) { openAddAccountDialog(); return; }
      if (e.target.closest('[data-acc-empty-import]')) { openImportDialog('json'); return; }
      if (e.target.closest('[data-acc-clear-filter]')) {
        accPage.query = '';
        accPage.status = 'all';
        const inp = byId('acc-search');
        if (inp) inp.value = '';
        renderList();
        return;
      }
      const actBtn = e.target.closest('button[data-action]');
      if (actBtn) {
        e.stopPropagation();
        const act = actBtn.dataset.action;
        const id = actBtn.dataset.id;
        if (act === 'switch' && id) {
          void actions.schedule(id, { btn: actBtn, reason: '账号池手动切换' });
        } else if (act === 'refresh' && id) {
          void actions.refresh(id, actBtn).then(() => loadForecast());
        } else if (act === 'save-current') {
          void actions.importCurrent(actBtn);
        }
      }
    });
  }

  /* 全局订阅（抽屉可能在任意页面打开） */
  const reloadInsightsSoon = debounce(() => {
    if (state.page === 'accounts') void loadPageInsights(true);
    if (accPage.drawerId && drawer.isOpen()) {
      void loadForecast();
      void loadDrawerAttribution(true);
    }
  }, 1200);

  bus.on('data:overview', () => {
    if (state.page === 'accounts') {
      renderSubtitle();
      renderBanner();
      renderList();
      if (accPage.pendingDeepLinkId) {
        const id = accPage.pendingDeepLinkId;
        accPage.pendingDeepLinkId = null;
        void openAccountDrawer(id);
      }
    }
    if (accPage.drawerId && drawer.isOpen()) refreshDrawerLive();
  });

  bus.on('data:routing', () => {
    if (state.page === 'accounts') {
      renderSubtitle();
      renderBanner();
      renderList();
    }
    if (accPage.drawerId && drawer.isOpen()) renderDrawerFoot();
  });

  bus.on('mask', () => {
    if (state.page === 'accounts') {
      renderSubtitle();
      renderBanner();
      renderList();
    }
    if (accPage.drawerId && drawer.isOpen()) refreshDrawerLive();
  });

  bus.on('header:refresh', p => {
    if (p === 'accounts') void refreshPage();
  });

  bus.on('sse:accounts-changed', reloadInsightsSoon);
  bus.on('sse:routing-changed', reloadInsightsSoon);

  registerCommands([
    {
      id: 'acc-add',
      title: '添加账号',
      hint: '账号池 · OAuth 登录',
      run: () => { navigate('accounts'); setTimeout(openAddAccountDialog, 40); }
    },
    {
      id: 'acc-import',
      title: '导入账号凭据',
      hint: '账号池 · JSON / Tools / 桌面库',
      run: () => { navigate('accounts'); setTimeout(() => openImportDialog('json'), 40); }
    },
    {
      id: 'acc-refresh-all',
      title: '刷新全部账号',
      hint: '账号池 · 批量更新额度',
      run: () => { navigate('accounts'); setTimeout(() => void runRefreshAll(), 40); }
    }
  ]);

  definePage('accounts', {
    title: '账号与凭证池',
    group: '凭证与调度',
    mount,
    show(params) {
      renderSubtitle();
      renderBanner();
      renderList();
      syncFloatbar();
      void load('overview');
      void load('routing');
      void loadPageInsights();
      if (params?.id) {
        if (findAccount(params.id)) void openAccountDrawer(params.id);
        else accPage.pendingDeepLinkId = params.id;
      }
    },
    hide() {
      floatbar.hide('accounts-batch');
    }
  });
})();

/* ---- cli-console-routing.js ---- */
/* ==========================================================================
   智能路由与配额编排：优先级阶梯 · 进程切换锁 · 恢复时间线 · 右侧粘性策略控制台
   ========================================================================== */
(() => {
  const rt = {
    root: null,
    fleet: null,
    history: null,
    tlSpan: Number(localStorage.getItem('agy-console-routing-span')) || 24,
    histTab: 'decisions',
    policyDirty: false,
    draftMode: 'assist',
    draftStrategy: 'balanced',
    draftPool: 'gemini',
    draftWindow: 'both',
    refreshAllJob: null
  };

  const MODE_LABEL = { manual: '手动', assist: '辅助', auto: '自动' };
  const MODE_DESC = {
    manual: '仅持续监测额度并计算候选评分，不主动推送切换建议，完全由你手动切号。',
    assist: '当前账号低于阈值时在总览与告警中提示建议，确认后立即切换或进入预约。',
    auto: '当前账号低于阈值且满足最短驻留时间后自动切入最优账号；忙碌时按预约开关处理。'
  };
  const STRATEGY_META = [
    { id: 'balanced', label: '综合评分均衡', short: '按综合评分均衡', dots: [1, 0.6, 0.3] },
    { id: 'fill-first', label: '优先级优先', short: '按优先级依次消耗', dots: [1, 0.25, 0.25] },
    { id: 'round-robin', label: '轮换调度', short: '按最久未用轮换', dots: [1, 1, 1] }
  ];
  const STRATEGY_LABEL = Object.fromEntries(STRATEGY_META.map(s => [s.id, s.label]));
  const STRATEGY_SHORT = Object.fromEntries(STRATEGY_META.map(s => [s.id, s.short]));

  const DECISION_KIND = {
    applied: { label: '已切换', tone: 'ok' },
    scheduled: { label: '已预约', tone: 'accent' },
    recommend: { label: '切换建议', tone: 'warn' },
    cancelled: { label: '已取消', tone: '' },
    blocked: { label: '进程拦截', tone: 'warn' },
    detected: { label: '外部变更', tone: 'info' },
    refreshed: { label: '手动评估', tone: 'info' },
    failed: { label: '执行失败', tone: 'bad' }
  };
  const LEDGER_SOURCE = {
    switch: { label: '面板切换', tone: 'accent' },
    detected: { label: '外部检测', tone: 'info' },
    bootstrap: { label: '初始记录', tone: '' }
  };

  function strategyMarkSvg(dots) {
    return '<svg width="18" height="10" viewBox="0 0 18 10" aria-hidden="true">' +
      dots.map((op, i) => '<circle cx="' + (3 + i * 6) + '" cy="5" r="2.3" fill="currentColor" opacity="' + op + '"/>').join('') +
      '</svg>';
  }

  function maskTextEmails(text) {
    const raw = String(text || '');
    if (!state.hideEmail || !raw) return raw;
    let out = raw;
    for (const acc of availableAccounts()) {
      if (acc.email) out = out.split(acc.email).join(displayEmail(acc));
    }
    return out.replace(/([a-zA-Z0-9._%+-])([a-zA-Z0-9._%+-]*)(@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,})/g, '$1•••$3');
  }

  function emailFor(accountId, fallbackEmail) {
    const acc = accountId ? findAccount(accountId) : null;
    if (acc) return displayEmail(acc);
    return fallbackEmail ? displayEmail(fallbackEmail) : '—';
  }

  function formatIdle(mins) {
    if (mins == null || !Number.isFinite(Number(mins))) return '空闲时长未知';
    const m = Math.max(0, Math.round(Number(mins)));
    if (m === 0) return '刚刚活跃';
    if (m < 60) return '已空闲 ' + m + ' 分钟';
    const h = Math.floor(m / 60);
    const rem = m % 60;
    return '已空闲 ' + h + ' 小时' + (rem ? ' ' + rem + ' 分' : '');
  }

  function formatNextTs(ts, enabled) {
    if (!enabled) return '<span class="faint">已关闭</span>';
    if (!ts || !Number.isFinite(Number(ts))) return '<span class="faint">暂无计划</span>';
    if (ts <= Date.now()) return '即将执行';
    return '<span data-countdown="' + esc(new Date(ts).toISOString()) + '">' + esc(fmt.until(ts)) + '</span> 后';
  }

  function busyCount() {
    const r = state.data.routing;
    if (r?.busy && typeof r.busy.processCount === 'number') return r.busy.processCount;
    return state.data.overview?.runningProcesses?.length || 0;
  }

  function hasExcludedTag(acc, policy) {
    const excluded = Array.isArray(policy?.excludeTags) ? policy.excludeTags : [];
    if (!excluded.length || !Array.isArray(acc?.tags)) return false;
    const set = new Set(excluded.map(t => String(t).toLowerCase()));
    return acc.tags.some(t => set.has(String(t).toLowerCase()));
  }

  function compactWinPct(win) {
    if (!win) return '—';
    if (win.blocked) return '周限';
    return win.frac == null ? '—' : fmt.pct(win.frac);
  }

  function winToneCls(win) {
    if (!win || win.frac == null) return 'faint';
    if (win.blocked || win.frac <= 0.001) return 'bad';
    if (win.frac <= 0.2) return 'warn';
    return 'ok';
  }

  function buildSubtitle() {
    const r = state.data.routing;
    if (!r) return '正在读取调度状态与策略配置…';
    const p = r.policy || {};
    const mode = MODE_LABEL[p.mode] || '辅助';
    const strat = STRATEGY_LABEL[p.strategy] || '综合评分均衡';
    const th = p.switchBelowPct != null ? p.switchBelowPct + '%' : '10%';
    const active = activeAccount();
    const pending = r.pendingSwitch;
    const parts = [mode + '模式', strat, '阈值 ' + th];
    if (pending) {
      parts.push('已预约切至 ' + emailFor(pending.accountId, pending.email));
    } else if (active) {
      parts.push('当前服务 ' + displayEmail(active));
    }
    return parts.join(' · ');
  }

  function renderSubtitle() {
    const el = rt.root && $('[data-subtitle]', rt.root);
    if (el) el.textContent = buildSubtitle();
  }

  /* ---------- 0. 预约切换琥珀横幅 ---------- */
  function renderPendingBanner() {
    const host = byId('rt-pending-host');
    if (!host) return;
    const r = state.data.routing;
    const pending = r?.pendingSwitch;
    if (!pending) {
      host.hidden = true;
      host.innerHTML = '';
      return;
    }
    const n = busyCount();
    const targetLabel = emailFor(pending.accountId, pending.email);
    const waitText = n > 0
      ? '当前有 ' + n + ' 个 agy 进程运行中，退出后将自动生效'
      : '当前无阻塞进程，即将自动执行切换';
    host.hidden = false;
    host.innerHTML =
      '<div class="rt-pending-banner" role="status">' +
        '<div class="rt-pending-body">' +
          '<span class="rt-pending-dot" aria-hidden="true"></span>' +
          '<div style="min-width:0">' +
            '<div class="rt-pending-title">已预约切换到 ' + esc(targetLabel) +
              (pending.reason ? ' · <span class="muted" style="font-weight:500">' + esc(maskTextEmails(pending.reason)) + '</span>' : '') +
            '</div>' +
            '<div class="rt-pending-sub">' + esc(waitText) + ' · 预约于 ' + esc(fmt.rel(pending.requestedAtMs)) + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="rt-pending-actions">' +
          '<button class="cx-btn sm ghost" type="button" data-open-account="' + esc(pending.accountId) + '">查看目标账号</button>' +
          '<button class="cx-btn sm" type="button" data-rt-cancel>取消预约</button>' +
        '</div>' +
      '</div>';
  }

  /* ---------- 1. 优先级阶梯（Tier Ladder） ---------- */
  function renderMemberPill(acc, { isServing, isPending, isRec, unavailableReason, busyN }) {
    const wins = quotaWindows(acc);
    const g5 = wins.find(w => w.key === 'gemini5h');
    const c5 = wins.find(w => w.key === 'thirdParty5h');
    const m = healthMeta(acc.healthState);
    const prio = Number(acc.priority ?? 50);
    const canSwitch = !isServing && acc.hasCredential && !acc.disabled;

    const cls = [
      'rt-member',
      isServing ? 'serving' : '',
      isPending ? 'pending' : '',
      unavailableReason ? 'unavailable' : ''
    ].filter(Boolean).join(' ');

    let statusChip = '';
    if (isServing) statusChip = '<span class="cx-badge ok sm">当前</span>';
    else if (isPending) statusChip = '<span class="cx-badge warn sm">预约</span>';
    else if (isRec) statusChip = '<span class="cx-badge accent sm">建议</span>';
    else if (unavailableReason) statusChip = '<span class="cx-badge sm">' + esc(unavailableReason) + '</span>';

    const switchBtn = isServing
      ? ''
      : isPending
        ? '<button type="button" class="rt-mini-act" data-rt-cancel title="取消预约">取消</button>'
        : canSwitch
          ? '<button type="button" class="rt-mini-act' + (isRec ? ' primary' : '') + '" data-rt-switch="' + esc(acc.accountId) + '" title="' + (busyN > 0 ? '预约切换' : '立即切换') + '">' + (busyN > 0 ? '预约' : '切换') + '</button>'
          : '';

    const prioControls = acc.hasCredential || acc.isActive
      ? '<button type="button" class="rt-step-btn" data-rt-prio="up" data-id="' + esc(acc.accountId) + '" title="提高优先级 (+10)" aria-label="提高优先级"' + (prio >= 100 ? ' disabled' : '') + '>↑</button>' +
        '<button type="button" class="rt-step-btn" data-rt-prio="down" data-id="' + esc(acc.accountId) + '" title="降低优先级 (-10)" aria-label="降低优先级"' + (prio <= 1 ? ' disabled' : '') + '>↓</button>'
      : '';

    return (
      '<div class="' + cls + '" data-open-account="' + esc(acc.accountId) + '" title="' + esc(displayEmail(acc) + ' · P' + prio + ' · 评分 ' + Math.round(acc.effectiveScore || 0)) + '">' +
        '<i class="cx-dot ' + esc(m.tone) + '" aria-hidden="true"></i>' +
        '<div class="rt-member-body">' +
          '<span class="rt-member-email ellipsis">' + esc(displayEmail(acc)) + '</span>' +
          '<span class="rt-member-quota">G5h ' + esc(compactWinPct(g5)) + ' · C5h ' + esc(compactWinPct(c5)) + '</span>' +
        '</div>' +
        '<span class="rt-member-score" title="综合评分">' + esc(acc.effectiveScore != null ? Math.round(acc.effectiveScore) : '—') + '</span>' +
        statusChip +
        '<div class="rt-member-ops" data-stop>' +
          prioControls +
          switchBtn +
        '</div>' +
      '</div>'
    );
  }

  function renderLadder() {
    const host = byId('rt-ladder-card');
    if (!host) return;
    const r = state.data.routing;
    const accs = availableAccounts();
    const p = r?.policy || {};
    const d = r?.decision || {};
    const pending = r?.pendingSwitch || null;
    const nBusy = busyCount();
    const stratShort = STRATEGY_SHORT[p.strategy] || '按综合评分均衡';

    /* 评估简报条 */
    let verdictTone = 'ok';
    let verdictTitle = '保持当前';
    let verdictBadge = '正常';
    if (pending) {
      verdictTone = 'accent';
      verdictTitle = '已预约切换';
      verdictBadge = pending.source === 'auto' ? '自动预约' : '手动预约';
    } else if (d.action === 'switch') {
      verdictTone = 'warn';
      verdictTitle = '建议切换';
      verdictBadge = d.blockedBy === 'dwell' ? '驻留保护中' : d.blockedBy === 'processes' ? '等待进程退出' : '达到阈值';
    } else if (d.action === 'wait') {
      verdictTone = 'bad';
      verdictTitle = '暂无可切';
      verdictBadge = '等待恢复';
    } else if (!r || d.action === 'none') {
      verdictTone = '';
      verdictTitle = r ? '等待数据' : '读取中';
      verdictBadge = '待刷新';
    }

    const reasonText = maskTextEmails(d.reason || (r ? '当前账号余量充足，无需切换。' : '正在加载调度评估结果…'));
    let verdictAct = '';
    if (pending) {
      verdictAct = '<button class="cx-btn sm" type="button" data-rt-cancel>取消预约</button>';
    } else if (d.action === 'switch' && d.target) {
      const targetEmail = emailFor(d.target.accountId, d.target.email);
      verdictAct =
        '<button class="cx-btn sm primary" type="button" data-rt-switch="' + esc(d.target.accountId) + '">' +
          esc((nBusy > 0 ? '预约切至 ' : '立即切至 ') + targetEmail.split('@')[0]) +
        '</button>';
    } else if (d.action === 'wait' && d.recoveryAt) {
      verdictAct = '<span class="cx-badge warn sm">预计 <span data-countdown="' + esc(d.recoveryAt) + '">' + esc(fmt.until(d.recoveryAt)) + '</span> 后恢复</span>';
    }

    const verdictHtml =
      '<div class="rt-verdict-strip ' + verdictTone + '">' +
        '<div class="rt-verdict-copy">' +
          '<div class="rt-verdict-top">' +
            '<span class="rt-verdict-headline">' + esc(verdictTitle) + '</span>' +
            '<span class="cx-badge dot sm ' + verdictTone + '">' + esc(verdictBadge) + '</span>' +
            (d.activeAvailablePct != null ? '<span class="rt-verdict-meta">主池可用 ' + Math.round(d.activeAvailablePct) + '% / 阈值 ' + (d.thresholdPct ?? p.switchBelowPct ?? 10) + '%</span>' : '') +
          '</div>' +
          '<div class="rt-verdict-reason">' + esc(reasonText) + '</div>' +
        '</div>' +
        (verdictAct ? '<div class="rt-verdict-actions">' + verdictAct + '</div>' : '') +
      '</div>';

    /* 按可用阶梯与兜底受限分组 */
    const readyByPrio = new Map();
    const fallbackList = [];

    for (const acc of accs) {
      const isServing = Boolean(acc.isActive);
      const isPending = Boolean(pending && pending.accountId === acc.accountId);
      let unavailReason = '';
      if (acc.disabled || acc.healthState === 'disabled') unavailReason = '已停用';
      else if (acc.inCooldown) unavailReason = '冷却中';
      else if (acc.healthState === 'exhausted') unavailReason = '已耗尽';
      else if (!acc.hasCredential && !isServing) unavailReason = '未备份';
      else if (!isServing && hasExcludedTag(acc, p)) unavailReason = '已排除';

      if (unavailReason && !isServing && !isPending) {
        fallbackList.push({ acc, reason: unavailReason });
      } else {
        const prio = Number(acc.priority ?? 50);
        if (!readyByPrio.has(prio)) readyByPrio.set(prio, []);
        readyByPrio.get(prio).push({ acc, reason: isServing ? '' : unavailReason });
      }
    }

    const sortedPrios = [...readyByPrio.keys()].sort((a, b) => b - a);
    const recId = d.action === 'switch' ? d.target?.accountId : null;

    let tiersHtml = '';
    if (!accs.length) {
      tiersHtml =
        '<li class="rt-gap"><span class="rt-rail" aria-hidden="true"></span></li>' +
        '<li class="rt-tier is-skipped"><div class="cx-empty sm"><strong>账号池为空</strong>前往账号与凭证池添加账号后，将按优先级自动排布调度阶梯。</div></li>';
    } else {
      tiersHtml = sortedPrios.map((prio, idx) => {
        const members = readyByPrio.get(prio).sort((x, y) =>
          Number(Boolean(y.acc.isActive)) - Number(Boolean(x.acc.isActive)) ||
          (Number(y.acc.effectiveScore) || 0) - (Number(x.acc.effectiveScore) || 0)
        );
        const hasServing = members.some(m => m.acc.isActive);
        const hasPending = !hasServing && members.some(m => pending && pending.accountId === m.acc.accountId);
        const allLow = !hasServing && !hasPending && members.every(m => m.acc.healthState === 'warning');
        const tierCls = 'rt-tier ' + (hasServing ? 'is-active' : hasPending ? 'is-pending' : 'is-standby');
        const tierState = hasServing ? '当前服务中' : hasPending ? '已预约切入' : allLow ? '余量偏低' : '候补就绪';
        const tierRole = idx === 0 ? '主用梯队' : '备选梯队 ' + idx;

        return (
          '<li class="rt-gap" aria-hidden="true"><span class="rt-rail"></span></li>' +
          '<li class="' + tierCls + '">' +
            '<div class="rt-tier-head">' +
              '<span class="rt-tier-index" aria-hidden="true">' + (idx + 1) + '</span>' +
              '<span class="rt-tier-name">优先级 P' + esc(prio) + '</span>' +
              '<span class="rt-tier-meta">' + esc(tierRole) + ' · ' + members.length + ' 个候选</span>' +
              '<span class="rt-tier-strat">' + esc(stratShort) + '</span>' +
              '<span class="rt-tier-state">' + esc(tierState) + '</span>' +
            '</div>' +
            '<div class="rt-members">' +
              members.map(item => renderMemberPill(item.acc, {
                isServing: Boolean(item.acc.isActive),
                isPending: Boolean(pending && pending.accountId === item.acc.accountId),
                isRec: Boolean(recId && recId === item.acc.accountId && !(pending && pending.accountId === item.acc.accountId)),
                unavailableReason: item.reason,
                busyN: nBusy
              })).join('') +
            '</div>' +
          '</li>'
        );
      }).join('');
    }

    const fallbackHtml = fallbackList.length
      ? '<div class="rt-exhausted-box"><div class="rt-members">' +
          fallbackList
            .sort((a, b) => (Number(b.acc.priority) || 50) - (Number(a.acc.priority) || 50))
            .map(item => renderMemberPill(item.acc, {
              isServing: false,
              isPending: false,
              isRec: false,
              unavailableReason: item.reason,
              busyN: nBusy
            })).join('') +
        '</div></div>'
      : '';

    host.innerHTML =
      '<div class="rt-ladder-head">' +
        '<div>' +
          '<div class="cx-eyebrow bar">TIER LADDER · 候选账号优先级阶梯</div>' +
        '</div>' +
        '<div class="rt-ladder-legend">' +
          '<span class="rt-legend-item"><i class="rt-legend-swatch serving"></i>绿框=当前服务中</span>' +
          '<span class="rt-legend-item"><i class="rt-legend-swatch pending"></i>金框=已预约</span>' +
          '<span class="rt-legend-item"><i class="rt-legend-swatch unavailable"></i>虚线=冷却/不可用</span>' +
        '</div>' +
      '</div>' +
      verdictHtml +
      '<ol class="rt-ladder">' +
        '<li class="rt-entry">' +
          '<span class="rt-entry-dot" aria-hidden="true"></span>' +
          '<span class="rt-entry-label">INCOMING TRAFFIC · 调度入口</span>' +
          '<span class="rt-entry-sub">' + esc((MODE_LABEL[p.mode] || '辅助') + '模式 · ' + sortedPrios.length + ' 层梯队') + '</span>' +
        '</li>' +
        tiersHtml +
        '<li class="rt-gap" aria-hidden="true"><span class="rt-rail"></span></li>' +
        '<li class="rt-exhausted">' +
          '<span class="rt-exhausted-dot' + (fallbackList.length ? '' : ' quiet') + '" aria-hidden="true"></span>' +
          '<span class="rt-exhausted-label">FALLBACK / EXHAUSTED · 耗尽与受限兜底</span>' +
          '<span class="rt-exhausted-sub">' + (fallbackList.length ? fallbackList.length + ' 个受限账号不参与自动切入' : '当前无耗尽或受限账号') + '</span>' +
        '</li>' +
      '</ol>' +
      fallbackHtml;
  }

  /* ---------- 2. 进程锁与活跃会话 ---------- */
  function renderBusy() {
    const host = byId('rt-busy-card');
    if (!host) return;
    const r = state.data.routing;
    const busy = r?.busy || {
      processCount: state.data.overview?.runningProcesses?.length || 0,
      canSwitch: (state.data.overview?.runningProcesses?.length || 0) === 0,
      processes: (state.data.overview?.runningProcesses || []).map(p => ({ ...p, session: null, idleMinutes: null }))
    };
    const procs = Array.isArray(busy.processes) ? busy.processes : [];

    let bodyHtml = '';
    if (busy.processCount === 0) {
      bodyHtml =
        '<div class="rt-lock-banner ok">' + icon('check') +
          '<div><strong>当前无运行中 agy 进程，可立即切换</strong>' +
            '<p>所有 agy 进程共享同一本地凭据文件；现在没有终端占用切换锁，切换账号会立刻生效。</p>' +
          '</div>' +
        '</div>';
    } else {
      bodyHtml =
        '<div class="rt-lock-banner warn">' + icon('clock') +
          '<div><strong>检测到 ' + busy.processCount + ' 个运行中的 agy 进程</strong>' +
            '<p>为避免运行中终端凭据冲突，此时切换会进入预约状态；待下方进程全部退出后自动生效。</p>' +
          '</div>' +
        '</div>' +
        '<div class="rt-proc-list">' +
          procs.map(proc => {
            const idle = formatIdle(proc.idleMinutes);
            const idleTone = proc.idleMinutes != null && proc.idleMinutes >= 15 ? 'warn' : '';
            const ses = proc.session;
            const sesHtml = ses && ses.sessionId
              ? '<button type="button" class="rt-proc-session" data-open-session="' + esc(ses.sessionId) + '" data-source="cli">' +
                  '<span class="ellipsis">' + esc(ses.title || '会话 ' + (ses.shortId || ses.sessionId.slice(0, 8))) + '</span>' +
                  icon('arrow') +
                '</button>'
              : '<span class="faint" style="font-size:12px">未匹配到对应会话记录</span>';
            return (
              '<div class="rt-proc-item">' +
                '<div class="rt-proc-top">' +
                  '<span class="row" style="gap:6px"><span class="cx-tag mono">PID ' + esc(proc.pid) + '</span><span style="font-size:12.5px;font-weight:600">' + esc(proc.name || 'agy') + '</span></span>' +
                  '<span class="cx-badge sm ' + idleTone + '">' + esc(idle) + '</span>' +
                '</div>' +
                (proc.cwd ? '<div class="rt-proc-cwd mono ellipsis" title="' + esc(proc.cwd) + '">' + esc(proc.cwd) + '</div>' : '') +
                sesHtml +
              '</div>'
            );
          }).join('') +
        '</div>';
    }

    host.innerHTML =
      '<div class="cx-card-head">' +
        '<div><div class="cx-eyebrow bar">SWITCH LOCK · 进程锁</div><h3 style="margin-top:4px">运行进程与活跃会话</h3></div>' +
        (busy.processCount === 0
          ? '<span class="cx-badge ok dot sm">可立即切换</span>'
          : '<span class="cx-badge warn dot sm">' + busy.processCount + ' 个占用</span>') +
      '</div>' +
      '<div class="cx-card-body">' + bodyHtml + '</div>';
  }

  /* ---------- 3. 右侧粘性策略控制台 ---------- */
  function readPolicyForm() {
    const arEnabled = Boolean(byId('rt-pol-ar-enabled')?.checked);
    const rawTags = (byId('rt-pol-tags')?.value || '').trim();
    const excludeTags = rawTags ? rawTags.split(/[,，\s]+/).map(s => s.trim()).filter(Boolean) : [];
    return {
      mode: rt.draftMode,
      strategy: rt.draftStrategy,
      pool: rt.draftPool,
      window: rt.draftWindow,
      switchBelowPct: clamp(Math.round(Number(byId('rt-pol-threshold')?.value) || 10), 1, 95),
      minDwellMinutes: clamp(Math.round(Number(byId('rt-pol-dwell')?.value) || 0), 0, 1440),
      deferWhenBusy: Boolean(byId('rt-pol-defer')?.checked),
      excludeTags,
      autoRefresh: {
        enabled: arEnabled,
        activeEveryMin: clamp(Math.round(Number(byId('rt-pol-ar-active')?.value) || 10), 5, 240),
        allEveryMin: clamp(Math.round(Number(byId('rt-pol-ar-all')?.value) || 60), 15, 1440)
      }
    };
  }

  function updateAutoRefreshFieldsState() {
    const on = Boolean(byId('rt-pol-ar-enabled')?.checked);
    const box = byId('rt-ar-fields');
    if (box) box.classList.toggle('is-dim', !on);
    const a1 = byId('rt-pol-ar-active');
    const a2 = byId('rt-pol-ar-all');
    if (a1) a1.disabled = !on;
    if (a2) a2.disabled = !on;
  }

  function updateDirtyUI() {
    const srv = state.data.routing?.policy;
    let dirty = false;
    if (srv) {
      const cur = readPolicyForm();
      const normSrv = {
        mode: srv.mode || 'assist',
        strategy: srv.strategy || 'balanced',
        pool: srv.pool || 'gemini',
        window: srv.window || 'both',
        switchBelowPct: Number(srv.switchBelowPct ?? 10),
        minDwellMinutes: Number(srv.minDwellMinutes ?? 15),
        deferWhenBusy: Boolean(srv.deferWhenBusy),
        excludeTags: Array.isArray(srv.excludeTags) ? srv.excludeTags : [],
        autoRefresh: {
          enabled: srv.autoRefresh?.enabled !== false,
          activeEveryMin: Number(srv.autoRefresh?.activeEveryMin ?? 10),
          allEveryMin: Number(srv.autoRefresh?.allEveryMin ?? 60)
        }
      };
      dirty = JSON.stringify(cur) !== JSON.stringify(normSrv);
    }
    rt.policyDirty = dirty;
    const ind = byId('rt-policy-dirty');
    if (ind) {
      ind.className = 'rt-dirty-indicator' + (dirty ? ' is-dirty' : '');
      ind.innerHTML = dirty
        ? '<span class="cx-dot warn"></span>有未保存的策略更改'
        : '<span class="cx-dot ok"></span>已与当前生效策略同步';
    }
    const resetBtn = byId('rt-policy-reset');
    if (resetBtn) resetBtn.disabled = !dirty;
    const saveBtn = byId('rt-policy-save');
    if (saveBtn) {
      saveBtn.disabled = !srv || !dirty;
      saveBtn.className = dirty ? 'cx-btn sm primary' : 'cx-btn sm';
    }
  }

  function renderPolicySummary() {
    const host = byId('rt-pol-summary');
    if (!host) return;
    const r = state.data.routing;
    const arEnabled = r ? r.policy?.autoRefresh?.enabled !== false : false;
    const next = r?.nextRefresh || {};
    const nBusy = busyCount();
    host.innerHTML =
      '<dl class="cx-kv">' +
        '<dt>下次巡检</dt><dd class="mono">' + formatNextTs(next.activeAt, arEnabled) + '</dd>' +
        '<dt>其余账号刷新</dt><dd class="mono">' + formatNextTs(next.nextAccountAt, arEnabled) + '</dd>' +
        '<dt>锁定状态</dt><dd>' + (nBusy > 0 ? '<span class="cx-badge warn sm">' + nBusy + ' 个进程占锁</span>' : '<span class="cx-badge ok sm">空闲可切</span>') + '</dd>' +
        '<dt>上次评估</dt><dd class="mono">' + esc(r?.lastTickAt ? fmt.rel(r.lastTickAt) : '尚未运行') + '</dd>' +
      '</dl>';
  }

  function syncPolicyForm({ force = false } = {}) {
    renderPolicySummary();
    if (!force && rt.policyDirty) return;
    const p = state.data.routing?.policy;
    if (!p) return;
    rt.draftMode = p.mode || 'assist';
    rt.draftStrategy = p.strategy || 'balanced';
    rt.draftPool = p.pool || 'gemini';
    rt.draftWindow = p.window || 'both';
    setActiveIn(rt.root, 'data-rt-mode', rt.draftMode);
    setActiveIn(rt.root, 'data-rt-strat', rt.draftStrategy);
    setActiveIn(rt.root, 'data-rt-pool', rt.draftPool);
    setActiveIn(rt.root, 'data-rt-win', rt.draftWindow);
    setText('rt-mode-desc', MODE_DESC[rt.draftMode] || MODE_DESC.assist);
    const th = byId('rt-pol-threshold');
    if (th) th.value = String(p.switchBelowPct ?? 10);
    const dwell = byId('rt-pol-dwell');
    if (dwell) dwell.value = String(p.minDwellMinutes ?? 15);
    const defer = byId('rt-pol-defer');
    if (defer) defer.checked = Boolean(p.deferWhenBusy);
    const tags = byId('rt-pol-tags');
    if (tags) tags.value = Array.isArray(p.excludeTags) ? p.excludeTags.join(', ') : '';
    const arOn = byId('rt-pol-ar-enabled');
    if (arOn) arOn.checked = p.autoRefresh?.enabled !== false;
    const arAct = byId('rt-pol-ar-active');
    if (arAct) arAct.value = String(p.autoRefresh?.activeEveryMin ?? 10);
    const arAll = byId('rt-pol-ar-all');
    if (arAll) arAll.value = String(p.autoRefresh?.allEveryMin ?? 60);
    updateAutoRefreshFieldsState();
    updateDirtyUI();
  }

  /* ---------- 4. 配额恢复时间线 ---------- */
  function shortPinLabel(r) {
    const rawPool = String(r.pool || r.poolKey || r.label || '');
    const pool = /gemini/i.test(rawPool) ? 'Gemini' : /claude|gpt|third/i.test(rawPool) ? 'Claude' : rawPool.slice(0, 6);
    const win = r.windowKey === '5h' ? '5H' : r.windowKey === '7d' ? '7D' : '';
    return (pool + (win ? ' ' + win : '')).trim() || r.label || '重置';
  }

  function loadFleet() {
    return api('/api/quota/fleet')
      .then(res => { rt.fleet = res; })
      .catch(() => { rt.fleet = null; })
      .finally(() => {
        if (state.page === 'routing') renderTimeline();
      });
  }

  function renderTimeline() {
    const banner = byId('rt-next-reset');
    const host = byId('rt-timeline');
    if (!host) return;
    const f = rt.fleet;
    if (!f) {
      if (banner) banner.hidden = true;
      host.innerHTML = '<div class="cx-empty sm">正在读取配额恢复时间线…</div>';
      return;
    }

    const nr = f.nextReset;
    if (banner) {
      banner.hidden = false;
      if (nr && nr.resetTime) {
        banner.className = 'cx-note rt-reset-banner';
        banner.innerHTML =
          '<span>最近一次恢复：<strong>' + esc(emailFor(nr.accountId, nr.email)) + '</strong> 的 ' + esc(nr.label || shortPinLabel(nr)) +
            ' 将在 <strong class="mono num" data-countdown="' + esc(nr.resetTime) + '">' + esc(fmt.until(nr.resetTime)) + '</strong> 后重置（' + esc(fmt.shortDate(nr.resetTime)) + '）。</span>' +
          '<button class="cx-btn sm ghost" type="button" data-open-account="' + esc(nr.accountId) + '">查看账号</button>';
      } else {
        banner.className = 'cx-note rt-reset-banner';
        banner.innerHTML = '<span>当前没有可预估的额度重置时间，刷新账号额度后会在此展示恢复时刻。</span>';
      }
    }

    const lanes = (f.lanes || []).map(lane => {
      const m = healthMeta(lane.healthState);
      return {
        accountId: lane.accountId,
        label: emailFor(lane.accountId, lane.email) + (lane.isActive ? ' · 当前' : ''),
        dotTone: m.tone,
        muted: Boolean(lane.disabled),
        pins: (lane.resets || []).map(r => {
          const frac = r.effectiveFraction != null ? r.effectiveFraction : r.remainingFraction;
          const tone = r.blockedByWeekly ? 'bad' : (toneForFrac(frac) || 'ok');
          return {
            atMs: r.resetAtMs,
            text: shortPinLabel(r),
            tone,
            title: emailFor(lane.accountId, lane.email) + ' · ' + (r.label || shortPinLabel(r)) +
              ' · 当前 ' + (r.blockedByWeekly ? '受周限制' : fmt.pct(frac)) +
              ' · 重置 ' + fmt.date(r.resetAtMs)
          };
        })
      };
    });
    host.innerHTML = timelineHtml(lanes, { spanHours: rt.tlSpan });
  }

  /* ---------- 5. 调度决策日志 / 路由评分明细 / 使用台账 ---------- */
  function loadHistory() {
    return api('/api/routing/history?limit=100')
      .then(res => { rt.history = res; })
      .catch(() => { rt.history = null; })
      .finally(() => {
        if (state.page === 'routing') renderHistory();
      });
  }

  function renderScoringTable() {
    const accs = availableAccounts();
    const r = state.data.routing;
    const pendingId = r?.pendingSwitch?.accountId || null;
    const nBusy = busyCount();
    const candMap = new Map((Array.isArray(r?.decision?.candidates) ? r.decision.candidates : []).map(c => [c.accountId, c]));

    if (!accs.length) {
      return '<div class="cx-empty sm">账号池暂无账号可参与评分。</div>';
    }

    const sorted = [...accs].sort((a, b) =>
      Number(Boolean(b.isActive)) - Number(Boolean(a.isActive)) ||
      (Number(b.effectiveScore) || 0) - (Number(a.effectiveScore) || 0) ||
      (Number(b.priority) || 50) - (Number(a.priority) || 50)
    );

    return (
      '<div class="cx-table-wrap"><table class="cx-table"><thead><tr>' +
        '<th>账号</th><th>资格与状态</th><th class="r">综合评分</th><th class="r">Gemini 5h / 7d</th><th class="r">Claude/GPT 5h / 7d</th><th>评估说明</th><th class="r">操作</th>' +
      '</tr></thead><tbody>' +
      sorted.map(acc => {
        const wins = quotaWindows(acc);
        const g5 = wins.find(w => w.key === 'gemini5h');
        const g7 = wins.find(w => w.key === 'gemini7d');
        const c5 = wins.find(w => w.key === 'thirdParty5h');
        const c7 = wins.find(w => w.key === 'thirdParty7d');
        const cand = candMap.get(acc.accountId);
        const isPending = pendingId === acc.accountId;

        let badgeHtml = '';
        if (acc.isActive) badgeHtml = '<span class="cx-badge ok dot sm">当前服务中</span>';
        else if (isPending) badgeHtml = '<span class="cx-badge warn dot sm">已预约</span>';
        else if (cand?.eligible) badgeHtml = '<span class="cx-badge ok sm">符合条件</span>';
        else badgeHtml = '<span class="cx-badge sm">' + esc(acc.disabled ? '已停用' : acc.inCooldown ? '冷却中' : '暂不参与') + '</span>';

        const whyText = acc.isActive
          ? (r?.decision?.activeAvailablePct != null ? '当前主池可用 ' + Math.round(r.decision.activeAvailablePct) + '%' : '当前激活账号')
          : maskTextEmails(cand?.why || (acc.disabled ? '已停用' : !acc.hasCredential ? '缺少本地凭据' : '—'));

        const canSwitch = !acc.isActive && acc.hasCredential && !acc.disabled;
        const opHtml = acc.isActive
          ? '<span class="faint mono" style="font-size:11.5px">P' + esc(acc.priority ?? 50) + '</span>'
          : isPending
            ? '<button class="cx-btn sm" type="button" data-rt-cancel>取消</button>'
            : '<button class="cx-btn sm ghost" type="button" data-rt-switch="' + esc(acc.accountId) + '"' + (canSwitch ? '' : ' disabled') + '>' + (nBusy > 0 ? '预约' : '切换') + '</button>';

        return (
          '<tr class="clickable" data-open-account="' + esc(acc.accountId) + '">' +
            '<td><div class="row" style="gap:8px">' + avatarHtml(acc, 'sm') +
              '<span class="ellipsis" style="max-width:190px;font-weight:600">' + esc(displayEmail(acc)) + '</span></div></td>' +
            '<td>' + badgeHtml + '</td>' +
            '<td class="r mono num" style="font-weight:700">' + esc(acc.effectiveScore != null ? Math.round(acc.effectiveScore) : '—') + '</td>' +
            '<td class="r"><span class="rt-score-pair"><span class="' + winToneCls(g5) + '">' + esc(compactWinPct(g5)) + '</span> / <span class="' + winToneCls(g7) + '">' + esc(compactWinPct(g7)) + '</span></span></td>' +
            '<td class="r"><span class="rt-score-pair"><span class="' + winToneCls(c5) + '">' + esc(compactWinPct(c5)) + '</span> / <span class="' + winToneCls(c7) + '">' + esc(compactWinPct(c7)) + '</span></span></td>' +
            '<td class="muted" style="font-size:12px;max-width:260px">' + esc(whyText) + '</td>' +
            '<td class="r" data-stop>' + opHtml + '</td>' +
          '</tr>'
        );
      }).join('') +
      '</tbody></table></div>'
    );
  }

  function renderHistory() {
    const tabHost = byId('rt-history-tabs');
    const bodyHost = byId('rt-history-body');
    if (!tabHost || !bodyHost) return;
    const decisions = Array.isArray(rt.history?.decisions) ? rt.history.decisions : [];
    const ledger = Array.isArray(rt.history?.ledger) ? rt.history.ledger : [];
    const accCount = availableAccounts().length;

    tabHost.innerHTML = tabsHtml([
      { id: 'decisions', label: '调度决策日志', count: decisions.length },
      { id: 'scoring', label: '路由评分明细', count: accCount },
      { id: 'ledger', label: '使用台账', count: ledger.length }
    ], rt.histTab, 'data-rt-htab');

    if (rt.histTab === 'scoring') {
      bodyHost.innerHTML = renderScoringTable();
      return;
    }

    if (!rt.history) {
      bodyHost.innerHTML = '<div class="cx-empty sm">正在读取历史记录…</div>';
      return;
    }

    if (rt.histTab === 'decisions') {
      if (!decisions.length) {
        bodyHost.innerHTML = '<div class="cx-empty sm"><strong>还没有调度决策日志</strong>触发自动调度、手动预约或立即评估后，事件会记录在此。</div>';
        return;
      }
      bodyHost.innerHTML =
        '<div class="cx-table-wrap"><table class="cx-table"><thead><tr>' +
          '<th>时间</th><th>类型</th><th>从 → 到</th><th>原因与详情</th>' +
        '</tr></thead><tbody>' +
        decisions.map(d => {
          const meta = DECISION_KIND[d.kind] || { label: d.kind || '事件', tone: '' };
          const fromText = d.fromEmail ? emailFor(d.fromAccountId, d.fromEmail) : '';
          const toText = d.toEmail ? emailFor(d.toAccountId, d.toEmail) : '';
          let pathHtml = '<span class="faint">—</span>';
          if (fromText && toText) {
            pathHtml = '<span class="rt-path"><span>' + esc(fromText) + '</span><span class="rt-path-arrow">→</span><strong>' + esc(toText) + '</strong></span>';
          } else if (toText) {
            pathHtml = '<span class="rt-path"><strong>' + esc(toText) + '</strong></span>';
          } else if (fromText) {
            pathHtml = '<span class="rt-path">' + esc(fromText) + '</span>';
          }
          return (
            '<tr>' +
              '<td class="mono num faint" style="white-space:nowrap" title="' + esc(fmt.date(d.ts)) + '">' + esc(fmt.shortDate(d.ts)) + '</td>' +
              '<td><span class="cx-badge sm ' + meta.tone + '">' + esc(meta.label) + '</span></td>' +
              '<td>' + pathHtml + '</td>' +
              '<td><div class="rt-history-reason">' + esc(maskTextEmails(d.reason || '—')) + '</div>' +
                (d.detail ? '<div class="rt-history-detail">' + esc(maskTextEmails(d.detail)) + '</div>' : '') + '</td>' +
            '</tr>'
          );
        }).join('') +
        '</tbody></table></div>';
      return;
    }

    if (!ledger.length) {
      bodyHost.innerHTML = '<div class="cx-empty sm"><strong>暂无使用台账</strong>检测到当前登录账号后，系统会持续记录账号切换区间用于用量归属。</div>';
      return;
    }
    const ledgerSince = state.data.routing?.ledgerSinceMs;
    bodyHost.innerHTML =
      '<div class="cx-table-wrap"><table class="cx-table"><thead><tr>' +
        '<th>账号</th><th>开始时间</th><th>结束时间</th><th class="r">持续时长</th><th>来源</th>' +
      '</tr></thead><tbody>' +
      ledger.map(row => {
        const src = LEDGER_SOURCE[row.source] || { label: row.source || '记录', tone: '' };
        const endHtml = row.endMs
          ? '<span class="mono num muted">' + esc(fmt.date(row.endMs)) + '</span>'
          : '<span class="cx-badge ok sm">进行中</span>';
        const durMs = Math.max(0, (row.endMs || Date.now()) - row.startMs);
        return (
          '<tr class="clickable" data-open-account="' + esc(row.accountId) + '">' +
            '<td><strong style="font-weight:600">' + esc(emailFor(row.accountId, row.email)) + '</strong></td>' +
            '<td class="mono num">' + esc(fmt.date(row.startMs)) + '</td>' +
            '<td>' + endHtml + '</td>' +
            '<td class="r mono num">' + esc(fmt.dur(durMs)) + '</td>' +
            '<td><span class="cx-badge sm ' + src.tone + '">' + esc(src.label) + '</span></td>' +
          '</tr>'
        );
      }).join('') +
      '</tbody></table></div>' +
      (ledgerSince ? '<div class="cx-card-foot"><span class="faint mono" style="font-size:11.5px">账本起始于 ' + esc(fmt.date(ledgerSince)) + '，用量归属依据此使用区间计算。</span></div>' : '');
  }

  /* ---------- 批量刷新全部额度 & 优先级快速微调 ---------- */
  async function runRefreshAllQuotas() {
    const btn = byId('rt-refresh-all');
    if (rt.refreshAllJob) {
      rt.refreshAllJob.cancelled = true;
      return;
    }
    const targets = availableAccounts().filter(a => a.isActive || a.hasCredential);
    if (!targets.length) {
      await refreshPage();
      toast('已刷新调度状态。', 'info');
      return;
    }
    rt.refreshAllJob = { cancelled: false };
    let done = 0;
    let failed = 0;
    try {
      for (const acc of targets) {
        if (rt.refreshAllJob.cancelled) break;
        if (btn) btn.innerHTML = icon('x') + '取消 ' + done + '/' + targets.length;
        try {
          const ov = await post('/api/accounts/refresh', { accountId: acc.accountId });
          setData('overview', ov);
        } catch {
          failed++;
        }
        done++;
      }
      const cancelled = rt.refreshAllJob.cancelled;
      await Promise.all([load('routing', { force: true }), load('alerts', { force: true }), loadFleet(), loadHistory()]);
      toast(
        (cancelled ? '已停止刷新 · ' : '全部额度刷新完成：') +
          '成功 ' + (done - failed) + ' 个' + (failed ? '，失败 ' + failed + ' 个' : '') + '。',
        failed ? 'warn' : 'success'
      );
    } finally {
      rt.refreshAllJob = null;
      if (btn) btn.innerHTML = icon('refresh') + '刷新全部额度';
    }
  }

  async function stepAccountPriority(accountId, dir, btn) {
    const acc = findAccount(accountId);
    if (!acc) return;
    const cur = Number(acc.priority ?? 50);
    const next = clamp(cur + (dir === 'up' ? 10 : -10), 1, 100);
    if (next === cur) return;
    await withBusy(btn, async () => {
      try {
        const ov = await post('/api/accounts/policy', { accountId, priority: next });
        setData('overview', ov);
        await load('routing', { force: true });
        toast(displayEmail(acc) + ' 优先级已调整为 P' + next + '。', 'success');
      } catch (err) {
        toast(err.message, 'error');
      }
    });
  }

  async function refreshPage() {
    await Promise.all([
      load('routing', { force: true }),
      load('overview', { force: true }),
      load('alerts', { force: true }),
      loadFleet(),
      loadHistory()
    ]);
  }

  /* ---------- 挂载页面 ---------- */
  function mount(root) {
    rt.root = root;
    root.innerHTML =
      '<header class="cx-page-head">' +
        '<div>' +
          '<div class="cx-eyebrow bar">ROUTING · 调度与编排</div>' +
          '<h1 class="rt-head-title">智能路由与配额编排</h1>' +
          '<p data-subtitle>正在读取调度状态与策略配置…</p>' +
        '</div>' +
        '<div class="cx-page-actions">' +
          '<button id="rt-run-now" class="cx-btn primary pill" type="button">' + icon('swap') + '立即评估</button>' +
          '<button id="rt-refresh-all" class="cx-btn" type="button">' + icon('refresh') + '刷新全部额度</button>' +
        '</div>' +
      '</header>' +

      '<div id="rt-pending-host" hidden></div>' +

      '<div class="rt-layout">' +
        /* 左侧主区 */
        '<div class="rt-main">' +
          '<section class="rt-ladder-card" id="rt-ladder-card" aria-label="候选账号优先级阶梯">' +
            '<span class="cx-skel h24 w40"></span><span class="cx-skel h60"></span><span class="cx-skel h60"></span>' +
          '</section>' +

          '<article class="cx-card" id="rt-busy-card">' +
            '<div class="cx-card-body"><span class="cx-skel h24 w40"></span><div style="height:12px"></div><span class="cx-skel h60"></span></div>' +
          '</article>' +

          '<article class="cx-card" id="rt-timeline-card">' +
            '<div class="cx-card-head">' +
              '<div><div class="cx-eyebrow bar">QUOTA RECOVERY · 恢复时间线</div><h3 style="margin-top:4px">配额恢复时间线</h3></div>' +
              segHtml([{ id: 24, label: '24 小时' }, { id: 168, label: '7 天' }], rt.tlSpan, 'data-rt-span', 'sm') +
            '</div>' +
            '<div class="cx-card-body">' +
              '<div id="rt-next-reset" hidden></div>' +
              '<div id="rt-timeline"></div>' +
            '</div>' +
          '</article>' +

          '<article class="cx-card" id="rt-history-card">' +
            '<div class="cx-card-head">' +
              '<div><div class="cx-eyebrow bar">TELEMETRY & AUDIT · 决策与评分</div><h3 style="margin-top:4px">调度日志与评分明细</h3></div>' +
            '</div>' +
            '<div id="rt-history-tabs" class="rt-history-tabs" style="margin-top:8px"></div>' +
            '<div id="rt-history-body"></div>' +
          '</article>' +
        '</div>' +

        /* 右侧粘性策略控制台 */
        '<aside class="rt-policy-panel" aria-label="策略控制台">' +
          '<div class="rt-policy-head">' +
            '<span class="cx-eyebrow bar">POLICY</span>' +
            '<h2 class="rt-policy-title">策略控制台</h2>' +
          '</div>' +

          '<form id="rt-policy-form">' +
            '<div class="rt-pol-sec">' +
              '<span class="rt-pol-label">调度模式</span>' +
              segHtml([
                { id: 'manual', label: '手动' },
                { id: 'assist', label: '辅助' },
                { id: 'auto', label: '自动' }
              ], rt.draftMode, 'data-rt-mode', 'sm rt-mode-seg') +
              '<div id="rt-mode-desc" class="rt-mode-desc">' + esc(MODE_DESC.assist) + '</div>' +
            '</div>' +

            '<div class="rt-pol-sec">' +
              '<span class="rt-pol-label">选号策略</span>' +
              '<div class="rt-strategy-group" role="radiogroup" aria-label="选号策略">' +
                STRATEGY_META.map(s =>
                  '<button type="button" class="rt-strategy-opt' + (s.id === rt.draftStrategy ? ' active' : '') + '" data-rt-strat="' + s.id + '">' +
                    strategyMarkSvg(s.dots) + '<span>' + esc(s.label) + '</span>' +
                  '</button>'
                ).join('') +
              '</div>' +
            '</div>' +

            '<div class="rt-pol-sec">' +
              '<span class="rt-pol-label">监控池与窗口</span>' +
              '<div class="rt-pol-subgrid">' +
                segHtml([
                  { id: 'gemini', label: 'Gemini' },
                  { id: 'thirdParty', label: 'Claude·GPT' },
                  { id: 'any', label: '全部' }
                ], rt.draftPool, 'data-rt-pool', 'sm') +
                segHtml([
                  { id: 'both', label: '5H + 7D' },
                  { id: '5h', label: '5H' },
                  { id: '7d', label: '7D' }
                ], rt.draftWindow, 'data-rt-win', 'sm') +
              '</div>' +
            '</div>' +

            '<div class="rt-pol-sec">' +
              '<span class="rt-pol-label">触发阈值与保护</span>' +
              '<div class="rt-num-row">' +
                '<label for="rt-pol-threshold">切换阈值 (%)<small>余量不高于此值触发</small></label>' +
                '<input id="rt-pol-threshold" class="cx-input rt-num-input" type="number" min="1" max="95" step="1" value="10">' +
              '</div>' +
              '<div class="rt-num-row">' +
                '<label for="rt-pol-dwell">最短驻留 (分钟)<small>切入后停留保护时长</small></label>' +
                '<input id="rt-pol-dwell" class="cx-input rt-num-input" type="number" min="0" max="1440" step="1" value="15">' +
              '</div>' +
              '<div class="cx-field" style="margin-top:2px">' +
                '<label for="rt-pol-tags" style="font-size:12px;color:var(--text-secondary)">排除标签（逗号或空格分隔）</label>' +
                '<input id="rt-pol-tags" class="cx-input sm" type="text" placeholder="例如：备用, 个人">' +
              '</div>' +
            '</div>' +

            '<div class="rt-pol-sec">' +
              '<div class="rt-toggle-row">' +
                '<div class="rt-toggle-copy"><strong>忙碌时自动预约</strong><span>存在运行中 agy 进程时先预约，退出后自动切号</span></div>' +
                '<label class="cx-switch"><input id="rt-pol-defer" type="checkbox" checked><i></i></label>' +
              '</div>' +
            '</div>' +

            '<div class="rt-pol-sec">' +
              '<div class="rt-toggle-row">' +
                '<div class="rt-toggle-copy"><strong>后台自动巡检</strong><span>按设定周期自动刷新账号池额度</span></div>' +
                '<label class="cx-switch"><input id="rt-pol-ar-enabled" type="checkbox" checked><i></i></label>' +
              '</div>' +
              '<div id="rt-ar-fields" class="rt-ar-fields">' +
                '<div class="rt-num-row">' +
                  '<label for="rt-pol-ar-active">当前账号刷新 (分)</label>' +
                  '<input id="rt-pol-ar-active" class="cx-input rt-num-input" type="number" min="5" max="240" step="1" value="10">' +
                '</div>' +
                '<div class="rt-num-row">' +
                  '<label for="rt-pol-ar-all">其余账号刷新 (分)</label>' +
                  '<input id="rt-pol-ar-all" class="cx-input rt-num-input" type="number" min="15" max="1440" step="1" value="60">' +
                '</div>' +
              '</div>' +
            '</div>' +

            '<div class="rt-pol-foot">' +
              '<span id="rt-policy-dirty" class="rt-dirty-indicator"><span class="cx-dot ok"></span>已与当前生效策略同步</span>' +
              '<div class="rt-pol-actions">' +
                '<button id="rt-policy-reset" class="cx-btn sm ghost" type="button" disabled>还原</button>' +
                '<button id="rt-policy-save" class="cx-btn sm" type="submit" disabled>保存策略</button>' +
              '</div>' +
            '</div>' +
          '</form>' +

          '<div id="rt-pol-summary" class="rt-pol-summary"></div>' +
        '</aside>' +
      '</div>';

    byId('rt-run-now').onclick = e => withBusy(e.currentTarget, async () => {
      try {
        const res = await post('/api/routing/run', {});
        if (res.overview) setData('overview', res.overview);
        setData('routing', res);
        await Promise.all([loadHistory(), loadFleet(), load('alerts', { force: true })]);
        toast('已完成一次路由评估。', 'success');
      } catch (err) {
        toast(err.message, 'error');
      }
    }, '评估中…');

    byId('rt-refresh-all').onclick = () => void runRefreshAllQuotas();

    const form = byId('rt-policy-form');
    form.addEventListener('input', () => { updateAutoRefreshFieldsState(); updateDirtyUI(); });
    form.addEventListener('change', () => { updateAutoRefreshFieldsState(); updateDirtyUI(); });

    byId('rt-policy-reset').onclick = () => {
      rt.policyDirty = false;
      syncPolicyForm({ force: true });
    };

    form.onsubmit = e => {
      e.preventDefault();
      const saveBtn = byId('rt-policy-save');
      const payload = readPolicyForm();
      void withBusy(saveBtn, async () => {
        try {
          const next = await post('/api/routing/policy', payload);
          rt.policyDirty = false;
          setData('routing', next);
          syncPolicyForm({ force: true });
          void loadHistory();
          toast('调度策略已保存并生效。', 'success');
        } catch (err) {
          toast(err.message, 'error');
        }
      }, '保存中…');
    };

    root.addEventListener('click', e => {
      const mBtn = e.target.closest('[data-rt-mode]');
      if (mBtn) {
        rt.draftMode = mBtn.dataset.rtMode;
        setActiveIn(root, 'data-rt-mode', rt.draftMode);
        setText('rt-mode-desc', MODE_DESC[rt.draftMode] || MODE_DESC.assist);
        updateDirtyUI();
        return;
      }
      const sBtn = e.target.closest('[data-rt-strat]');
      if (sBtn) {
        rt.draftStrategy = sBtn.dataset.rtStrat;
        setActiveIn(root, 'data-rt-strat', rt.draftStrategy);
        updateDirtyUI();
        return;
      }
      const pBtn = e.target.closest('[data-rt-pool]');
      if (pBtn) {
        rt.draftPool = pBtn.dataset.rtPool;
        setActiveIn(root, 'data-rt-pool', rt.draftPool);
        updateDirtyUI();
        return;
      }
      const wBtn = e.target.closest('[data-rt-win]');
      if (wBtn) {
        rt.draftWindow = wBtn.dataset.rtWin;
        setActiveIn(root, 'data-rt-win', rt.draftWindow);
        updateDirtyUI();
        return;
      }
      const spanBtn = e.target.closest('[data-rt-span]');
      if (spanBtn) {
        rt.tlSpan = Number(spanBtn.dataset.rtSpan) || 24;
        localStorage.setItem('agy-console-routing-span', String(rt.tlSpan));
        setActiveIn(root, 'data-rt-span', rt.tlSpan);
        renderTimeline();
        return;
      }
      const htab = e.target.closest('[data-rt-htab]');
      if (htab) {
        rt.histTab = htab.dataset.rtHtab;
        renderHistory();
        return;
      }
      const prioBtn = e.target.closest('[data-rt-prio]');
      if (prioBtn) {
        e.stopPropagation();
        void stepAccountPriority(prioBtn.dataset.id, prioBtn.dataset.rtPrio, prioBtn);
        return;
      }
      const cancelBtn = e.target.closest('[data-rt-cancel]');
      if (cancelBtn) {
        e.stopPropagation();
        void actions.cancelPending(cancelBtn).then(() => loadHistory());
        return;
      }
      const swBtn = e.target.closest('[data-rt-switch]');
      if (swBtn) {
        e.stopPropagation();
        const id = swBtn.dataset.rtSwitch;
        const reason = state.data.routing?.decision?.reason || '调度页手动切换';
        void actions.schedule(id, { btn: swBtn, reason }).then(() => loadHistory());
      }
    });
  }

  const reloadExtrasSoon = debounce(() => {
    if (state.page === 'routing') {
      void loadHistory();
      void loadFleet();
    }
  }, 500);

  bus.on('data:routing', () => {
    if (state.page !== 'routing') return;
    renderSubtitle();
    renderPendingBanner();
    renderLadder();
    renderBusy();
    syncPolicyForm();
    renderHistory();
  });

  bus.on('data:overview', () => {
    if (state.page !== 'routing') return;
    renderSubtitle();
    renderPendingBanner();
    renderLadder();
    renderBusy();
    renderHistory();
    void loadFleet();
  });

  bus.on('header:refresh', p => {
    if (p === 'routing') void refreshPage();
  });

  bus.on('sse:routing-changed', reloadExtrasSoon);
  bus.on('sse:accounts-changed', reloadExtrasSoon);

  bus.on('mask', () => {
    if (state.page !== 'routing') return;
    renderSubtitle();
    renderPendingBanner();
    renderLadder();
    renderTimeline();
    renderHistory();
  });

  registerCommands([
    {
      id: 'rt-run-now',
      title: '立即执行路由评估',
      hint: '调度 · 刷新并评估切换',
      run: async () => {
        navigate('routing');
        try {
          const res = await post('/api/routing/run', {});
          if (res.overview) setData('overview', res.overview);
          setData('routing', res);
          toast('已完成一次路由评估。', 'success');
        } catch (err) { toast(err.message, 'error'); }
      }
    }
  ]);

  definePage('routing', {
    title: '智能路由与配额编排',
    group: '凭证与调度',
    mount,
    show() {
      renderSubtitle();
      renderPendingBanner();
      renderLadder();
      renderBusy();
      syncPolicyForm();
      renderTimeline();
      renderHistory();
      void load('routing', { force: true });
      void load('overview');
      void loadFleet();
      void loadHistory();
    }
  });
})();

/* ---- cli-console-usage.js ---- */
/* ==========================================================================
   用量、归属与成本分析页（Analytics）
   ========================================================================== */
(() => {
  const PERIODS = [
    { id: 'today', label: '今日' },
    { id: 'week', label: '7 天' },
    { id: 'month', label: '本月' },
    { id: 'all', label: '全部' }
  ];
  const PERIOD_NAME = { today: '今日', week: '近 7 天', month: '本月', all: '累计' };
  const METRICS = [
    { id: 'tokens', label: 'Token' },
    { id: 'requests', label: '请求数' },
    { id: 'cost', label: '费用' }
  ];
  const TABS = ['models', 'accounts', 'sessions', 'calls'];

  const usg = {
    root: null,
    period: localStorage.getItem('agy-console-usage-period') || 'month',
    source: '',
    model: '',
    metric: 'tokens',
    tab: 'models',
    callsSearch: '',
    callsStatus: 'all',
    usage: null,
    usageError: null,
    attribution: null,
    attributionFallback: false,
    attributionLoadedPeriod: '',
    sessionsData: null,
    telemetry: null,
    seq: { usage: 0, attr: 0, sess: 0, tele: 0 }
  };
  if (!PERIOD_NAME[usg.period]) usg.period = 'month';

  function periodStartMs(period) {
    const now = new Date();
    if (period === 'today') return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    if (period === 'week') return Date.now() - 7 * 86400000;
    if (period === 'month') return new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    return 0;
  }

  function cacheHitRatio(inp, cap) {
    const denom = (Number(inp) || 0) + (Number(cap) || 0);
    if (denom <= 0) return null;
    return (Number(cap) || 0) / denom;
  }

  function cacheHitText(inp, cap) {
    const r = cacheHitRatio(inp, cap);
    return r == null ? null : (r * 100).toFixed(1) + '%';
  }

  function filteredSessions() {
    const list = usg.sessionsData?.sessions || [];
    const since = periodStartMs(usg.period);
    const mq = usg.model.trim().toLowerCase();
    return list
      .filter(s => {
        if (since > 0 && Number(s.lastActiveMs || 0) < since) return false;
        if (mq && !(String(s.modelLabel || '') + ' ' + String(s.model || '')).toLowerCase().includes(mq)) return false;
        return true;
      })
      .sort((a, b) => Number(b.sessionTotalTokens || 0) - Number(a.sessionTotalTokens || 0) || Number(b.lastActiveMs || 0) - Number(a.lastActiveMs || 0));
  }

  function filteredCalls() {
    const list = usg.telemetry?.recentRequests || [];
    const q = usg.callsSearch.trim().toLowerCase();
    return list.filter(c => {
      const isErr = c.outcomeStatus === 'error' || Boolean(c.error);
      if (usg.callsStatus === 'ok' && isErr) return false;
      if (usg.callsStatus === 'err' && !isErr) return false;
      if (q) {
        const hay = [c.sessionTitle, c.sessionId, c.modelLabel, c.callId, c.error, c.source, c.agentRole].join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function csvCell(v) {
    const s = v == null ? '' : String(v);
    return /[",\r\n]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s;
  }

  function exportCsv() {
    const stamp = new Date().toISOString().slice(0, 10);
    const lines = [];
    let suffix = usg.tab;

    if (usg.tab === 'accounts' && usg.attribution?.accounts) {
      lines.push(['账号', '状态', '总 Token', '请求数', '参考费用 (USD)', '最近调用'].map(csvCell).join(','));
      for (const a of usg.attribution.accounts) {
        const acc = findAccount(a.accountId) || a;
        lines.push([
          displayEmail(acc),
          a.isActive ? '当前' : '',
          a.totalTokens || 0,
          a.requests || 0,
          a.costUSD != null ? a.costUSD : '',
          a.lastCallAt ? fmt.date(a.lastCallAt) : ''
        ].map(csvCell).join(','));
      }
      const un = usg.attribution.unattributed;
      if (un && (un.totalTokens || un.requests)) {
        lines.push(['未归属', '历史', un.totalTokens || 0, un.requests || 0, un.costUSD != null ? un.costUSD : '', ''].map(csvCell).join(','));
      }
    } else if (usg.tab === 'sessions' && usg.sessionsData) {
      lines.push(['会话标题', '会话 ID', '工作目录', '模型', '累计 Token', '步数', '最近活动'].map(csvCell).join(','));
      for (const s of filteredSessions()) {
        lines.push([
          s.title || s.parentTitle || s.shortId || '',
          s.sessionId || '',
          s.cwd || '',
          s.modelLabel || s.model || '',
          s.sessionTotalTokens || 0,
          s.stepCount || 0,
          fmt.date(s.lastActiveAt || s.lastActiveMs)
        ].map(csvCell).join(','));
      }
    } else if (usg.tab === 'calls' && usg.telemetry) {
      lines.push(['时间', '会话标题', '模型', '状态', '总 Token', '输入 Token', '缓存读取', '输出 Token', '首字延迟(s)', '速度(tok/s)', '参考费用(USD)', '调用 ID'].map(csvCell).join(','));
      for (const c of filteredCalls()) {
        const isErr = c.outcomeStatus === 'error' || Boolean(c.error);
        lines.push([
          fmt.date(c.timestamp || c.createdAt),
          c.sessionTitle || c.sessionId || '',
          c.modelLabel || '',
          isErr ? '异常' : '正常',
          c.totalTokens || 0,
          c.inputTokens || 0,
          c.cacheReadTokens || 0,
          c.outputTokens || 0,
          c.ttftSec != null ? c.ttftSec : '',
          c.tps != null ? c.tps : '',
          c.costUSD != null ? c.costUSD : '',
          c.callId || ''
        ].map(csvCell).join(','));
      }
    } else {
      suffix = 'models';
      const models = usg.usage?.topModels || [];
      if (!models.length && !(usg.usage?.daily || []).length) {
        toast('当前范围内暂无可导出的用量数据。', 'info');
        return;
      }
      lines.push(['模型', '总 Token', '新输入', '缓存读取', '输出', '步数'].map(csvCell).join(','));
      for (const m of models) {
        lines.push([
          m.label || '未知模型',
          m.totalTokens || 0,
          m.inputTokens || 0,
          m.cacheTokens || 0,
          m.outputTokens || 0,
          m.steps || 0
        ].map(csvCell).join(','));
      }
      const daily = usg.usage?.daily || [];
      if (daily.length) {
        lines.push('');
        lines.push(['日期', '总 Token', '步数', '参考费用 (USD)'].map(csvCell).join(','));
        for (const d of daily) {
          lines.push([d.date || '', d.totalTokens || 0, d.steps || 0, d.costUSD != null ? d.costUSD : ''].map(csvCell).join(','));
        }
      }
    }

    if (lines.length <= 1) {
      toast('当前视图下没有可导出的记录。', 'info');
      return;
    }
    const filename = 'agy-usage-' + usg.period + '-' + suffix + '-' + stamp + '.csv';
    downloadText(filename, '\uFEFF' + lines.join('\n') + '\n', 'text/csv;charset=utf-8');
    toast('已导出 ' + filename + '。', 'success');
  }

  function mount(root) {
    usg.root = root;
    root.innerHTML =
      '<header class="cx-page-head">' +
        '<div class="usg-head-meta">' +
          '<div class="cx-eyebrow bar">ANALYTICS · 用量与成本</div>' +
          '<h1>用量、归属与成本分析</h1>' +
          '<p data-subtitle><span class="cx-skel w60"></span></p>' +
        '</div>' +
        '<div class="cx-page-actions">' +
          segHtml(PERIODS, usg.period, 'data-usg-period', 'pill') +
          '<button id="usg-export-csv" class="cx-btn sm" type="button">' + icon('download') + '导出 CSV</button>' +
          '<button id="usg-refresh" class="cx-btn sm" type="button">' + icon('refresh') + '刷新</button>' +
        '</div>' +
      '</header>' +

      '<div class="usg-filters">' +
        '<select id="usg-source" class="cx-select sm" aria-label="来源筛选">' +
          '<option value="">全部来源</option>' +
          '<option value="cli">仅 CLI</option>' +
          '<option value="desktop">仅桌面端</option>' +
        '</select>' +
        '<div class="cx-search">' + icon('search') +
          '<input id="usg-model" class="cx-input sm" type="search" placeholder="按模型名称筛选…" autocomplete="off">' +
        '</div>' +
        '<button id="usg-clear-filters" class="cx-btn sm ghost" type="button" hidden>清除筛选</button>' +
        '<span id="usg-range-hint" class="usg-range-hint"></span>' +
      '</div>' +

      '<section id="usg-strip" class="cx-stat-strip" aria-label="核心用量指标">' +
        '<article class="cx-stat tone-primary"><span class="cx-stat-label">总 Token</span><span class="cx-stat-value"><span class="cx-skel h24 w60"></span></span><span class="cx-stat-sub">—</span></article>' +
        '<article class="cx-stat tone-ok"><span class="cx-stat-label">估算费用</span><span class="cx-stat-value"><span class="cx-skel h24 w60"></span></span><span class="cx-stat-sub">—</span></article>' +
        '<article class="cx-stat tone-primary"><span class="cx-stat-label">请求步数与延迟</span><span class="cx-stat-value"><span class="cx-skel h24 w60"></span></span><span class="cx-stat-sub">—</span></article>' +
        '<article class="cx-stat tone-ok"><span class="cx-stat-label">缓存命中率</span><span class="cx-stat-value"><span class="cx-skel h24 w60"></span></span><span class="cx-stat-sub">—</span></article>' +
      '</section>' +

      '<section class="cx-section">' +
        '<div class="cx-section-head">' +
          '<div><span class="cx-eyebrow bar">THROUGHPUT</span><h2>每日消耗趋势与构成</h2><p id="usg-trend-meta">悬停或点击柱条查看当日明细。</p></div>' +
          segHtml(METRICS, usg.metric, 'data-usg-metric', 'sm') +
        '</div>' +
        '<div class="usg-chart-panel">' +
          '<div class="usg-chart-top">' +
            '<div id="usg-chart-readout" class="cx-readout">等待趋势数据…</div>' +
          '</div>' +
          '<div id="usg-chart-host"><div class="cx-empty sm">正在读取趋势数据…</div></div>' +
          '<div id="usg-breakdown-host" class="usg-breakdown" hidden></div>' +
        '</div>' +
      '</section>' +

      '<section class="cx-section">' +
        '<div id="usg-tabs-host"></div>' +
        '<div id="usg-tab-panel"></div>' +
      '</section>';

    const debouncedModel = debounce(() => {
      usg.model = (byId('usg-model')?.value || '').trim();
      syncFilterHint();
      void loadUsage(false);
      if (usg.tab === 'sessions') renderTabContent();
    }, 280);

    byId('usg-source').onchange = e => {
      usg.source = e.target.value;
      syncFilterHint();
      void loadUsage(false);
    };
    byId('usg-model').oninput = debouncedModel;
    byId('usg-clear-filters').onclick = () => {
      usg.source = '';
      usg.model = '';
      if (byId('usg-source')) byId('usg-source').value = '';
      if (byId('usg-model')) byId('usg-model').value = '';
      syncFilterHint();
      void loadUsage(false);
      if (usg.tab === 'sessions') renderTabContent();
    };
    byId('usg-export-csv').onclick = exportCsv;
    byId('usg-refresh').onclick = e => withBusy(e.currentTarget, () => refreshActive(true));

    root.addEventListener('click', e => {
      const pBtn = e.target.closest('[data-usg-period]');
      if (pBtn) {
        const next = pBtn.dataset.usgPeriod;
        if (next && next !== usg.period && PERIOD_NAME[next]) {
          usg.period = next;
          localStorage.setItem('agy-console-usage-period', next);
          setActiveIn(root, 'data-usg-period', next);
          setParams({ period: next });
          void loadUsage(false);
          if (usg.tab === 'accounts') void loadAttribution(true);
          else if (usg.tab === 'sessions') renderTabContent();
        }
        return;
      }
      const mBtn = e.target.closest('[data-usg-metric]');
      if (mBtn) {
        usg.metric = mBtn.dataset.usgMetric;
        setActiveIn(root, 'data-usg-metric', usg.metric);
        renderDailyChart();
        return;
      }
      const tBtn = e.target.closest('[data-usg-tab]');
      if (tBtn) {
        const next = tBtn.dataset.usgTab;
        if (TABS.includes(next)) switchTab(next, true);
        return;
      }
      const csBtn = e.target.closest('[data-usg-call-status]');
      if (csBtn) {
        usg.callsStatus = csBtn.dataset.usgCallStatus;
        setActiveIn(byId('usg-tab-panel'), 'data-usg-call-status', usg.callsStatus);
        renderCallsRows();
        return;
      }
      const callRow = e.target.closest('[data-usg-call-idx]');
      if (callRow) {
        const rows = filteredCalls();
        const call = rows[Number(callRow.dataset.usgCallIdx)];
        if (call) openCallDrawer(call);
      }
    });

    bus.on('mask', () => {
      if (state.page === 'usage' && usg.tab === 'accounts') renderTabContent();
    });
    bus.on('header:refresh', p => {
      if (p === 'usage') void refreshActive(true);
    });
    const onSessionsChanged = debounce(() => {
      if (state.page !== 'usage') return;
      if (usg.tab === 'sessions') void loadUsageSessions(false);
      else if (usg.tab === 'calls') void loadTelemetry(false);
    }, 1500);
    bus.on('sse:sessions-changed', onSessionsChanged);

    renderTabs();
  }

  async function refreshActive(force) {
    const jobs = [loadUsage(force), loadTelemetry(force)];
    if (usg.tab === 'accounts') jobs.push(loadAttribution(force));
    else if (usg.tab === 'sessions') jobs.push(loadUsageSessions(force));
    await Promise.all(jobs);
  }

  function syncFilterHint() {
    const clearBtn = byId('usg-clear-filters');
    if (clearBtn) clearBtn.hidden = !usg.source && !usg.model;
  }

  function switchTab(next, updateHash) {
    usg.tab = next;
    if (updateHash) setParams({ tab: next });
    renderTabs();
    renderTabContent();
    if (next === 'accounts' && (usg.attributionLoadedPeriod !== usg.period || (!usg.attribution && !usg.attributionFallback))) {
      void loadAttribution(false);
    } else if (next === 'sessions' && !usg.sessionsData) {
      void loadUsageSessions(false);
    } else if (next === 'calls' && !usg.telemetry) {
      void loadTelemetry(false);
    }
  }

  async function loadUsage(force) {
    const seq = ++usg.seq.usage;
    try {
      const qs = new URLSearchParams({ period: usg.period });
      if (usg.source) qs.set('source', usg.source);
      if (usg.model) qs.set('model', usg.model);
      if (force) qs.set('refresh', '1');
      const data = await api('/api/usage?' + qs.toString());
      if (seq !== usg.seq.usage) return;
      usg.usage = data;
      usg.usageError = null;
    } catch (err) {
      if (seq !== usg.seq.usage) return;
      if (err.code === 'MODEL_NOT_FOUND' || err.status === 404) {
        usg.usageError = { kind: 'not_found', message: err.message };
      } else {
        usg.usageError = { kind: 'error', message: err.message };
        toast(err.message, 'error');
      }
    }
    renderSummary();
    renderStats();
    renderDailyChart();
    renderBreakdown();
    renderTabs();
    if (usg.tab === 'models' || (usg.tab === 'accounts' && usg.attributionFallback)) {
      renderTabContent();
    }
  }

  async function loadAttribution(force) {
    if (!force && usg.attributionLoadedPeriod === usg.period && (usg.attribution || usg.attributionFallback)) {
      renderTabs();
      if (usg.tab === 'accounts') renderTabContent();
      return;
    }
    const seq = ++usg.seq.attr;
    try {
      const data = await api('/api/insights/attribution?period=' + encodeURIComponent(usg.period));
      if (seq !== usg.seq.attr) return;
      usg.attribution = data;
      usg.attributionFallback = false;
      usg.attributionLoadedPeriod = usg.period;
    } catch {
      if (seq !== usg.seq.attr) return;
      usg.attribution = null;
      usg.attributionFallback = true;
      usg.attributionLoadedPeriod = usg.period;
    }
    renderTabs();
    if (usg.tab === 'accounts') renderTabContent();
  }

  async function loadUsageSessions(force) {
    const seq = ++usg.seq.sess;
    try {
      const data = await api('/api/sessions' + (force ? '?refresh=1' : ''));
      if (seq !== usg.seq.sess) return;
      usg.sessionsData = data;
    } catch (err) {
      if (seq !== usg.seq.sess) return;
      toast(err.message, 'error');
    }
    renderTabs();
    if (usg.tab === 'sessions') renderTabContent();
  }

  async function loadTelemetry(force) {
    const seq = ++usg.seq.tele;
    try {
      const data = await api('/api/telemetry/live?window=10080' + (force ? '&refresh=1' : ''));
      if (seq !== usg.seq.tele) return;
      usg.telemetry = data;
    } catch (err) {
      if (seq !== usg.seq.tele) return;
      if (usg.tab === 'calls') toast(err.message, 'error');
    }
    renderStats();
    renderTabs();
    if (usg.tab === 'calls') renderTabContent();
  }

  function renderSummary() {
    const sub = $('[data-subtitle]', usg.root);
    const hint = byId('usg-range-hint');
    if (!sub) return;
    const pName = PERIOD_NAME[usg.period] || '当前时段';
    if (usg.usageError?.kind === 'not_found') {
      sub.textContent = pName + '未找到匹配「' + usg.model + '」的用量记录。';
      return;
    }
    if (usg.usageError?.kind === 'error' && !usg.usage) {
      sub.textContent = '暂时无法读取用量数据：' + usg.usageError.message;
      return;
    }
    const data = usg.usage;
    if (!data) return;
    const t = data.totals || {};
    const tot = Number(t.totalTokens || 0);
    const hit = cacheHitText(t.inputTokens, t.cacheTokens);
    const filterTag = [
      usg.source === 'cli' ? '仅 CLI' : usg.source === 'desktop' ? '仅桌面端' : '',
      usg.model ? '模型含「' + usg.model + '」' : ''
    ].filter(Boolean).join(' · ');
    if (tot <= 0) {
      sub.textContent = pName + (filterTag ? '（' + filterTag + '）' : '') + '暂无用量记录。';
    } else {
      const parts = [pName + '共消耗 ' + fmt.token(tot) + ' Token'];
      if (data.referenceCostUSD != null) parts.push('参考费用 ' + fmt.usd(data.referenceCostUSD));
      if (hit) parts.push('缓存命中率 ' + hit);
      sub.textContent = parts.join('，') + (filterTag ? '（筛选：' + filterTag + '）。' : '。');
    }
    if (hint) {
      hint.textContent = data.firstUseDate ? 'LEDGER SINCE ' + data.firstUseDate : '';
    }
  }

  function renderStats() {
    const strip = byId('usg-strip');
    if (!strip) return;
    if (usg.usageError?.kind === 'not_found') {
      strip.innerHTML =
        '<article class="cx-stat tone-primary"><span class="cx-stat-label">总 Token</span><strong class="cx-stat-value">0</strong><span class="cx-stat-sub">0 个活跃日 · 无匹配模型</span></article>' +
        '<article class="cx-stat tone-ok"><span class="cx-stat-label">估算费用</span><strong class="cx-stat-value">—</strong><span class="cx-stat-sub">当前筛选无计价数据</span></article>' +
        '<article class="cx-stat tone-primary"><span class="cx-stat-label">请求步数与延迟</span><strong class="cx-stat-value">0</strong><span class="cx-stat-sub">输入 0 · 输出 0</span></article>' +
        '<article class="cx-stat tone-warn"><span class="cx-stat-label">缓存命中率</span><strong class="cx-stat-value">—</strong><span class="cx-stat-sub">暂无缓存统计</span></article>';
      return;
    }
    const data = usg.usage;
    if (!data) return;
    const t = data.totals || {};
    const tot = Number(t.totalTokens || 0);
    const inp = Number(t.inputTokens || 0);
    const cap = Number(t.cacheTokens || 0);
    const out = Number(t.outputTokens || 0);
    const hitFrac = cacheHitRatio(inp, cap);
    const hitStr = hitFrac == null ? '—' : (hitFrac * 100).toFixed(1) + '%';
    const hitTone = hitFrac == null ? 'tone-warn' : hitFrac >= 0.5 ? 'tone-ok' : 'tone-warn';
    const costText = data.referenceCostUSD != null ? fmt.usd(data.referenceCostUSD) : '—';
    const costNote = data.referenceCostNote || '按公开标价估算，当前筛选无计价数据';

    const teleSum = usg.telemetry?.summary || {};
    const ttftPart = teleSum.avgTtftSec != null ? ' · 首字 ' + fmt.sec(teleSum.avgTtftSec) : '';
    const tpsPart = teleSum.avgTps != null ? ' · ' + Math.round(teleSum.avgTps) + ' tok/s' : '';
    const reqSub = '输入 ' + fmt.token(inp) + ' · 输出 ' + fmt.token(out) + tpsPart;

    strip.innerHTML =
      '<article class="cx-stat tone-primary">' +
        '<span class="cx-stat-label">总 Token</span>' +
        '<strong class="cx-stat-value">' + esc(fmt.token(tot)) + '</strong>' +
        '<span class="cx-stat-sub">' + esc(fmt.int(t.activeDays || 0)) + ' 个活跃日 · 新输入 ' + esc(fmt.token(inp)) + ' / 输出 ' + esc(fmt.token(out)) + '</span>' +
      '</article>' +
      '<article class="cx-stat tone-ok">' +
        '<span class="cx-stat-label">估算费用</span>' +
        '<strong class="cx-stat-value">' + esc(costText) + '</strong>' +
        '<span class="cx-stat-sub" title="' + esc(costNote) + '">' + esc(costNote) + '</span>' +
      '</article>' +
      '<article class="cx-stat tone-primary">' +
        '<span class="cx-stat-label">请求步数与延迟</span>' +
        '<strong class="cx-stat-value">' + esc(fmt.int(t.steps || 0)) + (ttftPart ? '<small>' + esc(ttftPart) + '</small>' : '<small>步</small>') + '</strong>' +
        '<span class="cx-stat-sub" title="' + esc(reqSub) + '">' + esc(reqSub) + '</span>' +
      '</article>' +
      '<article class="cx-stat ' + hitTone + '">' +
        '<span class="cx-stat-label">缓存命中率</span>' +
        '<strong class="cx-stat-value">' + esc(hitStr) + (cap > 0 ? '<small>' + esc(fmt.token(cap)) + '</small>' : '') + '</strong>' +
        '<span class="cx-stat-sub">' + (hitFrac != null ? '缓存读取占总输入的 ' + esc(hitStr) : '暂无输入与缓存数据') + '</span>' +
        (hitFrac != null
          ? '<div class="cx-meter ' + (hitFrac >= 0.5 ? '' : 'warn') + ' usg-stat-meter"><div class="cx-meter-track"><i style="width:' + clamp(hitFrac * 100, 0, 100).toFixed(1) + '%"></i></div></div>'
          : '') +
      '</article>';
  }

  function renderDailyChart() {
    const host = byId('usg-chart-host');
    const out = byId('usg-chart-readout');
    const meta = byId('usg-trend-meta');
    if (!host) return;
    if (usg.usageError?.kind === 'not_found') {
      mountThroughput(host, [], { readoutEl: out, height: 210, emptyText: '当前模型筛选条件下没有每日记录。' });
      if (meta) meta.textContent = '清空模型筛选后可查看完整趋势。';
      return;
    }
    const daily = usg.usage?.daily || [];
    const clipped = daily.length > 30 ? daily.slice(-30) : daily;
    if (meta) {
      meta.textContent = daily.length > 30
        ? '展示最近 30 个活跃日（共 ' + daily.length + ' 天），悬停或点击柱条查看当日明细。'
        : '悬停或点击柱条查看当日明细。';
    }
    const metric = usg.metric;
    const rows = clipped.map(d => {
      const value = metric === 'cost'
        ? (d.costUSD != null ? Number(d.costUSD) : 0)
        : metric === 'requests'
          ? Number(d.steps || 0)
          : Number(d.totalTokens || 0);
      return {
        label: String(d.date || '').length >= 10 ? String(d.date).slice(5) : String(d.date || ''),
        value,
        errorValue: 0,
        raw: d
      };
    });
    const format = metric === 'cost' ? v => fmt.usd(v) : metric === 'requests' ? v => fmt.int(v) : v => fmt.token(v);
    const totalSum = rows.reduce((s, r) => s + (Number(r.value) || 0), 0);
    const swatchCls = metric === 'cost' ? 'ok' : 'primary';
    const legendLabel = metric === 'cost' ? '区间参考费用' : metric === 'requests' ? '区间总步数' : '区间总 Token';
    const legend = '<span class="tp-legend-item"><i class="tp-swatch ' + swatchCls + '"></i>' + legendLabel + ' <b>' + esc(format(totalSum)) + '</b></span>' +
      '<span class="tp-legend-item">活跃天数 <b>' + esc(fmt.int(clipped.length)) + '</b></span>';
    const emptyText = metric === 'cost'
      ? '当前筛选条件下暂无按日计价数据。'
      : '当前时间范围内暂无按日记录。';

    mountThroughput(host, rows, {
      height: 210,
      format,
      legend,
      tone: metric === 'cost' ? 'ok' : 'primary',
      readoutEl: out,
      emptyText,
      readout: r => {
        const d = r.raw || {};
        const costPart = d.costUSD != null ? ' · 参考费用 ' + esc(fmt.usd(d.costUSD)) : '';
        return '<strong>' + esc(d.date || r.label) + '</strong> · ' +
          esc(fmt.token(d.totalTokens || 0)) + ' Token · ' +
          esc(fmt.int(d.steps || 0)) + ' 步' + costPart;
      },
      tooltip: r => {
        const d = r.raw || {};
        return '<b>' + esc(d.date || r.label) + '</b>' +
          '<div>Token：<b>' + esc(fmt.token(d.totalTokens || 0)) + '</b></div>' +
          '<div>请求步数：<b>' + esc(fmt.int(d.steps || 0)) + '</b></div>' +
          (d.costUSD != null ? '<div>参考费用：<b>' + esc(fmt.usd(d.costUSD)) + '</b></div>' : '');
      }
    });
  }

  function renderBreakdown() {
    const host = byId('usg-breakdown-host');
    if (!host) return;
    const t = usg.usage?.totals;
    if (!t || usg.usageError?.kind === 'not_found') {
      host.hidden = true;
      return;
    }
    const inp = Number(t.inputTokens || 0);
    const out = Number(t.outputTokens || 0);
    const cap = Number(t.cacheTokens || 0);
    const think = Number(t.thinkingTokens || t.reasoningTokens || 0);
    const parts = [
      { label: '新输入', value: inp, color: 'var(--primary-color)' },
      { label: '输出', value: out, color: 'var(--viz-success)' },
      { label: '缓存读取', value: cap, color: 'var(--amber-color)' }
    ];
    if (think > 0) parts.push({ label: '思考 Token', value: think, color: '#6366f1' });
    const sum = parts.reduce((s, p) => s + p.value, 0);
    if (sum <= 0) {
      host.hidden = true;
      return;
    }
    host.hidden = false;
    host.innerHTML =
      '<div class="usg-breakdown-head">' +
        '<span>Token 构成占比（输入 / 输出 / 缓存' + (think > 0 ? ' / 思考' : '') + '）</span>' +
        '<strong>合计 ' + esc(fmt.token(sum)) + '</strong>' +
      '</div>' +
      stackBarHtml(parts) +
      '<div class="cx-legend">' + parts.map(p => {
        const pct = (p.value / sum * 100).toFixed(1);
        return '<span><i style="background:' + esc(p.color) + '"></i>' + esc(p.label) + ' <b class="mono">' + esc(fmt.token(p.value)) + '</b> (' + pct + '%)</span>';
      }).join('') + '</div>';
  }

  function renderTabs() {
    const host = byId('usg-tabs-host');
    if (!host) return;
    const modelCount = usg.usageError?.kind === 'not_found' ? 0 : (usg.usage?.topModels?.length ?? null);
    const accCount = usg.attribution?.accounts
      ? usg.attribution.accounts.length
      : (usg.usage?.accounts?.length ?? null);
    const sessCount = usg.sessionsData ? filteredSessions().length : null;
    const callCount = usg.telemetry ? (usg.telemetry.recentRequests || []).length : null;
    const items = [
      { id: 'models', label: '按模型', count: modelCount },
      { id: 'accounts', label: '按账号归属', count: accCount },
      { id: 'sessions', label: '按会话', count: sessCount },
      { id: 'calls', label: '调用明细', count: callCount }
    ];
    host.innerHTML = tabsHtml(items, usg.tab, 'data-usg-tab');
  }

  function renderTabContent() {
    const panel = byId('usg-tab-panel');
    if (!panel) return;
    if (usg.tab === 'models') renderModelsTab(panel);
    else if (usg.tab === 'accounts') renderAccountsTab(panel);
    else if (usg.tab === 'sessions') renderSessionsTab(panel);
    else if (usg.tab === 'calls') renderCallsTab(panel);
  }

  function shareBarHtml(pct, muted = false) {
    const clamped = clamp(Number(pct) || 0, 0, 100);
    return '<div class="usg-share"><span class="usg-share-bar' + (muted ? ' muted-bar' : '') + '"><i style="width:' + clamped.toFixed(1) + '%"></i></span>' +
      '<span class="usg-share-pct num">' + clamped.toFixed(1) + '%</span></div>';
  }

  function renderModelsTab(panel) {
    if (usg.usageError?.kind === 'not_found') {
      panel.innerHTML = '<div class="cx-card"><div class="cx-empty"><strong>没有匹配的模型</strong>在当前时段内未找到名称包含「' + esc(usg.model) + '」的模型记录，可清空筛选词或扩大时段查看。</div></div>';
      return;
    }
    const data = usg.usage;
    if (!data) {
      panel.innerHTML = '<div class="cx-card pad"><span class="cx-skel h60"></span></div>';
      return;
    }
    const models = data.topModels || [];
    const total = Number(data.totals?.totalTokens || 0) || models.reduce((s, m) => s + Number(m.totalTokens || 0), 0);
    const rowsHtml = models.length
      ? models.map(m => {
          const share = total > 0 ? (Number(m.totalTokens || 0) / total) * 100 : 0;
          return '<tr>' +
            '<td><div class="cx-cell-title" title="' + esc(m.label) + '">' + esc(m.label || '未知模型') + '</div></td>' +
            '<td class="r mono num"><strong>' + esc(fmt.token(m.totalTokens)) + '</strong></td>' +
            '<td class="r mono num muted">' + esc(fmt.token(m.inputTokens)) + '</td>' +
            '<td class="r mono num muted">' + esc(fmt.token(m.cacheTokens)) + '</td>' +
            '<td class="r mono num muted">' + esc(fmt.token(m.outputTokens)) + '</td>' +
            '<td class="r mono num muted">' + esc(fmt.int(m.steps || 0)) + '</td>' +
            '<td class="r">' + shareBarHtml(share) + '</td>' +
          '</tr>';
        }).join('')
      : '<tr><td colspan="7"><div class="cx-empty sm"><strong>暂无模型消耗</strong>当前筛选范围内还没有记录到模型调用。</div></td></tr>';

    const sb = data.sourceBreakdown || { cli: 0, desktop: 0, legacyUnallocated: 0 };
    const sourceParts = [
      { label: 'agy CLI 终端', value: Number(sb.cli || 0), color: 'var(--primary-color)' },
      { label: 'Antigravity 桌面端', value: Number(sb.desktop || 0), color: 'var(--viz-success)' },
      { label: '历史未分来源', value: Number(sb.legacyUnallocated || 0), color: 'var(--text-quaternary)' }
    ];
    const sbTotal = sourceParts.reduce((s, p) => s + p.value, 0);
    const noteText = data.note || (data.firstUseDate ? '账本统计自 ' + data.firstUseDate + ' 起，与桌面端采用一致的记录口径。' : '');

    panel.innerHTML =
      '<div class="cx-grid main-side">' +
        '<div class="cx-card">' +
          '<div class="cx-card-head"><h3>模型消耗排行</h3><span class="faint mono">共 ' + esc(fmt.int(models.length)) + ' 个模型</span></div>' +
          '<div class="cx-card-body" style="padding-left:0;padding-right:0">' +
            '<div class="cx-table-wrap"><table class="cx-table">' +
              '<thead><tr><th>模型</th><th class="r">总 Token</th><th class="r">输入</th><th class="r">缓存读取</th><th class="r">输出</th><th class="r">步数</th><th class="r">占比</th></tr></thead>' +
              '<tbody>' + rowsHtml + '</tbody>' +
            '</table></div>' +
          '</div>' +
        '</div>' +
        '<div class="stack">' +
          '<div class="cx-card pad">' +
            '<div class="cx-eyebrow bar">SOURCE MIX</div>' +
            '<h3 class="usg-source-title">终端与桌面端占比</h3>' +
            stackBarHtml(sourceParts) +
            '<div class="usg-source-list">' +
              sourceParts.map(p => {
                const pct = sbTotal > 0 ? (p.value / sbTotal * 100).toFixed(1) : '0.0';
                return '<div class="usg-source-row">' +
                  '<span class="usg-source-name"><i class="usg-source-swatch" style="background:' + esc(p.color) + '"></i>' + esc(p.label) + '</span>' +
                  '<span class="usg-source-val num"><strong>' + esc(fmt.token(p.value)) + '</strong><span class="faint">' + pct + '%</span></span>' +
                '</div>';
              }).join('') +
            '</div>' +
          '</div>' +
          (noteText ? '<div class="cx-note">' + esc(noteText) + '</div>' : '') +
        '</div>' +
      '</div>';
  }

  function renderAccountsTab(panel) {
    if (!usg.attribution && !usg.attributionFallback) {
      panel.innerHTML = '<div class="cx-card pad"><span class="cx-skel h60"></span></div>';
      return;
    }

    if (usg.attribution) {
      const attr = usg.attribution;
      const accounts = Array.isArray(attr.accounts) ? attr.accounts : [];
      const unattr = attr.unattributed || { totalTokens: 0, requests: 0, costUSD: 0 };
      const sumTokens = accounts.reduce((s, a) => s + Number(a.totalTokens || 0), 0) + Number(unattr.totalTokens || 0);

      const parts = [];
      accounts.forEach((a, i) => {
        const val = Number(a.totalTokens || 0);
        if (val <= 0) return;
        const acc = findAccount(a.accountId) || a;
        parts.push({
          value: val,
          color: SERIES_COLORS[i % (SERIES_COLORS.length - 1)],
          label: displayEmail(acc)
        });
      });
      if (Number(unattr.totalTokens || 0) > 0) {
        parts.push({
          value: Number(unattr.totalTokens || 0),
          color: 'var(--text-quaternary)',
          label: '未归属历史调用'
        });
      }

      const legendHtml = parts.length
        ? '<div class="cx-legend">' + parts.map(p => {
            const pct = sumTokens > 0 ? (p.value / sumTokens * 100).toFixed(1) : '0.0';
            return '<span><i style="background:' + esc(p.color) + '"></i>' + esc(p.label) + ' · ' + pct + '%</span>';
          }).join('') + '</div>'
        : '';

      const rowsHtml = accounts.map(a => {
        const acc = findAccount(a.accountId) || a;
        const emailText = displayEmail(acc);
        const share = sumTokens > 0 ? (Number(a.totalTokens || 0) / sumTokens) * 100 : 0;
        const canOpen = Boolean(a.accountId);
        return '<tr' + (canOpen ? ' class="clickable" data-open-account="' + esc(a.accountId) + '"' : '') + '>' +
          '<td><div class="usg-acc-cell">' + avatarHtml({ email: acc.email || a.email, maskedEmail: acc.maskedEmail, isActive: a.isActive }, 'sm') +
            '<div class="usg-acc-meta"><span class="cx-cell-title">' + esc(emailText) + '</span>' +
            (a.isActive ? '<span class="cx-badge accent sm">当前</span>' : '') + '</div></div></td>' +
          '<td class="r mono num"><strong>' + esc(fmt.token(a.totalTokens)) + '</strong></td>' +
          '<td class="r mono num muted">' + esc(fmt.int(a.requests || 0)) + '</td>' +
          '<td class="r mono num muted">' + esc(a.costUSD != null ? fmt.usd(a.costUSD) : '—') + '</td>' +
          '<td class="muted" title="' + esc(a.lastCallAt ? fmt.date(a.lastCallAt) : '') + '">' + esc(a.lastCallAt ? fmt.rel(a.lastCallAt) : '暂无调用') + '</td>' +
          '<td class="r">' + shareBarHtml(share) + '</td>' +
        '</tr>';
      }).join('');

      const unattrShare = sumTokens > 0 ? (Number(unattr.totalTokens || 0) / sumTokens) * 100 : 0;
      const unattrRowHtml = (Number(unattr.totalTokens || 0) > 0 || Number(unattr.requests || 0) > 0)
        ? '<tr class="usg-unattr-row">' +
            '<td><div class="usg-acc-meta"><span class="cx-tag">未归属</span><span>历史 / 台账前调用</span></div></td>' +
            '<td class="r mono num"><strong>' + esc(fmt.token(unattr.totalTokens || 0)) + '</strong></td>' +
            '<td class="r mono num">' + esc(fmt.int(unattr.requests || 0)) + '</td>' +
            '<td class="r mono num">' + esc(unattr.costUSD != null ? fmt.usd(unattr.costUSD) : '—') + '</td>' +
            '<td class="faint">—</td>' +
            '<td class="r">' + shareBarHtml(unattrShare, true) + '</td>' +
          '</tr>'
        : '';

      const emptyRow = !rowsHtml && !unattrRowHtml
        ? '<tr><td colspan="6"><div class="cx-empty sm"><strong>暂无账号归属数据</strong>产生模型调用后，这里会按账号展示消耗占比。</div></td></tr>'
        : '';

      const ledgerNote = attr.ledgerSinceMs
        ? '使用台账自 ' + fmt.date(attr.ledgerSinceMs) + ' 起自动记录，此前的历史调用无法追溯归属；之后的切号与调用会自动归属到对应账号。'
        : '使用台账在发生切号与模型调用后会自动记录，此前的历史调用暂归入「未归属」统计。';

      panel.innerHTML =
        (parts.length
          ? '<div class="cx-card pad usg-attr-card">' +
              '<div class="row between wrap" style="margin-bottom:10px"><div><div class="cx-eyebrow bar">ATTRIBUTION</div><h3 class="usg-attr-title">' + esc(PERIOD_NAME[usg.period] || '当前时段') + '账号消耗归属分布</h3></div>' +
              '<span class="faint mono num">合计 ' + esc(fmt.token(sumTokens)) + ' Token</span></div>' +
              stackBarHtml(parts) + legendHtml +
            '</div>'
          : '') +
        '<div class="cx-card">' +
          '<div class="cx-card-head"><h3>按账号统计</h3><span class="faint">点击账号查看配额与调度详情</span></div>' +
          '<div class="cx-card-body" style="padding-left:0;padding-right:0">' +
            '<div class="cx-table-wrap"><table class="cx-table">' +
              '<thead><tr><th>账号</th><th class="r">总 Token</th><th class="r">请求数</th><th class="r">参考费用</th><th>最近调用</th><th class="r">占比</th></tr></thead>' +
              '<tbody>' + rowsHtml + unattrRowHtml + emptyRow + '</tbody>' +
            '</table></div>' +
          '</div>' +
        '</div>' +
        '<div class="cx-note usg-attr-note">' + esc(ledgerNote) + '</div>';
      return;
    }

    const fallbackAccounts = usg.usage?.accounts || [];
    const fallbackUnattr = Number(usg.usage?.unattributedTokens || 0);
    const total = fallbackAccounts.reduce((s, a) => s + Number(a.totalTokens || 0), 0) + fallbackUnattr;
    const rowsHtml = fallbackAccounts.map(a => {
      const matched = findAccount(a.email || a.accountScopeKey);
      const emailText = displayEmail(matched || a.email || a.accountScopeKey);
      const share = total > 0 ? (Number(a.totalTokens || 0) / total) * 100 : 0;
      const openAttr = matched?.accountId ? ' class="clickable" data-open-account="' + esc(matched.accountId) + '"' : '';
      return '<tr' + openAttr + '>' +
        '<td><div class="usg-acc-cell">' + avatarHtml(matched || { email: a.email, isActive: a.isActive }, 'sm') +
          '<div class="usg-acc-meta"><span class="cx-cell-title">' + esc(emailText) + '</span>' +
          (a.isActive ? '<span class="cx-badge accent sm">当前</span>' : '') + '</div></div></td>' +
        '<td class="r mono num"><strong>' + esc(fmt.token(a.totalTokens || 0)) + '</strong></td>' +
        '<td class="r">' + shareBarHtml(share) + '</td>' +
      '</tr>';
    }).join('');
    const unattrRow = fallbackUnattr > 0
      ? '<tr class="usg-unattr-row"><td><div class="usg-acc-meta"><span class="cx-tag">未归属</span><span>历史消耗</span></div></td>' +
        '<td class="r mono num"><strong>' + esc(fmt.token(fallbackUnattr)) + '</strong></td>' +
        '<td class="r">' + shareBarHtml(total > 0 ? (fallbackUnattr / total) * 100 : 0, true) + '</td></tr>'
      : '';

    panel.innerHTML =
      '<div class="cx-card">' +
        '<div class="cx-card-head"><h3>按账号统计</h3><span class="faint">账本汇总视图</span></div>' +
        '<div class="cx-card-body" style="padding-left:0;padding-right:0">' +
          '<div class="cx-table-wrap"><table class="cx-table">' +
            '<thead><tr><th>账号</th><th class="r">总 Token</th><th class="r">占比</th></tr></thead>' +
            '<tbody>' + (rowsHtml + unattrRow || '<tr><td colspan="3"><div class="cx-empty sm">暂无账号统计数据。</div></td></tr>') + '</tbody>' +
          '</table></div>' +
        '</div>' +
      '</div>' +
      '<div class="cx-note usg-attr-note">当前服务未启用独立归属台账，已回退显示基础账本中的账号汇总。</div>';
  }

  function renderSessionsTab(panel) {
    if (!usg.sessionsData) {
      panel.innerHTML = '<div class="cx-card pad"><span class="cx-skel h60"></span></div>';
      return;
    }
    const list = filteredSessions();
    const top = list.slice(0, 30);
    const maxTok = top.reduce((m, s) => Math.max(m, Number(s.sessionTotalTokens || 0)), 0);
    const rowsHtml = top.length
      ? top.map(s => {
          const title = s.title || s.parentTitle || (s.isSubagent ? '子代理会话 ' + (s.shortId || '') : '未命名会话 ' + (s.shortId || ''));
          const share = maxTok > 0 ? (Number(s.sessionTotalTokens || 0) / maxTok) * 100 : 0;
          return '<tr class="clickable" data-open-session="' + esc(s.sessionId) + '" data-source="' + esc(s.source || 'cli') + '">' +
            '<td>' +
              '<div class="cx-cell-title" title="' + esc(title) + '">' + (s.isSubagent ? '<span class="cx-tag" style="margin-right:6px">子代理</span>' : '') + esc(title) + '</div>' +
              '<div class="cx-cell-sub mono" title="' + esc(s.cwd || '') + '">' + esc(s.shortId || '') + (s.cwd ? ' · ' + esc(s.cwd) : '') + '</div>' +
            '</td>' +
            '<td><span class="ellipsis mono" style="display:block;max-width:170px">' + esc(s.modelLabel || s.model || '—') + '</span></td>' +
            '<td class="r"><div class="usg-share"><span class="usg-share-bar"><i style="width:' + clamp(share, 0, 100).toFixed(1) + '%"></i></span><strong class="mono num" style="min-width:58px;text-align:right">' + esc(fmt.token(s.sessionTotalTokens || 0)) + '</strong></div></td>' +
            '<td class="r mono num muted">' + esc(fmt.int(s.stepCount || 0)) + ' 步</td>' +
            '<td class="muted" title="' + esc(fmt.date(s.lastActiveAt || s.lastActiveMs)) + '">' + esc(fmt.rel(s.lastActiveAt || s.lastActiveMs)) + '</td>' +
          '</tr>';
        }).join('')
      : '<tr><td colspan="5"><div class="cx-empty sm"><strong>暂无会话记录</strong>' + esc(PERIOD_NAME[usg.period] || '当前时段') + '内没有活跃的 CLI 会话。</div></td></tr>';

    panel.innerHTML =
      '<div class="cx-card">' +
        '<div class="cx-card-head"><h3>会话用量排行</h3><span class="faint">按累计 Token 降序，点击打开会话检查抽屉</span></div>' +
        '<div class="cx-card-body" style="padding-left:0;padding-right:0">' +
          '<div class="cx-table-wrap"><table class="cx-table">' +
            '<thead><tr><th>标题与目录</th><th>模型</th><th class="r">累计 Token</th><th class="r">步数</th><th>最近活动</th></tr></thead>' +
            '<tbody>' + rowsHtml + '</tbody>' +
          '</table></div>' +
        '</div>' +
        (list.length > 0
          ? '<div class="cx-card-foot"><span class="faint mono">' + (list.length > 30 ? '显示前 30 个会话，共匹配 ' + list.length + ' 个' : '共 ' + list.length + ' 个会话') + '</span>' +
            '<button class="cx-btn sm ghost" type="button" data-route="sessions">前往会话页查看全部 →</button></div>'
          : '') +
      '</div>';
  }

  function renderCallsTab(panel) {
    if (!usg.telemetry) {
      panel.innerHTML = '<div class="cx-card pad"><span class="cx-skel h60"></span></div>';
      return;
    }
    panel.innerHTML =
      '<div class="usg-calls-bar">' +
        '<div class="cx-search">' + icon('search') +
          '<input id="usg-calls-search" class="cx-input sm" type="search" placeholder="搜索会话、模型、调用 ID 或报错…" value="' + esc(usg.callsSearch) + '" autocomplete="off">' +
        '</div>' +
        segHtml([{ id: 'all', label: '全部' }, { id: 'ok', label: '正常' }, { id: 'err', label: '异常' }], usg.callsStatus, 'data-usg-call-status', 'sm') +
        '<span id="usg-calls-count" class="usg-calls-count"></span>' +
      '</div>' +
      '<div class="cx-card">' +
        '<div class="cx-card-body" style="padding:0">' +
          '<div class="cx-table-wrap"><table class="cx-table">' +
            '<thead><tr><th>时间</th><th>所属会话与模型</th><th>状态</th><th class="r">Token / 缓存</th><th class="r">首字 / 速度</th><th class="r">费用</th></tr></thead>' +
            '<tbody id="usg-calls-body"></tbody>' +
          '</table></div>' +
        '</div>' +
      '</div>';

    const input = byId('usg-calls-search');
    if (input) {
      input.oninput = debounce(() => {
        usg.callsSearch = input.value;
        renderCallsRows();
      }, 150);
    }
    renderCallsRows();
  }

  function renderCallsRows() {
    const tbody = byId('usg-calls-body');
    const countEl = byId('usg-calls-count');
    if (!tbody) return;
    const all = usg.telemetry?.recentRequests || [];
    const rows = filteredCalls();
    if (countEl) countEl.textContent = '近 7 天记录 · 显示 ' + rows.length + ' / ' + all.length + ' 条';
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="6"><div class="cx-empty sm"><strong>暂无匹配的调用</strong>尝试切换状态筛选或清空搜索词。</div></td></tr>';
      return;
    }
    tbody.innerHTML = rows.map((c, idx) => {
      const isErr = c.outcomeStatus === 'error' || Boolean(c.error);
      const ts = c.timestamp || c.createdAt;
      const title = c.sessionTitle || (c.sessionId ? '会话 ' + c.sessionId.slice(0, 8) : '未命名会话');
      const cacheSub = c.cacheReadPct != null ? '缓存 ' + c.cacheReadPct + '%' : ('缓存 ' + fmt.token(c.cacheReadTokens || 0));
      const ttftText = c.ttftSec != null ? fmt.sec(c.ttftSec) : '—';
      const tpsText = c.tps != null ? fmt.tps(c.tps) : '—';
      return '<tr class="clickable" data-usg-call-idx="' + idx + '">' +
        '<td><div>' + esc(fmt.shortDate(ts)) + '</div><div class="cx-cell-sub mono num">' + esc(fmt.clock(ts)) + '</div></td>' +
        '<td>' +
          '<div class="cx-cell-title" title="' + esc(title) + '">' + esc(title) + '</div>' +
          '<div class="cx-cell-sub mono">' + esc(c.modelLabel || '未知模型') + (c.agentRole && c.agentRole !== 'main' ? ' · 子代理' : '') + '</div>' +
        '</td>' +
        '<td><span class="cx-badge dot ' + (isErr ? 'bad' : 'ok') + '">' + (isErr ? '异常' : '正常') + '</span></td>' +
        '<td class="r mono num"><div><strong>' + esc(fmt.token(c.totalTokens)) + '</strong></div><div class="cx-cell-sub">' + esc(cacheSub) + '</div></td>' +
        '<td class="r mono num"><div>' + esc(ttftText) + '</div><div class="cx-cell-sub">' + esc(tpsText) + '</div></td>' +
        '<td class="r mono num">' + esc(c.costUSD != null ? fmt.usd(c.costUSD) : '—') + '</td>' +
      '</tr>';
    }).join('');
  }

  function openCallDrawer(call) {
    const isErr = call.outcomeStatus === 'error' || Boolean(call.error);
    const ts = call.createdAt || call.timestamp;
    const sourceLabel = call.source === 'desktop' ? 'Antigravity 桌面端' : 'agy CLI 终端';
    const roleLabel = call.agentRole && call.agentRole !== 'main' ? '子代理 (' + call.agentRole + ')' : '主会话';
    const bodyHtml =
      '<div class="usg-drawer-strip">' +
        '<article class="cx-stat tone-primary"><span class="cx-stat-label">模型</span><strong class="cx-stat-value sm" title="' + esc(call.modelLabel || '') + '">' + esc(call.modelLabel || '未知模型') + '</strong></article>' +
        '<article class="cx-stat ' + (isErr ? 'tone-bad' : 'tone-ok') + '"><span class="cx-stat-label">调用状态</span><strong class="cx-stat-value sm">' + (isErr ? '异常' : '正常') + '</strong></article>' +
        '<article class="cx-stat tone-primary"><span class="cx-stat-label">总 Token</span><strong class="cx-stat-value sm">' + esc(fmt.token(call.totalTokens)) + '</strong><span class="cx-stat-sub">输入 ' + esc(fmt.token(call.inputTokens)) + ' · 输出 ' + esc(fmt.token(call.outputTokens)) + '</span></article>' +
        '<article class="cx-stat tone-ok"><span class="cx-stat-label">参考费用</span><strong class="cx-stat-value sm">' + esc(call.costUSD != null ? fmt.usd(call.costUSD) : '—') + '</strong><span class="cx-stat-sub">' + (call.tps != null ? esc(fmt.tps(call.tps)) : '无速度记录') + '</span></article>' +
      '</div>' +
      '<div class="cx-card pad"><dl class="cx-kv">' +
        '<dt>调用 ID</dt><dd><span class="usg-copy-inline"><code>' + esc(call.callId || '—') + '</code>' +
          (call.callId ? '<button type="button" class="cx-icon-btn sm" id="usg-copy-callid" title="复制调用 ID">' + icon('copy') + '</button>' : '') + '</span></dd>' +
        '<dt>发生时间</dt><dd class="mono num">' + esc(fmt.date(ts)) + '</dd>' +
        '<dt>来源与角色</dt><dd>' + esc(sourceLabel + ' · ' + roleLabel) + '</dd>' +
        '<dt>新输入 Token</dt><dd class="mono num">' + esc(fmt.int(call.inputTokens || 0)) + '</dd>' +
        '<dt>缓存读取</dt><dd class="mono num">' + esc(fmt.int(call.cacheReadTokens || 0)) + (call.cacheReadPct != null ? '（' + esc(call.cacheReadPct) + '%）' : '') + '</dd>' +
        '<dt>输出 Token</dt><dd class="mono num">' + esc(fmt.int(call.outputTokens || 0)) + '</dd>' +
        '<dt>首字延迟 (TTFT)</dt><dd class="mono num">' + esc(call.ttftSec != null ? fmt.sec(call.ttftSec) : '—') + '</dd>' +
        '<dt>流式 / 总耗时</dt><dd class="mono num">' + esc(call.streamingSec != null ? fmt.sec(call.streamingSec) : '—') + ' / ' + esc(call.durationSec != null ? fmt.sec(call.durationSec) : '—') + '</dd>' +
        '<dt>生成速度</dt><dd class="mono num">' + esc(call.tps != null ? fmt.tps(call.tps) : '—') + '</dd>' +
      '</dl></div>' +
      (call.error ? '<div class="stack tight"><div class="cx-eyebrow bar">ERROR DETAIL</div><pre class="usg-err-pre">' + esc(call.error) + '</pre></div>' : '');

    const footHtml =
      '<button type="button" class="cx-btn" id="usg-call-close">关闭</button>' +
      (call.sessionId ? '<button type="button" class="cx-btn primary" id="usg-call-open-session">打开所属会话</button>' : '');

    drawer.open({
      eyebrow: 'CALL INSPECTOR · ' + (call.modelLabel || '模型调用'),
      title: call.sessionTitle || (call.sessionId ? '会话 ' + call.sessionId.slice(0, 8) : '单次调用'),
      body: bodyHtml,
      foot: footHtml
    });

    const copyBtn = byId('usg-copy-callid');
    if (copyBtn) copyBtn.onclick = () => copyText(call.callId, '已复制调用 ID。');
    const closeBtn = byId('usg-call-close');
    if (closeBtn) closeBtn.onclick = () => drawer.close();
    const openBtn = byId('usg-call-open-session');
    if (openBtn) {
      openBtn.onclick = () => {
        if (hooks.openSession) hooks.openSession(call.sessionId, call.source || 'cli');
        else { drawer.close(); navigate('sessions', { id: call.sessionId }); }
      };
    }
  }

  registerCommands([
    { id: 'usg-models', title: '用量 · 按模型分析', hint: '洞察', run: () => navigate('usage', { tab: 'models' }) },
    { id: 'usg-accounts', title: '用量 · 按账号归属', hint: '洞察', run: () => navigate('usage', { tab: 'accounts' }) },
    { id: 'usg-calls', title: '用量 · 调用明细', hint: '洞察', run: () => navigate('usage', { tab: 'calls' }) }
  ]);

  definePage('usage', {
    title: '用量分析',
    group: '洞察',
    mount,
    show(params) {
      if (params?.period && PERIOD_NAME[params.period] && params.period !== usg.period) {
        usg.period = params.period;
        localStorage.setItem('agy-console-usage-period', usg.period);
      }
      setActiveIn(usg.root, 'data-usg-period', usg.period);
      if (params?.tab && TABS.includes(params.tab)) {
        usg.tab = params.tab;
      }
      renderTabs();
      renderTabContent();
      void loadUsage(false);
      if (!usg.telemetry) void loadTelemetry(false);
      if (usg.tab === 'accounts') void loadAttribution(false);
      else if (usg.tab === 'sessions') void loadUsageSessions(false);
    }
  });
})();

/* ---- cli-console-sessions.js ---- */
/* ==========================================================================
   会话管理与上下文检查页（Sessions & Inspector）
   ========================================================================== */
(() => {
  const PAGE_SIZE = 20;
  const UUID_RE = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
  const SOURCE_OPTIONS = [
    { id: 'all', label: '全部' },
    { id: 'cli', label: 'CLI' },
    { id: 'desktop', label: '桌面端' }
  ];
  const STATUS_OPTIONS = [
    { id: 'all', label: '全部' },
    { id: 'active', label: '运行中' },
    { id: 'idle', label: '空闲' },
    { id: 'stale', label: '已归档' }
  ];

  const ses = {
    root: null,
    data: null,
    search: '',
    source: 'all',
    status: 'all',
    role: 'all',
    sort: 'active',
    page: 1,
    seq: 0,
    openSessionId: ''
  };

  function statusMeta(status) {
    return ({
      active: { label: '运行中', tone: 'ok' },
      started: { label: '已启动', tone: 'info' },
      idle: { label: '空闲', tone: 'warn' },
      stale: { label: '已归档', tone: '' }
    })[status] || { label: '未知', tone: '' };
  }

  function statusBadgeHtml(status, compact = false) {
    const m = statusMeta(status);
    return '<span class="cx-badge dot ' + m.tone + (compact ? ' sm' : '') + '">' + esc(m.label) + '</span>';
  }

  function isRunning(s) {
    return s.status === 'active' || s.status === 'started';
  }

  function sessionSource(s) {
    return s?.source === 'desktop' ? 'desktop' : 'cli';
  }

  function sessionTitle(s) {
    if (s.title) return s.title;
    if (s.parentTitle) return s.parentTitle;
    if (s.isSubagent) return '子代理会话 ' + (s.shortId || '');
    return '未命名会话';
  }

  function ctxTone(pct) {
    if (pct >= 85) return 'bad';
    if (pct >= 65) return 'warn';
    return '';
  }

  function activePidForSession(s) {
    if (s?.pid) return s.pid;
    const procs = state.data.routing?.busy?.processes || [];
    const hit = procs.find(p => p?.session?.sessionId && p.session.sessionId === s?.sessionId);
    return hit?.pid || null;
  }

  function updateNavBadge() {
    const badge = byId('nav-badge-sessions');
    if (!badge) return;
    const count = Number(ses.data?.activeSessionCount || 0);
    badge.hidden = count <= 0;
    if (count > 0) badge.textContent = String(count);
  }

  function matchesCommonFilters(s) {
    if (ses.source !== 'all' && sessionSource(s) !== ses.source) return false;
    if (ses.role === 'main' && s.isSubagent) return false;
    if (ses.role === 'subagent' && !s.isSubagent) return false;
    const q = ses.search.trim().toLowerCase();
    if (q) {
      const hay = [s.sessionId, s.shortId, s.title, s.parentTitle, s.cwd, s.model, s.modelLabel].join(' ').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  }

  function matchesStatusFilter(s) {
    if (ses.status === 'all') return true;
    if (ses.status === 'active') return isRunning(s);
    return s.status === ses.status;
  }

  function sortSessions(list) {
    const out = [...list];
    if (ses.sort === 'context') {
      out.sort((a, b) => Number(b.contextUsedTokens || 0) - Number(a.contextUsedTokens || 0) || Number(b.lastActiveMs || 0) - Number(a.lastActiveMs || 0));
    } else if (ses.sort === 'steps') {
      out.sort((a, b) => Number(b.stepCount || 0) - Number(a.stepCount || 0) || Number(b.lastActiveMs || 0) - Number(a.lastActiveMs || 0));
    } else if (ses.sort === 'speed') {
      out.sort((a, b) => Number(b.speedTokPerSec || 0) - Number(a.speedTokPerSec || 0) || Number(b.lastActiveMs || 0) - Number(a.lastActiveMs || 0));
    } else {
      out.sort((a, b) => Number(b.lastActiveMs || 0) - Number(a.lastActiveMs || 0));
    }
    return out;
  }

  function mount(root) {
    ses.root = root;
    root.innerHTML =
      '<header class="cx-page-head">' +
        '<div class="ses-head-meta">' +
          '<div class="cx-eyebrow bar">SESSIONS · 会话与上下文</div>' +
          '<h1>会话管理与上下文检查</h1>' +
          '<p data-subtitle><span class="cx-skel w60"></span></p>' +
        '</div>' +
        '<div class="cx-page-actions">' +
          segHtml(SOURCE_OPTIONS, ses.source, 'data-ses-source', 'pill') +
          '<button id="ses-refresh" class="cx-btn sm" type="button">' + icon('refresh') + '刷新</button>' +
        '</div>' +
      '</header>' +

      '<div class="ses-toolbar">' +
        '<div class="cx-search">' + icon('search') +
          '<input id="ses-search" class="cx-input" type="search" placeholder="搜索标题、ID、目录或模型…" autocomplete="off">' +
        '</div>' +
        segHtml(STATUS_OPTIONS, ses.status, 'data-ses-status', 'sm') +
        '<div class="ses-toolbar-selects">' +
          '<select id="ses-role" class="cx-select sm" aria-label="角色筛选">' +
            '<option value="all">全部角色</option>' +
            '<option value="main">主会话</option>' +
            '<option value="subagent">子代理</option>' +
          '</select>' +
          '<select id="ses-sort" class="cx-select sm" aria-label="排序方式">' +
            '<option value="active">按最近活动</option>' +
            '<option value="context">按上下文占用</option>' +
            '<option value="steps">按步数</option>' +
            '<option value="speed">按速度</option>' +
          '</select>' +
        '</div>' +
      '</div>' +

      '<section id="ses-running-sec" class="cx-section" hidden>' +
        '<div class="cx-section-head"><div><span class="cx-eyebrow bar">LIVE SESSIONS</span><h2>运行中会话</h2><p id="ses-running-meta">点击卡片查看实时上下文、各轮消耗与导出选项。</p></div></div>' +
        '<div id="ses-running-grid" class="ses-run-grid"></div>' +
      '</section>' +

      '<section class="cx-section">' +
        '<div class="cx-section-head"><div><span class="cx-eyebrow bar">ARCHIVE</span><h2>全部会话</h2><p id="ses-list-meta">按条件筛选并检查会话上下文、导出或维护存档。</p></div></div>' +
        '<div class="cx-card">' +
          '<div class="cx-card-body" style="padding:0">' +
            '<div class="cx-table-wrap"><table class="cx-table">' +
              '<thead><tr><th>来源与会话目录</th><th>状态</th><th>模型</th><th class="r">步数 / Token</th><th>上下文占用</th><th>最近更新</th><th class="r">操作</th></tr></thead>' +
              '<tbody id="ses-body"><tr><td colspan="7"><div class="cx-empty sm">正在读取会话列表…</div></td></tr></tbody>' +
            '</table></div>' +
          '</div>' +
          '<div class="cx-card-foot">' +
            '<span id="ses-page-total" class="faint mono">—</span>' +
            '<div class="cx-pager">' +
              '<button id="ses-prev" class="cx-btn sm" type="button" disabled>上一页</button>' +
              '<span id="ses-page-no" class="num">1 / 1</span>' +
              '<button id="ses-next" class="cx-btn sm" type="button" disabled>下一页</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</section>';

    byId('ses-refresh').onclick = e => withBusy(e.currentTarget, () => loadSessions(true));
    byId('ses-search').oninput = debounce(e => {
      ses.search = e.target.value;
      ses.page = 1;
      renderAll();
    }, 160);
    byId('ses-role').onchange = e => {
      ses.role = e.target.value;
      ses.page = 1;
      renderAll();
    };
    byId('ses-sort').onchange = e => {
      ses.sort = e.target.value;
      ses.page = 1;
      renderAll();
    };
    byId('ses-prev').onclick = () => {
      if (ses.page > 1) { ses.page -= 1; renderTable(); }
    };
    byId('ses-next').onclick = () => {
      ses.page += 1;
      renderTable();
    };

    root.addEventListener('click', e => {
      const srcBtn = e.target.closest('[data-ses-source]');
      if (srcBtn) {
        ses.source = srcBtn.dataset.sesSource;
        ses.page = 1;
        setActiveIn(root, 'data-ses-source', ses.source);
        renderAll();
        return;
      }
      const stBtn = e.target.closest('[data-ses-status]');
      if (stBtn) {
        ses.status = stBtn.dataset.sesStatus;
        ses.page = 1;
        setActiveIn(root, 'data-ses-status', ses.status);
        renderAll();
        return;
      }
      const expBtn = e.target.closest('[data-ses-export]');
      if (expBtn) {
        e.stopPropagation();
        void exportSessionFile(expBtn.dataset.sesExport, 'md', {}, expBtn);
        return;
      }
      const maintBtn = e.target.closest('[data-ses-maint]');
      if (maintBtn) {
        e.stopPropagation();
        const act = maintBtn.dataset.sesMaint;
        const sid = maintBtn.dataset.sesId;
        void runSessionMaintenance(sid, act, act === 'clean', maintBtn);
        return;
      }
      const detBtn = e.target.closest('[data-ses-detail]');
      if (detBtn) {
        e.stopPropagation();
        void openSessionDrawer(detBtn.dataset.sesDetail, detBtn.dataset.source || 'cli');
        return;
      }
      const row = e.target.closest('[data-ses-row]');
      if (row) {
        void openSessionDrawer(row.dataset.sesRow, row.dataset.source || 'cli');
      }
    });

    root.addEventListener('keydown', e => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      const card = e.target.closest('.ses-run-card[data-open-session]');
      if (card) {
        e.preventDefault();
        void openSessionDrawer(card.dataset.openSession, card.dataset.source || 'cli');
      }
    });

    bus.on('header:refresh', p => {
      if (p === 'sessions') void loadSessions(true);
    });
    bus.on('data:routing', () => {
      if (state.page === 'sessions' && ses.data) renderRunning();
    });
    const onSessionsChanged = debounce(() => {
      if (state.page === 'sessions') void loadSessions(false);
    }, 1000);
    bus.on('sse:sessions-changed', onSessionsChanged);
  }

  async function loadSessions(force) {
    const seq = ++ses.seq;
    try {
      const res = await api('/api/sessions' + (force ? '?refresh=1' : ''));
      if (seq !== ses.seq) return;
      ses.data = res;
      updateNavBadge();
      renderAll();
    } catch (err) {
      if (seq !== ses.seq) return;
      toast(err.message, 'error');
      if (!ses.data) {
        const sub = $('[data-subtitle]', ses.root);
        if (sub) sub.textContent = '暂时无法读取会话列表：' + err.message;
        const tbody = byId('ses-body');
        if (tbody) tbody.innerHTML = '<tr><td colspan="7"><div class="cx-empty sm"><strong>读取失败</strong>' + esc(err.message) + '</div></td></tr>';
      }
    }
  }

  function renderAll() {
    renderSummary();
    renderRunning();
    renderTable();
  }

  function renderSummary() {
    const sub = $('[data-subtitle]', ses.root);
    if (!sub || !ses.data) return;
    const all = ses.data.sessions || [];
    const total = all.length;
    const running = Number(ses.data.activeSessionCount != null ? ses.data.activeSessionCount : all.filter(isRunning).length);
    const mainCount = all.filter(s => !s.isSubagent).length;
    const subCount = total - mainCount;
    if (total === 0) {
      sub.textContent = '还没有发现 CLI 会话。在终端运行 agy 开始对话后，这里会自动出现记录。';
      return;
    }
    const runPart = running > 0 ? '其中 ' + running + ' 个正在运行' : '目前没有正在运行的会话';
    sub.textContent = '共 ' + total + ' 个会话，' + runPart + '（主会话 ' + mainCount + ' 个，子代理 ' + subCount + ' 个）。';
  }

  function renderRunningCardContext(s) {
    if (Number.isFinite(s.contextPercent) && s.contextLimitTokens) {
      const pct = clamp(Number(s.contextPercent), 0, 100);
      const tone = ctxTone(pct);
      return '<div class="cx-meter ' + tone + '">' +
        '<div class="cx-meter-top"><span>上下文水位</span><strong>' + esc(s.contextPercent) + '%</strong></div>' +
        '<div class="cx-meter-track"><i style="width:' + pct.toFixed(1) + '%"></i></div>' +
        '<div class="cx-meter-sub"><span>' + esc(fmt.token(s.contextUsedTokens)) + ' / ' + esc(fmt.token(s.contextLimitTokens)) + '</span>' +
          '<span>' + (s.contextRemainingTokens != null ? '剩余 ' + esc(fmt.token(s.contextRemainingTokens)) : '') + '</span></div>' +
      '</div>';
    }
    if (s.contextUsedTokens != null) {
      return '<div class="cx-meter none">' +
        '<div class="cx-meter-top"><span>当前上下文</span><strong>' + esc(fmt.token(s.contextUsedTokens)) + '</strong></div>' +
        '<div class="cx-meter-track"><i style="width:0%"></i></div>' +
        '<div class="cx-meter-sub"><span>未设上下文上限</span><span></span></div>' +
      '</div>';
    }
    return '<div class="faint" style="font-size:12.5px">尚未产生上下文用量</div>';
  }

  function renderRunning() {
    const sec = byId('ses-running-sec');
    const grid = byId('ses-running-grid');
    const meta = byId('ses-running-meta');
    if (!sec || !grid || !ses.data) return;

    const allowRunning = ses.status === 'all' || ses.status === 'active';
    const running = allowRunning
      ? sortSessions((ses.data.sessions || []).filter(s => isRunning(s) && matchesCommonFilters(s)))
      : [];

    sec.hidden = running.length === 0;
    if (!running.length) {
      grid.innerHTML = '';
      return;
    }

    if (meta) {
      meta.textContent = running.length + ' 个会话正在活动，点击卡片或「检查会话」查看实时轮次与上下文构成。';
    }

    grid.innerHTML = running.map(s => {
      const title = sessionTitle(s);
      const src = sessionSource(s);
      const pid = activePidForSession(s);
      const started = s.status === 'started';
      const speedText = s.speedTokPerSec != null ? fmt.tps(s.speedTokPerSec) : '待生成';
      return '<article class="cx-card interactive ses-run-card" tabindex="0" data-open-session="' + esc(s.sessionId) + '" data-source="' + esc(src) + '">' +
        '<div class="ses-run-head">' +
          '<div class="ses-run-title-wrap">' +
            '<div class="ses-run-badges">' +
              '<span class="ses-live-pill' + (started ? ' started' : '') + '"><i></i>' + (started ? 'STARTED' : 'LIVE') + '</span>' +
              (pid ? '<span class="cx-tag">PID ' + esc(pid) + '</span>' : '') +
              (s.isSubagent ? '<span class="cx-tag">子代理</span>' : '') +
            '</div>' +
            '<div class="ses-run-title" title="' + esc(title) + '">' + esc(title) + '</div>' +
            '<div class="ses-run-meta">' +
              '<span class="cx-tag">' + esc(s.modelLabel || s.model || '未知模型') + '</span>' +
              (s.cwd ? '<span class="cx-tag ses-cwd-tag" title="' + esc(s.cwd) + '">' + esc(s.cwd) + '</span>' : '<span class="cx-tag">' + esc(s.shortId || '') + '</span>') +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="ses-run-body">' + renderRunningCardContext(s) + '</div>' +
        '<div class="ses-run-foot">' +
          '<span class="mono num">' + esc(speedText) + ' · ' + esc(fmt.int(s.stepCount || 0)) + ' 步 · ' + esc(fmt.rel(s.lastActiveAt || s.lastActiveMs)) + '</span>' +
          '<button class="cx-btn sm" type="button" data-ses-detail="' + esc(s.sessionId) + '" data-source="' + esc(src) + '">检查会话</button>' +
        '</div>' +
      '</article>';
    }).join('');
  }

  function renderTableContextCell(s) {
    if (Number.isFinite(s.contextPercent) && s.contextLimitTokens) {
      const pct = clamp(Number(s.contextPercent), 0, 100);
      const tone = ctxTone(pct);
      return '<div class="ses-ctx">' +
        '<div class="ses-ctx-top">' +
          '<span class="ses-ctx-bar ' + tone + '"><i style="width:' + pct.toFixed(1) + '%"></i></span>' +
          '<span class="ses-ctx-pct num ' + tone + '">' + esc(s.contextPercent) + '%</span>' +
        '</div>' +
        '<div class="cx-cell-sub mono num">' + esc(fmt.token(s.contextUsedTokens)) + ' / ' + esc(fmt.token(s.contextLimitTokens)) + '</div>' +
      '</div>';
    }
    if (s.contextUsedTokens != null) {
      return '<div class="mono num"><strong>' + esc(fmt.token(s.contextUsedTokens)) + '</strong></div><div class="cx-cell-sub">未设上限</div>';
    }
    return '<span class="faint">—</span>';
  }

  function renderTable() {
    const tbody = byId('ses-body');
    const totalEl = byId('ses-page-total');
    const pageNoEl = byId('ses-page-no');
    const prevBtn = byId('ses-prev');
    const nextBtn = byId('ses-next');
    const listMeta = byId('ses-list-meta');
    if (!tbody || !ses.data) return;

    const filtered = sortSessions((ses.data.sessions || []).filter(s => matchesCommonFilters(s) && matchesStatusFilter(s)));
    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    ses.page = clamp(ses.page, 1, totalPages);
    const slice = filtered.slice((ses.page - 1) * PAGE_SIZE, ses.page * PAGE_SIZE);

    if (totalEl) totalEl.textContent = '匹配 ' + filtered.length + ' 个会话';
    if (pageNoEl) pageNoEl.textContent = ses.page + ' / ' + totalPages;
    if (prevBtn) prevBtn.disabled = ses.page <= 1;
    if (nextBtn) nextBtn.disabled = ses.page >= totalPages;
    if (listMeta) {
      listMeta.textContent = filtered.length
        ? '点击任意行打开会话检查抽屉，也可直接导出 Markdown 或压缩清理存档。'
        : '当前筛选条件下没有会话。';
    }

    if (!slice.length) {
      tbody.innerHTML = '<tr><td colspan="7"><div class="cx-empty"><strong>没有符合条件的会话</strong>尝试切换来源/状态筛选或清空搜索关键词。</div></td></tr>';
      return;
    }

    tbody.innerHTML = slice.map(s => {
      const title = sessionTitle(s);
      const src = sessionSource(s);
      const srcTag = '<span class="cx-tag">' + (src === 'desktop' ? '桌面端' : 'CLI') + '</span>';
      const subTag = s.isSubagent ? '<span class="cx-tag" title="父会话 ' + esc(s.parentSessionId || '') + '">子代理</span>' : '';
      const subLine = '<code>' + esc(s.shortId || '') + '</code>' + (s.cwd ? ' · ' + esc(s.cwd) : '');
      const tokText = s.sessionTotalTokens != null ? fmt.token(s.sessionTotalTokens) + ' tok' : (s.speedTokPerSec != null ? fmt.tps(s.speedTokPerSec) : '—');
      const ts = s.lastActiveAt || s.lastActiveMs;
      const isUuid = UUID_RE.test(s.sessionId || '');
      return '<tr class="clickable" data-ses-row="' + esc(s.sessionId) + '" data-source="' + esc(src) + '">' +
        '<td>' +
          '<div class="ses-title-row">' + srcTag + subTag + '<span class="cx-cell-title" title="' + esc(title) + '">' + esc(title) + '</span></div>' +
          '<div class="cx-cell-sub mono" title="' + esc(s.cwd || s.sessionId) + '">' + subLine + '</div>' +
        '</td>' +
        '<td>' + statusBadgeHtml(s.status, true) + '</td>' +
        '<td><span class="ellipsis mono" style="display:block;max-width:160px" title="' + esc(s.modelLabel || s.model || '') + '">' + esc(s.modelLabel || s.model || '—') + '</span></td>' +
        '<td class="r mono num"><div>' + esc(fmt.int(s.stepCount || 0)) + ' 步</div><div class="cx-cell-sub">' + esc(tokText) + '</div></td>' +
        '<td>' + renderTableContextCell(s) + '</td>' +
        '<td><div>' + esc(fmt.rel(ts)) + '</div><div class="cx-cell-sub mono num">' + esc(fmt.date(ts)) + '</div></td>' +
        '<td class="r"><div class="ses-row-actions">' +
          '<button class="cx-btn sm ghost" type="button" data-ses-detail="' + esc(s.sessionId) + '" data-source="' + esc(src) + '">检查</button>' +
          '<button class="cx-btn sm" type="button" data-ses-export="' + esc(s.sessionId) + '" title="导出 Markdown">导出</button>' +
          (isUuid ? '<button class="cx-btn sm ghost" type="button" data-ses-maint="compact" data-ses-id="' + esc(s.sessionId) + '" title="预览并压缩上下文">压缩</button>' : '') +
          (isUuid ? '<button class="cx-btn sm danger" type="button" data-ses-maint="clean" data-ses-id="' + esc(s.sessionId) + '" title="预览并清理存档">清理</button>' : '') +
        '</div></td>' +
      '</tr>';
    }).join('');
  }

  async function exportSessionFile(sessionId, format = 'md', opts = {}, btn = null) {
    const run = async () => {
      try {
        const res = await post('/api/sessions/export', {
          sessionId,
          format,
          includeThinking: Boolean(opts.includeThinking),
          includeTools: Boolean(opts.includeTools)
        });
        const ext = res.format === 'html' ? 'html' : 'md';
        const mime = ext === 'html' ? 'text/html;charset=utf-8' : 'text/markdown;charset=utf-8';
        const filename = res.suggestedFilename || ('session-' + String(sessionId).slice(0, 8) + '.' + ext);
        downloadText(filename, res.content || '', mime);
        toast('已导出 ' + filename + '（共 ' + (res.exportedTurns || 0) + ' 轮）。', 'success');
      } catch (err) {
        toast(err.message, 'error');
      }
    };
    return btn ? withBusy(btn, run, '导出中…') : run();
  }

  async function runSessionMaintenance(sessionId, action, danger, btn = null) {
    const work = async () => {
      try {
        const preview = await post('/api/terminal/action', {
          kind: 'conversations',
          action,
          name: sessionId
        });
        const confirmed = await confirmAction({
          title: action === 'clean' ? '确认清理会话' : '确认压缩会话',
          message: action === 'clean'
            ? '清理将移除该会话的本地存档，操作不可撤销。请先核对下方预览内容：'
            : '将对该会话执行上下文压缩，请先核对下方预览内容：',
          detail: preview?.text || '（终端未返回预览输出）',
          confirmText: action === 'clean' ? '执行清理' : '执行压缩',
          danger
        });
        if (!confirmed) return;
        await post('/api/terminal/action', {
          kind: 'conversations',
          action,
          name: sessionId,
          apply: true
        });
        toast(action === 'clean' ? '会话已清理。' : '会话压缩已完成。', 'success');
        if (action === 'clean' && ses.openSessionId === sessionId) drawer.close();
        if (ses.root) void loadSessions(true);
      } catch (err) {
        toast(err.message, 'error');
      }
    };
    return btn ? withBusy(btn, work, '预览中…') : work();
  }

  function formatDurationChip(ms) {
    const val = Number(ms || 0);
    if (val <= 0) return '';
    if (val < 60000) return Math.max(1, Math.round(val / 1000)) + ' 秒';
    return fmt.dur(val);
  }

  async function openSessionDrawer(sessionId, source = 'cli') {
    const cleanId = String(sessionId || '').trim();
    if (!cleanId) return;
    const cleanSource = source === 'desktop' ? 'desktop' : 'cli';
    const cached = (ses.data?.sessions || []).find(s => s.sessionId === cleanId) || null;
    ses.openSessionId = cleanId;

    const tok = drawer.open({
      eyebrow: 'SESSION INSPECTOR · ' + cleanId.slice(0, 8),
      title: cached ? sessionTitle(cached) : cleanId.slice(0, 8),
      body: '<div class="stack"><span class="cx-skel h24 w60"></span><span class="cx-skel h60"></span><span class="cx-skel h60"></span></div>',
      foot: '<button type="button" class="cx-btn" id="ses-drawer-close">关闭</button>',
      wide: true,
      onClose() {
        ses.openSessionId = '';
        if (state.page === 'sessions' && state.params.id) {
          setParams({ id: '', source: '' });
        }
      }
    });
    const initClose = byId('ses-drawer-close');
    if (initClose) initClose.onclick = () => drawer.close();

    try {
      const det = await api('/api/sessions/detail?sessionId=' + encodeURIComponent(cleanId) + '&source=' + encodeURIComponent(cleanSource));
      if (drawer.current() !== tok) return;

      const title = det.titlePreview || det.parentTitle || cached?.title || cached?.parentTitle || det.shortId || cleanId.slice(0, 8);
      drawer.setTitle(title, 'SESSION INSPECTOR · ' + (det.shortId || cleanId.slice(0, 8)));

      const turns = Array.isArray(det.turns)
        ? det.turns
        : (Array.isArray(det.timeline?.turns) ? det.timeline.turns : []);

      const hasLimit = Number.isFinite(det.contextPercent) && det.contextLimitTokens;
      const ctxVal = hasLimit
        ? det.contextPercent + '%'
        : (det.contextUsedTokens != null ? fmt.token(det.contextUsedTokens) : '—');
      const ctxSub = hasLimit
        ? fmt.token(det.contextUsedTokens) + ' / ' + fmt.token(det.contextLimitTokens)
        : (det.contextUsedTokens != null ? '未设上下文上限' : '暂无上下文数据');
      const ctxStatTone = hasLimit
        ? (det.contextPercent >= 85 ? 'tone-bad' : det.contextPercent >= 65 ? 'tone-warn' : 'tone-ok')
        : 'tone-primary';
      const cacheVal = det.cacheHitRate != null ? det.cacheHitRate + '%' : '—';
      const speedSub = det.speedTokPerSec != null ? '生成速度 ' + fmt.tps(det.speedTokPerSec) : '暂无速度数据';
      const tokSub = (det.sessionInputTokens != null || det.sessionOutputTokens != null)
        ? '输入 ' + fmt.token(det.sessionInputTokens || 0) + ' · 输出 ' + fmt.token(det.sessionOutputTokens || 0)
        : (det.turnCount ? det.turnCount + ' 轮对话' : '会话累计消耗');
      const pid = activePidForSession(det);

      const chips = [];
      if (det.modelBreakdown?.length) {
        chips.push('模型分布：' + det.modelBreakdown.map(m => (m.modelLabel || m.modelKey) + ' ×' + (m.callCount || 0)).join(' / '));
      }
      if (det.timingSummary?.totalDurationMs) {
        chips.push('耗时 ' + formatDurationChip(det.timingSummary.totalDurationMs));
      }
      if (det.fileActivitySummary?.totalFiles) {
        chips.push('涉及文件 ' + det.fileActivitySummary.totalFiles + ' 个');
      }
      if (det.commandSummary?.totalCommands) {
        chips.push('执行命令 ' + det.commandSummary.totalCommands + ' 次');
      }
      if (det.agentFleetSummary?.subagentCount) {
        chips.push('子代理 ' + det.agentFleetSummary.subagentCount + ' 个');
      }

      const isUuid = UUID_RE.test(det.sessionId || '');

      const turnsHtml = turns.length
        ? turns.map(t => {
            const created = t.createdAt || t.created_at || t.timestamp;
            return '<tr>' +
              '<td class="mono num muted">#' + esc(t.turnIndex) + '</td>' +
              '<td><div class="ses-turn-preview" title="' + esc(t.preview || '') + '">' + esc(t.preview || '—') + '</div>' +
                '<div class="cx-cell-sub mono num">' + esc(fmt.date(created)) + '</div></td>' +
              '<td class="r mono num">' + esc(fmt.int(t.callCount || 0)) + '</td>' +
              '<td class="r mono num">' + esc(fmt.token(t.peakContextTokens || 0)) + '</td>' +
              '<td class="r mono num"><strong>' + esc(fmt.token(t.totalTokens || 0)) + '</strong></td>' +
              '<td class="r mono num muted">' + esc(fmt.token(t.cacheReadTokens || 0)) + '</td>' +
            '</tr>';
          }).join('')
        : '<tr><td colspan="6"><div class="cx-empty sm">暂无轮次记录。</div></td></tr>';

      const tokParts = [
        { label: '新输入', value: Number(det.sessionInputTokens || 0), color: 'var(--primary-color)' },
        { label: '输出', value: Number(det.sessionOutputTokens || 0), color: 'var(--viz-success)' },
        { label: '缓存读取', value: Number(det.sessionCacheReadTokens || 0), color: 'var(--amber-color)' }
      ].filter(p => p.value > 0);
      const tokPartsTotal = tokParts.reduce((s, p) => s + p.value, 0);

      const breakdownHtml =
        '<div class="stack">' +
          (tokPartsTotal > 0
            ? '<div class="cx-card pad">' +
                '<div class="cx-eyebrow bar" style="margin-bottom:8px">TOKEN BREAKDOWN</div>' +
                stackBarHtml(tokParts) +
                '<div class="ses-breakdown-list">' +
                  tokParts.map(p =>
                    '<div class="ses-breakdown-row">' +
                      '<span class="row"><i style="width:8px;height:8px;border-radius:2px;background:' + esc(p.color) + '"></i>' + esc(p.label) + '</span>' +
                      '<span class="mono num"><strong>' + esc(fmt.token(p.value)) + '</strong> <span class="faint">' + (p.value / tokPartsTotal * 100).toFixed(1) + '%</span></span>' +
                    '</div>'
                  ).join('') +
                '</div>' +
              '</div>'
            : '<div class="cx-note">当前会话暂无细分 Token 构成统计。</div>') +
          (det.modelBreakdown?.length
            ? '<div class="cx-card pad">' +
                '<div class="cx-eyebrow bar" style="margin-bottom:10px">MODEL USAGE</div>' +
                '<dl class="cx-kv">' +
                  det.modelBreakdown.map(mb =>
                    '<dt>' + esc(mb.modelLabel || mb.modelKey || '未知模型') + '</dt>' +
                    '<dd class="mono num">' + esc(fmt.int(mb.callCount || 0)) + ' 次调用' + (mb.totalTokens ? ' · ' + esc(fmt.token(mb.totalTokens)) : '') + '</dd>'
                  ).join('') +
                '</dl>' +
              '</div>'
            : '') +
        '</div>';

      const ctxBarHtml = hasLimit
        ? '<div class="cx-card pad"><div class="cx-meter lg ' + ctxTone(det.contextPercent) + '">' +
            '<div class="cx-meter-top"><span>当前上下文水位</span><strong>' + esc(det.contextPercent) + '%</strong></div>' +
            '<div class="cx-meter-track"><i style="width:' + clamp(Number(det.contextPercent), 0, 100).toFixed(1) + '%"></i></div>' +
            '<div class="cx-meter-sub"><span>已占用 ' + esc(fmt.token(det.contextUsedTokens)) + '</span><span>上限 ' + esc(fmt.token(det.contextLimitTokens)) + '</span></div>' +
          '</div></div>'
        : '';

      const bodyHtml =
        '<div class="ses-det-id">' +
          '<div class="ses-det-id-row">' +
            '<span class="ses-det-id-label">会话 ID</span>' +
            '<code class="ses-det-id-val">' + esc(det.sessionId) + '</code>' +
            (pid ? '<span class="cx-tag">PID ' + esc(pid) + '</span>' : '') +
            statusBadgeHtml(det.status || cached?.status || 'stale', true) +
            '<button type="button" class="cx-icon-btn sm" id="ses-copy-id" title="复制会话 ID">' + icon('copy') + '</button>' +
          '</div>' +
          (det.cwd
            ? '<div class="ses-det-id-row">' +
                '<span class="ses-det-id-label">工作目录</span>' +
                '<code class="ses-det-id-val">' + esc(det.cwd) + '</code>' +
                '<button type="button" class="cx-icon-btn sm" id="ses-copy-cwd" title="复制工作目录">' + icon('copy') + '</button>' +
              '</div>'
            : '') +
        '</div>' +

        '<div class="ses-det-strip">' +
          '<article class="cx-stat tone-primary"><span class="cx-stat-label">当前模型</span><strong class="cx-stat-value sm" title="' + esc(det.modelLabel || det.model || '') + '">' + esc(det.modelLabel || det.model || '未知') + '</strong><span class="cx-stat-sub">' + (det.lastActiveAt ? '活跃于 ' + esc(fmt.rel(det.lastActiveAt)) : '本地记录') + '</span></article>' +
          '<article class="cx-stat ' + ctxStatTone + '"><span class="cx-stat-label">当前上下文</span><strong class="cx-stat-value sm">' + esc(ctxVal) + '</strong><span class="cx-stat-sub">' + esc(ctxSub) + '</span></article>' +
          '<article class="cx-stat tone-primary"><span class="cx-stat-label">累计 Token</span><strong class="cx-stat-value sm">' + esc(fmt.token(det.sessionTotalTokens || 0)) + '</strong><span class="cx-stat-sub">' + esc(tokSub) + '</span></article>' +
          '<article class="cx-stat tone-ok"><span class="cx-stat-label">缓存命中与速度</span><strong class="cx-stat-value sm">' + esc(cacheVal) + '</strong><span class="cx-stat-sub">' + esc(speedSub) + '</span></article>' +
        '</div>' +

        ctxBarHtml +

        (chips.length ? '<div class="ses-chips">' + chips.map(c => '<span class="cx-tag">' + esc(c) + '</span>').join('') + '</div>' : '') +

        '<div class="cx-card flat pad"><div class="ses-action-bar">' +
          '<div class="ses-action-group">' +
            (det.hasTranscript
              ? '<button type="button" id="ses-exp-md" class="cx-btn sm primary">' + icon('download') + '导出 Markdown</button>' +
                '<button type="button" id="ses-exp-html" class="cx-btn sm">导出 HTML</button>' +
                '<label class="cx-check"><input type="checkbox" id="ses-inc-think"> 含思考</label>' +
                '<label class="cx-check"><input type="checkbox" id="ses-inc-tools"> 含工具</label>'
              : '<span class="faint">未找到本地记录文件（transcript.jsonl），暂不支持导出。</span>') +
          '</div>' +
          (isUuid
            ? '<div class="ses-action-group">' +
                '<button type="button" id="ses-act-compact" class="cx-btn sm">预览压缩</button>' +
                '<button type="button" id="ses-act-clean" class="cx-btn sm danger">预览清理</button>' +
              '</div>'
            : '') +
        '</div></div>' +

        tabsHtml([{ id: 'turns', label: '对话轮次', count: turns.length }, { id: 'breakdown', label: 'Token 与模型分布' }], 'turns', 'data-ses-ins-tab') +

        '<div id="ses-ins-turns" class="cx-card">' +
          '<div class="cx-card-body" style="padding:0">' +
            '<div class="cx-table-wrap"><table class="cx-table">' +
              '<thead><tr><th>轮次</th><th>用户输入摘要</th><th class="r">调用</th><th class="r">峰值上下文</th><th class="r">总 Token</th><th class="r">缓存读</th></tr></thead>' +
              '<tbody>' + turnsHtml + '</tbody>' +
            '</table></div>' +
          '</div>' +
        '</div>' +
        '<div id="ses-ins-breakdown" hidden>' + breakdownHtml + '</div>';

      drawer.setBody(bodyHtml);

      const dBody = drawer.body();
      dBody.onclick = e => {
        const t = e.target.closest('[data-ses-ins-tab]');
        if (!t) return;
        const next = t.dataset.sesInsTab;
        setActiveIn(dBody, 'data-ses-ins-tab', next);
        const turnsPane = byId('ses-ins-turns');
        const bdPane = byId('ses-ins-breakdown');
        if (turnsPane) turnsPane.hidden = next !== 'turns';
        if (bdPane) bdPane.hidden = next !== 'breakdown';
      };

      const copyIdBtn = byId('ses-copy-id');
      if (copyIdBtn) copyIdBtn.onclick = () => copyText(det.sessionId, '已复制会话 ID。');
      const copyCwdBtn = byId('ses-copy-cwd');
      if (copyCwdBtn) copyCwdBtn.onclick = () => copyText(det.cwd, '已复制工作目录。');

      const readExportOpts = () => ({
        includeThinking: Boolean(byId('ses-inc-think')?.checked),
        includeTools: Boolean(byId('ses-inc-tools')?.checked)
      });
      const expMdBtn = byId('ses-exp-md');
      if (expMdBtn) expMdBtn.onclick = () => void exportSessionFile(det.sessionId, 'md', readExportOpts(), expMdBtn);
      const expHtmlBtn = byId('ses-exp-html');
      if (expHtmlBtn) expHtmlBtn.onclick = () => void exportSessionFile(det.sessionId, 'html', readExportOpts(), expHtmlBtn);

      const compactBtn = byId('ses-act-compact');
      if (compactBtn) compactBtn.onclick = () => void runSessionMaintenance(det.sessionId, 'compact', false, compactBtn);
      const cleanBtn = byId('ses-act-clean');
      if (cleanBtn) cleanBtn.onclick = () => void runSessionMaintenance(det.sessionId, 'clean', true, cleanBtn);
    } catch (err) {
      if (drawer.current() !== tok) return;
      drawer.setTitle('读取失败', 'SESSION INSPECTOR');
      drawer.setBody('<div class="cx-note bad">' + esc(err.message) + '</div>');
    }
  }

  hooks.openSession = (sessionId, source = 'cli') => {
    void openSessionDrawer(sessionId, source);
  };

  registerCommands([
    { id: 'ses-refresh', title: '会话 · 刷新终端会话列表', hint: '洞察', run: () => { navigate('sessions'); void loadSessions(true); } }
  ]);

  definePage('sessions', {
    title: '会话监控',
    group: '洞察',
    mount,
    show(params) {
      void loadSessions(false);
      if (params?.id && params.id !== ses.openSessionId) {
        void openSessionDrawer(params.id, params.source || 'cli');
      }
    }
  });
})();

/* ---- cli-console-models.js ---- */
/* ==========================================================================
   模型目录与 settings.json 配置页（Config）
   ========================================================================== */
(() => {
  const WINDOW_PRESETS = ['128K', '200K', '256K', '512K', '1M'];
  const TABS = [
    { id: 'visual', label: '可视化配置' },
    { id: 'raw', label: 'JSON 源码' },
    { id: 'catalog', label: '模型与上下文目录' }
  ];
  const AGENT_MODE_LABELS = {
    '': '沿用默认',
    'accept-edits': 'accept-edits（自动接受编辑）',
    auto: 'auto（自动执行）',
    plan: 'plan（仅规划）'
  };

  const m = {
    root: null,
    tab: 'visual',
    doc: null,
    draftVisual: null,
    draftRaw: '',
    dirtyMode: null,
    diskChanged: false,
    modelsData: null,
    selectedModelId: '',
    modelQuery: '',
    modelVendor: '',
    lastSelfWriteAt: 0,
    lastSavedAt: null
  };

  function cloneVisual(v) {
    const out = JSON.parse(JSON.stringify(v || {
      model: '',
      agentMode: '',
      contextWindow: '',
      allowNonWorkspaceAccess: null,
      colorScheme: '',
      toolPermission: '',
      artifactReviewPolicy: '',
      trustedWorkspaces: [],
      statusLineConfigured: false,
      permissionAllowCount: 0
    }));
    if (!Array.isArray(out.trustedWorkspaces)) out.trustedWorkspaces = [];
    return out;
  }

  function formatBudgetSource(src) {
    if (!src || src === 'unknown') return '未设上限';
    if (String(src).startsWith('per_model_pref:')) return '单模型偏好';
    if (src === 'cli_settings_contextWindow') return '终端全局窗口';
    if (src === 'model_catalog') return '官方目录';
    return String(src);
  }

  function updateSubtitle() {
    const el = m.root?.querySelector('[data-subtitle]');
    if (!el) return;
    const v = m.doc?.visual || m.modelsData?.current;
    if (!v) {
      el.textContent = '正在读取 settings.json 配置。保存前支持 Unified Diff 预览，并自动生成回滚备份。';
      return;
    }
    const modelName = v.model || '沿用 agy 默认';
    const modeName = AGENT_MODE_LABELS[v.agentMode || ''] || v.agentMode;
    el.textContent = '默认模型：' + modelName + ' · 执行模式：' + modeName + '。支持行级差异预览、ETag 冲突保护与备份回滚。';
  }

  function syncFloatbar() {
    if (state.page !== 'models' || !m.dirtyMode) {
      floatbar.hide('models-save');
      return;
    }
    const label = m.dirtyMode === 'raw' ? 'JSON 源码存在未保存变更' : '可视化配置存在未保存变更';
    floatbar.show('models-save', {
      label,
      actions:
        '<button type="button" class="cx-btn sm" data-cfg-fb="diff">查看 Diff</button>' +
        '<button type="button" class="cx-btn sm primary" data-cfg-fb="save">直接保存</button>' +
        '<button type="button" class="cx-btn sm ghost" data-cfg-fb="discard">放弃修改</button>',
      bind(el) {
        el.onclick = e => {
          const btn = e.target.closest('[data-cfg-fb]');
          if (!btn) return;
          const act = btn.dataset.cfgFb;
          if (act === 'discard') discardDraft();
          else if (act === 'diff') void openDiffPreview(btn);
          else if (act === 'save') void saveDirect(btn);
        };
      }
    });
  }

  function renderDiskBanner() {
    const banner = byId('cfg-disk-banner');
    if (!banner) return;
    banner.hidden = !m.diskChanged;
  }

  function checkDirty(mode) {
    if (!m.doc) return;
    if (mode === 'raw') {
      m.dirtyMode = m.draftRaw === m.doc.rawText ? null : 'raw';
    } else {
      m.dirtyMode = JSON.stringify(m.draftVisual) === JSON.stringify(m.doc.visual) ? null : 'visual';
    }
    if (!m.dirtyMode) m.diskChanged = false;
    renderDiskBanner();
    renderHeaderMeta();
    renderRawStatus();
    syncFloatbar();
  }

  function discardDraft() {
    if (!m.doc) return;
    m.draftVisual = cloneVisual(m.doc.visual);
    m.draftRaw = m.doc.rawText || '{}\n';
    m.dirtyMode = null;
    m.diskChanged = false;
    renderDocFields();
    renderDiskBanner();
    syncFloatbar();
    toast('已放弃未保存的修改。', 'info');
  }

  function buildPayload(force = false) {
    if (m.dirtyMode === 'raw' || (m.dirtyMode === null && m.tab === 'raw')) {
      return { mode: 'raw', rawText: m.draftRaw, etag: m.doc?.etag, force: Boolean(force) };
    }
    return { mode: 'visual', visual: m.draftVisual || {}, etag: m.doc?.etag, force: Boolean(force) };
  }

  function validateRawIfNeeded() {
    if (m.dirtyMode !== 'raw' && m.tab !== 'raw') return true;
    try {
      const parsed = JSON.parse(m.draftRaw || '');
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        toast('顶层配置必须是 JSON 对象，请先修正语法。', 'error');
        return false;
      }
      return true;
    } catch (err) {
      toast('JSON 语法有误：' + err.message, 'error');
      return false;
    }
  }

  function renderHeaderMeta() {
    const pill = byId('cfg-etag-pill');
    const rb = byId('cfg-rollback');
    const d = m.doc;
    if (pill) {
      if (!d) {
        pill.className = 'cfg-etag-pill';
        pill.innerHTML = '<i></i>读取中…';
      } else {
        const cls = m.diskChanged ? ' conflict' : m.dirtyMode ? ' dirty' : '';
        const savedTxt = m.lastSavedAt ? ' · 已保存 ' + fmt.time(m.lastSavedAt) : '';
        pill.className = 'cfg-etag-pill' + cls;
        pill.innerHTML = '<i></i>ETag ' + esc(d.etag || '—') + esc(savedTxt);
      }
    }
    if (rb) {
      rb.disabled = !d?.hasBackup;
      rb.title = d?.hasBackup ? '恢复上次保存前的 .settings.json.bak 备份' : '尚无历史备份可回滚';
    }
  }

  function renderMetaBar() {
    renderHeaderMeta();
    const host = byId('cfg-meta-inline');
    if (!host) return;
    if (!m.doc) {
      host.innerHTML = '<span class="faint">正在读取 settings.json…</span>';
      return;
    }
    const d = m.doc;
    host.innerHTML =
      '<span class="faint">文件</span>' +
      '<code title="' + esc(d.settingsPath) + '">' + esc(d.settingsPath) + '</code>' +
      '<button type="button" class="cx-icon-btn sm" id="cfg-copy-path" title="复制配置文件路径" aria-label="复制配置文件路径">' + icon('copy') + '</button>' +
      (d.hasBackup ? '<span class="cx-badge ok sm">可回滚</span>' : '') +
      (d.visual?.statusLineConfigured ? '<span class="cx-badge info sm">状态栏已接入</span>' : '');
    const cp = byId('cfg-copy-path');
    if (cp) cp.onclick = () => void copyText(d.settingsPath, '配置文件路径已复制。');
  }

  function renderWsChips() {
    const host = byId('cfg-ws-chips');
    const countEl = byId('cfg-ws-count');
    if (!host) return;
    const list = m.draftVisual?.trustedWorkspaces || [];
    if (countEl) countEl.textContent = list.length + ' 个目录';
    if (!list.length) {
      host.innerHTML = '<span class="faint">暂未添加信任的工作区目录，进入新目录时 agy 会向你确认。</span>';
      return;
    }
    host.innerHTML = list.map((p, i) =>
      '<span class="cfg-ws-chip"><span class="mono" title="' + esc(p) + '">' + esc(p) + '</span>' +
      '<button type="button" data-cfg-rm-ws="' + i + '" aria-label="移除目录 ' + esc(p) + '">×</button></span>'
    ).join('');
  }

  function syncWindowPresetState() {
    const val = String(m.draftVisual?.contextWindow || '').trim().toUpperCase();
    for (const btn of $$('[data-cfg-win-preset]', m.root)) {
      btn.classList.toggle('active', btn.dataset.cfgWinPreset.toUpperCase() === val && val !== '');
    }
  }

  function syncEditorGutter() {
    const gutter = byId('cfg-raw-gutter');
    const editor = byId('cfg-raw-editor');
    const stats = byId('cfg-raw-stats');
    if (!gutter || !editor) return;
    const lines = String(editor.value || '').split('\n').length;
    if (gutter.dataset.lines !== String(lines)) {
      gutter.dataset.lines = String(lines);
      gutter.textContent = Array.from({ length: Math.max(1, lines) }, (_, i) => String(i + 1)).join('\n');
    }
    gutter.scrollTop = editor.scrollTop;
    if (stats) stats.textContent = lines + ' 行 · ' + editor.value.length + ' 字符';
  }

  function renderRawStatus() {
    const badge = byId('cfg-raw-badge');
    const errEl = byId('cfg-raw-err');
    const hintEl = byId('cfg-raw-cross-hint');
    if (!badge) return;
    if (hintEl) hintEl.hidden = m.dirtyMode !== 'visual';
    try {
      const parsed = JSON.parse(m.draftRaw || '{}');
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('顶层配置必须是 JSON 对象（例如 { ... }）');
      }
      badge.className = 'cx-badge ' + (m.dirtyMode === 'raw' ? 'warn' : 'ok');
      badge.textContent = m.dirtyMode === 'raw' ? 'JSON 有效 · 未保存' : 'JSON 语法正常';
      if (errEl) { errEl.hidden = true; errEl.textContent = ''; }
    } catch (err) {
      badge.className = 'cx-badge bad';
      badge.textContent = 'JSON 语法错误';
      if (errEl) { errEl.hidden = false; errEl.textContent = '语法检查未通过：' + err.message; }
    }
    syncEditorGutter();
  }

  function renderDocFields() {
    renderMetaBar();
    updateSubtitle();
    const v = m.draftVisual;
    if (!v) return;
    const setVal = (id, val) => { const el = byId(id); if (el && el.value !== val) el.value = val; };
    setVal('cfg-vis-model', v.model || '');
    setVal('cfg-vis-mode', v.agentMode || '');
    setVal('cfg-vis-window', v.contextWindow || '');
    setVal('cfg-vis-tool-perm', v.toolPermission || '');
    setVal('cfg-vis-review', v.artifactReviewPolicy || '');
    setVal('cfg-vis-non-ws', v.allowNonWorkspaceAccess === true ? 'yes' : v.allowNonWorkspaceAccess === false ? 'no' : '');
    setVal('cfg-vis-color-scheme', v.colorScheme || '');
    syncWindowPresetState();
    renderWsChips();
    const rawEl = byId('cfg-raw-editor');
    if (rawEl && rawEl.value !== m.draftRaw) rawEl.value = m.draftRaw;
    renderRawStatus();
  }

  async function loadConfigDoc(silent = false) {
    try {
      const doc = await api('/api/config/document');
      m.doc = doc;
      m.draftVisual = cloneVisual(doc.visual);
      m.draftRaw = doc.rawText || '{}\n';
      m.dirtyMode = null;
      m.diskChanged = false;
      renderDocFields();
      renderDiskBanner();
      syncFloatbar();
    } catch (err) {
      if (!silent) toast(err.message, 'error');
      const bar = byId('cfg-meta-inline');
      if (bar && !m.doc) bar.innerHTML = '<span class="cx-error-text">读取 settings.json 失败：' + esc(err.message) + '</span>';
    }
  }

  async function saveDirect(triggerBtn = null) {
    if (!m.doc || !validateRawIfNeeded()) return;
    await applyConfigChanges(false, triggerBtn, null);
  }

  async function openDiffPreview(triggerBtn = null) {
    if (!m.doc || !validateRawIfNeeded()) return;
    const work = async () => {
      try {
        const diff = await post('/api/config/diff', buildPayload(false));
        const keysHtml = (diff.changedKeys || []).length
          ? '<div class="cfg-diff-keys"><span>改动字段：</span>' + diff.changedKeys.map(k => '<span class="cx-tag mono">' + esc(k) + '</span>').join('') + '</div>'
          : '';
        const summaryHtml = diff.hasChanges
          ? '<div class="cfg-diff-summary"><span class="cx-badge ok">+' + esc(diff.added) + ' 行</span><span class="cx-badge bad">-' + esc(diff.removed) + ' 行</span>' +
              (diff.etagConflict ? '<span class="cx-badge warn">磁盘文件已被外部修改</span>' : '<span class="faint">保存前将自动写入 .settings.json.bak 备份</span>') +
            '</div>' + keysHtml
          : '<div class="cx-note">当前草稿与磁盘上的 <code>settings.json</code> 内容一致，没有需要写入的改动。</div>';
        const conflictNote = diff.etagConflict
          ? '<div class="cx-note warn">开始编辑后，磁盘上的 settings.json 已被外部修改。建议先重新读取最新文件；若确认以当前草稿为准，可选择强制覆盖保存。</div>'
          : '';
        const body =
          summaryHtml +
          conflictNote +
          diffHtml(diff.diffLines) +
          '<div class="cx-dialog-actions">' +
            '<button type="button" class="cx-btn" id="cfg-diff-back">返回编辑</button>' +
            (diff.etagConflict ? '<button type="button" class="cx-btn" id="cfg-diff-reload">重新读取磁盘</button>' : '') +
            (diff.hasChanges ? '<button type="button" class="cx-btn ' + (diff.etagConflict ? 'accent' : 'primary') + '" id="cfg-diff-apply">' + (diff.etagConflict ? '强制覆盖保存' : '确认保存生效') + '</button>' : '') +
          '</div>';
        const { el, close } = openDialog({ title: 'settings.json 变更差异预览', body, wide: true });
        $('#cfg-diff-back', el).onclick = close;
        const reloadBtn = $('#cfg-diff-reload', el);
        if (reloadBtn) {
          reloadBtn.onclick = () => { close(); void loadConfigDoc(false); };
        }
        const applyBtn = $('#cfg-diff-apply', el);
        if (applyBtn) {
          applyBtn.onclick = () => void applyConfigChanges(Boolean(diff.etagConflict), applyBtn, close);
        }
      } catch (err) {
        toast(err.message, 'error');
      }
    };
    if (triggerBtn) await withBusy(triggerBtn, work);
    else await work();
  }

  async function applyConfigChanges(force, btn, closeDlg) {
    const run = async () => {
      try {
        m.lastSelfWriteAt = Date.now();
        const saved = await post('/api/config/apply', buildPayload(force));
        m.doc = saved;
        m.draftVisual = cloneVisual(saved.visual);
        m.draftRaw = saved.rawText || '{}\n';
        m.dirtyMode = null;
        m.diskChanged = false;
        m.lastSavedAt = Date.now();
        renderDocFields();
        renderDiskBanner();
        syncFloatbar();
        if (closeDlg) closeDlg();
        void loadModels(false, true);
        toast('settings.json 已保存，并已生成回滚备份。', 'success');
      } catch (err) {
        if (err.status === 409 || err.code === 'CONFIG_CONFLICT') {
          toast(err.message || '磁盘配置已被外部修改，请先核对最新差异。', 'warn');
          if (closeDlg) closeDlg();
          void openDiffPreview();
          return;
        }
        toast(err.message, 'error');
      }
    };
    if (btn) await withBusy(btn, run, '保存中…');
    else await run();
  }

  async function rollbackConfig(btn) {
    if (!m.doc?.hasBackup) {
      toast('当前尚无可用的历史备份文件。', 'info');
      return;
    }
    const ok = await confirmAction({
      title: '历史备份回滚',
      message: '将使用上次保存前自动生成的 .settings.json.bak 恢复当前 settings.json，未保存草稿也会被重置。确认执行回滚？',
      confirmText: '确认回滚',
      danger: true
    });
    if (!ok) return;
    await withBusy(btn, async () => {
      try {
        m.lastSelfWriteAt = Date.now();
        const restored = await post('/api/config/rollback', {});
        m.doc = restored;
        m.draftVisual = cloneVisual(restored.visual);
        m.draftRaw = restored.rawText || '{}\n';
        m.dirtyMode = null;
        m.diskChanged = false;
        m.lastSavedAt = Date.now();
        renderDocFields();
        renderDiskBanner();
        syncFloatbar();
        void loadModels(false, true);
        toast('已回滚至上一版 settings.json 配置。', 'success');
      } catch (err) {
        toast(err.message, 'error');
      }
    }, '回滚中…');
  }

  /* ---------- 模型目录与单模型上下文偏好 ---------- */
  async function loadModels(force = false, silent = false) {
    try {
      m.modelsData = await api('/api/models' + (force ? '?refresh=1' : ''));
      populateModelDatalist();
      renderCatalog(true);
      updateSubtitle();
    } catch (err) {
      if (!silent) toast(err.message, 'error');
      const tbody = byId('cfg-models-body');
      if (tbody && !m.modelsData) {
        tbody.innerHTML = '<tr><td colspan="4"><div class="cx-empty sm"><strong>读取模型目录失败</strong>' + esc(err.message) + '</div></td></tr>';
      }
    }
  }

  function populateModelDatalist() {
    const dl = byId('cfg-model-datalist');
    if (!dl || !m.modelsData) return;
    const models = m.modelsData.models || [];
    dl.innerHTML = models.map(item =>
      '<option value="' + esc(item.label) + '">' + esc(item.id) + '</option>'
    ).join('');
  }

  function syncContextForm(modelId) {
    const models = m.modelsData?.models || [];
    const hit = models.find(item => item.id === modelId);
    const modeEl = byId('cfg-ctx-mode');
    const limitEl = byId('cfg-ctx-limit');
    const sumEl = byId('cfg-ctx-summary');
    const clearBtn = byId('cfg-ctx-clear');
    if (!modeEl || !limitEl) return;
    if (!hit) {
      if (sumEl) sumEl.innerHTML = '请选择一个模型以查看或覆盖它的上下文上限。';
      limitEl.value = '';
      limitEl.disabled = modeEl.value !== 'fixed';
      if (clearBtn) clearBtn.disabled = true;
      return;
    }
    const pref = hit.contextPreference;
    modeEl.value = pref?.mode || 'fixed';
    limitEl.value = pref?.limitTokens ? String(pref.limitTokens) : '';
    limitEl.disabled = modeEl.value !== 'fixed';
    if (clearBtn) clearBtn.disabled = !pref;
    if (sumEl) {
      sumEl.innerHTML = '<strong>' + esc(hit.label) + '</strong> · 当前生效上限 <span class="mono num">' +
        esc(hit.contextLimitTokens ? fmt.token(hit.contextLimitTokens) : '未设上限') + '</span>（' +
        esc(formatBudgetSource(hit.contextLimitSource)) + '）';
    }
    syncCtxPresetState();
  }

  function syncCtxPresetState() {
    const mode = byId('cfg-ctx-mode')?.value;
    const val = String(byId('cfg-ctx-limit')?.value || '').trim().toUpperCase();
    for (const btn of $$('[data-cfg-ctx-preset]', m.root)) {
      btn.classList.toggle('active', mode === 'fixed' && btn.dataset.cfgCtxPreset.toUpperCase() === val && val !== '');
    }
  }

  function renderCatalog(syncForm = false) {
    const data = m.modelsData;
    const tbody = byId('cfg-models-body');
    const vendorSel = byId('cfg-model-vendor');
    const ctxSel = byId('cfg-ctx-model');
    if (!data || !tbody || !vendorSel || !ctxSel) return;

    const models = data.models || [];
    const cur = data.current || {};
    const vendors = [...new Set(models.map(item => item.vendor).filter(Boolean))].sort();
    const vSig = JSON.stringify(vendors);
    if (vSig !== vendorSel.dataset.sig) {
      vendorSel.dataset.sig = vSig;
      vendorSel.innerHTML = '<option value="">全部厂商</option>' + vendors.map(v => '<option value="' + esc(v) + '">' + esc(v) + '</option>').join('');
      vendorSel.value = vendors.includes(m.modelVendor) ? m.modelVendor : '';
      m.modelVendor = vendorSel.value;
    }

    const mSig = JSON.stringify(models.map(item => item.id));
    if (mSig !== ctxSel.dataset.sig) {
      ctxSel.dataset.sig = mSig;
      ctxSel.innerHTML = models.map(item => '<option value="' + esc(item.id) + '">' + esc(item.label) + ' (' + esc(item.id) + ')</option>').join('');
    }

    const matchedCur = models.find(item => item.label === cur.model || item.id === cur.model);
    const prevSelected = m.selectedModelId;
    if (!m.selectedModelId || !models.some(item => item.id === m.selectedModelId)) {
      m.selectedModelId = matchedCur?.id || models[0]?.id || '';
    }
    if (m.selectedModelId && (syncForm || prevSelected !== m.selectedModelId)) {
      ctxSel.value = m.selectedModelId;
      syncContextForm(m.selectedModelId);
    }

    const q = m.modelQuery.trim().toLowerCase();
    const filtered = models.filter(item =>
      (!m.modelVendor || item.vendor === m.modelVendor) &&
      (!q || (item.label + ' ' + item.id + ' ' + (item.vendor || '')).toLowerCase().includes(q))
    );
    setText('cfg-models-count', filtered.length + ' / ' + models.length + ' 个模型');
    if (!filtered.length) {
      tbody.innerHTML = '<tr><td colspan="4"><div class="cx-empty sm"><strong>没有匹配的模型</strong>试试清空搜索词或切换厂商筛选。</div></td></tr>';
      return;
    }
    tbody.innerHTML = filtered.map(item => {
      const isCur = cur.model && (cur.model === item.label || cur.model === item.id);
      const isSel = item.id === m.selectedModelId;
      const caps = [];
      if (item.contextPreference) caps.push('<span class="cx-badge info sm">已覆写上限</span>');
      if (item.tier) caps.push('<span class="cx-tag">' + esc(item.tier) + '</span>');
      if (item.pricing?.inputPerMillion != null) {
        caps.push('<span class="cx-tag">$' + esc(item.pricing.inputPerMillion) + ' / $' + esc(item.pricing.outputPerMillion ?? '—') + '</span>');
      }
      return '<tr class="clickable cfg-model-row' + (isSel ? ' selected' : '') + '" data-cfg-model-row="' + esc(item.id) + '">' +
        '<td>' +
          '<div class="cx-cell-title">' + esc(item.label) + (isCur ? ' <span class="cx-badge accent sm">默认</span>' : '') + '</div>' +
          '<div class="cx-cell-sub mono">' + esc(item.id) + '</div>' +
          (caps.length ? '<div class="cfg-model-tags">' + caps.join('') + '</div>' : '') +
        '</td>' +
        '<td><span class="cx-tag">' + esc(item.vendor || '其他') + '</span></td>' +
        '<td class="r mono num"><strong>' + esc(item.contextLimitTokens ? fmt.token(item.contextLimitTokens) : '—') + '</strong></td>' +
        '<td class="muted">' + esc(formatBudgetSource(item.contextLimitSource)) + '</td>' +
      '</tr>';
    }).join('');
  }

  function switchTab(nextTab, syncUrl = true) {
    const valid = TABS.some(t => t.id === nextTab) ? nextTab : 'visual';
    m.tab = valid;
    if (syncUrl) setParams({ tab: valid });
    setActiveIn(m.root, 'data-cfg-tab', valid);
    for (const pane of $$('[data-cfg-pane]', m.root)) {
      pane.hidden = pane.dataset.cfgPane !== valid;
    }
    if (valid === 'raw') renderRawStatus();
    if (valid === 'catalog' && !m.modelsData) void loadModels(false);
    syncFloatbar();
  }

  function mount(root) {
    m.root = root;
    root.innerHTML =
      '<header class="cx-page-head">' +
        '<div class="cfg-head-meta">' +
          '<div class="cx-eyebrow bar">CONFIG · 模型与配置文件</div>' +
          '<h1>模型目录与 settings.json 配置</h1>' +
          '<p data-subtitle>正在读取 settings.json 配置。保存前支持 Unified Diff 预览，并自动生成回滚备份。</p>' +
        '</div>' +
        '<div class="cx-page-actions">' +
          '<span id="cfg-etag-pill" class="cfg-etag-pill"><i></i>读取中…</span>' +
          '<button id="cfg-reload" class="cx-btn sm" type="button">' + icon('refresh') + '重新读取</button>' +
          '<button id="cfg-rollback" class="cx-btn sm danger" type="button" disabled>历史备份与回滚</button>' +
        '</div>' +
      '</header>' +

      '<div id="cfg-disk-banner" class="cx-note warn cfg-banner" hidden>' +
        '<span>磁盘上的 <code>settings.json</code> 已被外部修改，当前未保存的草稿可能与磁盘版本存在冲突。</span>' +
        '<div class="cfg-banner-actions">' +
          '<button type="button" class="cx-btn sm" id="cfg-banner-diff">查看 Diff</button>' +
          '<button type="button" class="cx-btn sm" id="cfg-banner-reload">重新读取最新文件</button>' +
        '</div>' +
      '</div>' +

      '<div class="cfg-toolbar">' +
        '<div id="cfg-meta-inline" class="cfg-meta-inline"><span class="faint">正在读取 settings.json…</span></div>' +
        segHtml(TABS, m.tab, 'data-cfg-tab', 'pill') +
      '</div>' +

      /* Tab 1: 可视化配置 */
      '<div data-cfg-pane="visual" class="stack loose">' +
        '<article class="cfg-section-card">' +
          '<div class="cfg-section-head">' +
            '<div class="cfg-section-title-group">' +
              '<span class="cfg-index-badge">01</span>' +
              '<div><h3>模型与执行模式</h3><p>控制新开 agy 会话的默认模型、代理模式与全局上下文窗口。</p></div>' +
            '</div>' +
          '</div>' +
          '<div class="cx-form-grid">' +
            '<div class="cx-field">' +
              '<label for="cfg-vis-model">默认模型 <span class="faint mono">model</span></label>' +
              '<input id="cfg-vis-model" class="cx-input" list="cfg-model-datalist" placeholder="留空则沿用 agy 默认模型" autocomplete="off">' +
              '<datalist id="cfg-model-datalist"></datalist>' +
              '<span class="cx-field-hint">新开 agy 会话时默认使用的模型，可输入名称或从可用目录挑选。</span>' +
            '</div>' +
            '<div class="cx-field">' +
              '<label for="cfg-vis-mode">执行模式 <span class="faint mono">agentMode</span></label>' +
              '<select id="cfg-vis-mode" class="cx-select">' +
                '<option value="">沿用默认</option>' +
                '<option value="accept-edits">accept-edits（自动接受文件编辑）</option>' +
                '<option value="auto">auto（自动执行编辑与命令）</option>' +
                '<option value="plan">plan（仅规划不直接改动）</option>' +
              '</select>' +
              '<span class="cx-field-hint">决定 agy 修改代码与运行终端命令时的自主程度。</span>' +
            '</div>' +
            '<div class="cx-field full">' +
              '<label for="cfg-vis-window">全局上下文窗口 <span class="faint mono">contextWindow</span></label>' +
              '<input id="cfg-vis-window" class="cx-input" placeholder="留空跟随模型默认，如 200K、256K、1M">' +
              '<div class="cfg-presets">' +
                WINDOW_PRESETS.map(p => '<button type="button" class="cfg-chip-btn" data-cfg-win-preset="' + p + '">' + p + '</button>').join('') +
                '<button type="button" class="cfg-chip-btn" data-cfg-win-clear="1">恢复默认</button>' +
              '</div>' +
              '<span class="cx-field-hint">覆盖终端默认的上下文窗口大小；在「模型与上下文目录」里单独设置的模型偏好优先级更高。</span>' +
            '</div>' +
          '</div>' +
        '</article>' +

        '<article class="cfg-section-card">' +
          '<div class="cfg-section-head">' +
            '<div class="cfg-section-title-group">' +
              '<span class="cfg-index-badge">02</span>' +
              '<div><h3>权限与行为边界</h3><p>配置工具审批、产物审核、工作区外路径访问及终端配色。</p></div>' +
            '</div>' +
          '</div>' +
          '<div class="cx-form-grid">' +
            '<div class="cx-field">' +
              '<label for="cfg-vis-tool-perm">工具权限策略 <span class="faint mono">toolPermission</span></label>' +
              '<select id="cfg-vis-tool-perm" class="cx-select">' +
                '<option value="">沿用默认</option>' +
                '<option value="default">default（按默认策略）</option>' +
                '<option value="ask">ask（执行前询问）</option>' +
                '<option value="always-proceed">always-proceed（自动放行）</option>' +
                '<option value="never">never（不调用工具）</option>' +
              '</select>' +
              '<span class="cx-field-hint">控制 agy 调用命令和工具前是否暂停等待确认。</span>' +
            '</div>' +
            '<div class="cx-field">' +
              '<label for="cfg-vis-review">产物审核策略 <span class="faint mono">artifactReviewPolicy</span></label>' +
              '<select id="cfg-vis-review" class="cx-select">' +
                '<option value="">沿用默认</option>' +
                '<option value="default">default（按默认策略）</option>' +
                '<option value="ask">ask（生成后等待审核）</option>' +
                '<option value="always-proceed">always-proceed（自动继续）</option>' +
                '<option value="never">never（跳过审核）</option>' +
              '</select>' +
              '<span class="cx-field-hint">控制实现计划等阶段性产物是否需要手动批准后再推进。</span>' +
            '</div>' +
            '<div class="cx-field">' +
              '<label for="cfg-vis-non-ws">允许工作区外访问 <span class="faint mono">allowNonWorkspaceAccess</span></label>' +
              '<select id="cfg-vis-non-ws" class="cx-select">' +
                '<option value="">沿用默认</option>' +
                '<option value="yes">允许 (true)</option>' +
                '<option value="no">不允许 (false)</option>' +
              '</select>' +
              '<span class="cx-field-hint">是否允许 agy 访问当前项目工作区目录之外的文件路径。</span>' +
            '</div>' +
            '<div class="cx-field">' +
              '<label for="cfg-vis-color-scheme">终端配色方案 <span class="faint mono">colorScheme</span></label>' +
              '<input id="cfg-vis-color-scheme" class="cx-input" placeholder="留空沿用终端默认，如 dark / solarized light">' +
              '<span class="cx-field-hint">指定 agy 终端内使用的配色名称，留空则自动跟随终端外观。</span>' +
            '</div>' +
          '</div>' +
        '</article>' +

        '<article class="cfg-section-card">' +
          '<div class="cfg-section-head">' +
            '<div class="cfg-section-title-group">' +
              '<span class="cfg-index-badge">03</span>' +
              '<div><h3>已信任的工作区目录</h3><p>加入白名单的目录启动 agy 时不再重复确认，最多保存 60 个目录。</p></div>' +
            '</div>' +
            '<span id="cfg-ws-count" class="cx-tag">0 个目录</span>' +
          '</div>' +
          '<div>' +
            '<div id="cfg-ws-chips" class="cfg-ws-chips"></div>' +
            '<div class="cfg-ws-add">' +
              '<input id="cfg-ws-input" class="cx-input" placeholder="输入目录绝对路径，例如 /data/my-project">' +
              '<button id="cfg-ws-add" class="cx-btn" type="button">' + icon('plus') + '添加目录</button>' +
            '</div>' +
          '</div>' +
        '</article>' +
      '</div>' +

      /* Tab 2: JSON 源码 */
      '<div data-cfg-pane="raw" hidden class="stack">' +
        '<div id="cfg-raw-cross-hint" class="cx-note warn" hidden>你在「可视化配置」中有未保存修改。若直接修改下方源码，保存时将以 JSON 源码为准。</div>' +
        '<article class="cfg-source-shell">' +
          '<div class="cfg-source-bar">' +
            '<div class="row wrap" style="gap:10px">' +
              '<span class="cx-eyebrow bar">SETTINGS.JSON</span>' +
              '<span id="cfg-raw-badge" class="cx-badge ok">JSON 语法正常</span>' +
            '</div>' +
            '<div class="row wrap">' +
              '<button id="cfg-raw-format" class="cx-btn sm" type="button">格式化 JSON</button>' +
              '<button id="cfg-raw-copy" class="cx-btn sm" type="button">' + icon('copy') + '复制源码</button>' +
              '<button id="cfg-raw-diff" class="cx-btn sm" type="button">查看 Diff</button>' +
            '</div>' +
          '</div>' +
          '<div class="cfg-editor-frame">' +
            '<div id="cfg-raw-gutter" class="cfg-editor-gutter" aria-hidden="true">1</div>' +
            '<textarea id="cfg-raw-editor" class="cfg-raw-editor" spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="settings.json JSON 源码"></textarea>' +
          '</div>' +
          '<div id="cfg-raw-err" class="cfg-raw-banner" role="alert" hidden></div>' +
          '<div class="cfg-source-foot">' +
            '<span>保存前自动执行 JSON 语法与 ETag 冲突校验，并写入 .settings.json.bak 回滚备份。</span>' +
            '<span id="cfg-raw-stats" class="mono">1 行 · 0 字符</span>' +
          '</div>' +
        '</article>' +
      '</div>' +

      /* Tab 3: 模型与上下文目录 */
      '<div data-cfg-pane="catalog" hidden>' +
        '<div class="cx-grid main-side">' +
          '<article class="cx-card">' +
            '<div class="cx-card-head">' +
              '<div><div class="cx-eyebrow bar">MODEL CATALOG</div><h3 style="margin-top:3px">可用模型目录</h3></div>' +
              '<div class="row">' +
                '<span id="cfg-models-count" class="faint mono" style="font-size:12px"></span>' +
                '<button id="cfg-models-refresh" class="cx-btn sm" type="button">' + icon('refresh') + '刷新目录</button>' +
              '</div>' +
            '</div>' +
            '<div class="cfg-catalog-toolbar">' +
              '<span class="cx-search">' + icon('search') + '<input id="cfg-model-search" class="cx-input sm" type="search" placeholder="搜索模型名称、标识或厂商…"></span>' +
              '<select id="cfg-model-vendor" class="cx-select sm" aria-label="按厂商筛选"><option value="">全部厂商</option></select>' +
            '</div>' +
            '<div class="cx-table-wrap">' +
              '<table class="cx-table">' +
                '<thead><tr><th>模型</th><th>厂商</th><th class="r">上下文上限</th><th>来源</th></tr></thead>' +
                '<tbody id="cfg-models-body"><tr><td colspan="4"><div class="cx-empty sm">正在读取可用模型目录…</div></td></tr></tbody>' +
              '</table>' +
            '</div>' +
          '</article>' +

          '<article class="cx-card">' +
            '<div class="cx-card-head"><div><div class="cx-eyebrow bar">CONTEXT VIEWER</div><h3 style="margin-top:3px">单模型上下文上限偏好</h3></div></div>' +
            '<div class="cx-card-body">' +
              '<form id="cfg-ctx-form" class="stack">' +
                '<p class="muted" style="font-size:13px">为单个模型覆写上下文窗口上限，状态栏与会话监控页会立即按此重新计算占比。点击左侧模型行快速切换。</p>' +
                '<div id="cfg-ctx-summary" class="cfg-ctx-summary">正在读取模型列表…</div>' +
                '<div class="cx-field">' +
                  '<label for="cfg-ctx-model">目标模型</label>' +
                  '<select id="cfg-ctx-model" class="cx-select"></select>' +
                '</div>' +
                '<div class="cx-field">' +
                  '<label for="cfg-ctx-mode">上限模式</label>' +
                  '<select id="cfg-ctx-mode" class="cx-select">' +
                    '<option value="fixed">固定上限</option>' +
                    '<option value="dynamic">跟随终端设置</option>' +
                    '<option value="default">默认 128K</option>' +
                  '</select>' +
                '</div>' +
                '<div class="cx-field">' +
                  '<label for="cfg-ctx-limit">上限值</label>' +
                  '<input id="cfg-ctx-limit" class="cx-input" placeholder="如 200K、512K、1M">' +
                  '<div class="cfg-presets">' +
                    WINDOW_PRESETS.map(p => '<button type="button" class="cfg-chip-btn" data-cfg-ctx-preset="' + p + '">' + p + '</button>').join('') +
                  '</div>' +
                '</div>' +
                '<div class="cx-form-actions" style="margin-top:4px">' +
                  '<button id="cfg-ctx-save" class="cx-btn primary" type="submit">保存偏好</button>' +
                  '<button id="cfg-ctx-clear" class="cx-btn danger" type="button">清除偏好</button>' +
                '</div>' +
              '</form>' +
            '</div>' +
          '</article>' +
        '</div>' +
      '</div>';

    /* 事件绑定 */
    root.addEventListener('click', e => {
      const tabBtn = e.target.closest('[data-cfg-tab]');
      if (tabBtn) { switchTab(tabBtn.dataset.cfgTab, true); return; }

      const winPreset = e.target.closest('[data-cfg-win-preset]');
      if (winPreset && m.draftVisual) {
        m.draftVisual.contextWindow = winPreset.dataset.cfgWinPreset;
        byId('cfg-vis-window').value = m.draftVisual.contextWindow;
        syncWindowPresetState();
        checkDirty('visual');
        return;
      }
      if (e.target.closest('[data-cfg-win-clear]') && m.draftVisual) {
        m.draftVisual.contextWindow = '';
        byId('cfg-vis-window').value = '';
        syncWindowPresetState();
        checkDirty('visual');
        return;
      }

      const rmWs = e.target.closest('[data-cfg-rm-ws]');
      if (rmWs && m.draftVisual) {
        const idx = Number(rmWs.dataset.cfgRmWs);
        m.draftVisual.trustedWorkspaces.splice(idx, 1);
        renderWsChips();
        checkDirty('visual');
        return;
      }

      const modelRow = e.target.closest('tr[data-cfg-model-row]');
      if (modelRow) {
        m.selectedModelId = modelRow.dataset.cfgModelRow;
        renderCatalog(true);
        return;
      }

      const ctxPreset = e.target.closest('[data-cfg-ctx-preset]');
      if (ctxPreset) {
        byId('cfg-ctx-mode').value = 'fixed';
        const inp = byId('cfg-ctx-limit');
        inp.disabled = false;
        inp.value = ctxPreset.dataset.cfgCtxPreset;
        syncCtxPresetState();
      }
    });

    byId('cfg-reload').onclick = async e => {
      const btn = e.currentTarget;
      if (m.dirtyMode) {
        const ok = await confirmAction({
          title: '放弃草稿并重新读取',
          message: '当前有未保存的配置修改，重新读取会用磁盘上的最新 settings.json 覆盖草稿。确认继续？',
          confirmText: '重新读取'
        });
        if (!ok) return;
      }
      await withBusy(btn, () => Promise.all([loadConfigDoc(false), loadModels(false, true)]));
      toast('已重新读取配置与模型目录。', 'info');
    };
    byId('cfg-rollback').onclick = e => void rollbackConfig(e.currentTarget);
    byId('cfg-banner-diff').onclick = e => void openDiffPreview(e.currentTarget);
    byId('cfg-banner-reload').onclick = () => void loadConfigDoc(false);

    const bindVisual = (id, key, transform = v => v) => {
      const el = byId(id);
      if (!el) return;
      const onChange = () => {
        if (!m.draftVisual) return;
        m.draftVisual[key] = transform(el.value);
        if (key === 'contextWindow') syncWindowPresetState();
        checkDirty('visual');
      };
      el.oninput = onChange;
      el.onchange = onChange;
    };
    bindVisual('cfg-vis-model', 'model', v => v.trim());
    bindVisual('cfg-vis-mode', 'agentMode');
    bindVisual('cfg-vis-window', 'contextWindow', v => v.trim());
    bindVisual('cfg-vis-tool-perm', 'toolPermission');
    bindVisual('cfg-vis-review', 'artifactReviewPolicy');
    bindVisual('cfg-vis-non-ws', 'allowNonWorkspaceAccess', v => v === 'yes' ? true : v === 'no' ? false : null);
    bindVisual('cfg-vis-color-scheme', 'colorScheme', v => v.trim());

    const addWorkspace = () => {
      const inp = byId('cfg-ws-input');
      const val = (inp.value || '').trim();
      if (!val || !m.draftVisual) return;
      if (!m.draftVisual.trustedWorkspaces.includes(val)) {
        m.draftVisual.trustedWorkspaces.push(val);
        renderWsChips();
        checkDirty('visual');
      }
      inp.value = '';
    };
    byId('cfg-ws-add').onclick = addWorkspace;
    byId('cfg-ws-input').onkeydown = e => {
      if (e.key === 'Enter') { e.preventDefault(); addWorkspace(); }
    };

    const rawEditor = byId('cfg-raw-editor');
    rawEditor.oninput = e => {
      m.draftRaw = e.target.value;
      checkDirty('raw');
    };
    rawEditor.onscroll = () => {
      const gutter = byId('cfg-raw-gutter');
      if (gutter) gutter.scrollTop = rawEditor.scrollTop;
    };
    rawEditor.onkeydown = e => {
      if (e.key === 'Tab') {
        e.preventDefault();
        const start = rawEditor.selectionStart;
        const end = rawEditor.selectionEnd;
        rawEditor.value = rawEditor.value.slice(0, start) + '  ' + rawEditor.value.slice(end);
        rawEditor.selectionStart = rawEditor.selectionEnd = start + 2;
        m.draftRaw = rawEditor.value;
        checkDirty('raw');
      }
    };
    byId('cfg-raw-format').onclick = () => {
      try {
        const pretty = JSON.stringify(JSON.parse(m.draftRaw || '{}'), null, 2) + '\n';
        m.draftRaw = pretty;
        rawEditor.value = pretty;
        checkDirty('raw');
        toast('JSON 已格式化。', 'success');
      } catch (err) {
        toast('无法格式化：' + err.message, 'error');
      }
    };
    byId('cfg-raw-copy').onclick = () => void copyText(m.draftRaw || '', 'settings.json 源码已复制。');
    byId('cfg-raw-diff').onclick = e => void openDiffPreview(e.currentTarget);

    byId('cfg-model-search').oninput = e => { m.modelQuery = e.target.value; renderCatalog(); };
    byId('cfg-model-vendor').onchange = e => { m.modelVendor = e.target.value; renderCatalog(); };
    byId('cfg-models-refresh').onclick = e => withBusy(e.currentTarget, () => loadModels(true, false));
    byId('cfg-ctx-model').onchange = e => { m.selectedModelId = e.target.value; renderCatalog(true); };
    byId('cfg-ctx-mode').onchange = () => {
      byId('cfg-ctx-limit').disabled = byId('cfg-ctx-mode').value !== 'fixed';
      syncCtxPresetState();
    };
    byId('cfg-ctx-limit').oninput = syncCtxPresetState;

    byId('cfg-ctx-form').onsubmit = async e => {
      e.preventDefault();
      const model = byId('cfg-ctx-model').value;
      if (!model) { toast('请先选择目标模型。', 'error'); return; }
      const mode = byId('cfg-ctx-mode').value;
      const limitTokens = mode === 'fixed' ? byId('cfg-ctx-limit').value.trim() : null;
      await withBusy(byId('cfg-ctx-save'), async () => {
        try {
          await post('/api/context', { model, mode, limitTokens });
          toast('单模型上下文上限偏好已保存。', 'success');
          await loadModels(false, true);
        } catch (err) {
          toast(err.message, 'error');
        }
      }, '保存中…');
    };

    byId('cfg-ctx-clear').onclick = async e => {
      const model = byId('cfg-ctx-model').value;
      if (!model) return;
      const ok = await confirmAction({
        title: '清除单模型上下文偏好',
        message: '确认清除「' + model + '」的自定义上下文上限？清除后将回落到终端全局窗口或官方目录值。',
        confirmText: '清除偏好',
        danger: true
      });
      if (!ok) return;
      await withBusy(e.currentTarget, async () => {
        try {
          await post('/api/context', { model, clear: true });
          toast('模型上下文偏好已清除。', 'success');
          await loadModels(false, true);
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    };

    bus.on('header:refresh', p => {
      if (p !== 'models') return;
      void loadModels(true, false);
      if (!m.dirtyMode) void loadConfigDoc(true);
    });

    bus.on('sse:config-changed', () => {
      if (Date.now() - m.lastSelfWriteAt < 1800) return;
      if (m.dirtyMode) {
        m.diskChanged = true;
        renderDiskBanner();
        renderHeaderMeta();
      } else {
        void loadConfigDoc(true);
        if (m.modelsData) void loadModels(false, true);
      }
    });
  }

  registerCommands([
    { id: 'cfg-visual', title: '可视化配置 (settings.json)', hint: '配置', run: () => navigate('models', { tab: 'visual' }) },
    { id: 'cfg-raw', title: '编辑 settings.json 源码', hint: '配置', run: () => navigate('models', { tab: 'raw' }) },
    { id: 'cfg-catalog', title: '模型目录与单模型上下文上限', hint: '配置', run: () => navigate('models', { tab: 'catalog' }) }
  ]);

  definePage('models', {
    title: '配置管理',
    group: '管理',
    mount,
    show(params) {
      const targetTab = params?.tab && TABS.some(t => t.id === params.tab) ? params.tab : m.tab;
      switchTab(targetTab, false);
      if (!m.doc) void loadConfigDoc(false);
      else if (!m.dirtyMode) void loadConfigDoc(true);
      if (!m.modelsData) void loadModels(false, true);
      syncFloatbar();
    },
    hide() {
      floatbar.hide('models-save');
    }
  });
})();

/* ---- cli-console-system.js ---- */
/* ==========================================================================
   系统运行与偏好设置页（System）
   ========================================================================== */
(() => {
  const TABS = [
    { id: 'runtime', label: '运行与诊断' },
    { id: 'terminal', label: '终端命令参考' },
    { id: 'settings', label: '上下文查看器设置' },
    { id: 'appearance', label: '外观与偏好' }
  ];
  const THEME_CARDS = [
    { id: 'light', title: '羊皮纸', code: 'light', desc: '骨白羊皮纸底色搭配普鲁士蓝强调，长时间浏览柔和护眼。' },
    { id: 'white', title: '纯白', code: 'white', desc: '高对比清爽纯白画布，轮廓分明，适合明亮办公环境。' },
    { id: 'dark', title: '墨色深色', code: 'dark', desc: '深墨暗面搭配浅普鲁士蓝，夜间巡检终端与日志更舒适。' }
  ];
  const INVENTORY_KINDS = ['plugin', 'mcp', 'agent', 'conversations', 'remote-control', 'changelog'];
  const CMD_TARGET = { plugins: 'plugin', agents: 'agent' };
  const NATIVE_SHADOW_STYLE = ':host{display:block;width:100%;height:100%;overflow:auto;--ag-ns-accent:var(--primary-color,#0e3f66);--ag-ns-bg-content:var(--bg-primary,#fbfaf6)}.ag-ns-page{margin:0 auto;max-width:1180px;padding:18px 22px}.ag-ns-title{font-size:18px}.ag-ns-card{border-radius:12px;box-shadow:none}.ag-ns-row-title{font-size:14px}.ag-ns-row-desc{font-size:12px}@media(max-width:620px){:host{height:auto}.ag-ns-page{padding:12px}}';

  const sys = {
    root: null,
    tab: 'runtime',
    diag: null,
    runtime: null,
    systemInfo: null,
    statusInfo: null,
    terminalData: null,
    terminalCommand: 'conversations',
    terminalQuery: '',
    terminalSerial: 0,
    nativeController: null,
    nativeScriptPromise: null,
    lastNativeProbe: 0,
    pendingNativeTarget: null,
    timer: null,
    badgeProbed: false
  };

  /* ---------- 1. 页头与侧栏徽标 ---------- */
  function updateSystemBadge(diag) {
    const badge = byId('nav-badge-system');
    if (!badge) return;
    const checks = Array.isArray(diag?.checks) ? diag.checks : [];
    const issues = checks.filter(c => !c.ok);
    if (!issues.length) {
      badge.hidden = true;
      badge.textContent = '';
      return;
    }
    const hardFail = issues.some(c => !c.warnOnly);
    badge.hidden = false;
    badge.textContent = String(issues.length);
    badge.className = 'nav-badge ' + (hardFail ? 'danger' : 'warn');
  }

  function updateSubtitle() {
    const el = sys.root?.querySelector('[data-subtitle]');
    if (!el) return;
    const rt = sys.runtime || sys.diag?.runtime;
    const checks = sys.diag?.checks || [];
    if (!rt && !checks.length) {
      el.textContent = '查看本机 agy 运行状态、切号进程锁、终端命令清单与界面偏好。';
      return;
    }
    const okN = checks.filter(c => c.ok).length;
    const failN = checks.filter(c => !c.ok && !c.warnOnly).length;
    const warnN = checks.filter(c => !c.ok && c.warnOnly).length;
    const diagPart = checks.length
      ? (failN ? failN + ' 项检查异常' : warnN ? okN + '/' + checks.length + ' 项正常（' + warnN + ' 项留意）' : '全部 ' + checks.length + ' 项诊断正常')
      : '';
    const verPart = rt?.version ? 'agy v' + rt.version : 'agy 版本未知';
    const procs = mergedProcesses();
    const procPart = procs.length ? procs.length + ' 个进程占着切号锁' : '当前无阻塞进程';
    el.textContent = [diagPart, verPart, procPart].filter(Boolean).join(' · ') + '。';
  }

  /* ---------- 2. 运行与诊断（诊断 + 进程 + 启动链与路径） ---------- */
  async function loadStatusInfo() {
    try {
      const res = await fetch('/api/status');
      if (res.ok) sys.statusInfo = await res.json();
    } catch {}
    renderLanInfo();
  }

  async function loadRuntimeTab(silent = false) {
    const [diagRes, rtRes, sysRes] = await Promise.allSettled([
      api('/api/health/diagnostics'),
      api('/api/runtime'),
      api('/api/system'),
      loadStatusInfo()
    ]);
    if (diagRes.status === 'fulfilled') {
      sys.diag = diagRes.value;
      updateSystemBadge(sys.diag);
    }
    if (rtRes.status === 'fulfilled') sys.runtime = rtRes.value;
    else if (sys.diag?.runtime) sys.runtime = sys.diag.runtime;
    if (sysRes.status === 'fulfilled') sys.systemInfo = sysRes.value;
    else if (sys.diag?.system) sys.systemInfo = sys.diag.system;

    if (!silent && diagRes.status === 'rejected' && rtRes.status === 'rejected') {
      toast(rtRes.reason?.message || '读取系统运行状态失败。', 'error');
    }
    renderRuntimeTab();
    updateSubtitle();
  }

  function mergedProcesses() {
    const rtProcs = Array.isArray(sys.runtime?.processes) ? sys.runtime.processes : [];
    const busyList = Array.isArray(state.data.routing?.busy?.processes) ? state.data.routing.busy.processes : [];
    const byPid = new Map();
    for (const bp of busyList) {
      if (bp && bp.pid != null) byPid.set(Number(bp.pid), bp);
    }
    const seen = new Set();
    const out = [];
    for (const p of rtProcs) {
      const pid = Number(p.pid);
      seen.add(pid);
      const b = byPid.get(pid);
      out.push({
        pid: p.pid,
        name: p.name || b?.name || 'agy',
        cwd: p.cwd || b?.cwd || '',
        command: p.command || p.cmdline || p.name || '',
        cpu: p.cpu ?? null,
        mem: p.mem ?? p.memory ?? null,
        elapsed: p.elapsed ?? null,
        session: b?.session || null,
        idleMinutes: b?.idleMinutes ?? null
      });
    }
    for (const b of busyList) {
      const pid = Number(b?.pid);
      if (!pid || seen.has(pid)) continue;
      out.push({
        pid: b.pid,
        name: b.name || 'agy',
        cwd: b.cwd || '',
        command: b.name || 'agy',
        cpu: null,
        mem: null,
        elapsed: null,
        session: b.session || null,
        idleMinutes: b.idleMinutes ?? null
      });
    }
    return out;
  }

  function renderRuntimeTab() {
    const strip = byId('sys-rt-strip');
    if (!strip) return;
    const rt = sys.runtime;
    const info = sys.systemInfo;
    const st = sys.statusInfo;
    const diag = sys.diag;
    const procs = mergedProcesses();
    const checks = Array.isArray(diag?.checks) ? diag.checks : [];
    const okCount = checks.filter(c => c.ok).length;
    const failCount = checks.filter(c => !c.ok && !c.warnOnly).length;
    const warnCount = checks.filter(c => !c.ok && c.warnOnly).length;

    const uptimeVal = info?.uptimeSeconds != null ? fmt.dur(info.uptimeSeconds * 1000) : '在线';
    const listenSub = st?.port ? (st.host || '127.0.0.1') + ':' + st.port + (info?.panelVersion ? ' · v' + info.panelVersion : '') : (info?.panelVersion ? '管理台 v' + info.panelVersion : '正在读取监听端口');
    const procTone = procs.length > 0 ? 'tone-warn' : 'tone-ok';
    const sseTone = failCount > 0 ? 'tone-bad' : (!state.sseConnected || warnCount > 0) ? 'tone-warn' : 'tone-ok';

    strip.innerHTML =
      '<article class="cx-stat tone-primary">' +
        '<span class="cx-stat-label">服务运行与监听</span>' +
        '<strong class="cx-stat-value sm">' + esc(uptimeVal) + '</strong>' +
        '<span class="cx-stat-sub mono" title="' + esc(listenSub) + '">' + esc(listenSub) + '</span>' +
      '</article>' +
      '<article class="cx-stat ' + procTone + '">' +
        '<span class="cx-stat-label">活跃 agy 进程</span>' +
        '<strong class="cx-stat-value">' + esc(procs.length) + '</strong>' +
        '<span class="cx-stat-sub">' + (procs.length ? '存在运行进程 · 切号已锁定' : '切号锁空闲 · 可直接切号') + '</span>' +
      '</article>' +
      '<article class="cx-stat tone-primary">' +
        '<span class="cx-stat-label">本机 CLI 与适配</span>' +
        '<strong class="cx-stat-value sm" title="' + esc(rt?.version || '') + '">' + esc(rt?.version ? 'v' + rt.version : '未检测') + '</strong>' +
        '<span class="cx-stat-sub">' + (rt ? (rt.adapter?.statusLineConfigured ? '状态栏已接入' : rt.adapter?.isAdapted ? '已适配（状态栏未配置）' : '未适配') : '正在探测') + '</span>' +
      '</article>' +
      '<article class="cx-stat ' + sseTone + '">' +
        '<span class="cx-stat-label">实时连接与诊断</span>' +
        '<strong class="cx-stat-value sm">' + (state.sseConnected ? 'SSE 在线' : '重连中') + '</strong>' +
        '<span class="cx-stat-sub">' + (checks.length
          ? esc(okCount + '/' + checks.length + ' 项通过') + (failCount ? ' · ' + failCount + ' 异常' : warnCount ? ' · ' + warnCount + ' 留意' : '')
          : '正在检查环境') + '</span>' +
      '</article>';

    /* 系统就绪诊断 */
    const diagHost = byId('sys-diag-list');
    const diagDesc = byId('sys-diag-desc');
    if (diagDesc) {
      if (!checks.length) diagDesc.textContent = '正在执行本机环境检查…';
      else if (failCount) diagDesc.textContent = '发现 ' + failCount + ' 项异常，建议按下方说明排查后再使用。';
      else if (warnCount) diagDesc.textContent = '核心环境正常，有 ' + warnCount + ' 项状态值得留意。';
      else diagDesc.textContent = '全部 ' + checks.length + ' 项本机环境与凭据检查已通过' + (diag?.checkedAt ? '（' + fmt.clock(diag.checkedAt) + '）' : '') + '。';
    }
    if (diagHost) {
      if (!checks.length) {
        diagHost.innerHTML = '<div class="cx-empty sm">暂未获取到诊断数据。</div>';
      } else {
        diagHost.innerHTML = '<div class="cx-list">' + checks.map(c => {
          const tone = c.ok ? 'ok' : (c.warnOnly ? 'warn' : 'bad');
          const label = c.ok ? '正常' : (c.warnOnly ? '留意' : '异常');
          return '<div class="cx-list-item sys-diag-row">' +
            '<span class="cx-dot ' + tone + '"></span>' +
            '<div class="sys-diag-main">' +
              '<div class="sys-diag-title">' + esc(c.label) + '</div>' +
              (c.detail ? '<div class="sys-diag-detail">' + esc(c.detail) + '</div>' : '') +
              (c.message && c.message !== c.detail ? '<div class="sys-diag-msg">' + esc(c.message) + '</div>' : '') +
            '</div>' +
            '<span class="cx-badge ' + tone + '">' + label + '</span>' +
          '</div>';
        }).join('') + '</div>';
      }
    }

    /* 运行中的 agy 进程 */
    const procHost = byId('sys-proc-card');
    const procDesc = byId('sys-proc-desc');
    if (procDesc) {
      procDesc.textContent = procs.length
        ? 'agy 进程共享同一个凭据文件，以下进程全部退出后才会放开切号锁。'
        : '当前没有运行中的 agy 进程，可以直接切换账号。';
    }
    if (procHost) {
      if (!procs.length) {
        procHost.innerHTML = '<div class="cx-empty sm"><strong>切号锁空闲</strong>当前没有正在运行的 agy 进程，可立即切换账号或执行更新。</div>';
      } else {
        const noteHtml =
          '<div class="cx-note warn sys-proc-note">' +
            '<span>当前有 ' + procs.length + ' 个 agy 进程运行中，直接切换会被安全拦截。可前往「路由调度」预约切换，进程退出后自动生效。</span>' +
            '<button type="button" class="cx-btn sm" data-route="routing">前往路由调度</button>' +
          '</div>';
        const rowsHtml = procs.map(p => {
          let sesHtml = '<span class="faint">未匹配到会话</span>';
          if (p.session && p.session.sessionId) {
            const title = p.session.title || p.session.shortId || String(p.session.sessionId).slice(0, 8);
            const idleStr = p.idleMinutes != null
              ? (p.idleMinutes === 0 ? '刚刚活跃' : '已空闲 ' + fmt.dur(p.idleMinutes * 60000))
              : '';
            sesHtml =
              '<button type="button" class="cx-link sys-session-link" data-open-session="' + esc(p.session.sessionId) + '" data-source="cli" title="' + esc(title) + '">' + esc(title) + '</button>' +
              (idleStr ? '<div class="cx-cell-sub">' + esc(idleStr) + '</div>' : '');
          }
          const resourceParts = [
            p.cpu != null ? 'CPU ' + p.cpu : '',
            p.mem != null ? 'MEM ' + p.mem : '',
            p.elapsed ? p.elapsed : ''
          ].filter(Boolean);
          return '<tr>' +
            '<td class="mono num"><strong>' + esc(p.pid) + '</strong></td>' +
            '<td><div class="mono">' + esc(p.name) + '</div>' + (resourceParts.length ? '<div class="cx-cell-sub mono">' + esc(resourceParts.join(' · ')) + '</div>' : '') + '</td>' +
            '<td><span class="mono sys-proc-cwd" title="' + esc(p.cwd || '') + '">' + esc(p.cwd || '—') + '</span></td>' +
            '<td>' + sesHtml + '</td>' +
            '<td><span class="mono faint sys-proc-cmd" title="' + esc(p.command || '') + '">' + esc(p.command || '—') + '</span></td>' +
          '</tr>';
        }).join('');
        procHost.innerHTML =
          noteHtml +
          '<div class="cx-table-wrap" style="margin-top:12px">' +
            '<table class="cx-table">' +
              '<thead><tr><th>PID</th><th>进程 / 资源</th><th>工作目录</th><th>关联会话</th><th>启动命令</th></tr></thead>' +
              '<tbody>' + rowsHtml + '</tbody>' +
            '</table>' +
          '</div>';
      }
    }

    /* 启动链与环境目录 */
    const chainHost = byId('sys-chain-kv');
    if (chainHost) {
      const uniqueChain = [...new Set(Array.isArray(rt?.adapter?.chain) ? rt.adapter.chain.filter(Boolean) : [])];
      const usedMem = info?.memory ? Math.max(0, (info.memory.totalBytes || 0) - (info.memory.freeBytes || 0)) : 0;
      const listenerStr = st?.port ? (st.host || '127.0.0.1') + ':' + st.port : location.host;
      const chainRows = [
        ['管理台版本', info?.panelVersion || '—', false],
        ['服务监听地址', listenerStr, true],
        ['Node.js / 平台', info ? info.nodeVersion + ' · ' + info.platform + ' / ' + info.arch : '—', false],
        ['主机与内存', info ? info.hostname + ' · ' + fmt.bytes(usedMem) + ' / ' + fmt.bytes(info.memory?.totalBytes) : '—', false],
        ['agy 可执行文件', rt?.executable || '未解析', Boolean(rt?.executable)],
        ['包装脚本路径', rt?.adapter?.proxyScript || '无', Boolean(rt?.adapter?.proxyScript)],
        ['适配器备份', rt?.adapter?.backupExists ? '存在备份' : '无', false],
        ['启动调用链', uniqueChain.join(' → ') || '直接运行', false]
      ];
      chainHost.innerHTML = chainRows.map(([k, v, copyable]) =>
        '<dt>' + esc(k) + '</dt><dd><span class="sys-kv-val"><code class="' + (copyable ? '' : 'muted') + '">' + esc(v) + '</code>' +
        (copyable ? '<button type="button" class="cx-icon-btn sm" data-sys-copy="' + esc(v) + '" title="复制" aria-label="复制 ' + esc(k) + '">' + icon('copy') + '</button>' : '') +
        '</span></dd>'
      ).join('');
    }

    const pathsHost = byId('sys-paths-kv');
    if (pathsHost) {
      const p = info?.paths || {};
      const pathRows = [
        ['用户主目录', p.homeDir],
        ['状态目录', p.stateDir],
        ['agy 数据目录', p.agCliDir],
        ['agy 配置文件', p.cliSettingsPath],
        ['当前登录凭据', p.tokenPath],
        ['多账号备份存储', p.accountStorePath]
      ];
      pathsHost.innerHTML = pathRows.map(([k, v]) =>
        '<dt>' + esc(k) + '</dt><dd><span class="sys-kv-val"><code>' + esc(v || '—') + '</code>' +
        (v ? '<button type="button" class="cx-icon-btn sm" data-sys-copy="' + esc(v) + '" title="复制路径" aria-label="复制 ' + esc(k) + '">' + icon('copy') + '</button>' : '') +
        '</span></dd>'
      ).join('');
    }
  }

  /* ---------- 3. 终端命令参考（/api/terminal*） ---------- */
  function escapeShellArg(val) {
    if (/^[a-zA-Z0-9_.,/:@=+-]+$/.test(val)) return val;
    return "'" + val.replaceAll("'", sys.terminalData?.shell === 'powershell' ? "''" : "'\\''") + "'";
  }

  function sessionStatusBadge(status) {
    const map = { active: ['活跃', 'ok'], started: ['已启动', 'info'], idle: ['空闲', 'warn'], stale: ['已归档', ''] };
    const [label, tone] = map[status] || [status || '未知', ''];
    return '<span class="cx-badge sm dot ' + tone + '">' + esc(label) + '</span>';
  }

  async function loadTerminal(force = false) {
    const req = ++sys.terminalSerial;
    try {
      const data = sys.terminalData && !force ? sys.terminalData : await api('/api/terminal' + (force ? '?refresh=1' : ''));
      if (sys.terminalSerial !== req) return;
      sys.terminalData = data;
      if (sys.terminalCommand && !data.commands.some(c => c.name === sys.terminalCommand)) {
        sys.terminalCommand = data.commands[0]?.name || '';
      }
      renderTerminalNav();
      await selectTerminalCommand(sys.terminalCommand, '');
    } catch (err) {
      const detail = byId('sys-term-detail');
      if (detail) detail.innerHTML = '<div class="cx-card-body"><div class="cx-empty sm"><strong>未能读取 agy 命令列表</strong>' + esc(err.message) + '</div></div>';
    }
  }

  function renderTerminalNav() {
    const listEl = byId('sys-term-list');
    if (!listEl) return;
    const q = sys.terminalQuery.trim().toLowerCase();
    const cmds = (sys.terminalData?.commands || []).filter(c => !q || (c.name + ' ' + c.description).toLowerCase().includes(q));
    const items = [];
    if (!q || '启动参数 global agy'.includes(q)) {
      items.push('<button type="button" class="sys-cmd-item" data-term-cmd="" aria-current="' + String(sys.terminalCommand === '') + '"><strong>启动参数</strong><span>agy 顶层选项与帮助</span></button>');
    }
    for (const c of cmds) {
      items.push('<button type="button" class="sys-cmd-item" data-term-cmd="' + esc(c.name) + '" title="' + esc(c.description) + '" aria-current="' + String(sys.terminalCommand === c.name) + '"><strong>' + esc(c.name) + '</strong><span>' + esc(c.description) + '</span></button>');
    }
    listEl.innerHTML = items.join('') || '<div class="cx-empty sm">没有匹配的命令</div>';
  }

  async function selectTerminalCommand(name, sub = '') {
    const ver = ++sys.terminalSerial;
    sys.terminalCommand = name;
    for (const btn of $$('[data-term-cmd]', sys.root)) {
      btn.setAttribute('aria-current', String(btn.dataset.termCmd === name));
    }
    const host = byId('sys-term-detail');
    if (!host) return;
    host.innerHTML = '<div class="cx-card-body"><div class="cx-empty sm">正在读取命令详情…</div></div>';
    try {
      const def = (sys.terminalData?.commands || []).find(c => c.name === name);
      const info = name
        ? await api('/api/terminal/help?name=' + encodeURIComponent(name) + '&sub=' + encodeURIComponent(sub))
        : { command: 'agy', help: String(sys.terminalData?.help || '').split('Available subcommands:')[0] };
      if (sys.terminalSerial !== ver) return;

      const subSelect = def?.actions?.length
        ? '<select id="sys-term-sub" class="cx-select sm" aria-label="选择子命令"><option value="">全部子命令</option>' +
            def.actions.map(a => '<option value="' + esc(a) + '"' + (a === sub ? ' selected' : '') + '>' + esc(a) + '</option>').join('') +
          '</select>'
        : '';

      host.innerHTML =
        '<div class="cx-card-head">' +
          '<div><h3 class="mono">' + esc(info.command) + '</h3>' + (def?.description ? '<p class="muted" style="font-size:13px;margin-top:2px">' + esc(def.description) + '</p>' : '') + '</div>' +
          '<div class="row wrap">' + subSelect + '<button id="sys-term-copy" class="cx-btn sm" type="button">' + icon('copy') + '复制命令</button></div>' +
        '</div>' +
        '<div class="cx-card-body sys-term-detail-body">' +
          '<div id="sys-term-res"></div>' +
          '<details class="sys-term-builder">' +
            '<summary>构造可复制的命令行</summary>' +
            '<div class="stack tight">' +
              '<textarea id="sys-term-args" class="cx-textarea code" rows="2" placeholder="每行填一个附加参数，自动做 Shell 转义"></textarea>' +
              '<pre id="sys-term-preview" class="sys-code-block"></pre>' +
              '<div><button id="sys-term-copy-full" class="cx-btn sm" type="button">' + icon('copy') + '复制完整命令</button></div>' +
            '</div>' +
          '</details>' +
          '<div class="stack tight">' +
            '<span class="cx-eyebrow bar">LOCAL HELP OUTPUT</span>' +
            '<pre id="sys-term-help" class="sys-code-block"></pre>' +
          '</div>' +
        '</div>';

      byId('sys-term-help').textContent = info.help || '';
      byId('sys-term-copy').onclick = () => void copyText(info.command, '已复制命令：' + info.command);
      const argsEl = byId('sys-term-args');
      const prevEl = byId('sys-term-preview');
      const syncPreview = () => {
        prevEl.textContent = [info.command, ...argsEl.value.split(/\r?\n/).filter(Boolean).map(escapeShellArg)].join(' ');
      };
      argsEl.oninput = syncPreview;
      syncPreview();
      byId('sys-term-copy-full').onclick = () => void copyText(prevEl.textContent, '完整命令已复制。');
      if (subSelect) {
        byId('sys-term-sub').onchange = e => void selectTerminalCommand(name, e.target.value);
      }

      const resHost = byId('sys-term-res');
      if (!name) {
        resHost.innerHTML = '<div class="cx-note">常用 <code>settings.json</code> 参数可以直接在「配置管理」页面可视化编辑并预览差异。<div style="margin-top:10px"><button class="cx-btn sm primary" type="button" data-route="models">前往配置管理</button></div></div>';
        return;
      }
      if (['models', 'usage', 'login'].includes(name)) {
        const map = { models: ['models', '配置管理'], usage: ['usage', '用量分析'], login: ['accounts', '账号凭据'] };
        const [dest, title] = map[name];
        resHost.innerHTML = '<div class="cx-note">该能力已集成到管理台可视化页面。<div style="margin-top:10px"><button class="cx-btn sm primary" type="button" data-route="' + dest + '">打开「' + title + '」</button></div></div>';
        return;
      }
      if (name === 'update' || name === 'logout') {
        const isLogout = name === 'logout';
        resHost.innerHTML = '<div class="cx-form-actions"><button id="sys-term-special" class="cx-btn ' + (isLogout ? 'danger' : 'primary') + '" type="button">' + (isLogout ? '退出当前 agy 登录' : '执行 agy update') + '</button></div>';
        byId('sys-term-special').onclick = async e => {
          const btn = e.currentTarget;
          const ok = await confirmAction({
            title: isLogout ? '退出当前 agy 登录' : '更新 agy CLI',
            message: isLogout
              ? '将在本机退出当前 agy 登录（若含刷新凭据会先自动备份到账号库）。请确认没有正在运行的 agy 进程。'
              : '将在本机执行 agy update。请确认没有正在运行的 agy 进程。',
            confirmText: isLogout ? '确认退出登录' : '开始更新',
            danger: isLogout
          });
          if (!ok) return;
          await withBusy(btn, async () => {
            try {
              const r = await post('/api/terminal/action', { kind: name, action: name });
              await refreshAll();
              toast(r.text || '操作已完成。', 'success');
            } catch (err) { toast(err.message, 'error'); }
          });
        };
        return;
      }

      const kind = CMD_TARGET[name] || name;
      if (!INVENTORY_KINDS.includes(kind)) return;
      resHost.innerHTML = '<div class="cx-empty sm">正在读取本机清单…</div>';
      const list = await api('/api/terminal/list?kind=' + encodeURIComponent(kind));
      if (sys.terminalSerial !== ver) return;
      renderTerminalResources(resHost, kind, list);
    } catch (err) {
      if (sys.terminalSerial === ver) {
        host.insertAdjacentHTML('beforeend', '<div class="cx-card-body"><p class="cx-error-text">' + esc(err.message) + '</p></div>');
      }
    }
  }

  function renderTerminalResources(target, kind, list) {
    if (Array.isArray(list.items)) {
      const itemsHtml = list.items.length
        ? '<div class="cx-card"><div class="cx-list">' + list.items.map(row => {
            const ops = row.enabled === null ? ['enable', 'disable'] : [row.enabled ? 'disable' : 'enable'];
            ops.push(kind === 'mcp' ? 'remove' : 'uninstall');
            const stBadge = row.enabled === true ? '<span class="cx-badge ok sm">已启用</span>' : row.enabled === false ? '<span class="cx-badge sm">已停用</span>' : '';
            const opLabel = { enable: '启用', disable: '停用', remove: '移除', uninstall: '卸载' };
            return '<div class="cx-list-item">' +
              '<div class="grow row wrap" style="gap:8px">' +
                '<strong class="mono">' + esc(row.name) + '</strong>' +
                (row.type ? '<span class="cx-tag">' + esc(row.type) + '</span>' : '') +
                (row.version ? '<span class="faint mono" style="font-size:12px">' + esc(row.version) + '</span>' : '') +
                stBadge +
              '</div>' +
              '<div class="row">' +
                ops.map(a => '<button type="button" class="cx-btn sm ' + (['remove', 'uninstall'].includes(a) ? 'danger' : '') + '" data-term-op="' + a + '" data-name="' + esc(row.name) + '">' + opLabel[a] + '</button>').join('') +
              '</div>' +
            '</div>';
          }).join('') + '</div></div>'
        : '<div class="cx-note">本机尚未配置' + (kind === 'mcp' ? ' MCP 服务。' : '插件。') + '</div>';

      const formHtml = kind === 'mcp'
        ? '<form id="sys-res-create" class="sys-res-create"><input name="name" class="cx-input" required placeholder="MCP 服务名称"><input name="endpoint" class="cx-input" type="url" required placeholder="https://example.com/mcp"><button class="cx-btn primary" type="submit">添加 HTTP 服务</button></form>'
        : '<form id="sys-res-create" class="sys-res-create"><input name="name" class="cx-input" required placeholder="插件名 或 插件名@市场名"><button class="cx-btn primary" type="submit">安装插件</button></form>';

      target.innerHTML = '<div class="stack tight">' + itemsHtml + formHtml + '</div>';
      const form = byId('sys-res-create');
      form.onsubmit = async e => {
        e.preventDefault();
        const fd = Object.fromEntries(new FormData(form));
        const ok = await confirmAction({
          title: kind === 'mcp' ? '添加 MCP 服务' : '安装插件',
          message: '确认提交此项本机配置变更？',
          confirmText: '确认提交'
        });
        if (!ok) return;
        const submitBtn = form.querySelector('button[type="submit"]');
        await withBusy(submitBtn, async () => {
          try {
            await post('/api/terminal/action', { kind, action: kind === 'mcp' ? 'add' : 'install', ...fd });
            toast('本机清单已更新。', 'success');
            await selectTerminalCommand(kind);
          } catch (err) { toast(err.message, 'error'); }
        });
      };
    } else if (kind === 'conversations' && Array.isArray(list.conversations) && list.conversations.length) {
      const headline = String(list.text || '').split(/\r?\n/)[0] || ('共 ' + list.conversations.length + ' 条会话');
      const rowsHtml = list.conversations.map(c => {
        const title = c.title !== '(untitled)' ? c.title : (c.isSubagent && c.parentTitle ? c.parentTitle : '未命名会话');
        const subTag = c.isSubagent ? '<span class="cx-tag" style="margin-right:6px">子代理</span>' : '';
        return '<tr>' +
          '<td><div class="cx-cell-title" title="' + esc(title) + '">' + subTag + esc(title) + '</div>' +
            '<div class="cx-cell-sub mono" title="' + esc(c.cwd || '') + '">' + esc(c.id.slice(0, 8)) + (c.cwd ? ' · ' + esc(c.cwd) : '') + '</div></td>' +
          '<td class="mono num">' + esc(c.size) + '</td>' +
          '<td class="mono num">' + esc(c.modified) + '</td>' +
          '<td>' + sessionStatusBadge(c.status) + '</td>' +
          '<td class="r"><div class="row" style="justify-content:flex-end">' +
            '<button class="cx-btn sm" type="button" data-open-session="' + esc(c.id) + '" data-source="cli">检查</button>' +
            '<button class="cx-btn sm" type="button" data-conv-op="compact" data-conv-id="' + esc(c.id) + '">压缩</button>' +
            '<button class="cx-btn sm" type="button" data-conv-op="undo" data-conv-id="' + esc(c.id) + '">还原</button>' +
            '<button class="cx-btn sm danger" type="button" data-conv-op="clean" data-conv-id="' + esc(c.id) + '">清理</button>' +
          '</div></td>' +
        '</tr>';
      }).join('');
      target.innerHTML =
        '<div class="stack tight">' +
          '<span class="faint" style="font-size:12.5px">' + esc(headline) + '（按最近修改倒序，已关联本地标题与目录）</span>' +
          '<div class="sys-conv-wrap"><table class="cx-table"><thead><tr><th>标题与目录</th><th>大小</th><th>修改时间</th><th>状态</th><th class="r">操作</th></tr></thead><tbody>' + rowsHtml + '</tbody></table></div>' +
        '</div>';
    } else if (kind === 'remote-control') {
      const running = /running|active|online/i.test(list.text || '');
      target.innerHTML =
        '<div class="cx-card"><div class="cx-list"><div class="cx-list-item">' +
          '<div class="grow row"><span>守护进程状态</span><span class="cx-badge ' + (running ? 'ok' : '') + '">' + esc(list.text || '未知') + '</span></div>' +
          '<div class="row"><button type="button" class="cx-btn sm primary" data-term-op="start">启动</button><button type="button" class="cx-btn sm danger" data-term-op="stop">停止</button></div>' +
        '</div></div></div>';
    } else {
      target.innerHTML = '<pre class="sys-code-block">' + esc(list.text || '暂无记录') + '</pre>';
    }

    target.onclick = async e => {
      const btn = e.target.closest('button[data-conv-op], button[data-term-op]');
      if (!btn) return;
      await withBusy(btn, async () => {
        try {
          if (btn.dataset.convOp) {
            const act = btn.dataset.convOp;
            const cid = btn.dataset.convId;
            const preview = await post('/api/terminal/action', { kind, action: act, name: cid });
            const ok = await confirmAction({
              title: act === 'clean' ? '确认清理会话' : act === 'undo' ? '确认还原压缩' : '确认压缩会话',
              message: '请核对以下模拟执行结果后确认：',
              detail: preview.text || '',
              confirmText: act === 'clean' ? '执行清理' : '确认执行',
              danger: act === 'clean'
            });
            if (!ok) return;
            await post('/api/terminal/action', { kind, action: act, name: cid, apply: true });
          } else {
            const act = btn.dataset.termOp;
            const nm = btn.dataset.name || '';
            const label = btn.textContent.trim();
            const ok = await confirmAction({
              title: label + (nm ? ' · ' + nm : ''),
              message: '确认在本机执行该终端操作？',
              confirmText: label,
              danger: ['remove', 'uninstall', 'stop'].includes(act)
            });
            if (!ok) return;
            await post('/api/terminal/action', { kind, action: act, name: nm || undefined });
          }
          toast('操作已完成。', 'success');
          await selectTerminalCommand(kind);
        } catch (err) {
          toast(err.message, 'error');
        }
      });
    };
  }

  /* ---------- 4. 原生上下文查看器设置（#native-region 桥接） ---------- */
  function setNativeStatus(msg, isError = false) {
    const el = byId('sys-native-status');
    if (!el) return;
    el.textContent = msg;
    el.className = isError ? 'cx-error-text' : 'muted';
  }

  function syncNativeHostTheme(theme) {
    const host = byId('native-region')?.firstElementChild;
    if (!host) return;
    const tone = theme === 'dark' ? 'dark' : 'light';
    host.dataset.theme = tone;
    host.dataset.panelTone = tone;
  }

  async function exportSessionQuick(sessionId) {
    try {
      const res = await post('/api/sessions/export', { sessionId, format: 'md' });
      downloadText(res.suggestedFilename || ('session-' + String(sessionId).slice(0, 8) + '.md'), res.content || '', 'text/markdown;charset=utf-8');
      toast('会话已导出。', 'success');
    } catch (err) { toast(err.message, 'error'); }
  }

  async function invokeNative(route, body = {}) {
    try {
      const res = await post('/api/native' + route, body);
      if (res.ok === false && state.page === 'system' && sys.tab === 'settings') {
        setNativeStatus(res.error || '操作未完成。', true);
      }
      return res;
    } catch (err) {
      if (state.page === 'system' && sys.tab === 'settings' && !/(?:status|state|info|overview|scan|history|turn-state)$/.test(route)) {
        setNativeStatus(err.message, true);
      }
      return { ok: false, supported: false, error: err.message };
    }
  }

  const nativeSurface = {
    get region() { return byId('native-region'); },
    bind(ctrl) { sys.nativeController = ctrl; },
    present(host, nativePage, subpage) {
      const root = host.shadowRoot;
      if (root && !root.getElementById('management-theme')) {
        const s = document.createElement('style');
        s.id = 'management-theme';
        s.textContent = NATIVE_SHADOW_STYLE;
        root.append(s);
      }
      const tone = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
      host.dataset.theme = tone;
      host.dataset.panelTone = tone;
      if (state.page === 'system' && sys.tab === 'settings') {
        const nextSub = nativePage === 'accounts'
          ? 'native-accounts'
          : nativePage === 'composer-glow'
            ? 'glow'
            : nativePage === 'compaction'
              ? 'progress'
              : (subpage || '');
        if ((state.params.sub || '') !== nextSub) {
          setParams({ tab: 'settings', sub: nextSub || undefined });
        }
      }
    },
    handleAccountAction(name, payload) {
      if (!['switchAccount', 'addAccount', 'openSupport'].includes(name)) return false;
      if (name === 'openSupport') {
        window.open('https://antigravity.google/support', '_blank', 'noopener');
        return true;
      }
      void (async () => {
        if (name === 'switchAccount') {
          const ok = await confirmAction({
            title: '切换账号',
            message: '确认切换登录到此账号？',
            confirmText: '确认切换'
          });
          if (!ok) return;
        }
        try {
          const res = await invokeNative('/accounts-action', name === 'switchAccount'
            ? { action: 'switch', email: payload.email }
            : { action: 'oauth_login' });
          if (!res.ok) throw new Error(res.error);
          await sys.nativeController?.refreshAccounts?.();
          void load('overview', { force: true });
          toast(res.message || '操作已完成。', 'success');
        } catch (err) {
          setNativeStatus(err.message, true);
          toast(err.message, 'error');
        }
      })();
      return true;
    },
    handleNativeAction(name, payload) {
      const routeMap = {
        openAccountsTab: () => navigate('accounts'),
        openQuotaBoard: () => navigate('accounts'),
        openTokensBoard: () => navigate('usage'),
        openCompactionProgress: () => navigate('system', { tab: 'settings', sub: 'progress' }),
        openRight: () => navigate('overview'),
        openPage: () => navigate('overview')
      };
      if (routeMap[name]) { routeMap[name](); return true; }
      if (name === 'openColorPicker' && payload?.colorKey) {
        const val = byId('native-region')?.firstElementChild?.shadowRoot
          ?.querySelector('[data-ag-ns-color="' + CSS.escape(payload.colorKey) + '"]')?.style.backgroundColor;
        const { el, close } = openDialog({
          title: payload.label || '自定义颜色',
          size: 'sm',
          body:
            '<div class="cx-field"><label for="sys-native-color">选择颜色</label><input id="sys-native-color" type="color" style="height:44px;width:100%;border:1px solid var(--border-primary);border-radius:var(--radius-md);background:var(--bg-primary);padding:4px;outline:none;box-shadow:none"></div>' +
            '<div class="cx-dialog-actions"><button id="sys-native-color-cancel" type="button" class="cx-btn">取消</button><button id="sys-native-color-save" type="button" class="cx-btn primary">应用颜色</button></div>'
        });
        const colorInput = $('#sys-native-color', el);
        const rgb = val?.match(/\d+/g);
        if (rgb?.length >= 3) {
          colorInput.value = '#' + rgb.slice(0, 3).map(x => Number(x).toString(16).padStart(2, '0')).join('');
        }
        $('#sys-native-color-cancel', el).onclick = close;
        $('#sys-native-color-save', el).onclick = () => {
          sys.nativeController?.changeColor?.(payload.colorKey, colorInput.value);
          sys.nativeController?.sync?.();
          close();
        };
        return true;
      }
      if (name === 'openExternal') { window.open(location.origin + '/#overview', '_blank', 'noopener'); return true; }
      if (name === 'exportSession') {
        if (payload?.sessionId) void exportSessionQuick(payload.sessionId);
        else navigate('sessions');
        return true;
      }
      if (name === 'copyUrl') { void copyText(location.origin + '/#overview', '管理台地址已复制。'); return true; }
      if (name === 'showToast') { toast(payload?.message || '已保存。', 'success'); return true; }
      if (name === 'openReleasePage') { window.open('https://github.com/elviscjn-cjn/antigravity-context-viewer/releases', '_blank', 'noopener'); return true; }
      return false;
    }
  };

  async function loadNativeBundle(forceProbe = false) {
    if (!sys.nativeScriptPromise || forceProbe || Date.now() - sys.lastNativeProbe > 10000) {
      const info = await post('/api/native/runtime-info');
      sys.lastNativeProbe = Date.now();
      const tag = byId('sys-native-conn');
      if (tag) {
        tag.textContent = info.desktopConnected ? '桌面客户端已连接' : '独立模式';
        tag.className = 'cx-badge ' + (info.desktopConnected ? 'ok' : '');
      }
      setNativeStatus(info.desktopConnected
        ? '已连接到 Antigravity 桌面客户端。'
        : '共享设置可直接保存；桌面窗口操作将在客户端连接后自动启用。');
      const caps = {
        applyUpdate: info.desktopConnected,
        hostTheme: info.desktopConnected,
        restartHost: info.desktopConnected,
        launcher: info.desktopConnected,
        cloudCodeContextProxy: info.desktopConnected,
        enhance: info.desktopConnected,
        contextUnlock: info.desktopConnected
      };
      if (!sys.nativeScriptPromise) {
        window.__AGContextMeterHostTransport = {
          backendSource: 'cli-management',
          capabilities: {
            ...caps,
            embedMode: 'management',
            nativeSettings: true,
            nativeTitlebar: false,
            scan: false,
            turnState: false,
            recordCalls: false,
            tokenHistory: false,
            sessionTimeline: false,
            nextPrompt: false,
            accountAutoSwitch: false,
            quota: false,
            settings: true,
            accounts: true,
            checkUpdate: true,
            launchCli: false,
            pluginState: false,
            hotReload: false,
            modules: true,
            hostInstallPath: true,
            hostGuard: true,
            autoguard: true,
            rehydrate: true
          },
          managementSurface: nativeSurface,
          invoke: invokeNative,
          getActiveRoute: () => null
        };
        const loadJs = src => new Promise((resolve, reject) => {
          const s = document.createElement('script');
          s.src = src;
          s.onload = resolve;
          s.onerror = () => reject(new Error('无法加载原生设置脚本。'));
          document.head.append(s);
        });
        sys.nativeScriptPromise = loadJs('/assets/native-core.js')
          .then(() => loadJs('/assets/native-renderer.js'))
          .then(() => { if (!sys.nativeController) throw new Error('原生设置初始化失败。'); })
          .catch(err => { sys.nativeScriptPromise = null; throw err; });
      } else if (window.__AGContextMeterHostTransport?.capabilities) {
        Object.assign(window.__AGContextMeterHostTransport.capabilities, caps);
      }
    }
    await sys.nativeScriptPromise;
  }

  async function openNative(sub = null, forceProbe = false) {
    try {
      await loadNativeBundle(forceProbe);
      if (state.page !== 'system' || sys.tab !== 'settings') return;
      const cleanSub = sub ? String(sub).replace(/^settings\//, '').trim() : '';
      const pageName = cleanSub === 'native-accounts'
        ? 'accounts'
        : cleanSub === 'glow'
          ? 'composer-glow'
          : cleanSub === 'progress'
            ? 'compaction'
            : 'settings';
      const target = sys.pendingNativeTarget;
      sys.pendingNativeTarget = null;
      sys.nativeController.open({
        page: pageName,
        ...(pageName === 'settings' && cleanSub ? { subpage: cleanSub } : { view: 'hub' }),
        ...(target ? { targetId: target.targetId, targetSelector: target.targetSelector, expandTarget: target.expandTarget, highlight: true } : {})
      });
      if (pageName === 'accounts') await sys.nativeController.refreshAccounts?.();
    } catch (err) {
      setNativeStatus(err.message, true);
    }
  }

  /* ---------- 5. 外观偏好与局域网说明 ---------- */
  function syncAppearanceState() {
    if (!sys.root) return;
    const curTheme = document.documentElement.dataset.theme || 'light';
    for (const card of $$('[data-theme-pick]', sys.root)) {
      const on = card.dataset.themePick === curTheme;
      card.classList.toggle('active', on);
      card.setAttribute('aria-checked', String(on));
      const badge = card.querySelector('.sys-theme-active-badge');
      if (badge) badge.hidden = !on;
    }
    const curDensity = document.documentElement.dataset.density === 'compact' ? 'compact' : 'standard';
    setActiveIn(sys.root, 'data-sys-density', curDensity);
    const maskInput = byId('sys-pref-mask');
    if (maskInput) maskInput.checked = Boolean(state.hideEmail);
    const navPref = localStorage.getItem('agy-management-nav') === 'closed' ? 'closed' : 'open';
    setActiveIn(sys.root, 'data-sys-sidebar', navPref);
  }

  function applySidebarPref(mode) {
    const next = mode === 'closed' ? 'closed' : 'open';
    localStorage.setItem('agy-management-nav', next);
    const app = byId('app');
    if (app && !narrowMq.matches) app.dataset.collapsed = String(next === 'closed');
    syncAppearanceState();
  }

  function renderLanInfo() {
    const kv = byId('sys-lan-kv');
    if (!kv) return;
    const st = sys.statusInfo;
    const origin = location.origin;
    const listenMode = !st
      ? '本机服务'
      : st.host === '0.0.0.0'
        ? '局域网可访问（监听 0.0.0.0:' + st.port + '）'
        : '仅本机回环（监听 ' + st.host + ':' + st.port + '）';
    kv.innerHTML =
      '<dt>当前访问地址</dt><dd><span class="sys-kv-val"><code>' + esc(origin) + '</code>' +
        '<button type="button" class="cx-icon-btn sm" data-sys-copy="' + esc(origin) + '" title="复制地址" aria-label="复制当前访问地址">' + icon('copy') + '</button></span></dd>' +
      '<dt>服务监听模式</dt><dd>' + esc(listenMode) + '</dd>' +
      '<dt>访问保护</dt><dd>已启用访问密钥与同源校验，API 仅在验证密钥后开放</dd>';
  }

  /* ---------- 6. 页签切换、刷新与挂载 ---------- */
  async function refreshCurrentTab() {
    if (sys.tab === 'runtime') {
      await Promise.all([loadRuntimeTab(false), load('routing', { force: true })]);
    } else if (sys.tab === 'terminal') {
      await loadTerminal(true);
    } else if (sys.tab === 'settings') {
      await openNative(state.params.sub || null, true);
    } else if (sys.tab === 'appearance') {
      await loadStatusInfo();
      syncAppearanceState();
    }
  }

  function switchTab(nextTab, { syncUrl = true, sub = null } = {}) {
    if (nextTab === 'logs') {
      navigate('logs', {}, { replace: true });
      return;
    }
    const valid = TABS.some(t => t.id === nextTab) ? nextTab : 'runtime';
    sys.tab = valid;
    if (syncUrl) setParams({ tab: valid, sub: valid === 'settings' && sub ? sub : undefined });
    setActiveIn(sys.root, 'data-sys-tab', valid);
    for (const pane of $$('[data-sys-pane]', sys.root)) {
      pane.hidden = pane.dataset.sysPane !== valid;
    }
    if (valid === 'runtime') {
      void loadRuntimeTab(true);
    } else if (valid === 'terminal') {
      if (!sys.terminalData) void loadTerminal(false);
    } else if (valid === 'settings') {
      void openNative(sub ?? state.params.sub ?? null);
    } else if (valid === 'appearance') {
      syncAppearanceState();
      if (!sys.statusInfo) void loadStatusInfo();
      else renderLanInfo();
    }
  }

  function mount(root) {
    sys.root = root;
    root.innerHTML =
      '<header class="cx-page-head">' +
        '<div class="sys-head-meta">' +
          '<div class="cx-eyebrow bar">SYSTEM · 运行时与系统设置</div>' +
          '<h1>系统运行与偏好设置</h1>' +
          '<p data-subtitle>查看本机 agy 运行状态、切号进程锁、终端命令清单与界面偏好。</p>' +
        '</div>' +
        '<div class="cx-page-actions">' +
          '<button id="sys-open-logs" class="cx-btn sm" type="button">查看完整日志 →</button>' +
          '<button id="sys-refresh" class="cx-btn sm" type="button">' + icon('refresh') + '刷新状态</button>' +
        '</div>' +
      '</header>' +

      tabsHtml(TABS, sys.tab, 'data-sys-tab') +

      /* Tab 1: 运行与诊断 */
      '<div data-sys-pane="runtime" class="stack loose">' +
        '<section id="sys-rt-strip" class="cx-stat-strip" aria-label="系统运行关键指标">' +
          '<article class="cx-stat tone-primary"><span class="cx-stat-label">服务运行与监听</span><span class="cx-skel h24 w60"></span></article>' +
          '<article class="cx-stat tone-ok"><span class="cx-stat-label">活跃 agy 进程</span><span class="cx-skel h24 w40"></span></article>' +
          '<article class="cx-stat tone-primary"><span class="cx-stat-label">本机 CLI 与适配</span><span class="cx-skel h24 w40"></span></article>' +
          '<article class="cx-stat tone-ok"><span class="cx-stat-label">实时连接与诊断</span><span class="cx-skel h24 w60"></span></article>' +
        '</section>' +

        '<section class="cx-grid c2">' +
          '<article class="cx-card">' +
            '<div class="cx-card-head">' +
              '<div><div class="cx-eyebrow bar">DIAGNOSTICS</div><h3 style="margin-top:3px">系统就绪诊断</h3><p id="sys-diag-desc" class="faint" style="font-size:12px;margin-top:2px">正在检查本机 agy 环境与本地存储…</p></div>' +
              '<button id="sys-recheck-btn" class="cx-btn sm" type="button">' + icon('shield') + '重新自检</button>' +
            '</div>' +
            '<div id="sys-diag-list" style="margin-top:10px"><div class="cx-card-body"><span class="cx-skel h60"></span></div></div>' +
            '<div class="sys-quick-actions">' +
              '<button type="button" class="cx-btn sm" data-route="logs">实时日志</button>' +
              '<button type="button" class="cx-btn sm" data-route="models">配置文件</button>' +
              '<button type="button" class="cx-btn sm" data-route="routing">路由调度</button>' +
            '</div>' +
          '</article>' +

          '<div class="stack">' +
            '<article class="cx-card">' +
              '<div class="cx-card-head"><div><div class="cx-eyebrow bar">HOST RUNTIME</div><h3 style="margin-top:3px">运行时与启动调用链</h3></div></div>' +
              '<div class="cx-card-body"><dl id="sys-chain-kv" class="cx-kv"></dl></div>' +
            '</article>' +
            '<article class="cx-card">' +
              '<div class="cx-card-head"><div><div class="cx-eyebrow bar">PATHS</div><h3 style="margin-top:3px">关键目录与文件</h3></div></div>' +
              '<div class="cx-card-body"><dl id="sys-paths-kv" class="cx-kv"></dl></div>' +
            '</article>' +
          '</div>' +
        '</section>' +

        '<section class="cx-section">' +
          '<div class="cx-section-head"><div><span class="cx-eyebrow bar">PROCESSES</span><h2>运行中的 agy 进程</h2><p id="sys-proc-desc">正在探测本机 agy 进程与会话关联…</p></div></div>' +
          '<div class="cx-card" id="sys-proc-card"><div class="cx-empty sm">正在探测运行进程…</div></div>' +
        '</section>' +
      '</div>' +

      /* Tab 2: 终端命令参考 */
      '<div data-sys-pane="terminal" hidden>' +
        '<div class="sys-term-layout">' +
          '<aside class="cx-card">' +
            '<div class="sys-term-nav-head">' +
              '<input id="sys-term-filter" class="cx-input sm" type="search" placeholder="筛选 agy 子命令…" aria-label="筛选子命令">' +
              '<button id="sys-term-reload" class="cx-btn sm" type="button" title="重新读取 agy --help">刷新</button>' +
            '</div>' +
            '<div id="sys-term-list" class="sys-term-list"><div class="cx-empty sm">正在读取命令列表…</div></div>' +
          '</aside>' +
          '<article class="cx-card" id="sys-term-detail">' +
            '<div class="cx-card-body"><div class="cx-empty sm">正在读取命令说明…</div></div>' +
          '</article>' +
        '</div>' +
      '</div>' +

      /* Tab 3: 上下文查看器设置（Context Viewer 原生设置中心） */
      '<div data-sys-pane="settings" hidden>' +
        '<article class="cx-card">' +
          '<div class="sys-native-bar">' +
            '<div class="sys-native-bar-left">' +
              '<span id="sys-native-conn" class="cx-badge">独立模式</span>' +
              '<span id="sys-native-status" class="muted" role="status">共享设置可直接保存；桌面窗口操作将在客户端连接后自动启用。</span>' +
            '</div>' +
            '<button id="sys-native-hub" class="cx-btn sm" type="button">设置首页</button>' +
          '</div>' +
          '<div id="native-region" class="sys-native-region"></div>' +
        '</article>' +
      '</div>' +

      /* Tab 4: 外观与偏好 */
      '<div data-sys-pane="appearance" hidden class="stack loose">' +
        '<section class="cx-section">' +
          '<div class="cx-section-head"><div><span class="cx-eyebrow bar">THEME</span><h2>界面主题方案</h2><p>外观偏好仅保存在当前浏览器，与右上角主题菜单保持联动。</p></div></div>' +
          '<div class="sys-theme-grid" role="radiogroup" aria-label="选择界面主题">' +
            THEME_CARDS.map(t =>
              '<button type="button" class="sys-theme-card" role="radio" data-theme-pick="' + t.id + '" aria-checked="false">' +
                '<div class="sys-theme-preview" data-preview="' + t.id + '" aria-hidden="true">' +
                  '<div class="sys-theme-preview-side">' +
                    '<span class="sys-theme-preview-bar"></span>' +
                    '<span class="sys-theme-preview-bar" style="width:54%"></span>' +
                    '<span class="sys-theme-preview-bar" style="width:62%"></span>' +
                  '</div>' +
                  '<div class="sys-theme-preview-main">' +
                    '<span class="sys-theme-preview-bar" style="width:42%"></span>' +
                    '<div class="sys-theme-preview-card">' +
                      '<span class="sys-theme-preview-bar" style="width:72%"></span>' +
                      '<div class="sys-theme-preview-foot">' +
                        '<span class="sys-theme-preview-accent"></span>' +
                        '<span class="sys-theme-preview-signal"></span>' +
                      '</div>' +
                    '</div>' +
                  '</div>' +
                '</div>' +
                '<div class="sys-theme-meta">' +
                  '<span class="row"><strong>' + esc(t.title) + '</strong><span class="cx-tag">' + esc(t.code) + '</span></span>' +
                  '<span class="cx-badge accent sm sys-theme-active-badge" hidden>使用中</span>' +
                '</div>' +
                '<p class="sys-theme-desc">' + esc(t.desc) + '</p>' +
              '</button>'
            ).join('') +
          '</div>' +
        '</section>' +

        '<section class="cx-section">' +
          '<div class="cx-section-head"><div><span class="cx-eyebrow bar">PREFERENCES</span><h2>显示、隐私与侧栏</h2><p>调整界面密度、演示时的邮箱遮挡以及侧边栏默认展开状态。</p></div></div>' +
          '<div class="cx-card">' +
            '<div class="sys-pref-row">' +
              '<div class="sys-pref-copy"><strong>界面密度</strong><p>紧凑模式收窄行高与卡片留白，适合同时巡检更多账号与会话。</p></div>' +
              segHtml([{ id: 'standard', label: '标准' }, { id: 'compact', label: '紧凑' }], 'standard', 'data-sys-density') +
            '</div>' +
            '<div class="sys-pref-row">' +
              '<div class="sys-pref-copy"><strong>邮箱隐私遮挡</strong><p>开启后隐藏账号邮箱中间字符，方便共享屏幕或截屏时保护隐私。</p></div>' +
              '<label class="cx-switch"><input id="sys-pref-mask" type="checkbox"><i></i><span>隐藏邮箱</span></label>' +
            '</div>' +
            '<div class="sys-pref-row">' +
              '<div class="sys-pref-copy"><strong>侧边栏默认状态</strong><p>桌面宽屏下默认展开完整导航文字，或收起为紧凑图标栏。</p></div>' +
              segHtml([{ id: 'open', label: '展开' }, { id: 'closed', label: '收起' }], 'open', 'data-sys-sidebar') +
            '</div>' +
          '</div>' +
        '</section>' +

        '<section class="cx-section">' +
          '<div class="cx-section-head"><div><span class="cx-eyebrow bar">ACCESS</span><h2>局域网与访问说明</h2><p>查看当前服务的监听范围与安全保护状态。</p></div></div>' +
          '<article class="cx-card">' +
            '<div class="cx-card-body stack">' +
              '<dl id="sys-lan-kv" class="cx-kv"></dl>' +
              '<div class="cx-note">默认情况下管理台仅监听本机回环地址（<code>127.0.0.1</code>）。如需在局域网内其他设备打开，可在启动服务时指定 <code>--host 0.0.0.0</code>，访问时仍需验证访问密钥。</div>' +
            '</div>' +
          '</article>' +
        '</section>' +
      '</div>';

    /* 事件委托与绑定 */
    root.addEventListener('click', e => {
      const tabBtn = e.target.closest('[data-sys-tab]');
      if (tabBtn) { switchTab(tabBtn.dataset.sysTab, { syncUrl: true, sub: null }); return; }

      const copyBtn = e.target.closest('[data-sys-copy]');
      if (copyBtn) { void copyText(copyBtn.dataset.sysCopy, '已复制到剪贴板。'); return; }

      const cmdBtn = e.target.closest('[data-term-cmd]');
      if (cmdBtn) { void selectTerminalCommand(cmdBtn.dataset.termCmd, ''); return; }

      const themeCard = e.target.closest('[data-theme-pick]');
      if (themeCard) { applyTheme(themeCard.dataset.themePick); return; }

      const densBtn = e.target.closest('[data-sys-density]');
      if (densBtn) { applyDensity(densBtn.dataset.sysDensity); return; }

      const sideBtn = e.target.closest('[data-sys-sidebar]');
      if (sideBtn) { applySidebarPref(sideBtn.dataset.sysSidebar); }
    });

    byId('sys-open-logs').onclick = () => navigate('logs');
    byId('sys-refresh').onclick = e => withBusy(e.currentTarget, refreshCurrentTab);
    byId('sys-recheck-btn').onclick = e => withBusy(e.currentTarget, () => loadRuntimeTab(false));

    byId('sys-term-filter').oninput = e => { sys.terminalQuery = e.target.value; renderTerminalNav(); };
    byId('sys-term-reload').onclick = e => withBusy(e.currentTarget, () => loadTerminal(true));
    byId('sys-native-hub').onclick = () => {
      setParams({ tab: 'settings', sub: undefined });
      void openNative(null);
    };
    byId('sys-pref-mask').onchange = e => applyMask(e.currentTarget.checked);

    /* 事件总线订阅 */
    bus.on('header:refresh', p => {
      if (p === 'system') void refreshCurrentTab();
    });
    bus.on('data:routing', () => {
      if (state.page === 'system' && sys.tab === 'runtime') renderRuntimeTab();
    });
    bus.on('theme', next => {
      syncNativeHostTheme(next);
      syncAppearanceState();
    });
    bus.on('density', syncAppearanceState);
    bus.on('mask', syncAppearanceState);
  }

  bus.on('data:overview', () => {
    if (sys.badgeProbed || !state.key) return;
    sys.badgeProbed = true;
    void api('/api/health/diagnostics').then(diag => {
      sys.diag = diag;
      updateSystemBadge(diag);
      if (state.page === 'system') {
        if (sys.tab === 'runtime') renderRuntimeTab();
        updateSubtitle();
      }
    }).catch(() => {});
  });

  registerCommands([
    { id: 'sys-runtime', title: '系统运行与诊断', hint: '系统', run: () => navigate('system', { tab: 'runtime' }) },
    { id: 'sys-logs', title: '查看实时日志', hint: '监控', run: () => navigate('logs') },
    { id: 'sys-terminal', title: 'agy 终端命令参考', hint: '系统', run: () => navigate('system', { tab: 'terminal' }) },
    { id: 'sys-settings', title: '上下文查看器设置', hint: '系统', run: () => navigate('system', { tab: 'settings' }) },
    { id: 'sys-appearance', title: '外观主题与偏好', hint: '系统', run: () => navigate('system', { tab: 'appearance' }) }
  ]);

  definePage('system', {
    title: '系统状态',
    group: '管理',
    mount,
    show(params) {
      if (params?.tab === 'logs') {
        navigate('logs', {}, { replace: true });
        return;
      }
      const targetTab = params?.tab && TABS.some(t => t.id === params.tab) ? params.tab : sys.tab;
      switchTab(targetTab, { syncUrl: false, sub: params?.sub || null });
      clearInterval(sys.timer);
      sys.timer = setInterval(() => {
        if (!document.hidden && state.page === 'system' && sys.tab === 'runtime') {
          void loadRuntimeTab(true);
        }
      }, 30000);
    },
    hide() {
      clearInterval(sys.timer);
      sys.timer = null;
    }
  });
})();

/* ---- cli-console-boot.js ---- */
/* ==========================================================================
   agy CLI 管理台 · 启动
   ========================================================================== */

applyTheme(localStorage.getItem('agy-account-ui-theme-v2') || 'light');
applyDensity(localStorage.getItem('agy-account-ui-density-v1'));
syncNavLayout();
narrowMq.addEventListener('change', syncNavLayout);

const edgeBtn = byId('sidebar-toggle-edge');
if (edgeBtn) edgeBtn.onclick = toggleNav;
const mobileBtn = byId('mobile-menu-btn');
if (mobileBtn) mobileBtn.onclick = toggleNav;
byId('nav-scrim').onclick = closeNavDrawer;

/* 右上角主题弹出菜单 */
const themeBtn = byId('theme-toggle');
const themePopover = byId('theme-popover');
const themeMenu = byId('theme-menu');
function closeThemeMenu() {
  if (!themePopover) return;
  themePopover.hidden = true;
  themeBtn?.setAttribute('aria-expanded', 'false');
}
if (themeBtn && themePopover) {
  themeBtn.onclick = e => {
    e.stopPropagation();
    const open = themePopover.hidden;
    themePopover.hidden = !open;
    themeBtn.setAttribute('aria-expanded', String(open));
  };
  themePopover.onclick = e => {
    const pick = e.target.closest('[data-theme-pick]');
    if (!pick) return;
    applyTheme(pick.dataset.themePick);
    closeThemeMenu();
  };
  document.addEventListener('mousedown', e => {
    if (!themePopover.hidden && themeMenu && !themeMenu.contains(e.target)) closeThemeMenu();
  });
}

const hdrRefresh = byId('hdr-refresh-btn');
if (hdrRefresh) {
  hdrRefresh.onclick = () => withBusy(hdrRefresh, async () => {
    await refreshAll();
    bus.emit('header:refresh', state.page);
    toast('已刷新当前数据。', 'success', 2000);
  });
}

byId('palette-btn').onclick = openPalette;
byId('me-card').onclick = () => { const acc = activeAccount(); navigate('accounts', acc ? { id: acc.accountId } : {}); };
byId('dialog-close').onclick = closeDialog;
byId('dialog').addEventListener('close', () => {
  if (dialogCleanup) { const f = dialogCleanup; dialogCleanup = null; try { f(); } catch {} }
  byId('dialog-body').replaceChildren();
});
byId('drawer-close').onclick = () => drawer.close();
byId('drawer-scrim').onclick = () => drawer.close();

document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); if (!byId('unlock').hidden) return; openPalette(); return; }
  if (e.key === 'Escape') {
    if (themePopover && !themePopover.hidden) { closeThemeMenu(); return; }
    if (drawer.isOpen() && !byId('dialog').open && !byId('confirm-dialog').open) drawer.close();
  }
});

document.addEventListener('click', e => {
  const acc = e.target.closest('[data-open-account]');
  if (acc && !e.target.closest('[data-stop]')) {
    e.preventDefault();
    const id = acc.dataset.openAccount;
    if (hooks.openAccount) hooks.openAccount(id); else navigate('accounts', { id });
    return;
  }
  const ses = e.target.closest('[data-open-session]');
  if (ses) {
    e.preventDefault();
    if (hooks.openSession) hooks.openSession(ses.dataset.openSession, ses.dataset.source || 'cli');
    else navigate('sessions', { id: ses.dataset.openSession });
    return;
  }
  const r = e.target.closest('[data-route]');
  if (r && !r.matches('a[href]')) {
    e.preventDefault();
    const params = r.dataset.routeTab ? { tab: r.dataset.routeTab } : {};
    navigate(r.dataset.route, params);
  }
});

addEventListener('hashchange', route);

function takeKeyFromUrl() {
  const url = new URL(location.href);
  const param = url.searchParams.get('key');
  if (param) {
    sessionStorage.setItem('agy-account-ui-key', param);
    url.searchParams.delete('key');
    history.replaceState(null, '', url.pathname + url.search + url.hash);
  }
  state.key = sessionStorage.getItem('agy-account-ui-key') || '';
}

let booted = false;
async function bootstrap() {
  if (!state.key) { showUnlock(true); return; }
  showUnlock(false);
  if (!booted) { booted = true; route(); }
  setLive('busy', '连接中');
  await Promise.all([load('overview', { force: true, silent: false }), load('routing', { force: true }), load('alerts', { force: true })]);
  void connectEvents();
}

byId('unlock-form').onsubmit = async e => {
  e.preventDefault();
  const key = byId('unlock-key').value.trim();
  if (!key) return;
  state.key = key;
  sessionStorage.setItem('agy-account-ui-key', key);
  try {
    await api('/api/accounts');
    byId('unlock-key').value = '';
    void bootstrap();
  } catch {}
};

setInterval(() => {
  if (document.hidden || !state.key || state.sseConnected) return;
  void refreshAll();
}, 45000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !state.key) return;
  if (Date.now() - (state.loaded.overview || 0) > 30000) void refreshAll();
  if (!state.sseConnected) void connectEvents();
});

takeKeyFromUrl();
void bootstrap();
};
