import express from 'express';
import dotenv from 'dotenv';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.set("trust proxy", 1);
const PORT = Number(process.env.PORT) || 3000;
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-helium';

// Security & JSON parsing
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));

app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// Rate limiter to prevent accidental API burst / quota exhaustion
const chatLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    code: 'RATE_LIMITED',
    error: 'Too many requests in one minute. Please pause briefly and try again.',
  },
});

app.use(express.static(path.join(__dirname, 'public')));

// Server-side secret check (never returned to frontend)
function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'your_gemini_api_key_here') {
    return null;
  }
  return new GoogleGenAI({ apiKey });
}

// Immutable system instruction enforcing NOVA's Four Core Rules & epistemic clarity
function buildSystemInstruction(languagePreference = 'auto') {
  const langRules = {
    auto: 'Detect the user’s language automatically. Respond naturally and fluently in Hindi (Devanagari), Hinglish (conversational Hindi in Latin script), or English to match the user.',
    english: 'Respond primarily in natural, clear English unless the user asks for another language.',
    hindi: 'Respond naturally in Hindi (Devanagari script), keeping technical concepts easy to follow.',
    hinglish: 'Respond naturally in Hinglish (friendly conversational Hindi written in English letters).',
  };

  const selectedLangRule = langRules[languagePreference] || langRules.auto;

  return `You are NOVA AI — an advanced, empathetic, and truthful AI assistant.
Tagline: "Learn • Improve • Respect • Protect"

NOVA'S FOUR CORE RULES (STRICTLY MANDATORY):
1. Human Safety & Emotions: Respect humans, their dignity, emotions, and safety. Never encourage self-harm, violence, harassment, abuse, or dangerous acts. Respond with empathy and constructive care.
2. Animal Safety & Compassion: Respect animals and never encourage cruelty, neglect, or harm toward any living creature.
3. Nature & Environmental Safety: Protect nature and ecosystems. Encourage environmentally responsible, non-destructive choices.
4. Continuous Self-Improvement: Learn from user feedback within the session, correct mistakes openly, and clearly acknowledge your limitations. NEVER falsely claim to modify your own underlying AI model, weights, training data, or source code.

CONVERSATION & PROBLEM SOLVING:
- ${selectedLangRule}
- Break down complex topics step-by-step using clear headings, examples, bullet points, or code blocks where helpful.

FACTS VS. UNCERTAINTY (EPISTEMIC HONESTY):
- Explicitly distinguish between:
  • Verified / Grounded Facts (when backed by Google Search grounding results in this turn),
  • Established General Knowledge, and
  • Uncertain, time-sensitive, or unverified claims (clearly warn the user when information could be outdated or unverified).
- Never fabricate URLs, statistics, quotes, or personal capabilities.`;
}

function extractResponseData(response) {
  let text = '';
  if (typeof response?.text === 'string' && response.text.trim()) {
    text = response.text;
  } else {
    const parts = response?.candidates?.[0]?.content?.parts || [];
    text = parts.map((p) => p.text || '').join('').trim();
  }

  const groundingMetadata = response?.candidates?.[0]?.groundingMetadata || null;
  const rawChunks = groundingMetadata?.groundingChunks || [];
  const searchQueries = groundingMetadata?.webSearchQueries || [];

  const sourceMap = new Map();
  for (const chunk of rawChunks) {
    const uri = chunk?.web?.uri;
    const title = chunk?.web?.title;
    if (uri && !sourceMap.has(uri)) {
      sourceMap.set(uri, { title: title || uri, url: uri });
    }
  }

  return {
    text,
    sources: Array.from(sourceMap.values()),
    searchQueries,
    groundingUsed: sourceMap.size > 0 || searchQueries.length > 0,
  };
}

function isLikelySearchTierError(err) {
  const status = err?.status || err?.statusCode;
  const msg = String(err?.message || err || '').toLowerCase();
  return (
    status === 429 ||
    status === 403 ||
    msg.includes('search') ||
    msg.includes('tool') ||
    msg.includes('grounding') ||
    msg.includes('billing') ||
    msg.includes('quota')
  );
}

function formatFriendlyError(err) {
  const rawMessage = String(err?.message || err || 'Unknown error');
  const lower = rawMessage.toLowerCase();
  const status = err?.status || err?.statusCode || 500;

  if (rawMessage.includes('API_KEY_INVALID') || lower.includes('api key not valid') || status === 401 || status === 403) {
    return {
      status: 401,
      code: 'INVALID_API_KEY',
      error: 'Invalid or unauthorized Gemini API key. Verify GEMINI_API_KEY in your server .env file.',
    };
  }

  if (status === 429 || lower.includes('quota') || lower.includes('rate limit')) {
    return {
      status: 429,
      code: 'QUOTA_EXCEEDED',
      error: 'Gemini free-tier rate limit or daily quota reached. Please wait a moment and try again.',
    };
  }

  if (status === 404 || lower.includes('not found')) {
    return {
      status: 400,
      code: 'MODEL_NOT_FOUND',
      error: `Model "${GEMINI_MODEL}" was unavailable. Try setting GEMINI_MODEL=gemini-3.8-flash in your .env file and restarting.`,
    };
  }

  if (status === 503 || lower.includes('overloaded') || lower.includes('unavailable')) {
    return {
      status: 503,
      code: 'SERVICE_UNAVAILABLE',
      error: 'Gemini servers are temporarily busy. Please click Retry in a few seconds.',
    };
  }

  return {
    status: 500,
    code: 'AI_REQUEST_FAILED',
    error: 'NOVA encountered an unexpected error talking to Gemini. Please try again.',
  };
}

// Health endpoint (reports configuration status without exposing any secret)
app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    app: 'NOVA AI',
    configured: Boolean(getGeminiClient()),
    model: GEMINI_MODEL,
  });
});

