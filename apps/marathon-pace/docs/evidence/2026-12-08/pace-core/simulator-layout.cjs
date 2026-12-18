const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const automator = require('miniprogram-automator');

function luminance(color) {
  const rgb = color.match(/\d+(?:\.\d+)?/g).slice(0, 3).map(Number);
  return rgb.map(channel => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  }).reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index], 0);
}

function contrast(foreground, background) {
  const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

(async () => {
  const colorMode = process.argv[2];
  const expectedWidth = Number(process.argv[3]);
  const mini = await automator.connect({ wsEndpoint: 'ws://127.0.0.1:9426' });
  const exceptions = [];
  mini.on('exception', error => exceptions.push(String(error.message || error)));
  try {
    const page = await mini.reLaunch('/pages/index/index');
    const info = await mini.systemInfo();
    assert.equal(info.windowWidth, expectedWidth);
    if (expectedWidth === 320) assert.equal(info.screenHeight, 568);
    assert.equal(info.theme, colorMode);
    const get = async selector => { await page.waitFor(selector); return page.$(selector); };
    const tap = async selector => (await get(selector)).tap();
    const choose = async (selector, value) => (await get(selector)).trigger('change', { value });
    const check = (field, expected) => page.waitFor(() => page.data(field).then(value => value === expected));
    await tap('#strategy-negative');
    await choose('#delta-picker', [2, 0]);
    await check('deltaText', '02:00');
    const rows = await page.data('rows');
    assert.equal(rows[4].time, '02:01:00');
    assert.equal(rows.at(-1).time, '04:00:00');
    await choose('#delta-picker', [30, 0]);
    await page.waitFor('.strategy-error');
    assert.equal((await page.$$('.list-row')).length, 0);
    await choose('#delta-picker', [3, 0]);
    await check('deltaText', '03:00');
    await tap('#pace-tolerance-3');
    await check('paceRangeText', '05:38 ~ 05:44');
    await page.waitFor('.segment-pace .split-label');
    await tap('#pace-tolerance-5');
    await check('paceRangeText', '05:36 ~ 05:46');
    await tap('#pace-tolerance-0');
    await check('paceRangeText', '');
    assert.equal(await page.$('#pace-range'), null);
    await tap('#pace-tolerance-3');
    await choose('#start-picker', [23, 0, 0]);
    await check('finishArrival', '次日 03:00:00');
    const box = async (element) => {
      return { x: Number((await element.offset()).left), width: Number((await element.size()).width) };
    };
    const head = await get('.list-header');
    const rendered = await page.$$('.list-row');
    const headers = await head.$$('text');
    assert.equal(headers.length, 4);
    const headerBoxes = await Promise.all(headers.map(box));
    for (const row of rendered) {
      const cells = await Promise.all(['.split-distance', '.segment-pace', '.elapsed', '.finish'].map(s => row.$(s)));
      const boxes = await Promise.all(cells.map(box));
      assert.deepEqual(boxes, headerBoxes);
      for (const cell of boxes) assert.ok(cell.x >= 0 && cell.x + cell.width <= info.windowWidth);
    }
    assert.ok((await page.size()).width <= info.windowWidth);
    assert.equal(await (await rendered[4].$('.split-subtext')).text(), '本段 1.0975 km');
    const finish = rendered.at(-1);
    assert.equal(await (await finish.$('.finish')).text(), '次日 03:00:00');
    const endBg = await finish.style('background-color');
    const pageBg = colorMode === 'dark' ? 'rgb(14, 20, 28)' : 'rgb(252, 253, 254)';
    const colors = await Promise.all([
      ['segment pace', finish.$('.segment-pace .numeric'), endBg],
      ['segment length', finish.$('.split-subtext'), endBg],
      ['overflow marker', finish.$('.segment-pace .split-label'), endBg],
      ['pace heading', head.$('.segment-pace'), pageBg],
      ['finish arrival', finish.$('.finish'), endBg]
    ].map(async ([name, element, background]) => {
      const foreground = await (await element).style('color');
      const ratio = Number(contrast(foreground, background).toFixed(2));
      assert.ok(ratio >= 4.5, name + ' ' + ratio);
      return { name, foreground, background, ratio };
    }));
    const headerOffset = await head.offset();
    await mini.pageScrollTo(Number(headerOffset.top) - 32);
    await page.waitFor(250);
    const dir = '.local/pace-core/' + expectedWidth + '-' + colorMode;
    await mini.screenshot({path: dir + '.png'});
    assert.deepEqual(exceptions, []);
    const result = { colorMode, width: info.windowWidth, height: info.windowHeight, screenHeight: info.screenHeight, model: info.model, headerBoxes, rows: rendered.length, colors, exceptions };
    await fs.writeFile(dir + '.json', JSON.stringify(result, null, 2) + '\n');
    console.log(JSON.stringify(result));
  } finally { await mini.disconnect(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
