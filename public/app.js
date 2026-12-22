const STORAGE_KEYS = {
  CHATS: 'nova_ai_chats_v1',
  ACTIVE_ID: 'nova_ai_active_chat_v1',
  SETTINGS: 'nova_ai_settings_v1',
};

const DEFAULT_SETTINGS = {
  theme: 'dark',
  language: 'auto',
  useSearch: true,
  showBadges: true,
};

let state = {
  chats: [],
  activeChatId: null,
  settings: { ...DEFAULT_SETTINGS },
  isLoading: false,
  lastFailedChatId: null,
};

const el = {
  sidebar: document.getElementById('sidebar'),
  sidebarBackdrop: document.getElementById('sidebarBackdrop'),
  openSidebarBtn: document.getElementById('openSidebarBtn'),
  closeSidebarBtn: document.getElementById('closeSidebarBtn'),
  newChatBtn: document.getElementById('newChatBtn'),
  chatHistoryList: document.getElementById('chatHistoryList'),
  apiStatusPill: document.getElementById('apiStatusPill'),
  apiStatusText: document.getElementById('apiStatusText'),
  themeQuickToggle: document.getElementById('themeQuickToggle'),
  themeQuickIcon: document.getElementById('themeQuickIcon'),
  themeQuickLabel: document.getElementById('themeQuickLabel'),
  openSettingsBtn: document.getElementById('openSettingsBtn'),
  activeChatTitle: document.getElementById('activeChatTitle'),
  searchBadge: document.getElementById('searchBadge'),
  langBadge: document.getElementById('langBadge'),
  clearChatBtn: document.getElementById('clearChatBtn'),
  chatContainer: document.getElementById('chatContainer'),
  welcomeView: document.getElementById('welcomeView'),
  messagesList: document.getElementById('messagesList'),
  loadingIndicator: document.getElementById('loadingIndicator'),
  loadingText: document.getElementById('loadingText'),
  errorBanner: document.getElementById('errorBanner'),
  errorMessage: document.getElementById('errorMessage'),
  retryBtn: document.getElementById('retryBtn'),
  dismissErrorBtn: document.getElementById('dismissErrorBtn'),
  chatForm: document.getElementById('chatForm'),
  promptInput: document.getElementById('promptInput'),
  sendBtn: document.getElementById('sendBtn'),
  settingsModal: document.getElementById('settingsModal'),
  settingsBackdrop: document.getElementById('settingsBackdrop'),
  closeSettingsBtn: document.getElementById('closeSettingsBtn'),
  settingTheme: document.getElementById('settingTheme'),
  settingLanguage: document.getElementById('settingLanguage'),
  settingUseSearch: document.getElementById('settingUseSearch'),
  settingShowBadges: document.getElementById('settingShowBadges'),
  settingsApiDetails: document.getElementById('settingsApiDetails'),
  clearAllHistoryBtn: document.getElementById('clearAllHistoryBtn'),
};

function init() {
  loadState();
  applyTheme(state.settings.theme);
  syncSettingsUI();
  ensureActiveChat();
  renderSidebar();
  renderActiveChat();
  checkBackendHealth();
  bindEvents();
}

function loadState() {
  try {
    const savedChats = JSON.parse(localStorage.getItem(STORAGE_KEYS.CHATS) || '[]');
    if (Array.isArray(savedChats)) state.chats = savedChats;
    const savedSettings = JSON.parse(localStorage.getItem(STORAGE_KEYS.SETTINGS) || '{}');
    state.settings = { ...DEFAULT_SETTINGS, ...savedSettings };
    state.activeChatId = localStorage.getItem(STORAGE_KEYS.ACTIVE_ID);
  } catch {
    state.chats = [];
    state.settings = { ...DEFAULT_SETTINGS };
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEYS.CHATS, JSON.stringify(state.chats));
  if (state.activeChatId) localStorage.setItem(STORAGE_KEYS.ACTIVE_ID, state.activeChatId);
  localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(state.settings));
}

