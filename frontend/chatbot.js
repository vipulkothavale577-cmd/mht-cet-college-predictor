// Floating AI chat widget. Talks to OUR backend's /api/chat proxy —
// never calls Gemini directly, so the API key stays hidden server-side.

(function () {
  const API_BASE = "";
  let history = [];
  let open = false;

  const style = document.createElement("style");
  style.textContent = `
    .chat-fab {
      position: fixed; bottom: 24px; right: 24px; z-index: 999;
      width: 56px; height: 56px; border-radius: 50%;
      background: var(--safe, #5eead4); color: #04231f;
      border: none; cursor: pointer; font-size: 22px;
      display: flex; align-items: center; justify-content: center;
      box-shadow: 0 8px 24px rgba(94,234,212,0.35);
      transition: transform 0.25s cubic-bezier(.16,.8,.24,1);
    }
    .chat-fab:hover { transform: scale(1.08); }
    .chat-panel {
      position: fixed; bottom: 92px; right: 24px; z-index: 999;
      width: 340px; max-width: calc(100vw - 48px); height: 460px;
      background: rgba(10,14,26,0.92); backdrop-filter: blur(20px);
      border: 1px solid rgba(255,255,255,0.13); border-radius: 18px;
      display: flex; flex-direction: column; overflow: hidden;
      box-shadow: 0 20px 60px rgba(0,0,0,0.5);
      font-family: 'Inter', sans-serif;
      opacity: 0; transform: translateY(16px) scale(0.97); pointer-events: none;
      transition: opacity 0.25s ease, transform 0.25s ease;
    }
    .chat-panel.open { opacity: 1; transform: translateY(0) scale(1); pointer-events: auto; }
    .chat-head {
      padding: 14px 16px; border-bottom: 1px solid rgba(255,255,255,0.1);
      font-family: 'Clash Display', sans-serif; font-weight: 600; font-size: 14px;
      color: #eaf0fb; display: flex; align-items: center; justify-content: space-between;
    }
    .chat-title-wrap {
      display: flex; align-items: center; gap: 8px;
    }
    .chat-head .dot { width: 6px; height: 6px; border-radius: 50%; background: #5eead4; box-shadow: 0 0 8px #5eead4; }
    .chat-close-btn {
      background: transparent; border: none; color: #93a0be;
      font-size: 18px; line-height: 1; cursor: pointer; padding: 2px 6px;
      border-radius: 6px; transition: color 0.2s ease, background 0.2s ease;
    }
    .chat-close-btn:hover { color: #5eead4; background: rgba(255,255,255,0.08); }
    .chat-body { flex: 1; overflow-y: auto; padding: 14px; display: flex; flex-direction: column; gap: 10px; }
    .chat-msg { font-size: 13px; line-height: 1.5; padding: 9px 12px; border-radius: 12px; max-width: 85%; }
    .chat-msg.user { background: rgba(94,234,212,0.16); color: #eaf0fb; align-self: flex-end; }
    .chat-msg.bot { background: rgba(255,255,255,0.06); color: #eaf0fb; align-self: flex-start; }
    .chat-msg.typing { color: #93a0be; font-style: italic; }
    .chat-input-row { display: flex; gap: 8px; padding: 12px; border-top: 1px solid rgba(255,255,255,0.1); }
    .chat-input-row input {
      flex: 1; background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.13);
      border-radius: 100px; padding: 9px 14px; color: #eaf0fb; font-size: 13px; outline: none;
    }
    .chat-input-row button {
      background: #5eead4; border: none; border-radius: 100px; width: 36px; height: 36px;
      cursor: pointer; color: #04231f; font-size: 14px;
    }
    @media (max-width: 480px) { .chat-panel { right: 12px; left: 12px; width: auto; } .chat-fab { right: 16px; } }
  `;
  document.head.appendChild(style);

  const fab = document.createElement("button");
  fab.className = "chat-fab";
  fab.setAttribute("aria-label", "Ask AI assistant");
  fab.innerHTML = "💬";
  document.body.appendChild(fab);

  const panel = document.createElement("div");
  panel.className = "chat-panel";
  panel.innerHTML = `
    <div class="chat-head">
      <div class="chat-title-wrap">
        <span class="dot"></span> Ask about CAP admissions
      </div>
      <button class="chat-close-btn" id="chatClose" aria-label="Close chat">✕</button>
    </div>
    <div class="chat-body" id="chatBody">
      <div class="chat-msg bot">Hi! Ask me anything about MHT-CET categories, CAP rounds, or how this predictor works.</div>
    </div>
    <div class="chat-input-row">
      <input type="text" id="chatInput" placeholder="Type a question..." />
      <button id="chatSend">&#10148;</button>
    </div>
  `;
  document.body.appendChild(panel);

  const chatBody = panel.querySelector("#chatBody");
  const chatInput = panel.querySelector("#chatInput");
  const chatSend = panel.querySelector("#chatSend");
  const chatClose = panel.querySelector("#chatClose");

  function toggleChat(state) {
    open = typeof state === "boolean" ? state : !open;
    panel.classList.toggle("open", open);
    if (open) chatInput.focus();
  }

  fab.addEventListener("click", () => toggleChat());
  chatClose.addEventListener("click", () => toggleChat(false));

  function addMessage(text, role) {
    const el = document.createElement("div");
    el.className = `chat-msg ${role}`;
    el.textContent = text;
    chatBody.appendChild(el);
    chatBody.scrollTop = chatBody.scrollHeight;
    return el;
  }

  async function sendMessage() {
    const text = chatInput.value.trim();
    if (!text) return;
    chatInput.value = "";
    addMessage(text, "user");

    chatInput.disabled = true;
    chatSend.disabled = true;
    const typingEl = addMessage("Thinking...", "bot typing");

    try {
      const res = await fetch(`${API_BASE}/api/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text, history }),
      });
      const data = await res.json();
      typingEl.remove();

      if (!res.ok) {
        addMessage(`Error: ${data.error || "something went wrong"}`, "bot");
        return;
      }

      addMessage(data.reply, "bot");
      history.push({ role: "user", parts: [{ text }] });
      history.push({ role: "model", parts: [{ text: data.reply }] });
      if (history.length > 12) history = history.slice(-12);
    } catch (err) {
      typingEl.remove();
      addMessage("Couldn't reach the server. Is node server.js running?", "bot");
    } finally {
      chatInput.disabled = false;
      chatSend.disabled = false;
      chatInput.focus();
    }
  }

  chatSend.addEventListener("click", sendMessage);
  chatInput.addEventListener("keydown", (e) => { if (e.key === "Enter") sendMessage(); });
})();