# Nova-ai
Ai for intelligence
# NOVA AI
**Learn • Improve • Respect • Protect**

NOVA AI is a modern, full-stack AI assistant web application powered by Google’s official `@google/genai` SDK and an Express backend that keeps API secrets strictly on the server.

## Highlights
- **Futuristic Interface:** Dark mode with glowing purple/blue accents plus a Clean Light theme, custom NOVA SVG logo, animated orbital loader, and responsive mobile drawer.
- **Multilingual Intelligence:** Natural conversations in **English**, **Hindi (हिंदी)**, and **Hinglish**.
- **Search Grounding & Factuality:** Uses Google Search grounding when available on your API tier, shows source chips, and clearly separates verified facts from ungrounded knowledge.
- **NOVA’s Four Core Rules:** Enforced in the server-side system prompt and viewable inside Settings.
- **Security First:** API key lives only in `.env` on the server; rate limiting and XSS-safe Markdown rendering are built in.

---

## Setup Instructions

1. **Prerequisites:** Install **Node.js v20+** and obtain a free API key from [Google AI Studio](https://aistudio.google.com/).
2. **Install dependencies:**
   ```bash
   cd nova-ai
   npm install