function createChatObject() {
  return {
    id: `chat_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    title: 'New Conversation',
    updatedAt: Date.now(),
    messages: [],
  };
}

function ensureActiveChat() {
  if (!state.chats.length) {
    const fresh = createChatObject();
    state.chats.unshift(fresh);
    state.activeChatId = fresh.id;
    saveState();
    return;
  }
  if (!state.chats.some((c) => c.id === state.activeChatId)) {
    state.activeChatId = state.chats[0].id;
    saveState();
  }
}

function getActiveChat() {
  return state.chats.find((c) => c.id === state.activeChatId) || state.chats[0];
}

async function checkBackendHealth() {
  try {
    const res = await fetch('/api/health');
    const data = await res.json();
    if (data.configured) {
      el.apiStatusPill.className = 'status-pill online';
      el.apiStatusText.textContent = `Gemini Ready (${data.model})`;
      el.settingsApiDetails.textContent = `API key secured via server .env • Active model: ${data.model}`;
    } else {
      el.apiStatusPill.className = 'status-pill offline';
      el.apiStatusText.textContent = 'API Key Missing (.env)';
      el.settingsApiDetails.textContent = 'GEMINI_API_KEY is missing in your server .env file. Check README.md to set up a free key.';
    }
  } catch {
    el.apiStatusPill.className = 'status-pill offline';
    el.apiStatusText.textContent = 'Server Offline';
    el.settingsApiDetails.textContent = 'Cannot connect to the NOVA AI backend server.';
  }
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  const isDark = theme === 'dark';
  el.themeQuickIcon.textContent = isDark ? '☀️' : '🌙';
  el.themeQuickLabel.textContent = isDark ? 'Light' : 'Dark';
}

function syncSettingsUI() {
  el.settingTheme.value = state.settings.theme;
  el.settingLanguage.value = state.settings.language;
  el.settingUseSearch.checked = state.settings.useSearch;
  el.settingShowBadges.checked = state.settings.showBadges;

  el.searchBadge.textContent = state.settings.useSearch ? '🌐 Web Grounding On' : '🌐 Web Grounding Off';
  el.searchBadge.classList.toggle('active', state.settings.useSearch);

  const langLabels = {
    auto: '🗣️ Auto (HI / Hinglish / EN)',
    english: '🗣️ English',
    hinglish: '🗣️ Hinglish',
    hindi: '🗣️ हिंदी',
  };
  el.langBadge.textContent = langLabels[state.settings.language] || langLabels.auto;
}

function renderSidebar() {
  el.chatHistoryList.innerHTML = '';
  if (!state.chats.length) {
    el.chatHistoryList.innerHTML = '<div class="history-empty">No conversations yet</div>';
    return;
  }

  for (const chat of state.chats) {
    const item = document.createElement('div');
    item.className = `history-item${chat.id === state.activeChatId ? ' active' : ''}`;
    item.dataset.chatId = chat.id;

    const title = document.createElement('span');
    title.className = 'history-item-title';
    title.textContent = chat.title;

    const delBtn = document.createElement('button');
    delBtn.className = 'history-delete-btn';
    delBtn.title = 'Delete conversation';
    delBtn.textContent = '✕';
    delBtn.dataset.deleteId = chat.id;

    item.append(title, delBtn);
    el.chatHistoryList.appendChild(item);
  }
}

function renderActiveChat() {
  const chat = getActiveChat();
  el.activeChatTitle.textContent = chat ? chat.title : 'New Conversation';
  el.messagesList.innerHTML = '';

  if (!chat || chat.messages.length === 0) {
    el.welcomeView.classList.remove('hidden');
    return;
  }

  el.welcomeView.classList.add('hidden');
  for (const msg of chat.messages) {
    el.messagesList.appendChild(buildMessageElement(msg));
  }
  scrollToBottom();
}

function buildMessageElement(msg) {
  const row = document.createElement('div');
  row.className = `message-row ${msg.role}`;

  const avatar = document.createElement('div');
  avatar.className = `avatar ${msg.role === 'user' ? 'avatar-user' : 'avatar-nova'}`;
  if (msg.role === 'user') {
    avatar.textContent = 'YOU';
  } else {
    avatar.innerHTML = `
      <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M24 6L28.2 19.8L42 24L28.2 28.2L24 42L19.8 28.2L6 24L19.8 19.8L24 6Z" fill="#A855F7"/>
        <circle cx="24" cy="24" r="3.5" fill="#FFFFFF"/>
      </svg>`;
  }

  const bubbleWrap = document.createElement('div');
  bubbleWrap.className = 'bubble-wrap';

  const bubble = document.createElement('div');
  bubble.className = 'bubble';
  if (msg.role === 'user') {
    bubble.textContent = msg.content;
  } else {
    bubble.innerHTML = renderSafeMarkdown(msg.content);
  }
  bubbleWrap.appendChild(bubble);

  if (msg.role === 'assistant') {
    const meta = document.createElement('div');
    meta.className = 'msg-meta';

    const copyBtn = document.createElement('button');
    copyBtn.className = 'copy-btn';
    copyBtn.type = 'button';
    copyBtn.textContent = '📋 Copy';
    copyBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(msg.content);
        copyBtn.textContent = '✅ Copied!';
        setTimeout(() => { copyBtn.textContent = '📋 Copy'; }, 1800);
      } catch {
        showError('Clipboard access was denied by your browser.', false);
      }
    });
    meta.appendChild(copyBtn);

    if (state.settings.showBadges) {
      const badge = document.createElement('span');
      if (msg.groundingUsed) {
        badge.className = 'fact-badge grounded';
        badge.textContent = '✓ Grounded with Google Search';
      } else {
        badge.className = 'fact-badge general';
        badge.textContent = 'ℹ Model Knowledge (Verify time-sensitive facts)';
      }
      meta.appendChild(badge);
    }

    bubbleWrap.appendChild(meta);

    if (state.settings.showBadges && msg.searchFallbackNote) {
      const note = document.createElement('div');
      note.className = 'fallback-note';
      note.textContent = msg.searchFallbackNote;
      bubbleWrap.appendChild(note);
    }

    if (state.settings.showBadges && Array.isArray(msg.sources) && msg.sources.length > 0) {
      const sourcesBox = document.createElement('div');
      sourcesBox.className = 'sources-box';
      for (const src of msg.sources) {
        if (!isSafeHttpUrl(src.url)) continue;
        const link = document.createElement('a');
        link.className = 'source-chip';
        link.href = src.url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = `🔗 ${src.title || src.url}`;
        link.title = src.url;
        sourcesBox.appendChild(link);
      }
      bubbleWrap.appendChild(sourcesBox);
    }
  }

  row.append(avatar, bubbleWrap);
  return row;
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isSafeHttpUrl(url) {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function renderSafeMarkdown(rawText) {
  const codeBlocks = [];
  let text = rawText.replace(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
    const id = codeBlocks.length;
    const safeLang = escapeHtml(lang || 'code');
    const safeCode = escapeHtml(code.replace(/\n$/, ''));
    codeBlocks.push(
      `<div class="code-block-wrap">
        <div class="code-block-header">
          <span>${safeLang}</span>
          <button type="button" class="code-copy-btn">Copy</button>
        </div>
        <pre><code>${safeCode}</code></pre>
      </div>`
    );
    return `@@CODE_BLOCK_${id}@@`;
  });

  text = escapeHtml(text);
  text = text.replace(/`([^`\n]+)`/g, '<code>$1</code>');
  text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/\*([^*\n]+)\*/g, '<em>$1</em>');
  text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, label, url) => {
    return `<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`;
  });

  const lines = text.split('\n');
  const html = [];
  let inUl = false;
  let inOl = false;

  const closeLists = () => {
    if (inUl) { html.push('</ul>'); inUl = false; }
    if (inOl) { html.push('</ol>'); inOl = false; }
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (/^@@CODE_BLOCK_\d+@@$/.test(trimmed)) {
      closeLists();
      html.push(trimmed);
      continue;
    }
    if (/^#{1,4}\s+/.test(trimmed)) {
      closeLists();
      const level = trimmed.match(/^(#{1,4})/)[1].length;
      html.push(`<h${level}>${trimmed.replace(/^#{1,4}\s+/, '')}</h${level}>`);
    } else if (/^>\s+/.test(trimmed)) {
      closeLists();
      html.push(`<blockquote>${trimmed.replace(/^>\s+/, '')}</blockquote>`);
    } else if (/^[-*•]\s+/.test(trimmed)) {
      if (inOl) { html.push('</ol>'); inOl = false; }
      if (!inUl) { html.push('<ul>'); inUl = true; }
      html.push(`<li>${trimmed.replace(/^[-*•]\s+/, '')}</li>`);
    } else if (/^\d+\.\s+/.test(trimmed)) {
      if (inUl) { html.push('</ul>'); inUl = false; }
      if (!inOl) { html.push('<ol>'); inOl = true; }
      html.push(`<li>${trimmed.replace(/^\d+\.\s+/, '')}</li>`);
    } else if (trimmed === '') {
      closeLists();
    } else {
      closeLists();
      html.push(`<p>${trimmed}</p>`);
    }
  }
  closeLists();

  let finalHtml = html.join('\n');
  codeBlocks.forEach((block, i) => {
    finalHtml = finalHtml.replace(`@@CODE_BLOCK_${i}@@`, block);
  });
  return finalHtml;
}

async function requestAssistantReply(chat) {
  setLoading(true);
  hideError();
  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: chat.messages.map((m) => ({ role: m.role, content: m.content })),
        useSearch: state.settings.useSearch,
        language: state.settings.language,
      }),
    });

    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Failed to get a response from NOVA AI.');
    }

    state.lastFailedChatId = null;
    chat.messages.push({
      role: 'assistant',
      content: data.reply,
      sources: data.sources || [],
      groundingUsed: Boolean(data.groundingUsed),
      searchFallbackNote: data.searchFallbackNote || null,
    });
    chat.updatedAt = Date.now();
    saveState();
    renderActiveChat();
  } catch (err) {
    state.lastFailedChatId = chat.id;
    showError(err.message || 'Network error. Confirm the NOVA AI backend server is running.', true);
  } finally {
    setLoading(false);
    el.promptInput.focus();
  }
}

