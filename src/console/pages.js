/**
 * 控制台页面：安全入口（登录页）与应用列表页。
 *
 * 样式走 Design Token + Utility-First，脚本内联，不依赖任何外部资源；
 * 页面只做渲染与请求，应用数据一律由 /admin/api/apps 提供。
 */

const FAVICON = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%232f6fed'/%3E%3Cpath d='M10 10v12M10 16l6-6M10 16l6 6' stroke='%23fff' stroke-width='2.4' fill='none' stroke-linecap='round' stroke-linejoin='round'/%3E%3Cpath d='M21 12l4 4-4 4' stroke='%23fff' stroke-width='2.4' fill='none' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E";

const BASE_CSS = `
*, *::before, *::after { box-sizing: border-box; }

:root {
  color-scheme: light;
  --bg: #f5f6f8;
  --surface: #ffffff;
  --surface-glass: rgba(255, 255, 255, 0.82);
  --surface-muted: #f2f3f5;
  --surface-hover: #e9ebef;
  --border: #e2e5ea;
  --text-primary: #16181d;
  --text-muted: #666e7b;
  --text-faint: #8d95a1;
  --accent: #2f6fed;
  --accent-hover: #245bd0;
  --accent-soft: #ebf1fe;
  --on-accent: #ffffff;
  --danger: #c93a3a;
  --danger-soft: #fdecec;
  --success: #187a45;
  --focus-ring: #2f6fed;
  --overlay: rgba(16, 18, 23, 0.42);

  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-5: 20px;
  --space-6: 24px;
  --space-8: 32px;
  --space-10: 40px;

  --radius-sm: 6px;
  --radius-md: 10px;
  --radius-lg: 14px;

  --fs-xs: 12px;
  --fs-sm: 13px;
  --fs-md: 14px;
  --fs-lg: 16px;
  --fs-xl: 20px;

  --line-sm: 18px;
  --line-md: 22px;
  --line-lg: 28px;

  --font-sans: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif;
  --font-mono: ui-monospace, SFMono-Regular, "SF Mono", Menlo, Consolas, monospace;

  --blur-sm: 8px;
  --elev-2: 0 10px 28px rgba(16, 18, 23, 0.12);
  --elev-3: 0 20px 52px rgba(16, 18, 23, 0.18);

  --z-base: 0;
  --z-sticky: 30;
  --z-modal: 40;
  --z-toast: 50;

  --dur-fast: 120ms;
  --dur-base: 180ms;
  --dur-slow: 260ms;
  --ease: cubic-bezier(0.2, 0.8, 0.2, 1);
}

@media (prefers-color-scheme: dark) {
  :root {
    color-scheme: dark;
    --bg: #0f1115;
    --surface: #171a20;
    --surface-glass: rgba(23, 26, 32, 0.82);
    --surface-muted: #1e222a;
    --surface-hover: #262b34;
    --border: #2b3039;
    --text-primary: #edf0f4;
    --text-muted: #9aa3b2;
    --text-faint: #6e7787;
    --accent: #6b9bff;
    --accent-hover: #86aeff;
    --accent-soft: #1b2740;
    --on-accent: #0c1220;
    --danger: #ff8078;
    --danger-soft: #3a1f1e;
    --success: #5cd39b;
    --focus-ring: #86aeff;
    --overlay: rgba(0, 0, 0, 0.62);
    --elev-2: 0 10px 28px rgba(0, 0, 0, 0.46);
    --elev-3: 0 20px 52px rgba(0, 0, 0, 0.58);
  }
}

html { -webkit-text-size-adjust: 100%; }

body {
  margin: 0;
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
  background: var(--bg);
  color: var(--text-primary);
  font-family: var(--font-sans);
  font-size: var(--fs-md);
  line-height: var(--line-md);
  -webkit-font-smoothing: antialiased;
  user-select: none;
}

body.is-locked { overflow: hidden; }

button, input { font: inherit; color: inherit; }
button { border: 0; padding: 0; background: none; cursor: pointer; }
h1, h2, p { margin: 0; }
code { font-family: var(--font-mono); }

input, .selectable { user-select: text; }

a { color: var(--accent); text-decoration: none; }
a:hover { text-decoration: underline; }
a:focus-visible { outline: 2px solid var(--focus-ring); outline-offset: 2px; border-radius: var(--radius-sm); }

::selection { background: var(--accent-soft); color: var(--text-primary); }

* { scrollbar-width: thin; scrollbar-color: var(--border) transparent; }
::-webkit-scrollbar { width: 10px; height: 10px; }
::-webkit-scrollbar-track { background: transparent; }
::-webkit-scrollbar-thumb {
  background: var(--border);
  background-clip: content-box;
  border: 2px solid transparent;
  border-radius: 999px;
}
::-webkit-scrollbar-thumb:hover { background: var(--text-faint); background-clip: content-box; }

.u-col { display: flex; flex-direction: column; }
.u-row { display: flex; align-items: center; gap: var(--space-2); }
.u-grow { flex: 1; min-width: 0; }
.u-mono { font-family: var(--font-mono); font-size: var(--fs-sm); letter-spacing: 0.01em; }
.u-muted { color: var(--text-muted); }
.u-truncate { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  min-height: 36px;
  padding: 0 var(--space-4);
  border-radius: var(--radius-sm);
  background: var(--surface-muted);
  color: var(--text-primary);
  font-size: var(--fs-md);
  white-space: nowrap;
  transition: background var(--dur-fast) var(--ease), color var(--dur-fast) var(--ease),
    box-shadow var(--dur-fast) var(--ease), transform var(--dur-fast) var(--ease), opacity var(--dur-fast) var(--ease);
}
.btn:hover { background: var(--surface-hover); }
.btn:active { transform: translateY(1px); }
.btn:focus-visible { outline: 2px solid var(--focus-ring); outline-offset: -2px; }
.btn:disabled, .btn[aria-busy="true"] { opacity: 0.6; cursor: not-allowed; transform: none; }

.btn-primary { background: var(--accent); color: var(--on-accent); }
.btn-primary:hover { background: var(--accent-hover); }

.btn-ghost { background: transparent; box-shadow: inset 0 0 0 1px var(--border); color: var(--text-muted); }
.btn-ghost:hover { background: var(--surface-muted); color: var(--text-primary); }

.btn-xs { min-height: 28px; padding: 0 var(--space-3); font-size: var(--fs-xs); }

.field { display: flex; flex-direction: column; gap: var(--space-2); }
.label { font-size: var(--fs-sm); color: var(--text-muted); }
.field-error { font-size: var(--fs-sm); color: var(--danger); line-height: var(--line-sm); }

.input {
  width: 100%;
  min-height: 40px;
  padding: 0 var(--space-3);
  border: 0;
  border-radius: var(--radius-sm);
  background: var(--surface);
  color: var(--text-primary);
  font-size: var(--fs-md);
  appearance: none;
  box-shadow: inset 0 0 0 1px var(--border);
  transition: box-shadow var(--dur-fast) var(--ease);
}
.input::placeholder { color: var(--text-faint); }
.input:hover { box-shadow: inset 0 0 0 1px var(--text-faint); }
.input:focus { outline: none; box-shadow: inset 0 0 0 2px var(--accent); }

.alert {
  display: flex;
  gap: var(--space-2);
  padding: var(--space-3);
  border-radius: var(--radius-sm);
  background: var(--danger-soft);
  color: var(--danger);
  font-size: var(--fs-sm);
  line-height: var(--line-sm);
}
.alert::before { content: "!"; font-weight: 700; }

.hint { font-size: var(--fs-xs); color: var(--text-faint); line-height: var(--line-sm); }

.brand { display: flex; align-items: center; gap: var(--space-3); }
.brand-mark {
  width: 40px;
  height: 40px;
  flex: 0 0 auto;
  display: grid;
  place-items: center;
  border-radius: var(--radius-md);
  background: var(--accent-soft);
  color: var(--accent);
  font-family: var(--font-mono);
  font-size: var(--fs-sm);
  font-weight: 600;
}
.brand-name { font-size: var(--fs-lg); font-weight: 600; line-height: var(--line-lg); }
.brand-sub { font-size: var(--fs-sm); color: var(--text-muted); line-height: var(--line-sm); }

.auth { flex: 1; display: grid; place-items: center; padding: var(--space-6) var(--space-4); }
.auth-card {
  width: 100%;
  max-width: 368px;
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
  padding: var(--space-6);
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: inset 0 0 0 1px var(--border);
}
.state-title { font-size: var(--fs-xl); font-weight: 600; line-height: var(--line-lg); }
.state-desc { font-size: var(--fs-sm); color: var(--text-muted); line-height: var(--line-md); }

.topbar {
  position: sticky;
  top: 0;
  z-index: var(--z-sticky);
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-5);
  background: var(--surface-glass);
  backdrop-filter: blur(var(--blur-sm));
  box-shadow: inset 0 -1px 0 var(--border);
}

.page {
  flex: 1;
  width: 100%;
  max-width: 960px;
  margin: 0 auto;
  padding: var(--space-6) var(--space-5) var(--space-10);
  display: flex;
  flex-direction: column;
  gap: var(--space-5);
}

.section { display: flex; flex-direction: column; gap: var(--space-4); }
.section-head { display: flex; align-items: flex-end; gap: var(--space-4); flex-wrap: wrap; }
.section-title { font-size: var(--fs-xl); font-weight: 600; line-height: var(--line-lg); }
.section-sub { font-size: var(--fs-sm); color: var(--text-muted); }
/* 应用卡片并排显示：占位与空态都只占一张卡的高度，隐藏后不塌 */
.stack {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: var(--space-3);
}

.app {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-4);
  border-radius: var(--radius-md);
  background: var(--surface);
  box-shadow: inset 0 0 0 1px var(--border);
  transition: box-shadow var(--dur-base) var(--ease);
}
.app:hover { box-shadow: inset 0 0 0 1px var(--text-faint); }
.app.is-new { animation: flash var(--dur-slow) var(--ease); }
.app-head { display: flex; align-items: center; gap: var(--space-3); flex-wrap: wrap; }
.app-info { flex: 1; min-width: 140px; display: flex; flex-direction: column; gap: var(--space-1); }
.app-name { font-size: var(--fs-md); font-weight: 600; }
.app-meta { font-size: var(--fs-xs); color: var(--text-muted); line-height: var(--line-sm); }
.app-id-group { display: flex; align-items: center; gap: var(--space-2); max-width: 100%; }
.app-id {
  display: inline-block;
  max-width: 220px;
  padding: var(--space-1) var(--space-2);
  border-radius: var(--radius-sm);
  box-shadow: inset 0 0 0 1px var(--border);
  color: var(--text-muted);
  font-family: var(--font-mono);
  font-size: var(--fs-xs);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.app-key {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  border-radius: var(--radius-sm);
  box-shadow: inset 0 0 0 1px var(--border);
}
.key-label { min-width: 52px; font-size: var(--fs-xs); color: var(--text-faint); letter-spacing: 0.04em; }
.key-value { flex: 1; min-width: 0; font-size: var(--fs-sm); color: var(--text-primary); }

.empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  /* 占满整行，高度与一张应用卡片一致，空态/失败态不压缩列表区 */
  grid-column: 1 / -1;
  min-height: 188px;
  padding: var(--space-10) var(--space-5);
  border-radius: var(--radius-md);
  background: var(--surface);
  box-shadow: inset 0 0 0 1px var(--border);
  text-align: center;
}
.empty-title { font-size: var(--fs-md); font-weight: 600; }
.empty-desc { font-size: var(--fs-sm); color: var(--text-muted); max-width: 34ch; }

.sk {
  display: block;
  border-radius: var(--radius-sm);
  background: linear-gradient(90deg, var(--surface-muted) 25%, var(--surface-hover) 37%, var(--surface-muted) 63%);
  background-size: 400% 100%;
  animation: shimmer 1.4s var(--ease) infinite;
}
/* 占位卡与空态占满整行，宽度、高度都一致，骨架消失时不跳 */
.app.is-skeleton { grid-column: 1 / -1; }
.sk-title { height: var(--line-md); width: 180px; }
.sk-meta { height: var(--line-sm); width: 240px; }
/* 与真实行同高：行内按钮是 btn-xs 的 28px */
.sk-row { height: 28px; }

.overlay {
  position: fixed;
  inset: 0;
  z-index: var(--z-modal);
  display: grid;
  place-items: center;
  padding: var(--space-4);
  background: var(--overlay);
  backdrop-filter: blur(var(--blur-sm));
  opacity: 0;
  visibility: hidden;
  pointer-events: none;
  transition: opacity var(--dur-base) var(--ease), visibility var(--dur-base) var(--ease);
}
.overlay[data-open="true"] { opacity: 1; visibility: visible; pointer-events: auto; }

.modal {
  width: 100%;
  max-width: 400px;
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  padding: var(--space-5);
  border-radius: var(--radius-lg);
  background: var(--surface);
  box-shadow: var(--elev-3);
  transform: translateY(var(--space-3)) scale(0.98);
  transition: transform var(--dur-base) var(--ease);
}
.overlay[data-open="true"] .modal { transform: none; }
.modal-title { font-size: var(--fs-lg); font-weight: 600; line-height: var(--line-lg); }
.modal-sub { font-size: var(--fs-sm); color: var(--text-muted); }
.modal-actions { display: flex; justify-content: flex-end; gap: var(--space-2); }

.toast {
  position: fixed;
  left: 50%;
  bottom: calc(var(--space-6) + env(safe-area-inset-bottom));
  z-index: var(--z-toast);
  padding: var(--space-3) var(--space-4);
  border-radius: var(--radius-sm);
  background: var(--surface);
  box-shadow: var(--elev-2);
  font-size: var(--fs-sm);
  color: var(--text-primary);
  opacity: 0;
  pointer-events: none;
  transform: translate(-50%, var(--space-2));
  transition: opacity var(--dur-base) var(--ease), transform var(--dur-base) var(--ease);
}
.toast[data-show="true"] { opacity: 1; transform: translate(-50%, 0); }

@keyframes shimmer {
  from { background-position: 100% 0; }
  to { background-position: 0 0; }
}
@keyframes flash {
  from { box-shadow: inset 0 0 0 1px var(--accent); background: var(--accent-soft); }
  to { box-shadow: inset 0 0 0 1px var(--border); background: var(--surface); }
}

@media (max-width: 640px) {
  .topbar { padding: var(--space-3) var(--space-4); }
  .page { padding: var(--space-5) var(--space-4) var(--space-8); }
  .section-head { flex-direction: column; align-items: stretch; }
  .btn { min-height: 44px; }
  .btn-xs { min-height: 36px; }
  .app-id { max-width: 100%; }
  .app-key { flex-wrap: wrap; }
  .key-value { flex: 1 0 100%; order: 3; }
}

@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
  }
}
`;

