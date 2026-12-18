const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const automator = require('miniprogram-automator');

(async () => {
  const phase = process.argv[2];
  const mini = await automator.connect({ wsEndpoint: 'ws://127.0.0.1:9426' });
  try {
    const page = await mini.reLaunch('/pages/index/index');
    const tap = async selector => { await page.waitFor(selector); await (await page.$(selector)).tap(); };
    await tap('#distance-4');
    await page.waitFor('#custom-distance');
    const input = await page.$('#custom-distance');
    await input.input('100');
    await page.waitFor(() => page.data('finishDistance').then(distance => distance === '100'));
    await tap('#split-kilometers');
    await page.waitFor(() => page.data('rows').then(rows => rows.length === 100));
    await mini.evaluate(() => {
      const page = getCurrentPages().at(-1);
      page.paceCoreProbe = [];
      const setData = page.setData;
      page.setData = function (patch, callback) {
        const entry = { startedAt: Date.now(), rows: patch.rows?.length || Object.keys(patch).filter(key => key.startsWith('rows[')).length, bytes: JSON.stringify(patch).length };
        this.paceCoreProbe.push(entry);
        return setData.call(this, patch, () => {
          entry.renderMs = Date.now() - entry.startedAt;
          if (callback) callback();
        });
      };
    });
    const inputTimes = [];
    const started = performance.now();
    for (const value of ['1', '10', '100', '1000']) {
      const time = performance.now();
      await input.input(value);
      inputTimes.push({ value, sdkAckMs: Math.round(performance.now() - time) });
    }
    const finalRows = phase === 'before' ? 1000 : 200;
    await page.waitFor(() => page.data('rows').then(rows => rows.length === finalRows && rows.at(-1).km === '1000'));
    assert.equal((await page.data('rows')).at(-1).time, '04:00:00');
    assert.equal(await input.value(), '1000');
    assert.equal((await page.$$('.list-row')).length, finalRows);
    const hasNotice = Boolean(await page.$('#split-limit'));
    assert.equal(hasNotice, phase === 'after');
    const elapsedMs = Math.round(performance.now() - started);
    const updates = await mini.evaluate(() => getCurrentPages().at(-1).paceCoreProbe);
    const output = { phase, finalRows, elapsedMs, inputTimes, updates, hasNotice };
    await fs.writeFile('.local/pace-core/performance-' + phase + '.json', JSON.stringify(output, null, 2) + '\n');
    console.log(JSON.stringify(output));
  } finally {
    await mini.disconnect();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