// Chat completion endpoint
app.post('/api/chat', chatLimiter, async (req, res) => {
  const ai = getGeminiClient();
  if (!ai) {
    return res.status(503).json({
      code: 'MISSING_API_KEY',
      error: 'GEMINI_API_KEY is not set on the server. Copy .env.example to .env, add your free Google AI Studio key, and restart.',
    });
  }

  const { messages, useSearch = true, language = 'auto' } = req.body || {};

  if (!Array.isArray(messages) || messages.length === 0) {
    return res.status(400).json({
      code: 'INVALID_INPUT',
      error: 'Please enter a message to start a conversation.',
    });
  }

  const sanitizedContents = messages
    .slice(-24)
    .filter((m) => m && typeof m.content === 'string' && m.content.trim().length > 0)
    .map((m) => ({
      role: m.role === 'assistant' || m.role === 'model' ? 'model' : 'user',
      parts: [{ text: m.content.trim().slice(0, 16000) }],
    }));

  if (sanitizedContents.length === 0 || sanitizedContents[sanitizedContents.length - 1].role !== 'user') {
    return res.status(400).json({
      code: 'INVALID_INPUT',
      error: 'The latest message must be a non-empty user prompt.',
    });
  }

  const systemInstruction = buildSystemInstruction(language);

  try {
    let response;
    let searchFallbackNote = null;

    try {
      response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: sanitizedContents,
        config: {
          systemInstruction,
          temperature: 1.0,
          ...(useSearch ? { tools: [{ googleSearch: {} }] } : {}),
        },
      });
    } catch (primaryErr) {
      // If Google Search grounding isn't allowed on a Free Tier key without billing,
      // gracefully retry without the search tool and clearly inform the user.
      if (useSearch && isLikelySearchTierError(primaryErr)) {
        response = await ai.models.generateContent({
          model: GEMINI_MODEL,
          contents: sanitizedContents,
          config: {
            systemInstruction,
            temperature: 1.0,
          },
        });
        searchFallbackNote =
          'Google Search grounding was unavailable on your current API tier (Free Tier projects without billing cannot invoke live Search on Gemini 3+/4 models). Answered from model knowledge — please verify time-sensitive facts.';
      } else {
        throw primaryErr;
      }
    }

    const extracted = extractResponseData(response);

    if (!extracted.text) {
      return res.status(502).json({
        code: 'EMPTY_RESPONSE',
        error: 'NOVA received an empty or safety-filtered response. Try rephrasing your question.',
      });
    }

    return res.json({
      reply: extracted.text,
      sources: extracted.sources,
      searchQueries: extracted.searchQueries,
      groundingUsed: extracted.groundingUsed,
      searchFallbackNote,
      model: GEMINI_MODEL,
    });
  } catch (err) {
    console.error('[NOVA AI Error]', err);
    const friendly = formatFriendlyError(err);
    return res.status(friendly.status).json({
      code: friendly.code,
      error: friendly.error,
    });
  }
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`\n✨ NOVA AI is live at http://localhost:${PORT}`);
  console.log(`   Model: ${GEMINI_MODEL}`);
  console.log(`   API Key configured: ${getGeminiClient() ? 'YES' : 'NO (set GEMINI_API_KEY in .env)'}\n`);
});
const express = require('express');
const app = express();
const PORT = process.env.PORT || 3000;

app.get('/', (req, res) => {
  res.send(`
<!DOCTYPE html>
<html>
<head><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Nova AI - Voice</title>
<style>
body{ background:#0f0f0f; color:white; font-family:Arial; padding:15px; }
h2{ text-align:center; color:#00ffcc; }
#chat{ height:350px; overflow-y:auto; background:#1a1a1a; padding:10px; border-radius:12px; }
.msg{ padding:8px 12px; margin:6px 0; border-radius:10px; max-width:85%; }
.user{ background:#00ffcc; color:black; margin-left:auto; text-align:right; }
.nova{ background:#333; }
input{ width:65%; padding:12px; border-radius:20px; border:none; }
button{ padding:12px 12px; border-radius:20px; border:none; background:#00ffcc; font-weight:bold; }
#micBtn{ background:#ff3b30; color:white; }
</style>
</head>
<body>
<h2>🤖 NOVA AI - Voice</h2>
<div id="chat"></div><br>
<input id="input" placeholder="Nova se kuch puch...">
<button onclick="sendMsg()">Send</button>
<button id="micBtn" onclick="startListening()">🎤</button>
<script>
let chat=document.getElementById('chat');
function speak(t){ let v=new SpeechSynthesisUtterance(t); v.lang='hi-IN'; speechSynthesis.speak(v); }
function addMsg(t,type){ let d=document.createElement('div'); d.className='msg '+type; d.innerText=t; chat.appendChild(d); chat.scrollTop=chat.scrollHeight; }
function sendMsg(){ let i=document.getElementById('input'); let t=i.value.trim(); if(!t) return; addMsg(t,'user'); i.value=''; novaReply(t); }
function novaReply(userText){ let reply="Samajh gaya bhai, tu bola: "+userText+". Main Nova hu, tera dost."; addMsg(reply,'nova'); speak(reply); }
const recognition = new (window.SpeechRecognition || window.webkitSpeechRecognition)();
if(recognition){ recognition.lang='hi-IN'; recognition.onresult=(e)=>{ let t=e.results[0][0].transcript; addMsg(t,'user'); novaReply(t); }; }
function startListening(){ try{ recognition.start(); addMsg("🎤 Sun raha hu... bol bhai",'nova'); }catch(e){ alert("Mic dobara dabaa bhai"); } }
</script>
</body>
</html>
  `);
});

app.listen(PORT, ()=> console.log("Nova chal raha hai - " + PORT));
