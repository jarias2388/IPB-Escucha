# IPB Escucha (prueba)

Test web app for iPad: listens through the microphone during worship and switches to the song being sung.
Separate from the worship songs app.

- `index.html` – the app (open on iPad in Safari).
- `tools/template.html` + `tools/data.json` – source; rebuild index.html by replacing `__SONGS__` with data.json.
- `tools/test.js` – simulated-speech matching test (Playwright).
