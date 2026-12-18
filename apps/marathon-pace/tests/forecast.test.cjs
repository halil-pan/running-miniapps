const assert = require('node:assert/strict');
const test = require('node:test');
const { readFileSync } = require('node:fs');
const { createRequire } = require('node:module');
const { runInNewContext } = require('node:vm');
const { createRaceBaselineStorage } = require('../miniprogram/utils/storage');
const { racePerformance, equivalentTime } = require('../miniprogram/utils/forecast');
const { calculate, formatDuration, timeFromSeconds } = require('../miniprogram/utils/pace');

test('10 km in 50 minutes produces the Daniels–Gilbert score and equivalent times', () => {
  const race = racePerformance(10, 3000);
  assert.ok(Math.abs(race.vdot - 40.01205049340948) < 1e-12);
  const targets = [5, 10, 21.0975, 42.195].map(distance => equivalentTime(race, distance));
  assert.deepEqual(targets.map(result => formatDuration(result.seconds)),
    ['00:24:06', '00:50:00', '01:50:52', '03:49:34']);
  assert.deepEqual(targets.map(result => result.extrapolated), [false, false, false, true]);
});

test('matches the original time at the same distance and accepts valid custom distances', () => {
  const race = racePerformance('12.3450', 3601);
  assert.equal(equivalentTime(race, 12.345).seconds, 3601);
  const result = equivalentTime(race, 15.375);
  assert.equal(result.extrapolated, false);
  assert.ok(result.seconds > race.seconds);
  assert.equal(result.paceSeconds, result.seconds / 15.375);
  assert.equal(equivalentTime(race, 1).extrapolated, true);
  assert.equal(equivalentTime(race, 50).extrapolated, true);
});

test('uses existing distance validation and rejects invalid elapsed times', () => {
  const race = racePerformance(10, 3000);
  for (const distance of ['', '10.', '1.00001', 0, 1000.0001, null]) {
    assert.match(racePerformance(distance, 3000).error, /距离/);
    assert.match(equivalentTime(race, distance).error, /距离/);
  }
  for (const seconds of [null, 0, -1, 3000.5, '3000', NaN, Infinity, 86400]) {
    assert.match(racePerformance(10, seconds).error, /00:00:01～23:59:59/);
  }
});

test('validates the model distance, duration and pace boundaries', () => {
  const key = value => value;
  assert.ok(racePerformance(1.5, 210).vdot);
  assert.ok(racePerformance(42.195, 12600).vdot);
  assert.equal(racePerformance(1.4999, 210, key).error, 'sourceDistanceRange');
  assert.equal(racePerformance(42.1951, 12600, key).error, 'sourceDistanceRange');
  assert.equal(racePerformance(1.5, 209, key).error, 'sourceTimeRange');
  assert.equal(racePerformance(42.195, 12601, key).error, 'sourceTimeRange');
  assert.equal(racePerformance(42.195, 210, key).error, 'sourcePaceRange');
  assert.equal(racePerformance(1.5, 12600, key).error, 'sourcePaceRange');
});

test('blocks targets outside the calculator’s time range', () => {
  const race = racePerformance(10, 3000);
  for (const distance of [0.0001, 1000]) {
    assert.match(equivalentTime(race, distance).error, /超出首页可用范围/);
  }
});

test('the equivalent pace uses the same whole-second target as the home calculator', () => {
  const distance = 42.195;
  const equivalent = equivalentTime(racePerformance(10, 3000), distance);
  const applied = calculate({ distance, targetValue: timeFromSeconds(equivalent.seconds), keySplits: true });
  assert.deepEqual(applied, calculate({ distance, targetValue: [3, 49, 34], keySplits: true }));
  assert.equal(applied.paceSeconds, equivalent.paceSeconds);
});

test('forecast distinguishes the saved training baseline from an edited race', () => {
  const file = require.resolve('../miniprogram/pages/forecast/forecast.js');
  const entries = new Map();
  let writes = 0;
  const wx = {
    getStorageSync: key => entries.get(key),
    setStorageSync(key, value) { entries.set(key, value); writes++; },
    removeStorageSync: key => entries.delete(key),
    showModal: ({ success }) => success({ confirm: true }),
    showToast() {}
  };
  const storage = createRaceBaselineStorage(wx);
  let definition;
  runInNewContext(readFileSync(file, 'utf8'), { require: createRequire(file), Page: page => { definition = page; }, wx });
  const launch = () => {
    const page = { ...definition, data: { ...definition.data }, setData(patch) { Object.assign(this.data, patch); } };
    page.onLoad({ distance: '42.195' });
    return page;
  };

  let page = launch();
  page.onTimeChange({ detail: { value: [0, 50, 0] } });
  assert.equal(page.data.baselineIsCurrent, false);
  page.onSaveBaseline();
  assert.deepEqual(storage.load(), { distanceKm: 10, seconds: 3000 });
  assert.equal(page.data.baselineIsCurrent, true);

  page = launch();
  assert.equal(page.data.baselineIsCurrent, true);
  page.onSelectTarget({ currentTarget: { dataset: { index: 2 } } });
  assert.equal(page.data.baselineIsCurrent, true, 'changing the estimate target leaves the original race alone');
  page.onSaveBaseline();
  assert.equal(writes, 1);

  page.onTimeChange({ detail: { value: [0, 48, 30] } });
  assert.equal(page.data.baselineIsCurrent, false);
  assert.equal(page.data.baseline.time, '00:50:00');
  page.onSaveBaseline();
  assert.equal(page.data.baselineIsCurrent, true);
  assert.deepEqual(storage.load(), { distanceKm: 10, seconds: 2910 });
  page.onClearBaseline();
  assert.equal(page.data.baselineIsCurrent, false);
  assert.equal(storage.load(), null);
  assert.equal(page.data.sourceText, '00:48:30');
});
