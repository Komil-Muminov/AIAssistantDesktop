<script lang="ts">
  import { invoke } from "@tauri-apps/api/core";
  import { getCurrentWindow } from "@tauri-apps/api/window";
  import { onMount, tick } from "svelte";
  import { Agent, TOOL_LABELS } from "$lib/agent";
  import { renderMarkdown } from "$lib/markdown";

  type Msg =
    | { kind: "user" | "bot" | "error"; text: string }
    | { kind: "tool"; text: string }
    | { kind: "confirm"; text: string; answered?: boolean; ok?: boolean; resolve: (ok: boolean) => void };

  const agent = new Agent();

  let messages = $state<Msg[]>([]);
  let input = $state("");
  let busy = $state(false);
  let showSettings = $state(false);
  let hasKey = $state(false);
  let keyInput = $state("");
  let modelInput = $state("");
  let settingsError = $state("");

  let scroller: HTMLDivElement;
  let textarea: HTMLTextAreaElement;

  const SUGGESTIONS = [
    "Найди мои PDF за этот месяц",
    "Переведи на английский то, что я скопировал",
    "Открой папку Загрузки",
    "Запусти калькулятор",
  ];

  onMount(async () => {
    const s: any = await invoke("get_settings");
    hasKey = s.has_key;
    modelInput = s.model;
    if (!hasKey) showSettings = true;
    textarea?.focus();

    // Окно снова показали по хоткею — сразу курсор в поле ввода.
    await getCurrentWindow().onFocusChanged(({ payload }) => {
      if (payload && !showSettings) textarea?.focus();
    });

  });

  async function scrollDown() {
    await tick();
    scroller?.scrollTo({ top: scroller.scrollHeight, behavior: "smooth" });
  }

  function push(m: Msg) {
    messages.push(m);
    scrollDown();
  }

  async function send(text = input) {
    text = text.trim();
    if (!text || busy) return;
    if (!hasKey) {
      showSettings = true;
      return;
    }
    input = "";
    busy = true;
    push({ kind: "user", text });
    try {
      const answer = await agent.send(text, {
        onTool: (name) => push({ kind: "tool", text: TOOL_LABELS[name] ?? name }),
        confirm: (question) =>
          new Promise<boolean>((resolve) => push({ kind: "confirm", text: question, resolve })),
      });
      push({ kind: "bot", text: answer || "Готово." });
    } catch (e) {
      push({ kind: "error", text: String(e).replace(/^Error:\s*/, "") });
    } finally {
      busy = false;
      await tick();
      textarea?.focus();
    }
  }

  function answer(m: Msg, ok: boolean) {
    if (m.kind !== "confirm" || m.answered) return;
    m.answered = true;
    m.ok = ok;
    m.resolve(ok);
  }

  function newChat() {
    if (busy) return;
    agent.reset();
    messages = [];
    textarea?.focus();
  }

  async function saveSettings() {
    settingsError = "";
    try {
      const s: any = await invoke("save_settings", {
        apiKey: keyInput.trim() ? keyInput.trim() : null,
        model: modelInput,
      });
      hasKey = s.has_key;
      modelInput = s.model;
      keyInput = "";
      if (!hasKey) {
        settingsError = "Вставь API-ключ из Google AI Studio.";
        return;
      }
      showSettings = false;
      await tick();
      textarea?.focus();
    } catch (e) {
      settingsError = String(e);
    }
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      send();
    }
  }

  function onWindowKey(e: KeyboardEvent) {
    if (e.key === "Escape") {
      if (showSettings && hasKey) showSettings = false;
      else if (!showSettings) getCurrentWindow().hide();
    }
  }
</script>

<svelte:window onkeydown={onWindowKey} />