async function sendMessage(text) {
  const prompt = text.trim();
  if (!prompt || state.isLoading) return;

  const chat = getActiveChat();
  if (chat.messages.length === 0) {
    chat.title = prompt.length > 42 ? `${prompt.slice(0, 42)}...` : prompt;
  }

  chat.messages.push({ role: 'user', content: prompt });
  chat.updatedAt = Date.now();
  saveState();

  renderSidebar();
  renderActiveChat();

  el.promptInput.value = '';
  autoResizeTextarea();
  await requestAssistantReply(chat);
}

function startNewChat() {
  const active = getActiveChat();
  if (active && active.messages.length === 0) {
    closeMobileSidebar();
    el.promptInput.focus();
    return;
  }
  const fresh = createChatObject();
  state.chats.unshift(fresh);
  state.activeChatId = fresh.id;
  saveState();
  renderSidebar();
  renderActiveChat();
  hideError();
  closeMobileSidebar();
  el.promptInput.focus();
}

function clearCurrentChat() {
  const chat = getActiveChat();
  if (!chat || chat.messages.length === 0) return;
  chat.messages = [];
  chat.title = 'New Conversation';
  chat.updatedAt = Date.now();
  saveState();
  renderSidebar();
  renderActiveChat();
  hideError();
}

function deleteChat(chatId) {
  state.chats = state.chats.filter((c) => c.id !== chatId);
  if (state.activeChatId === chatId) {
    state.activeChatId = state.chats[0]?.id || null;
  }
  ensureActiveChat();
  saveState();
  renderSidebar();
  renderActiveChat();
}