/** 中文输入法下回车先用于选词：组合中与结束后 500ms 内都拦掉 */
const COMPOSITION_GUARD = `
  var composing = false;
  var lastComposedAt = 0;
  document.addEventListener('compositionstart', function () { composing = true; });
  document.addEventListener('compositionend', function () { composing = false; lastComposedAt = Date.now(); });
  document.addEventListener('keydown', function (event) {
    if (event.key !== 'Enter') return;
    if (composing || Date.now() - lastComposedAt < 500) event.preventDefault();
  }, true);
`;

const LOGIN_SCRIPT = `${COMPOSITION_GUARD}
  (function () {
    var form = document.getElementById('login-form');
    var button = document.getElementById('login-submit');

    form.addEventListener('submit', function (event) {
      if (form.getAttribute('data-submitting') === 'true') {
        event.preventDefault();
        return;
      }
      form.setAttribute('data-submitting', 'true');
      button.setAttribute('aria-busy', 'true');
      button.textContent = '验证中…';
    });
  })();
`;

const CONSOLE_SCRIPT = `${COMPOSITION_GUARD}
  (function () {
    var listEl = document.getElementById('list');
    var modalEl = document.getElementById('create-modal');
    var formEl = document.getElementById('create-form');
    var nameEl = document.getElementById('app-name');
    var nameErrorEl = document.getElementById('name-error');
    var submitEl = document.getElementById('create-submit');
    var createBtn = document.getElementById('create-btn');
    var toastEl = document.getElementById('toast');
    var agentKeyEl = document.getElementById('agent-key');
    var agentKeyValue = '';
    var agentEnabled = true;
    var agentEndpoint = window.location.origin + '/agent/api/apps';

    var apps = [];
    var revealed = {};
    var highlightId = '';
    var loaded = false;
    var loading = false;
    var toastTimer = 0;
    var lastFocus = null;

    function el(tag, className, text) {
      var node = document.createElement(tag);
      if (className) node.className = className;
      if (text !== undefined) node.textContent = text;
      return node;
    }

    function toast(message) {
      toastEl.textContent = message;
      toastEl.setAttribute('data-show', 'true');
      window.clearTimeout(toastTimer);
      toastTimer = window.setTimeout(function () {
        toastEl.setAttribute('data-show', 'false');
      }, 2200);
    }

    function copy(text, label) {
      var fail = function () { toast('复制失败，请手动选中文本后复制'); };
      if (!navigator.clipboard || !navigator.clipboard.writeText) { fail(); return; }
      navigator.clipboard.writeText(text).then(function () { toast('已复制 ' + label); }, fail);
    }

    function formatTime(value) {
      var date = new Date(value);
      if (!value || Number.isNaN(date.getTime())) return '';
      var pad = function (n) { return String(n).padStart(2, '0'); };
      return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) +
        ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes());
    }

    function maskKey(key) {
      var parts = String(key).split('.');
      if (parts.length < 3) return '••••••••';
      return parts[0] + '.' + parts[1] + '.••••••••••••';
    }

    function maskSecret(value) {
      return value ? value.slice(0, 4) + '••••••••••••' : '未配置';
    }

    function agentPrompt() {
      return [
        '你是 kv-manager 的运维智能体，可以增删改查应用凭据和 KV 数据。',
        '接口地址：' + agentEndpoint,
        'API Key：' + (agentKeyValue || '未配置') + '（每个请求头带 Authorization: Bearer <API Key>）',
        '第一步先请求 GET ' + window.location.origin + '/agent/api 读取全部接口说明（含每个接口的参数与示例），再按说明调用，不要猜参数。',
        '写数据要用该应用自己的 apikey，不是这个 Key。',
      ].join('\\n');
    }

    function setupAgentPanel() {
      var switchBtn = document.getElementById('agent-toggle');

      function renderAgentState() {
        switchBtn.textContent = agentEnabled ? '关闭接口' : '开启接口';
        switchBtn.setAttribute('aria-pressed', agentEnabled ? 'true' : 'false');
      }

      renderAgentState();

      document.getElementById('agent-endpoint').textContent = agentEndpoint;
      document.getElementById('agent-endpoint-copy').addEventListener('click', function () {
        copy(agentEndpoint, '接口地址');
      });

      switchBtn.addEventListener('click', function () {
        switchBtn.disabled = true;
        fetch('/admin/api/agent', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          credentials: 'same-origin',
          body: JSON.stringify({ enabled: !agentEnabled }),
        })
          .then(function (response) { return response.ok ? response.json() : null; })
          .then(function (data) {
            if (!data || !data.ok) { toast('切换失败，请重试'); return; }
            agentEnabled = data.agentEnabled;
            renderAgentState();
            toast(agentEnabled ? '智能体接口已开启' : '智能体接口已关闭');
          })
          .catch(function () { toast('网络异常，切换失败'); })
          .finally(function () { switchBtn.disabled = false; });
      });

      document.getElementById('agent-prompt-copy').addEventListener('click', function () {
        copy(agentPrompt(), '提示词');
      });

      var toggle = document.getElementById('agent-key-toggle');
      toggle.addEventListener('click', function () {
        if (!agentKeyValue) { toast('服务端未配置 AGENT_API_KEY'); return; }
        var shown = agentKeyEl.getAttribute('data-shown') === 'true';
        agentKeyEl.textContent = shown ? maskSecret(agentKeyValue) : agentKeyValue;
        agentKeyEl.setAttribute('data-shown', shown ? 'false' : 'true');
        toggle.textContent = shown ? '显示' : '隐藏';
      });

      document.getElementById('agent-key-copy').addEventListener('click', function () {
        if (!agentKeyValue) { toast('服务端未配置 AGENT_API_KEY'); return; }
        copy(agentKeyValue, 'api key');
      });

      fetch('/admin/api/config', { headers: { Accept: 'application/json' }, credentials: 'same-origin' })
        .then(function (response) { return response.ok ? response.json() : null; })
        .then(function (data) {
          if (!data || !data.ok) return;
          agentKeyValue = data.agentKey || '';
          agentKeyEl.textContent = maskSecret(agentKeyValue);
          agentEnabled = data.agentEnabled !== false;
          renderAgentState();
        })
        .catch(function () { /* 面板只做展示，失败不影响应用列表 */ });
    }

    function copyButton(text, label, target) {
      var button = el('button', 'btn btn-xs', '复制 ' + label);
      button.type = 'button';
      button.setAttribute('aria-label', '复制 ' + label + ' ' + target);
      button.addEventListener('click', function () { copy(text, label); });
      return button;
    }

    function valueRow(label, value) {
      var row = el('div', 'app-key');
      row.appendChild(el('span', 'key-label', label));
      var text = el('code', 'key-value u-truncate selectable', value);
      row.appendChild(text);
      return { row: row, text: text };
    }

    function card(app) {
      var node = el('article', 'app');
      if (app.appid === highlightId) node.classList.add('is-new');

      var head = el('div', 'app-head');
      var info = el('div', 'app-info');
      var created = formatTime(app.createdAt);
      info.appendChild(el('div', 'app-name u-truncate', app.name || app.appid));
      info.appendChild(el('div', 'app-meta', created ? '创建于 ' + created : '创建时间未知'));
      head.appendChild(info);

      var idGroup = el('div', 'app-id-group');
      idGroup.appendChild(el('code', 'app-id u-truncate selectable', app.appid));
      idGroup.appendChild(copyButton(app.appid, 'appid', app.appid));
      head.appendChild(idGroup);
      node.appendChild(head);

      var key = valueRow('apikey', revealed[app.appid] ? app.apikey : maskKey(app.apikey));
      var keyValue = key.text;

      var toggle = el('button', 'btn btn-xs', revealed[app.appid] ? '隐藏' : '显示');
      toggle.type = 'button';
      toggle.setAttribute('aria-pressed', revealed[app.appid] ? 'true' : 'false');
      toggle.setAttribute('aria-label', (revealed[app.appid] ? '隐藏' : '显示') + ' apikey');
      toggle.addEventListener('click', function () {
        revealed[app.appid] = !revealed[app.appid];
        keyValue.textContent = revealed[app.appid] ? app.apikey : maskKey(app.apikey);
        toggle.textContent = revealed[app.appid] ? '隐藏' : '显示';
        toggle.setAttribute('aria-pressed', revealed[app.appid] ? 'true' : 'false');
        toggle.setAttribute('aria-label', (revealed[app.appid] ? '隐藏' : '显示') + ' apikey');
      });

      key.row.appendChild(toggle);
      key.row.appendChild(copyButton(app.apikey, 'apikey', app.appid));
      node.appendChild(key.row);

      var endpoint = window.location.origin + '/v1/' + app.appid;
      var endpointRow = valueRow('接口地址', endpoint);
      endpointRow.row.appendChild(copyButton(endpoint, '接口地址', app.appid));
      node.appendChild(endpointRow.row);

      return node;
    }

    function render() {
      listEl.textContent = '';

      if (!loaded) return;

      if (apps.length === 0) {
        highlightId = '';
        var empty = el('div', 'empty');
        empty.appendChild(el('div', 'empty-title', '还没有应用'));
        empty.appendChild(el('div', 'empty-desc', '点击「新建应用」，输入名称后会自动生成 appid 与 apikey。'));
        listEl.appendChild(empty);
        return;
      }

      apps.forEach(function (app) { listEl.appendChild(card(app)); });
      highlightId = '';
    }

    function skeleton() {
      listEl.textContent = '';

      var node = el('article', 'app is-skeleton');
      var head = el('div', 'app-head');
      var info = el('div', 'app-info');
      info.appendChild(el('span', 'sk sk-title'));
      info.appendChild(el('span', 'sk sk-meta'));
      head.appendChild(info);
      node.appendChild(head);

      for (var i = 0; i < 2; i += 1) {
        var row = el('div', 'app-key');
        row.appendChild(el('span', 'sk sk-row u-grow'));
        node.appendChild(row);
      }

      listEl.appendChild(node);
    }

    function renderError(message) {
      loaded = false;
      listEl.textContent = '';
      var box = el('div', 'empty');
      box.appendChild(el('div', 'empty-title', '应用列表加载失败'));
      box.appendChild(el('div', 'empty-desc', message));
      var retry = el('button', 'btn btn-ghost', '重新加载');
      retry.type = 'button';
      retry.addEventListener('click', load);
      box.appendChild(retry);
      listEl.appendChild(box);
    }

    function load() {
      if (loading) return;
      loading = true;
      loaded = false;
      var timer = window.setTimeout(skeleton, 200);

      fetch('/admin/api/apps', { headers: { Accept: 'application/json' }, credentials: 'same-origin' })
        .then(function (response) {
          if (response.status === 401) { window.location.replace('/'); return null; }
          if (!response.ok) throw new Error('HTTP ' + response.status);
          return response.json();
        })
        .then(function (data) {
          if (!data) return;
          window.clearTimeout(timer);
          apps = Array.isArray(data.apps) ? data.apps : [];
          loaded = true;
          loading = false;
          render();
        })
        .catch(function () {
          window.clearTimeout(timer);
          loading = false;
          renderError('网络或服务端异常，请重试；仍失败时检查 Worker 日志与 KV 绑定。');
        });
    }

    function setBusy(busy) {
      submitEl.disabled = busy;
      submitEl.setAttribute('aria-busy', busy ? 'true' : 'false');
      submitEl.textContent = busy ? '生成中…' : '生成凭据';
    }

    function showNameError(message) {
      nameErrorEl.textContent = message;
      nameErrorEl.hidden = false;
      nameEl.focus();
    }

    function openModal() {
      lastFocus = document.activeElement;
      formEl.reset();
      nameErrorEl.hidden = true;
      modalEl.setAttribute('data-open', 'true');
      modalEl.setAttribute('aria-hidden', 'false');
      document.body.classList.add('is-locked');
      window.setTimeout(function () { nameEl.focus(); }, 0);
    }

    function closeModal() {
      modalEl.setAttribute('data-open', 'false');
      modalEl.setAttribute('aria-hidden', 'true');
      document.body.classList.remove('is-locked');
      if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
    }

    function focusables() {
      var nodes = modalEl.querySelectorAll('button, input, [tabindex]:not([tabindex="-1"])');
      return Array.prototype.filter.call(nodes, function (node) {
        return !node.disabled && node.offsetParent !== null;
      });
    }

    createBtn.addEventListener('click', openModal);

    Array.prototype.forEach.call(modalEl.querySelectorAll('[data-close]'), function (button) {
      button.addEventListener('click', closeModal);
    });

    modalEl.addEventListener('mousedown', function (event) {
      if (event.target === modalEl) closeModal();
    });

    modalEl.addEventListener('keydown', function (event) {
      if (modalEl.getAttribute('data-open') !== 'true') return;

      if (event.key === 'Escape') {
        event.preventDefault();
        closeModal();
        return;
      }
      if (event.key !== 'Tab') return;

      var nodes = focusables();
      if (nodes.length === 0) return;
      var first = nodes[0];
      var last = nodes[nodes.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });

    nameEl.addEventListener('input', function () {
      if (!nameErrorEl.hidden) nameErrorEl.hidden = true;
    });

    formEl.addEventListener('submit', function (event) {
      event.preventDefault();
      if (submitEl.getAttribute('aria-busy') === 'true') return;

      var name = nameEl.value.trim();
      if (!name) { showNameError('名称不能为空'); return; }
      if (name.length > 40) { showNameError('名称不能超过 40 字'); return; }

      nameErrorEl.hidden = true;
      setBusy(true);

      fetch('/admin/api/apps', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ name: name }),
      })
        .then(function (response) {
          if (response.status === 401) { window.location.replace('/'); return null; }
          return response.json().then(function (data) {
            return { ok: response.ok, data: data };
          });
        })
        .then(function (result) {
          if (!result) return;
          if (!result.ok) {
            showNameError(result.data && result.data.error ? result.data.error : '生成失败，请重试');
            return;
          }
          var created = result.data.app;
          apps.unshift(created);
          revealed[created.appid] = true;
          loaded = true;
          closeModal();
          highlightId = created.appid;
          render();
          toast('已生成 appid 与 apikey');
        })
        .catch(function () {
          showNameError('网络异常，凭据未生成；请检查连接后重试');
        })
        .finally(function () { setBusy(false); });
    });

    setupAgentPanel();
    load();
  })();
`;