<div class="app">
  <header>
    <div class="brand">
      <span class="orb" class:pulse={busy}></span>
      <div>
        <h1>Феномен</h1>
        <small>{busy ? "думаю…" : "Ctrl+Shift+Space"}</small>
      </div>
    </div>
    <div class="actions">
      <button class="icon" title="Новый чат" onclick={newChat} disabled={busy}>＋</button>
      <button class="icon" title="Настройки" onclick={() => (showSettings = !showSettings)}>⚙</button>
    </div>
  </header>

  {#if showSettings}
    <section class="settings">
      <h2>Настройки</h2>
      <label>
        API-ключ Gemini {hasKey ? "· сохранён ✓" : ""}
        <input
          type="password"
          placeholder={hasKey ? "оставь пустым, чтобы не менять" : "вставь ключ из aistudio.google.com"}
          bind:value={keyInput}
          onkeydown={(e) => e.key === "Enter" && saveSettings()}
        />
      </label>
      <label>
        Модель
        <input placeholder="gemini-flash-latest" bind:value={modelInput} />
      </label>
      <p class="hint">
        Ключ: Google AI Studio → Get API key. Он хранится только у тебя на компьютере.
      </p>
      {#if settingsError}<p class="err">{settingsError}</p>{/if}
      <div class="row">
        {#if hasKey}<button class="ghost" onclick={() => (showSettings = false)}>Отмена</button>{/if}
        <button class="primary" onclick={saveSettings}>Сохранить</button>
      </div>
    </section>
  {/if}

  <div class="chat" bind:this={scroller}>
    {#if messages.length === 0}
      <div class="empty">
        <span class="orb big"></span>
        <p>Привет! Я Феномен. Что сделать?</p>
        <div class="chips">
          {#each SUGGESTIONS as s}
            <button onclick={() => send(s)}>{s}</button>
          {/each}
        </div>
      </div>
    {/if}

    {#each messages as m}
      {#if m.kind === "user"}
        <div class="msg user">{m.text}</div>
      {:else if m.kind === "bot"}
        <div class="msg bot">{@html renderMarkdown(m.text)}</div>
      {:else if m.kind === "tool"}
        <div class="tool">{m.text}</div>
      {:else if m.kind === "error"}
        <div class="msg error">⚠ {m.text}</div>
      {:else if m.kind === "confirm"}
        <div class="msg confirm">
          <p>{m.text}</p>
          {#if m.answered}
            <small>{m.ok ? "✓ Разрешено" : "✕ Отменено"}</small>
          {:else}
            <div class="row">
              <button class="ghost" onclick={() => answer(m, false)}>Нет</button>
              <button class="primary" onclick={() => answer(m, true)}>Да</button>
            </div>
          {/if}
        </div>
      {/if}
    {/each}

    {#if busy}
      <div class="typing"><span></span><span></span><span></span></div>
    {/if}
  </div>

  <footer>
    <textarea
      bind:this={textarea}
      bind:value={input}
      onkeydown={onKey}
      rows="1"
      placeholder="Спроси или попроси что-нибудь…"
      disabled={busy}
    ></textarea>
    <button class="send" onclick={() => send()} disabled={busy || !input.trim()} title="Отправить">➤</button>
  </footer>
</div>

<style>
  :global(:root) {
    --bg: #0d0f14;
    --panel: #151922;
    --panel-2: #1c2130;
    --line: #262c3d;
    --text: #e8eaf0;
    --muted: #8a92a6;
    --accent: #7c5cff;
    --accent-2: #22d3ee;
    --danger: #ff6b6b;
    color-scheme: dark;
  }
  :global(html, body) {
    margin: 0;
    height: 100%;
    background: var(--bg);
    color: var(--text);
    font: 14px/1.5 "Segoe UI Variable", "Segoe UI", system-ui, sans-serif;
  }
  :global(*) {
    box-sizing: border-box;
  }

  .app {
    display: flex;
    flex-direction: column;
    height: 100vh;
  }

  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 12px 16px;
    border-bottom: 1px solid var(--line);
  }
  .brand {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  h1 {
    margin: 0;
    font-size: 16px;
    font-weight: 600;
    letter-spacing: 0.2px;
  }
  header small {
    color: var(--muted);
    font-size: 11px;
  }
  .actions {
    display: flex;
    gap: 6px;
  }

  .orb {
    width: 26px;
    height: 26px;
    border-radius: 50%;
    background: radial-gradient(circle at 30% 30%, var(--accent-2), var(--accent) 60%, #2b1a6b);
    box-shadow: 0 0 14px rgba(124, 92, 255, 0.5);
    flex: none;
  }
  .orb.big {
    width: 64px;
    height: 64px;
  }
  .orb.pulse {
    animation: pulse 1.2s ease-in-out infinite;
  }
  @keyframes pulse {
    50% {
      transform: scale(0.85);
      box-shadow: 0 0 22px rgba(34, 211, 238, 0.6);
    }
  }

  button {
    font: inherit;
    color: inherit;
    border: none;
    cursor: pointer;
  }
  button:disabled {
    opacity: 0.4;
    cursor: default;
  }
  .icon {
    width: 32px;
    height: 32px;
    border-radius: 8px;
    background: var(--panel-2);
    font-size: 16px;
  }
  .icon:hover:not(:disabled) {
    background: var(--line);
  }
  .primary {
    background: var(--accent);
    padding: 7px 16px;
    border-radius: 8px;
    font-weight: 600;
  }
  .ghost {
    background: var(--panel-2);
    padding: 7px 16px;
    border-radius: 8px;
  }
  .row {
    display: flex;
    gap: 8px;
    justify-content: flex-end;
  }

  .settings {
    padding: 14px 16px;
    background: var(--panel);
    border-bottom: 1px solid var(--line);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .settings h2 {
    margin: 0;
    font-size: 14px;
  }
  label {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 12px;
    color: var(--muted);
  }
  input,
  textarea {
    font: inherit;
    color: var(--text);
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: 8px;
    padding: 8px 10px;
    outline: none;
  }
  input:focus,
  textarea:focus {
    border-color: var(--accent);
  }
  .hint {
    margin: 0;
    font-size: 12px;
    color: var(--muted);
  }
  .err {
    margin: 0;
    color: var(--danger);
    font-size: 12px;
  }

  .chat {
    flex: 1;
    overflow-y: auto;
    padding: 16px;
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .empty {
    margin: auto;
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 12px;
    color: var(--muted);
  }
  .empty p {
    margin: 0;
    font-size: 15px;
    color: var(--text);
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 6px;
    max-width: 380px;
  }
  .chips button {
    background: var(--panel-2);
    border: 1px solid var(--line);
    border-radius: 999px;
    padding: 5px 12px;
    font-size: 12px;
  }
  .chips button:hover {
    border-color: var(--accent);
  }

  .msg {
    max-width: 88%;
    padding: 9px 13px;
    border-radius: 14px;
    word-wrap: break-word;
  }
  .user {
    align-self: flex-end;
    background: var(--accent);
    border-bottom-right-radius: 4px;
    white-space: pre-wrap;
  }
  .bot {
    align-self: flex-start;
    background: var(--panel-2);
    border-bottom-left-radius: 4px;
  }
  .bot :global(p) {
    margin: 0 0 6px;
  }
  .bot :global(p:last-child) {
    margin-bottom: 0;
  }
  .bot :global(.h) {
    font-weight: 600;
  }
  .bot :global(ul),
  .bot :global(ol) {
    margin: 4px 0 6px;
    padding-left: 20px;
  }
  .bot :global(code) {
    background: var(--bg);
    padding: 1px 5px;
    border-radius: 4px;
    font-family: Consolas, monospace;
    font-size: 12.5px;
  }
  .bot :global(pre) {
    background: var(--bg);
    padding: 10px;
    border-radius: 8px;
    overflow-x: auto;
    margin: 6px 0;
  }
  .bot :global(pre code) {
    padding: 0;
  }
  .error {
    align-self: flex-start;
    background: rgba(255, 107, 107, 0.12);
    border: 1px solid rgba(255, 107, 107, 0.35);
    color: #ffb3b3;
  }
  .tool {
    align-self: flex-start;
    font-size: 12px;
    color: var(--muted);
    padding-left: 4px;
  }
  .confirm {
    align-self: flex-start;
    background: var(--panel);
    border: 1px solid var(--accent);
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .confirm p {
    margin: 0;
    white-space: pre-wrap;
    word-break: break-all;
  }
  .confirm small {
    color: var(--muted);
  }

  .typing {
    display: flex;
    gap: 4px;
    padding: 6px 4px;
  }
  .typing span {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    background: var(--muted);
    animation: blink 1s infinite;
  }
  .typing span:nth-child(2) {
    animation-delay: 0.15s;
  }
  .typing span:nth-child(3) {
    animation-delay: 0.3s;
  }
  @keyframes blink {
    50% {
      opacity: 0.2;
    }
  }

  footer {
    display: flex;
    gap: 8px;
    padding: 12px 16px;
    border-top: 1px solid var(--line);
  }
  footer textarea {
    flex: 1;
    resize: none;
    max-height: 120px;
    field-sizing: content;
  }
  .send {
    width: 40px;
    border-radius: 10px;
    background: var(--accent);
    font-size: 15px;
  }
</style>
