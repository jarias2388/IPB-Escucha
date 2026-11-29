# IPB Escucha – Live sermon translation

Spanish sermon -> live captions (and optional spoken voice) in the language each member picks.

## How it works
1. **/speaker** (Chrome, near the sound desk): listens to the Spanish audio with the browser's speech recognition and sends each sentence to the server. PIN protected.
2. **server.js**: translates each sentence with Claude (Haiku) only into languages that someone is currently listening in, and streams it out (Server-Sent Events).
3. **/** (listeners): member scans the QR code, picks a language, reads big live captions; can turn on "Voice" to hear it through their own earbuds (phone text-to-speech).
4. **/qr**: printable QR code page for the sanctuary.

## Run
    cd sermon && npm install
    ANTHROPIC_API_KEY=sk-ant-... SPEAKER_PIN=4821 PUBLIC_URL=https://sermon.yourchurch.org npm start

`PUBLIC_URL` must be the address phones can reach (HTTPS in production; the church wifi or a hosted server). Deploy to any Node host (Render, Fly.io, Railway, a VPS).

## Notes / limits
- Speech recognition uses Chrome's built-in engine (free, ~1–3 s delay). For higher accuracy swap in a cloud STT (Deepgram, Google) in `speaker.html`.
- Add languages in `LANGS` in `server.js`.
- Spoken voice quality depends on each phone's installed voices.