function setLoading(loading) {
  state.isLoading = loading;
  el.sendBtn.disabled = loading;
  el.loadingText.textContent = state.settings.useSearch
    ? 'NOVA is thinking & checking grounding...'
    : 'NOVA is thinking...';
  el.loadingIndicator.classList.toggle('hidden', !loading);
  if (loading) scrollToBottom();
}

function showError(msg, canRetry = true) {
  el.errorMessage.textContent = msg;
  el.retryBtn.classList.toggle('hidden', !canRetry);
  el.errorBanner.classList.remove('hidden');
}

function hideError() {
  el.errorBanner.classList.add('hidden');
}

function scrollToBottom() {
  requestAnimationFrame(() => {
    el.chatContainer.scrollTop = el.chatContainer.scrollHeight;
  });
}

function autoResizeTextarea() {
  el.promptInput.style.height = 'auto';
  el.promptInput.style.height = `${Math.min(el.promptInput.scrollHeight, 180)}px`;
}

function openMobileSidebar() {
  el.sidebar.classList.add('open');
  el.sidebarBackdrop.classList.add('open');
}

function closeMobileSidebar() {
  el.sidebar.classList.remove('open');
  el.sidebarBackdrop.classList.remove('open');
}

function bindEvents() {
  el.chatForm.addEventListener('submit', (e) => {
    e.preventDefault();
    sendMessage(el.promptInput.value);
  });

  el.promptInput.addEventListener('input', autoResizeTextarea);
  el.promptInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      sendMessage(el.promptInput.value);
    }
  });

  el.welcomeView.addEventListener('click', (e) => {
    const card = e.target.closest('.starter-card');
    if (card?.dataset.prompt) sendMessage(card.dataset.prompt);
  });

  el.messagesList.addEventListener('click', async (e) => {
    const btn = e.target.closest('.code-copy-btn');
    if (!btn) return;
    const codeEl = btn.closest('.code-block-wrap')?.querySelector('pre code');
    if (!codeEl) return;
    await navigator.clipboard.writeText(codeEl.textContent || '');
    btn.textContent = 'Copied!';
    setTimeout(() => { btn.textContent = 'Copy'; }, 1600);
  });

  el.newChatBtn.addEventListener('click', startNewChat);
  el.clearChatBtn.addEventListener('click', clearCurrentChat);

  el.chatHistoryList.addEventListener('click', (e) => {
    const delBtn = e.target.closest('[data-delete-id]');
    if (delBtn) {
      e.stopPropagation();
      deleteChat(delBtn.dataset.deleteId);
      return;
    }
    const item = e.target.closest('.history-item');
    if (item?.dataset.chatId) {
      state.activeChatId = item.dataset.chatId;
      saveState();
      renderSidebar();
      renderActiveChat();
      hideError();
      closeMobileSidebar();
    }
  });

  el.openSidebarBtn.addEventListener('click', openMobileSidebar);
  el.closeSidebarBtn.addEventListener('click', closeMobileSidebar);
  el.sidebarBackdrop.addEventListener('click', closeMobileSidebar);

  el.themeQuickToggle.addEventListener('click', () => {
    state.settings.theme = state.settings.theme === 'dark' ? 'light' : 'dark';
    applyTheme(state.settings.theme);
    syncSettingsUI();
    saveState();
  });

  el.openSettingsBtn.addEventListener('click', () => {
    checkBackendHealth();
    el.settingsModal.classList.remove('hidden');
  });
  el.closeSettingsBtn.addEventListener('click', () => el.settingsModal.classList.add('hidden'));
  el.settingsBackdrop.addEventListener('click', () => el.settingsModal.classList.add('hidden'));

  el.settingTheme.addEventListener('change', (e) => {
    state.settings.theme = e.target.value;
    applyTheme(state.settings.theme);
    syncSettingsUI();
    saveState();
  });

  el.settingLanguage.addEventListener('change', (e) => {
    state.settings.language = e.target.value;
    syncSettingsUI();
    saveState();
  });

  el.settingUseSearch.addEventListener('change', (e) => {
    state.settings.useSearch = e.target.checked;
    syncSettingsUI();
    saveState();
  });

  el.settingShowBadges.addEventListener('change', (e) => {
    state.settings.showBadges = e.target.checked;
    saveState();
    renderActiveChat();
  });

  el.clearAllHistoryBtn.addEventListener('click', () => {
    state.chats = [createChatObject()];
    state.activeChatId = state.chats[0].id;
    saveState();
    renderSidebar();
    renderActiveChat();
    hideError();
    el.settingsModal.classList.add('hidden');
  });

  el.retryBtn.addEventListener('click', () => {
    if (state.isLoading) return;
    const targetChat = state.chats.find((c) => c.id === state.lastFailedChatId) || getActiveChat();
    if (targetChat && targetChat.messages[targetChat.messages.length - 1]?.role === 'user') {
      state.activeChatId = targetChat.id;
      renderSidebar();
      renderActiveChat();
      requestAssistantReply(targetChat);
    }
  });

  el.dismissErrorBtn.addEventListener('click', hideError);
}

init();