const page = (title, body, script) => `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="color-scheme" content="light dark" />
<title>${title}</title>
<link rel="icon" href="${FAVICON}" />
<style>${BASE_CSS}</style>
</head>
<body>
${body}
${script ? `<script>${script}</script>` : ""}
</body>
</html>
`;

/** 拦截页：未登录、入口未配置、路径不存在都用它，样式与控制台一致 */
export function notFoundPage() {
  const body = `
<main class="auth">
  <section class="auth-card">
    <div class="brand">
      <div class="brand-mark" aria-hidden="true">KV</div>
      <div class="u-col">
        <div class="brand-name">KV Manager</div>
        <div class="brand-sub">404</div>
      </div>
    </div>
    <div class="u-col">
      <h1 class="state-title">页面不存在</h1>
      <p class="state-desc">这个地址没有可访问的内容，请确认链接是否完整，或回到入口重新进入。</p>
    </div>
  </section>
</main>`;

  return page("页面不存在 · KV Manager", body, "");
}

export function loginPage({ action = "/", error = "" } = {}) {
  const body = `
<main class="auth">
  <form class="auth-card" id="login-form" method="post" action="${action}">
    <div class="brand">
      <div class="brand-mark" aria-hidden="true">KV</div>
      <div class="u-col">
        <div class="brand-name">安全入口</div>
        <div class="brand-sub">KV Manager 控制台</div>
      </div>
    </div>
${error ? `    <div class="alert" role="alert">${error}</div>\n` : ""}    <div class="field">
      <label class="label" for="password">访问密码</label>
      <input class="input" id="password" name="password" type="password" autocomplete="current-password"
        placeholder="输入访问密码" required autofocus />
    </div>
    <button class="btn btn-primary" id="login-submit" type="submit">进入控制台</button>
    <p class="hint">密码取自 Worker 的 ADMIN_PASSWORD 密钥；验证通过后可管理全部应用的 appid 与 apikey。</p>
  </form>
</main>`;

  return page("安全入口 · KV Manager", body, LOGIN_SCRIPT);
}

