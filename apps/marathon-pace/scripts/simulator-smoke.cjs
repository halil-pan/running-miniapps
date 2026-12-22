// Local simulator only. Official SDK, no Page.setData/callMethod or wx mocks.
// Picker change/cancel below are event-level checks, not manual popup acceptance.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const automator = require('miniprogram-automator');

(async () => {
  const output = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(__dirname, '../.local/smoke');
  await fs.mkdir(output, { recursive: true });
  const mini = await automator.connect({ wsEndpoint: process.env.WECHAT_WS || 'ws://127.0.0.1:9422' });
  const steps = [];
  const exceptions = [];
  mini.on('exception', e => exceptions.push(String(e.message || e)));
  let environment;
  try {
    // Start from the documented defaults, not from whatever the tool kept from an earlier run.
    await mini.callWxMethod('clearStorageSync');
    const page = await mini.reLaunch('/pages/index/index');
    const info = await mini.systemInfo();
    const tool = JSON.parse(await fs.readFile('/Applications/wechatwebdevtools.app/Contents/Resources/app.asar.unpacked/package.json', 'utf8'));
    environment = { toolVersion: tool.version, baseLibrary: info.SDKVersion, platform: info.platform,
      model: info.model, width: info.windowWidth, height: info.windowHeight, physicalDevice: false };
    const until = async (predicate, label, timeout = 20000) => {
      const end = Date.now() + timeout;
      while (Date.now() < end) {
        if (await predicate()) return;
        await page.waitFor(150);
      }
      throw new Error('Timed out waiting for ' + label);
    };
    const get = async selector => {
      await until(async () => Boolean(await page.$('' + selector)), selector);
      return page.$('' + selector);
    };
    // Wait on page data too: a selector inside a closed overlay never resolves, so it hangs.
    const waitForData = (path, expected) => until(
      () => page.data(path).then(value => JSON.stringify(value) === JSON.stringify(expected)),
      `${path} === ${JSON.stringify(expected)}`);
    const screenshot = async name => {
      await page.waitFor(500);
      await mini.screenshot({ path: path.join(output, name + '.png') });
    };
    const select = async (selector, value) => {
      await (await get(selector)).trigger('change', { value });
      await page.waitFor(300);
    };
    const tap = async selector => {
      await (await get(selector)).tap();
      await page.waitFor(300);
    };
    const scrollTo = async top => {
      await mini.pageScrollTo(top);
      await page.waitFor(300);
    };
    // Issue #18 moved presets, the route, the splits entry and the action row below the result
    // card, so those taps need the page scrolled first; the fields stay above it.
    const tapAtBottom = async selector => {
      await scrollTo(100000);
      await tap(selector);
    };
    const tapAtTop = async selector => {
      await scrollTo(0);
      await tap(selector);
    };
    const lastText = async selector => {
      const elements = await page.$$(selector);
      assert.ok(elements.length, selector);
      return elements.at(-1).text();
    };
    const initial = await page.data();
    // Storage was cleared above, so this is a first visit: inputs keep their defaults
    // but the result card stays empty until the user changes an input.
    const checkClosedDistance = async () => {
      assert.equal(await page.$('#custom-distance'), null, 'the native input must be unmounted');
      assert.equal((await (await get('.distance-panel')).size()).height, 0);
      assert.equal(await (await get('#mode-target')).text(), '按目标用时');
      assert.equal(await (await get('#mode-pace')).text(), '按配速');
    };
    await checkClosedDistance();
    assert.equal(initial.distanceIndex, 3);
    assert.equal(initial.mode, 'target');
    assert.deepEqual(initial.targetValue, [4, 0, 0]);
    assert.deepEqual(initial.startValue, [7, 0, 0]);
    assert.equal(initial.emptyResult, true);
    assert.equal(initial.staleResult, false);
    assert.equal(initial.paceText, '');
    assert.equal(initial.finishDuration, '');
    assert.equal((await page.data('rows')).length, 0);
    assert.equal(await (await get('#result-empty')).text(), '配速与分段会显示在这里');
    assert.equal(await page.$('#pace'), null, 'a first visit has no result card');
    assert.equal(await page.$('#copy-plan'), null, 'a first visit has nothing to copy');
    assert.equal(await page.$('#open-splits'), null, 'a first visit has no splits entry');
    steps.push({ name: 'first-visit-hint', hint: '配速与分段会显示在这里', rows: 0 });
    await scrollTo(0);
    await screenshot('first-visit');

    // Exercise the empty card before a picker or preset can populate the calculation.
    const modeButtons = { pace: await get('#mode-pace'), target: await get('#mode-target') };
    const switches = [];
    for (let i = 0; i < 12; i++) {
      const mode = i % 2 ? 'target' : 'pace';
      await modeButtons[mode].tap();
      await waitForData('mode', mode);
      const actual = await page.data('mode');
      const selected = [];
      for (const [name, button] of Object.entries(modeButtons)) {
        const active = (await button.attribute('class')).split(/\s+/).includes('selected');
        assert.equal(active, name === mode, `switch ${i + 1}: ${name} selected`);
        assert.equal(await button.attribute('aria-pressed'), String(active));
        if (active) selected.push(name);
      }
      assert.equal(actual, mode);
      assert.equal(await page.data('targetDraft'), '04:00:00');
      assert.equal(await page.data('paceDraft'), '00:05:41');
      assert.deepEqual(exceptions, []);
      switches.push({ actual, selected });
      if (i === 0) await screenshot('first-switch-pace');
    }
    steps.push({ name: 'first-visit-mode-switches', switches });
    await select('#target-picker', [4, 0, 0]);
    const restored = await page.data();
    assert.equal(restored.emptyResult, false);
    assert.equal(restored.paceText, '05:41');
    assert.deepEqual(restored.rows.map(row => row.km), ['5', '10', '15', '20', '21.0975', '25', '30', '35', '40', '42.195']);
    assert.equal(restored.rows.at(-1).time, '04:00:00');
    assert.equal(await (await get('#pace')).text(), '5′41″');
    assert.equal(await (await get('#finish-duration')).text(), '04:00:00');
    assert.equal(await (await get('#copy-plan')).text(), '复制配速计划');
    assert.equal(await (await get('#finish-arrival')).text(), '11:00:00');
    assert.equal(await (await get('#halfway-time')).text(), '09:00:00');
    assert.equal(await (await get('#route-finish-time')).text(), '11:00:00');
    steps.push({ name: 'initial-full-marathon-with-start', target: restored.targetText, start: restored.startText, checkpoints: restored.rows.length });
    await scrollTo(0);
    await screenshot('home');

    // Splits live in a bottom sheet now. Confirm the entry, the sheet and its header.
    await tapAtBottom('#open-splits');
    await waitForData('splitOpen', true);
    await page.waitFor(700);
    assert.equal((await page.$$('.list-row')).length, 10);
    assert.equal(await lastText('.km'), '42.195');
    assert.equal(await lastText('.finish'), '11:00:00');
    // Issue #18 P2: a start time turns the table into "where am I now" while the sheet is open.
    assert.ok(await page.$('#now-hint'), 'the sheet says where the plan stands right now');
    await screenshot('splits-sheet');
    // The sheet repeats the active pace range and can change it without leaving the sheet.
    await tap('#sheet-pace-tolerance-3');
    assert.equal(await page.data('paceTolerance'), 3);
    assert.match(await page.data('paceRangeText'), /~/);
    assert.equal(await (await get('#pace-range')).text(), '05:38 ~ 05:44 / 公里');
    await tap('#sheet-pace-tolerance-0');
    assert.equal(await page.data('paceTolerance'), 0);
    assert.equal(await page.data('paceRangeText'), '');
    assert.equal(await page.$('#pace-range'), null, 'clearing the range drops the range line');
    await tap('#close-splits');
    await waitForData('splitOpen', false);
    await page.waitFor(700);
    steps.push({ name: 'splits-sheet-open-close-and-pace-range', rows: 10, tolerance: 3 });

    await scrollTo(100000);
    // The caption names the entry the presets belong to, and hugs the row below it instead of
    // reading as part of the forecast entry above.
    const presetLabel = await get('#preset-label');
    const labelBox = await presetLabel.offset();
    const labelHeight = Number((await presetLabel.size()).height);
    const presetRow = await (await get('.target-presets')).offset();
    assert.equal(await presetLabel.text(), '常用目标用时');
    assert.ok(presetRow.top - (labelBox.top + labelHeight) < 20, 'the caption sits on its own row');
    assert.ok(presetRow.top - (labelBox.top + labelHeight) >= 0, 'the caption is above its row');
    await screenshot('presets-target');
    await tap('#target-preset-12600');
    assert.equal(await page.data('targetText'), '03:30:00');
    await tap('#target-preset-14400');
    assert.equal(await page.data('targetText'), '04:00:00');
    assert.equal(await (await get('#pace')).text(), '5′41″');
    assert.equal((await page.data('rows'))[4].time, '02:00:00');
    await tapAtTop('#distance-1');
    assert.equal(await page.data('targetText'), '04:00:00');
    assert.equal(await (await get('#pace')).text(), '24′00″');
    assert.equal((await page.data('rows')).length, 10);
    assert.ok(await page.$('#target-preset-3600'));
    await tap('#distance-4');
    assert.ok(await page.data('error'));
    assert.equal((await page.data('rows')).length, 0, 'empty distance hides stale rows');
    const input = await get('#custom-distance');
    await input.input('12.');
    await page.waitFor(() => page.data('customDistance').then(v => v === '12.'));
    // The field is deliberately uncontrolled (value binds customDistanceInitialValue), and base
    // library 2.27.3 reports that bound attribute from Element.value(). Assert the bound state
    // here and keep the DOM check for the remount below, which works on every base library.
    assert.equal(await page.data('customDistance'), '12.');
    assert.ok(await page.data('error'));
    assert.equal((await page.data('rows')).length, 0);
    await input.input('12.345');
    await page.waitFor(500);
    assert.equal(await page.data('customDistance'), '12.345');
    assert.equal(await page.data('error'), '');
    assert.equal(await page.data('targetText'), '04:00:00');
    assert.equal((await page.data('rows')).at(-1).km, '12.345');
    steps.push({ name: 'target-mode-retains-duration-with-preset-and-custom', target: await page.data('targetText'), customDistance: await input.value() });

    await tapAtTop('#mode-pace');
    assert.equal(await page.data('mode'), 'pace');
    assert.equal((await page.$$('.target-presets')).length, 0);
    await scrollTo(100000);
    assert.equal(await (await get('#preset-label')).text(), '常用配速', 'the caption follows the mode');
    await screenshot('presets-pace');
    await scrollTo(0);
    await select('#pace-picker', [0, 6, 0]);
    assert.equal(await (await get('#finish-duration')).text(), '01:14:04');
    await tapAtTop('#distance-2');
    assert.equal(await (await get('#pace')).text(), '6′00″');
    assert.equal(await (await get('#finish-duration')).text(), '02:06:35');
    await tap('#pace-preset-270');
    for (let i = 0; i < 3; i++) {
      await (await get('#distance-4')).tap();
      await page.waitFor(50);
      await (await get('#distance-2')).tap();
      await waitForData('distanceIndex', 2);
      assert.equal(await page.$('#custom-distance'), null);
    }
    await page.waitFor(300);
    await checkClosedDistance();
    assert.equal(await (await get('#pace')).text(), '4′30″');
    assert.equal(await (await get('#finish-duration')).text(), '01:34:56');
    assert.deepEqual((await page.data('rows')).map(row => row.time),
      ['00:22:30', '00:45:00', '01:07:30', '01:30:00', '01:34:56']);
    await screenshot('half-marathon-430');
    await tap('#distance-0');
    await select('#pace-picker', [4, 47, 59]);
    assert.equal(await (await get('#pace')).text(), '04:47:59');
    await screenshot('long-pace');
    steps.push({ name: 'half-marathon-430-and-long-pace', reversals: 3 });
    await tap('#distance-2');
    await select('#pace-picker', [0, 6, 0]);
    await tap('#distance-4');
    assert.equal(await (await get('#custom-distance')).value(), '12.345');
    assert.equal(await (await get('#pace')).text(), '6′00″');
    assert.equal(await (await get('#finish-duration')).text(), '01:14:04');
    steps.push({ name: 'pace-mode-retains-pace-with-preset-and-custom', pace: await page.data('paceText'), finish: await page.data('finishDuration') });

    await tap('#mode-target');
    assert.equal(await page.data('targetText'), '01:14:04');
    await select('#target-picker', [1, 23, 45]);
    // The start-time controls now sit behind the collapsed advanced block.
    assert.equal(await page.data('advancedOpen'), false);
    assert.equal(await page.$('#start-picker'), null, 'collapsed advanced block hides the start picker');
    await tapAtBottom('#advanced-toggle');
    assert.equal(await page.data('advancedOpen'), true);
    await tapAtBottom('#clear-start');
    const startPicker = await get('#start-picker');
    await startPicker.trigger('columnchange', { column: 0, value: 23 });
    await page.waitFor(() => page.data('startPickerValue').then(v => v[0] === 23));
    await startPicker.trigger('cancel', {});
    await page.waitFor(() => page.data('startPickerValue').then(v => v[0] === 7));
    assert.equal((await page.data()).startValue, null);
    await select('#start-picker', [23, 59, 58]);
    assert.deepEqual(await page.data('targetValue'), [1, 23, 45]);
    assert.deepEqual(await page.data('startValue'), [23, 59, 58]);
    assert.equal(await (await get('#pace')).text(), '6′47″');
    assert.equal(await (await get('#route-finish-time')).text(), '次日 01:23:43');
    assert.equal(await (await get('#finish-arrival')).text(), '次日 01:23:43');
    await screenshot('inputs');
    await tapAtBottom('#clear-start');
    assert.equal(await page.$('#finish-arrival'), null);
    assert.equal(await (await get('#route-finish-time')).text(), '01:23:45');
    assert.equal(await (await get('#finish-duration')).text(), '01:23:45');
    steps.push({ name: 'optional-start-add-and-clear', lastArrivalBeforeClear: '次日 01:23:43' });
    // Exercise column drafts and cancel through the component event surface.
    const target = await get('#target-picker');
    await target.trigger('columnchange', { column: 0, value: 9 });
    await page.waitFor(() => page.data('targetPickerValue').then(v => v[0] === 9));
    assert.deepEqual(await page.data('targetPickerValue'), [9, 23, 45]);
    assert.deepEqual(await page.data('targetValue'), [1, 23, 45]);
    await target.trigger('cancel', {});
    await page.waitFor(() => page.data('targetPickerValue').then(v => v[0] === 1));
    assert.deepEqual(await page.data('targetPickerValue'), [1, 23, 45]);
    assert.equal(await page.data('targetText'), '01:23:45');
    steps.push({ name: 'event-confirm-and-cancel', committed: [1, 23, 45], cancelledDraft: [9, 23, 45], scope: 'events; not actual popup' });
    await tapAtTop('.keyboard-button');

    // A zero target no longer wipes the card: the last valid numbers stay with an inline note.
    await select('#target-picker', [0, 0, 0]);
    assert.ok(await page.data('error'));
    assert.equal(await page.data('staleResult'), true);
    assert.ok((await page.data('rows')).length > 0, 'a stale view keeps the last rows');
    assert.equal(await (await get('#stale-result')).text(), '显示上一次结果');
    assert.ok(await page.$('#copy-plan'), 'a stale view keeps the copy action visible');
    assert.ok(await page.$('#open-splits'), 'a stale view keeps the splits entry visible');
    // The stale note now labels the card it describes, and the message follows the entry that
    // produced it instead of sitting about 500px below it.
    assert.ok(await (await get('#result-card')).$('#stale-result'), 'the stale note is on the card');
    assert.equal(await (await get('#target-input-error')).text(), '目标用时须在 00:00:01～23:59:59 之间');
    assert.equal(await page.$('#result-input-error'), null, 'no notice under the card');
    assert.equal(await page.$('#error'), null, 'no red box in the result slot');
    const targetEntry = await (await get('#target-duration-input')).offset();
    const targetError = await (await get('#target-input-error')).offset();
    assert.ok(targetError.top > targetEntry.top && targetError.top - targetEntry.top < 80,
      'the message follows the target entry');
    await screenshot('invalid-target');
    await select('#target-picker', [1, 23, 45]);
    assert.equal(await page.data('staleResult'), false);
    // A distance that cannot be parsed still empties the result area.
    await (await get('#custom-distance')).input('0');
    await page.waitFor(() => page.data('customDistance').then(v => v === '0'));
    assert.ok(await page.data('error'));
    assert.ok(await page.$('#distance-error'), 'the distance message follows the custom distance field');
    await screenshot('invalid-distance');
    assert.equal(await page.data('staleResult'), false);
    assert.equal((await page.data('rows')).length, 0);
    steps.push({ name: 'invalid-inputs', cleared: ['empty custom', '12.', 'zero distance'], staleKept: ['zero target'] });

    await tapAtTop('#distance-3');
    await tapAtBottom('#target-preset-14400');
    await select('#start-picker', [8, 0, 0]);
    assert.equal(await (await get('#finish-arrival')).text(), '12:00:00');
    assert.equal(await (await get('#route-finish-time')).text(), '12:00:00');
    assert.equal((await page.data('rows')).length, 10);
    await tapAtBottom('#open-splits');
    await waitForData('splitOpen', true);
    await page.waitFor(700);
    await tap('#split-kilometers');
    assert.equal((await page.data('rows')).length, 43);
    assert.equal(await (await get('#halfway-time')).text(), '10:00:00');
    assert.equal((await page.$$('.list-row')).length, 43);
    // The list scrolls inside the sheet; read the DOM order instead of scrolling.
    assert.equal(await lastText('.km'), '42.195');
    assert.equal(await lastText('.elapsed'), '04:00:00');
    assert.equal(await lastText('.finish'), '12:00:00');
    const size = await page.size();
    assert.ok(size.width <= info.windowWidth, 'no horizontal overflow');
    await screenshot('splits-sheet-kilometers');
    await tap('#split-key');
    assert.equal((await page.data('rows')).length, 10);
    assert.equal((await page.$$('.list-row')).length, 10);
    assert.equal(await lastText('.km'), '42.195');
    assert.equal(await lastText('.elapsed'), '04:00:00');
    await tap('#close-splits');
    await waitForData('splitOpen', false);
    await page.waitFor(700);
    steps.push({ name: 'key-and-kilometer-tables-agree-on-finish', duration: '04:00:00', arrival: '12:00:00' });

    await scrollTo(100000);
    await page.waitFor(300);
    const scrollTop = await page.scrollTop();
    assert.ok(scrollTop > 0, 'page scrolls');
    await screenshot('last-row');
    steps.push({ name: 'page-scroll', scrollTop, documentSize: size });
    await scrollTo(0);

    // The favorites entry sits in the action row below the card, so scroll to it before tapping.
    await tapAtBottom('#open-favorites');
    await waitForData('favoritesOpen', true);
    await page.waitFor(700);
    assert.ok(await page.$('#save-favorite'), 'favorites sheet offers saving the current plan');
    assert.ok(await page.$('#close-favorites'));
    // Title left, count centred, close right: three columns, not one clump.
    const titleBox = await (await get('.favorites-panel-head .section-title')).offset();
    const countBox = await (await get('#favorites-count')).offset();
    const closeBox = await (await get('#close-favorites')).offset();
    const countWidth = Number((await (await get('#favorites-count')).size()).width);
    const headGaps = { titleToCount: Math.round(countBox.left - titleBox.left),
      countToClose: Math.round(closeBox.left - (countBox.left + countWidth)) };
    assert.ok(headGaps.titleToCount > 40, 'the count clears the title');
    assert.ok(headGaps.countToClose > 40, 'the close clears the count');
    await screenshot('favorites-sheet');
    await tap('#close-favorites');
    await waitForData('favoritesOpen', false);
    await page.waitFor(700);
    steps.push({ name: 'favorites-sheet-open-close', favorites: (await page.data('favorites')).length, headGaps });
    assert.equal(exceptions.length, 0, JSON.stringify(exceptions));
    const result = { passed: true, environment, steps, exceptions,
      pending: ['manual keyboard input', 'actual picker popup confirm/cancel/reopen', 'iPhone', 'Android', 'phone keyboard and lifecycle', 'packaged size',
        'first-screen order and no-scroll layout at 320 and 390 (manual; this script does not scroll-check heights)'] };
    await fs.writeFile(path.join(output, 'results.json'), JSON.stringify(result, null, 2) + '\n');
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    await fs.writeFile(path.join(output, 'results.json'), JSON.stringify({ passed: false, environment, steps, exceptions, failure: error.message }, null, 2) + '\n');
    await mini.screenshot({ path: path.join(output, 'failure.png') }).catch(() => {});
    throw error;
  } finally { await mini.disconnect(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
