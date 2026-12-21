// End-to-end check of every critical path. Parts are independent and run in parallel.
// Run all: node test/run.js     One part: node test/run.js amrap     (needs Playwright + Chromium)
const { chromium, devices } = require('playwright');
const { spawn } = require('child_process');
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..'), shots = process.env.SHOTS, part = process.argv[2];
const types = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const wk = (i, lift, circuit) => ({ id: 'w' + i, startedAt: `2026-12-1${i}T17:00:00.000Z`, finishedAt: `2026-12-1${i}T17:45:00.000Z`, loc: lift === 'aspullup' ? 'pf' : 'home', lift, sets: [{ w: 185, r: 8 }, { w: 187.5, r: 6 }], circuit });
const ci = (format, scores = []) => ({ format, moves: ['KB Swing', 'Push-up'], rounds: 5, done: 4, seconds: 1500, scores });
const HISTORY = [wk(1, 'squat', ci('interval')), wk(2, 'pullup', ci('emom')), wk(3, 'deadlift', ci('amrap', [3, 0, 2])), wk(4, 'aspullup', null)];
const PARTS = {
strength: [[], async ({ p, act, store, snap, cues, ok, open, url, server, minutes }) => {
  // 1. start + log
  await snap('1-home'); await act('start');
  ok('starting a workout is saved at once', (await store('active')).lift === 'squat');
  await act('log'); ok('blank weight is refused', (await store('active')).sets.length === 0);
  await p.locator('#in-w').pressSequentially('18'); ok('each keystroke is saved', (await store('active')).draft.w === '18');
  await p.reload(); ok('half-typed weight survives refresh', await p.inputValue('#in-w') === '18');
  await p.fill('#in-w', '180'); await p.locator('[data-k=w][data-d="5"]').click();
  ok('stepper adds 5 and saves', (await store('active')).draft.w === '185');
  ok('plate math', (await p.textContent('#sub-w')) === 'Per side: 45 + 25');
  await act('log'); await p.locator('[data-act=log]').click();
  ok('double tap logs one set', (await store('active')).sets.length === 1);
  ok('rest timer started', /Rest 2:00|Rest 1:5/.test(await p.textContent('#rest')));
  await cues(); await p.clock.runFor(114000); ok('no early rest alert', !(await cues()).length);
  await p.clock.runFor(2000); ok('rest alert at 5 seconds', (await cues()).join() === 'warn5');
  await p.clock.runFor(5000); ok('rest ends with go', (await cues()).join() === 'go' && !(await store('active')).rest);
  await p.reload(); ok('logged set survives refresh', /185 × 8/.test(await p.textContent('table')));
  await act('log'); await p.clock.runFor(600); await act('edit', 1); await p.fill('#in-r', '6'); await act('log');
  ok('set can be corrected', (await store('active')).sets[1].r === 6);
  await act('edit', 1); await act('delset'); ok('set can be deleted', (await store('active')).sets.length === 1);
  await act('log');
  ok('current set stays in view', await p.evaluate(() => { const r = document.querySelector('tr.cur').getBoundingClientRect(), m = document.querySelector('main').getBoundingClientRect(); return r.top >= m.top - 1 && r.bottom <= m.bottom + 1; }));
  await snap('2-strength');
  // hold to repeat
  const b = await p.locator('[data-k=w][data-d="5"]').boundingBox(); await p.mouse.move(b.x + 20, b.y + 20); await p.mouse.down(); await p.clock.runFor(1000); await p.mouse.up();
  ok('press and hold repeats', +(await store('active')).draft.w >= 205);

}],
setup: [[], async ({ p, act, store, snap, cues, ok, open, url, server, minutes }) => {
  await act('start');
  await act('phase', 'circuit'); await snap('3-setup');
  let a = await store('active'); ok('first circuit is intervals 45/15 with 60s round rest', a.circuit.format === 'interval' && a.circuit.cfg.work === 45 && a.circuit.cfg.rest === 15 && a.circuit.cfg.roundRest === 60);
  const before = a.circuit.sets[0][0].n; await act('swap'); a = await store('active'); ok('swap changes one move', a.circuit.sets[0][0].n !== before && a.circuit.sets[0].length === 5);
  await act('phase', 'strength'); await act('phase', 'circuit'); ok('moving between modes keeps the circuit', JSON.stringify((await store('active')).circuit) === JSON.stringify(a.circuit));

}],
interval: [[], async ({ p, act, store, snap, cues, ok, open, url, server, minutes }) => {
  await act('start'); await act('phase', 'circuit');
  // 3. run to zero
  await cues(); await act('gocircuit'); await p.clock.runFor(10100); ok('get-ready leads into work', (await cues()).join() === 'ready,go');
  await p.clock.runFor(20000); if (shots) await p.screenshot({ path: `${shots}/4-work.png` });
  await p.clock.runFor(14500); ok('no alert before 10 seconds', !(await cues()).length);
  await p.clock.runFor(1000); ok('alert at 10 seconds left in work', (await cues()).join() === 'warn10' && /^(9|10)$/.test(await p.textContent('#time'))); await snap('5-warn');
  await p.clock.runFor(10000); ok('advances to rest by itself', (await cues()).join() === 'rest'); if (shots) await p.screenshot({ path: `${shots}/6-rest.png` });
  await p.clock.runFor(10000); ok('alert at 5 seconds left in rest', (await cues()).join() === 'warn5');
  await p.clock.runFor(5000); ok('advances to work by itself', (await cues()).join() === 'go');
  // refresh mid circuit
  const e1 = (await store('active')).circuit.timer; await p.reload();
  const [shown, truth] = await p.evaluate(() => { tick(); return [+document.querySelector('#time').textContent, Math.ceil((active.circuit.timer.endsAt - Date.now()) / 1000)]; });
  const e2 = (await store('active')).circuit.timer;
  ok('refresh mid-circuit keeps the exact deadline', e1.endsAt === e2.endsAt && e2.i === 3 && shown === truth);
  await act('pause'); const left = await p.textContent('#time'); await p.clock.runFor(30000); await p.reload();
  ok('pause holds, even through refresh', await p.textContent('#time') === left); await act('pause');
}],
zero: [[], async ({ p, act, store, snap, cues, ok, open, url, server, minutes }) => {
  await act('start'); await p.fill('#in-w', '185'); await act('log'); await act('phase', 'circuit'); await act('gocircuit');
  await minutes(28);
  let w = (await store('db')).workouts[0];
  if (!w) console.log('    state:', JSON.stringify((await store('active')).circuit.timer), await p.evaluate(() => Date.now()));
  ok('running to zero saves the workout', !!w && !(await store('active')) && w.sets.length === 1);
  ok('all rounds and time counted', w.circuit.done === 5 && w.circuit.seconds === 27 * 60 + 45);
  ok('summary shown', /Saved\./.test(await p.textContent('h1'))); await snap('7-summary');
}],
away: [[], async ({ p, act, store, snap, cues, ok, open, url, server, minutes }) => {
  await act('start'); await act('phase', 'circuit'); await act('gocircuit'); await p.clock.runFor(30000);
  const was = +await p.textContent('#time');
  await p.evaluate(() => { const t = active.circuit.timer; t.endsAt -= 7200e3; t.seen -= 7200e3; saveAct(); }); await p.reload(); await p.clock.runFor(300);
  ok('closed for hours: pauses, does not fake a finish', /while you were away/.test(await p.textContent('.phase')) && !(await store('db') || { workouts: [] }).workouts.length);
  ok('and holds where it was last seen', Math.abs(+await p.textContent('#time') - was) <= 1);
  await act('pause'); await p.clock.runFor(2000); ok('then resumes', (await store('active')).circuit.timer.paused === false);
  await p.evaluate(() => { const t = active.circuit.timer; t.endsAt -= 120e3; t.seen -= 120e3; saveAct(); }); await p.reload(); await p.clock.runFor(300);
  ok('phone locked 2 minutes: the clock catches up', (await store('active')).circuit.timer.i > 2 && !(await store('active')).circuit.timer.paused);
  await minutes(28); const w = (await store('db')).workouts; ok('and still finishes and saves once', w.length === 1 && w[0].circuit.done === 5 && !(await store('active')));
}],
emom: [HISTORY.slice(0, 1), async ({ p, act, store, snap, cues, ok, open, url, server, minutes }) => {
  ok('next lift rotates', /Pull-up/.test(await p.textContent('[data-act=start]')));
  await act('pick', 'squat'); await act('start');
  ok('previous numbers inline and prefilled', /185 × 8/.test(await p.textContent('td.prev')) && await p.inputValue('#in-w') === '185');
  await p.locator('[data-k=w][data-d="5"]').click(); await act('log'); ok('progress shown', /\+5 lb/.test(await p.textContent('table'))); await snap('2b-progress');
  ok('format rotates to EMOM', (await store('active')).circuit.format === 'emom');
  await act('phase', 'circuit'); await act('gocircuit'); await cues(); await p.clock.runFor(70200);
  ok('EMOM: 10 second alert, straight into next minute', (await cues()).join() === 'go,warn10,go');
  await minutes(4); ok('EMOM: 1 minute rest between rounds', /Round rest/.test(await p.textContent('.phase')) && /^(59|60)$/.test(await p.textContent('#time')));
  await act('endrun'); await act('endrun'); const c = (await store('db')).workouts[1].circuit; ok('ending early keeps partial work', c.done === 1 && c.seconds >= 300 && c.seconds <= 303);
}],
amrap: [HISTORY.slice(0, 2), async ({ p, act, store, snap, cues, ok, open, url, server, minutes }) => {
  await act('start'); await act('phase', 'circuit'); ok('format rotates to AMRAP', (await store('active')).circuit.format === 'amrap');
  await act('gocircuit'); await p.clock.runFor(11000); const plus = p.locator('[data-act=score][data-d="1"]');
  await plus.click(); await plus.click(); await snap('8-amrap'); await p.reload(); ok('AMRAP count survives refresh', /\(2\)/.test(await plus.textContent()));
  await minutes(9); await plus.click(); ok('last round can be counted during rest', (await store('active')).circuit.scores[0] === 3);
  await minutes(20); const w = (await store('db')).workouts[2]; ok('AMRAP to zero saved', w && w.circuit.scores.join() === '3,0,0' && w.circuit.seconds === 29 * 60);
  await p.locator('[data-act=fixscore][data-d="1"][data-k="2"]').click(); ok('last AMRAP score editable after the buzzer', (await store('db')).workouts[2].circuit.scores[2] === 1);
}],
mixed: [HISTORY.slice(0, 3), async ({ p, act, store, snap, cues, ok, open, url, server, minutes }) => {
  await act('loc', 'pf'); await act('pick', 'aspullup'); await snap('9-pf'); await act('start'); await act('phase', 'circuit');
  ok('format rotates to Mixed', (await store('active')).circuit.format === 'mix'); await snap('10-mix');
  await act('gocircuit'); await minutes(29); const w = (await store('db')).workouts[3]; ok('mixed to zero saved', w && w.circuit.done === 6 && w.loc === 'pf');
}],
data: [HISTORY, async ({ p, act, store, snap, cues, ok, open, url, server, minutes }) => {
  await snap('1b-home-backup'); await act('nav', 'settings'); await snap('11-settings');
  const dl = async k => { const [d] = await Promise.all([p.waitForEvent('download'), p.locator(`main [data-act=export][data-v=${k}]`).click()]); const f = path.join(os.tmpdir(), process.pid + d.suggestedFilename()); await d.saveAs(f); return f; };
  const fj = await dl('json'), fc = await dl('csv'); const orig = (await store('db')).workouts; ok('backup date recorded', !!(await store('db')).lastBackup);
  await act('nav', 'history'); await snap('12-history');
  for (const [n, f] of [['JSON', fj], ['CSV', fc]]) {
    const q = await open(); await q.goto(url); await q.locator('[data-act=nav][data-v=settings]').click(); await q.setInputFiles('#file', f);
    await q.waitForFunction(() => JSON.parse(localStorage.getItem('iron30.db') || '{"workouts":[]}').workouts.length === 4);
    ok(n + ' restores a new phone exactly', JSON.stringify((await q.evaluate(() => JSON.parse(localStorage['iron30.db']))).workouts) === JSON.stringify(orig));
    await q.setInputFiles('#file', f); await q.waitForTimeout(200); ok(n + ' import twice makes no duplicates', await q.evaluate(() => JSON.parse(localStorage['iron30.db']).workouts.length) === 4);
    await q.setInputFiles('#file', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"nope":1}') }); await q.waitForTimeout(200);
    ok(n + ' wrong file changes nothing', await q.evaluate(() => JSON.parse(localStorage['iron30.db']).workouts.length) === 4); await q.context().close();
  }
}],
generator: [[], async ({ p, act, store, snap, cues, ok, open, url, server, minutes }) => {
  const bad = await p.evaluate(() => {
    const out = [];
    for (const lift in LIFTS) for (const f of FKEYS) for (let i = 0; i < 80; i++) {
      const c = generate(f, lift, LIFTS[lift].loc);
      for (const s of c.sets) {
        const names = s.map(x => x.n); if (names.some(n => !n) || new Set(names).size !== names.length) { out.push(lift + f + names); continue; }
        const pt = names.map(n => MOVE[n].p);
        if (pt.includes(LIFTS[lift].avoid)) out.push('repeats main lift pattern ' + lift + names);
        if (!pt.some(x => /squat|hinge/.test(x)) || !pt.includes('push') || !pt.some(x => /pull/.test(x))) out.push('not full body ' + names);
        if (names.some(n => !LOC_GEAR[LIFTS[lift].loc].includes(MOVE[n].e))) out.push('wrong gear ' + names);
      }
      if (c.sets.flat().filter(x => MOVE[x.n].e === 'bb').length > 1) out.push('two barbell moves');
    } return out;
  }); ok('2,880 generated circuits: full body, right gear, main lift muscle pattern avoided ' + bad.slice(0, 3), !bad.length);
}],
offline: [[], async ({ p, act, store, snap, cues, ok, open, url, server, minutes }) => {
  const q = await open({ serviceWorkers: 'allow' }); await q.goto(url); await q.evaluate(() => navigator.serviceWorker.ready); await q.waitForTimeout(500);
  server.closeAllConnections(); await new Promise(r => server.close(r)); await q.reload(); ok('opens with no network at all', /Start/.test(await q.textContent('[data-act=start]')));
}],
};
if (!part) {
  const t0 = Date.now(), names = Object.keys(PARTS), queue = [...names], failed = [];
  const worker = async () => {
    for (let n; (n = queue.shift());) await new Promise(done => {
      let out = ''; const c = spawn(process.execPath, [__filename, n]); c.stdout.on('data', d => out += d); c.stderr.on('data', d => out += d);
      c.on('close', code => { console.log(`== ${n}\n${out}`); if (code) failed.push(n); done(); });
    });
  };
  Promise.all(Array.from({ length: Math.max(1, Math.min(names.length, os.cpus().length)) }, worker)).then(() => {
    console.log(failed.length ? 'FAILED: ' + failed.join(', ') : 'All parts passed', `(${((Date.now() - t0) / 1000).toFixed(0)}s)`); process.exit(failed.length ? 1 : 0);
  });
} else (async () => {
  const t0 = Date.now(), errors = [], ok = (n, c) => { assert(c, n); console.log('ok  ' + n); };
  const server = http.createServer((q, r) => {
    let f = path.join(root, q.url.split('?')[0].replace(/^\/iron-30/, '')); if (f.endsWith('/')) f += 'index.html';
    fs.readFile(f, (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': types[path.extname(f)] || 'text/plain' }); r.end(b); });
  });
  await new Promise(r => server.listen(0, r));
  const url = `http://localhost:${server.address().port}/iron-30/`, browser = await chromium.launch(), [seed, fn] = PARTS[part];
  const phone = { ...devices['iPhone 13 Pro'], defaultBrowserType: undefined };
  const open = async (opts = {}) => {
    const ctx = await browser.newContext({ ...phone, serviceWorkers: 'block', acceptDownloads: true, ...opts });
    const p = await ctx.newPage(); p.setDefaultTimeout(10000); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => m.type() === 'error' && errors.push(m.text()));
    return p;
  };
  const p = await open(); await p.clock.install({ time: new Date('2026-12-21T17:00:00') }); await p.goto(url);
  if (seed.length) { await p.evaluate(w => localStorage.setItem('iron30.db', JSON.stringify({ v: 1, workouts: w })), seed); await p.reload(); }
  await fn({ p, open, url, server, ok,
    minutes: async n => { for (let i = 0; i < n * 60; i++) await p.clock.fastForward(1000); }, // one tick per second: every segment and alert still runs
    act: (a, v) => p.locator(`[data-act="${a}"]${v !== undefined ? `[data-v="${v}"]` : ''}`).first().click(),
    store: k => p.evaluate(k => JSON.parse(localStorage.getItem('iron30.' + k)), k),
    snap: async n => { if (shots) { await p.clock.runFor(800); await p.screenshot({ path: `${shots}/${n}.png` }); } },
    cues: () => p.evaluate(() => window.__cues.splice(0)) });
  const real = errors.filter(e => !/ERR_CONNECTION_REFUSED|Failed to load resource/.test(e)); ok('no script errors ' + real, !real.length);
  console.log(`    ${((Date.now() - t0) / 1000).toFixed(1)}s`); await browser.close(); process.exit(0);
})().catch(e => { console.error('FAILED:', e.message); process.exit(1); });
