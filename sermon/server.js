// IPB Escucha – live sermon translation server (Spanish -> many languages)
// Run:  ANTHROPIC_API_KEY=... SPEAKER_PIN=1234 PUBLIC_URL=https://your-host node server.js
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';

const __dir = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;
const PIN = process.env.SPEAKER_PIN || '1234';
const KEY = process.env.ANTHROPIC_API_KEY;
const MODEL = process.env.TRANSLATE_MODEL || 'claude-haiku-5-5';
const PUBLIC_URL = process.env.PUBLIC_URL || `http://localhost:${PORT}`;

// code -> [name shown to listeners, name used in the prompt, speech-synthesis locale]
export const LANGS = {
  en: ['English', 'English', 'en-US'],
  pt: ['Português', 'Brazilian Portuguese', 'pt-BR'],
  fr: ['Français', 'French', 'fr-FR'],
  ht: ['Kreyòl ayisyen', 'Haitian Creole', 'fr-HT'],
  zh: ['中文', 'Simplified Chinese', 'zh-CN'],
  ko: ['한국어', 'Korean', 'ko-KR'],
  ar: ['العربية', 'Arabic', 'ar-SA'],
  ru: ['Русский', 'Russian', 'ru-RU'],
  vi: ['Tiếng Việt', 'Vietnamese', 'vi-VN'],
  tl: ['Tagalog', 'Tagalog', 'fil-PH'],
  es: ['Español', 'Spanish', 'es-MX'], // original text, no translation
};

const GLOSSARY = `This is a live Christian church sermon from an evangelical/Presbyterian church (IPB). ` +
  `Use standard church vocabulary and keep Bible book names/verse references in the target language's usual form. ` +
  `The Spanish comes from speech recognition and may contain small errors; infer the intended meaning.`;

const listeners = new Map(); // res -> lang
let live = false;
let seq = 0;
const history = {}; // lang -> recent segments (so late joiners see context)
const recentEs = []; // last Spanish sentences, for translation context

const send = (res, event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
const activeLangs = () => [...new Set(listeners.values())].filter((l) => l !== 'es');
const counts = () => Object.fromEntries(Object.keys(LANGS).map((l) => [l, [...listeners.values()].filter((x) => x === l).length]));

async function translate(text, lang) {
  if (!KEY) return `[no ANTHROPIC_API_KEY set] ${text}`;
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 600,
      system: `You are a live simultaneous interpreter. Translate the Spanish sentence into ${LANGS[lang][1]}. ` +
        `${GLOSSARY} Output ONLY the translation, no notes or quotes.`,
      messages: [{ role: 'user', content: `Previous context (do not translate):\n${recentEs.slice(-3).join(' ')}\n\nTranslate:\n${text}` }],
    }),
  });
  if (!r.ok) throw new Error(`API ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const j = await r.json();
  return j.content?.map((c) => c.text || '').join('').trim();
}

async function handleSegment(es) {
  const id = ++seq;
  const langs = activeLangs();
  const push = (lang, text) => {
    (history[lang] ||= []).push({ id, text });
    if (history[lang].length > 30) history[lang].shift();
    for (const [res, l] of listeners) if (l === lang) send(res, 'seg', { id, text });
  };
  push('es', es);
  await Promise.all(langs.map(async (lang) => {
    try { push(lang, await translate(es, lang)); }
    catch (e) { console.error('translate error', lang, e.message); }
  }));
  recentEs.push(es); if (recentEs.length > 6) recentEs.shift();
}

const body = (req) => new Promise((ok) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => { try { ok(JSON.parse(b || '{}')); } catch { ok({}); } }); });
const json = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };
const files = { '/': 'listen.html', '/speaker': 'speaker.html', '/qr': 'qr.html' };

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;

  if (p === '/events') {
    const lang = LANGS[url.searchParams.get('lang')] ? url.searchParams.get('lang') : 'en';
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
    listeners.set(res, lang);
    send(res, 'hello', { live, history: history[lang] || [] });
    const ka = setInterval(() => res.write(': ka\n\n'), 20000);
    req.on('close', () => { clearInterval(ka); listeners.delete(res); });
    return;
  }
  if (p === '/api/langs') return json(res, 200, Object.fromEntries(Object.entries(LANGS).map(([k, v]) => [k, { name: v[0], voice: v[2] }])));
  if (p === '/api/status') return json(res, 200, { live, listeners: listeners.size, byLang: counts() });

  if (p === '/api/segment' && req.method === 'POST') {
    const b = await body(req);
    if (b.pin !== PIN) return json(res, 401, { error: 'bad pin' });
    const text = String(b.text || '').trim().slice(0, 1000);
    if (text) handleSegment(text);
    return json(res, 200, { ok: true });
  }
  if (p === '/api/live' && req.method === 'POST') {
    const b = await body(req);
    if (b.pin !== PIN) return json(res, 401, { error: 'bad pin' });
    live = !!b.live;
    if (live) { for (const k of Object.keys(history)) delete history[k]; recentEs.length = 0; }
    for (const [r] of listeners) send(r, 'live', { live });
    return json(res, 200, { live });
  }
  if (p === '/qr.svg') {
    const svg = await QRCode.toString(url.searchParams.get('u') || PUBLIC_URL, { type: 'svg', margin: 1, width: 480 });
    res.writeHead(200, { 'content-type': 'image/svg+xml' });
    return res.end(svg);
  }
  if (files[p]) {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    return res.end(fs.readFileSync(path.join(__dir, 'public', files[p])).toString().replaceAll('__PUBLIC_URL__', PUBLIC_URL));
  }
  res.writeHead(404); res.end('Not found');
}).listen(PORT, () => console.log(`IPB Sermon Translate on ${PUBLIC_URL}  (speaker pin ${PIN}${KEY ? '' : ', NO API KEY – translations disabled'})`));
