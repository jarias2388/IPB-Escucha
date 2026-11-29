const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({viewport:{width:1180,height:820}});
  await p.goto('file:///tmp/claude-0/w/app/index.html');
  const res = await p.evaluate(() => {
    const S = SONGS, M = window._test.matcher;
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const norm = t => t.toLowerCase().replace(/[\/,.¿?!…]+/g,' ').split(/\s+/).filter(Boolean);
    const vocab = S.flatMap(s => s.items.filter(x=>x[0]==='t').flatMap(x=>norm(x[1])));
    const noisy = (ws, drop, sub) => ws.flatMap(w => rnd()<drop ? [] : [rnd()<sub ? (rnd()<.5?vocab[Math.floor(rnd()*vocab.length)]:'aplausos') : w]);
    const out = {};
    for (const [drop, sub] of [[0.1,0.05],[0.3,0.15],[0.5,0.25]]) for (const sens of [2,3,4]) {
      M.setSens(sens); let delays = [], miss = 0, falseSw = 0;
      for (let trial = 0; trial < 6; trial++) for (let t = 0; t < S.length; t++) {
        const from = (t + 1 + Math.floor(rnd()*(S.length-1))) % S.length;
        M.setCurrent(from);
        // first sing 40 words of the current song: any switch = false
        const curW = S[from].items.filter(x=>x[0]==='t').flatMap(x=>norm(x[1]));
        let st = Math.floor(rnd()*Math.max(1,curW.length-40)); let heard = noisy(curW.slice(st, st+40), drop, sub);
        for (let i = 4; i <= heard.length; i += 3) if (M.hear(heard.slice(Math.max(0,i-14),i).join(' '), false).switchTo >= 0) { falseSw++; break; }
        M.setCurrent(from);
        const w = S[t].items.filter(x=>x[0]==='t').flatMap(x=>norm(x[1]));
        st = Math.floor(rnd()*Math.max(1,w.length-60)); heard = noisy(w.slice(st, st+60), drop, sub);
        let got = -1;
        for (let i = 2; i <= heard.length; i += 2) { const r = M.hear(heard.slice(Math.max(0,i-14),i).join(' '), false); if (r.switchTo >= 0) { got = r.switchTo === t ? i : -2; break; } }
        if (got === -1) miss++; else if (got === -2) falseSw++; else delays.push(got);
      }
      delays.sort((a,b)=>a-b);
      out[`drop${drop}_sub${sub}_sens${sens}`] = {ok: delays.length, miss, wrong: falseSw, medianWords: delays[delays.length>>1]};
    }
    return out;
  });
  console.table(res);
  await p.click('#gomanual'); await p.screenshot({path:'s1.png'});
  await p.evaluate(()=>window._test.show(12)); await p.screenshot({path:'s2.png'});
  await p.setViewportSize({width:820,height:1180}); await p.waitForTimeout(200); await p.screenshot({path:'s3.png'});
  await b.close();
})();