export function consolePage() {
  const body = `
<header class="topbar">
  <div class="brand-mark" aria-hidden="true">KV</div>
  <div class="u-grow u-col">
    <div class="brand-name">KV Manager</div>
    <div class="brand-sub">应用凭据控制台</div>
  </div>
  <form method="post" action="/logout">
    <button class="btn btn-ghost" type="submit">退出登录</button>
  </form>
</header>
<main class="page">
  <section class="section">
    <div class="section-head">
      <div class="u-grow u-col">
        <h1 class="section-title">应用列表</h1>
        <p class="section-sub">每个应用一套 appid 与 apikey，数据按 appid 前缀隔离。</p>
      </div>
      <button class="btn btn-primary" id="create-btn" type="button">新建应用</button>
    </div>
    <div class="stack" id="list"></div>
  </section>

  <section class="section">
    <div class="section-head">
      <div class="u-grow u-col">
        <h2 class="section-title">智能体接口</h2>
        <p class="section-sub">智能体用这把 key 调 REST 接口增删改查应用，先读 <code>/agent/api</code> 拿全部接口说明。</p>
      </div>
      <button class="btn btn-ghost" type="button" id="agent-toggle">…</button>
      <button class="btn" type="button" id="agent-prompt-copy">复制提示词</button>
    </div>
    <div class="app">
      <div class="app-key">
        <span class="key-label">接口</span>
        <code class="key-value u-truncate selectable" id="agent-endpoint">加载中…</code>
        <button class="btn btn-xs" type="button" id="agent-endpoint-copy">复制接口</button>
      </div>
      <div class="app-key">
        <span class="key-label">api key</span>
        <code class="key-value u-truncate selectable" id="agent-key">••••••••</code>
        <button class="btn btn-xs" type="button" id="agent-key-toggle">显示</button>
        <button class="btn btn-xs" type="button" id="agent-key-copy">复制 api key</button>
      </div>
    </div>
  </section>
</main>

<div class="overlay" id="create-modal" data-open="false" aria-hidden="true" role="dialog" aria-modal="true"
  aria-labelledby="create-title">
  <form class="modal" id="create-form" novalidate>
    <div class="u-col">
      <h2 class="modal-title" id="create-title">新建应用</h2>
      <p class="modal-sub">输入名称后自动生成 appid 与 apikey，生成后可随时在列表里查看与复制。</p>
    </div>
    <div class="field">
      <label class="label" for="app-name">应用名称</label>
      <input class="input" id="app-name" name="name" maxlength="40" autocomplete="off"
        placeholder="例如：自由代理中心" />
      <p class="field-error" id="name-error" hidden></p>
    </div>
    <div class="modal-actions">
      <button class="btn btn-ghost" type="button" data-close>取消</button>
      <button class="btn btn-primary" id="create-submit" type="submit">生成凭据</button>
    </div>
  </form>
</div>

<div class="toast" id="toast" role="status" aria-live="polite"></div>`;

  return page("控制台 · KV Manager", body, CONSOLE_SCRIPT);
}
