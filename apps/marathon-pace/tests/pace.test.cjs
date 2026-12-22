const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { createRequire } = require('node:module');
const { runInNewContext } = require('node:vm');
const { calculate, formatPace, formatPacePlan, parseDistance } = require('../miniprogram/utils/pace');
const { createPlanStorage } = require('../miniprogram/utils/storage');
const { parseDurationInput, parseClockInput } = require('../miniprogram/utils/duration-input');
const { messagesFor } = require('../miniprogram/i18n/index');
const run = (distance, targetValue, startValue = [8, 0, 0]) => calculate({ distance, targetValue, startValue });

test('zero delta preserves the baseline pace, duration and split counts', () => {
  const cases = [
    [5, [0, 24, 11], 290.2, '04:50', '00:24:11', 5, 1],
    [10, [0, 47, 29], 284.9, '04:45', '00:47:29', 10, 2],
    [21.0975, [1, 49, 13], 310.6055219812774, '05:11', '01:49:13', 22, 5],
    [42.195, [4, 0, 0], 341.2726626377533, '05:41', '04:00:00', 43, 10]
  ];
  for (const [distance, targetValue, paceSeconds, paceText, time, kilometers, keys] of cases) {
    for (const keySplits of [false, true]) {
      const input = { distance, targetValue, keySplits, startValue: [23, 30, 0] };
      const result = calculate({ ...input, strategy: 'negative', deltaSeconds: 0 });
      assert.equal(result.paceSeconds, paceSeconds);
      assert.equal(result.paceText, paceText);
      assert.equal(result.rows.length, keySplits ? keys : kilometers);
      assert.equal(result.rows.at(-1).time, time);
      assert.deepEqual(result.rows, calculate(input).rows);
    }
  }
});

test('5/10 km: exact whole-minute pace, final duration and arrival', () => {
  for (const [distance, target] of [[5, [0, 30, 0]], [10, [1, 0, 0]]]) {
    const r = run(distance, target);
    assert.equal(r.ok, true);
    assert.equal(r.paceText, '06:00');
    assert.equal(r.rows.length, distance);
    assert.equal(r.rows[0].time, '00:06:00');
    assert.equal(r.rows.at(-1).time, distance === 5 ? '00:30:00' : '01:00:00');
    assert.equal(r.rows.at(-1).finishTime, distance === 5 ? '08:30:00' : '09:00:00');
  }
});

test('half/full marathon preserve 4-place distance and fractional last segment', () => {
  for (const [distance, target, count, final] of [['21.0975', [2, 6, 35], 22, '02:06:35'], ['42.195', [4, 13, 10], 43, '04:13:10']]) {
    const r = run(distance, target);
    assert.equal(r.ok, true);
    assert.equal(r.rows.length, count);
    assert.equal(r.paceText, '06:00');
    assert.equal(r.rows.at(-1).km, distance);
    assert.equal(r.rows.at(-1).time, final);
    assert.equal(r.rows.at(-1).elapsedSeconds, r.targetSeconds);
    assert.ok(r.rows.at(-1).elapsedSeconds > r.rows.at(-2).elapsedSeconds);
  }
});

test('cumulative rounding is independent and cannot accumulate drift', () => {
  const r = run('3', [0, 0, 10]);
  assert.deepEqual(r.rows.map(x => x.elapsedSeconds), [3, 7, 10]);
  assert.equal(formatPace(359.999999999), '06:00');
  assert.equal(formatPace(59.5), '01:00');
  assert.equal(formatPace(3599.5), '01:00:00');
});

test('custom decimal and leading zeros: valid distance, exact final total', () => {
  const r = run('0012.345', [1, 23, 45]);
  assert.equal(r.ok, true);
  assert.equal(r.rows.length, 13);
  assert.equal(r.rows.at(-1).km, '12.345');
  assert.equal(r.rows.at(-1).time, '01:23:45');
  assert.equal(run('.5', [0, 3, 0]).rows[0].km, '0.5');
});

test('midnight and rounded midnight are explicitly next day', () => {
  assert.equal(run('10', [1, 0, 0], [23, 30, 0]).rows.at(-1).finishTime, '次日 00:30:00');
  assert.equal(run('2', [0, 0, 1], [23, 59, 59]).rows[0].finishTime, '次日 00:00:00');
  assert.equal(run('1', [23, 59, 59], [23, 59, 59]).rows[0].finishTime, '次日 23:59:58');
});

test('invalid and incomplete distance clears results; no coercion or huge lists', () => {
  for (const distance of ['', '0', '-1', '12.', '.', '1.23456', '1000.0001', '1e3', ' 5 ', 'NaN', 'Infinity', Infinity, NaN, null, {}, '0.00001']) {
    const r = run(distance, [1, 0, 0]);
    assert.equal(r.ok, false, String(distance));
    assert.ok(r.error);
    assert.equal(r.paceText, '');
    assert.deepEqual(r.rows, []);
  }
});

test('distance boundaries: minimum one row and maximum 1000 rows', () => {
  assert.equal(run('0.0001', [0, 0, 1]).rows.length, 1);
  const r = run('1000', [23, 59, 59]);
  assert.equal(r.rows.length, 1000);
  assert.equal(r.rows.at(-1).time, '23:59:59');
  assert.deepEqual(parseDistance('21.0975'), { units: 210975 });
});

test('reject zero/invalid target and invalid start, accept midnight start', () => {
  for (const value of [[0, 0, 0], [24, 0, 0], [-1, 0, 0], [1, 60, 0], [1, 0, 60], [1, 0, NaN], [1.5, 0, 0], ['1', 0, 0], [1, 0], null]) {
    assert.equal(run('10', value).ok, false, String(value));
  }
  for (const value of [[24, 0, 0], [0, -1, 0], [0, 0, 60], null]) {
    assert.equal(run('10', [1, 0, 0], value).ok, false);
  }
  assert.equal(run('10', [1, 0, 0], [0, 0, 0]).rows.at(-1).finishTime, '01:00:00');
});

test('pace input determines finish time and exact whole-kilometer splits', () => {
  const paceValue = [0, 6, 0];
  for (const [distance, expected] of [[10, '01:00:00'], [21.0975, '02:06:35'], ['12.345', '01:14:04']]) {
    const result = calculate({ distance, paceValue, startValue: [0, 0, 0] });
    assert.equal(result.ok, true);
    assert.equal(result.paceText, '06:00');
    assert.equal(result.rows[0].time, '00:06:00');
    assert.equal(result.rows.at(-1).time, expected);
    assert.equal(result.rows.at(-1).finishTime, expected);
  }
  for (const [distance, pace] of [[42.195, [0, 0, 0]], [0.0001, [0, 0, 1]], [1000, paceValue]]) {
    assert.equal(calculate({ distance, paceValue: pace }).ok, false);
  }
});

test('key splits include the full marathon halfway mark and fractional finish', () => {
  const full = calculate({ distance: 42.195, targetValue: [4, 0, 0], keySplits: true });
  assert.deepEqual(full.rows.map(row => row.km), ['5', '10', '15', '20', '21.0975', '25', '30', '35', '40', '42.195']);
  assert.equal(full.rows[0].time, '00:28:26');
  assert.equal(full.rows[4].time, '02:00:00');
  const { segmentKm, segmentPaceText, outsidePaceRange, ...halfway } = full.rows[4];
  assert.deepEqual(full.halfway, halfway);
  assert.equal(full.rows.at(-1).time, '04:00:00');
  assert.ok(full.rows.every(row => row.finishTime === ''));
  const half = calculate({ distance: 21.0975, paceValue: [0, 6, 0], keySplits: true });
  assert.deepEqual(half.rows.map(row => row.km), ['5', '10', '15', '20', '21.0975']);
  assert.equal(half.halfway, null);
  const five = calculate({ distance: 5, paceValue: [0, 6, 0], keySplits: true });
  assert.deepEqual(five.rows.map(row => row.km), ['5']);
});

test('full marathon halfway preview is stable across split views and midnight', () => {
  const input = { distance: 42.195, targetValue: [4, 0, 1], startValue: [23, 0, 0] };
  const key = calculate({ ...input, keySplits: true });
  const kilometers = calculate(input);
  assert.equal(kilometers.rows.some(row => row.km === '21.0975'), false);
  assert.deepEqual(kilometers.halfway, key.halfway);
  assert.equal(kilometers.halfway.time, '02:00:01');
  assert.equal(kilometers.halfway.finishTime, '次日 01:00:01');
});

test('custom checkpoints are sorted by units and use the same cumulative clock in every view', () => {
  const input = { distance: 42.195, targetValue: [4, 0, 0], startValue: [23, 0, 0], strategy: 'negative', deltaSeconds: 120 };
  const kilometers = calculate(input).rows;
  const custom = calculate({ ...input, checkpointUnits: [350000, 75000, 300000, 75000, 0, -1, 421950, 421951, 12.5] });
  assert.deepEqual(custom.rows.map(row => row.km), ['7.5', '30', '35', '42.195']);
  const cumulative = ({ elapsedSeconds, time, finishTime }) => [elapsedSeconds, time, finishTime];
  for (const point of custom.rows.slice(1)) {
    assert.deepEqual(cumulative(point), cumulative(kilometers.find(row => row.km === point.km)));
  }
  // 7.5 km is not a whole-kilometer row. It uses the same first-half pace as km 7 and 8.
  const halfwayBetween = Math.round((kilometers[6].elapsedSeconds + kilometers[7].elapsedSeconds) / 2);
  assert.equal(custom.rows[0].elapsedSeconds, halfwayBetween);
  assert.equal(custom.rows[0].time, '00:43:01');
  assert.equal(custom.rows[0].finishTime, '23:43:01');
});

test('custom mode caps at twenty points, appends the finish and falls back when empty', () => {
  const input = { distance: 42.195, paceValue: [0, 6, 0] };
  const points = Array.from({ length: 25 }, (_, i) => (25 - i) * 10000);
  const capped = calculate({ ...input, checkpointUnits: points });
  assert.deepEqual(capped.rows.map(row => row.km), [...Array.from({ length: 20 }, (_, i) => String(i + 1)), '42.195']);
  const key = calculate({ ...input, keySplits: true });
  assert.deepEqual(calculate({ ...input, checkpointUnits: [] }), key);
  assert.deepEqual(calculate({ ...input, checkpointUnits: [0, 421950, 500000] }), key);
  const short = { distance: 3, targetValue: [0, 15, 0] };
  assert.deepEqual(calculate({ ...short, checkpointUnits: [] }).rows.map(row => row.km), ['3']);
  assert.match(formatPacePlan({ ...short, checkpointUnits: [] }), /\n终点 3 公里  00:15:00$/);
  const copy = formatPacePlan({ ...input, checkpointUnits: [350000, 75000, 300000] });
  assert.match(copy, /^配速计划 · 42\.195 公里 · 自定义分段\n/);
  assert.match(copy, /\n7\.5 公里  00:45:00\n30 公里  03:00:00\n35 公里  03:30:00\n终点 42\.195 公里  04:13:10$/);
});

test('signed splits change halfway time and keep the finish exact in both split views', () => {
  const input = { distance: 42.195, targetValue: [4, 0, 0], startValue: [23, 0, 0], deltaSeconds: 120 };
  for (const [strategy, halfway, arrival, firstKm, afterHalfway] of [
    ['negative', '02:01:00', '次日 01:01:00', 344, 7565],
    ['positive', '01:59:00', '次日 00:59:00', 338, 7451]
  ]) {
    for (const keySplits of [false, true]) {
      const r = calculate({ ...input, strategy, keySplits });
      assert.equal(r.halfway.time, halfway);
      assert.equal(r.halfway.finishTime, arrival);
      assert.equal(r.rows.at(-1).time, '04:00:00');
      assert.equal(r.rows.at(-1).finishTime, '次日 03:00:00');
      assert.ok(r.rows.every((row, index) => index === 0 || row.elapsedSeconds > r.rows[index - 1].elapsedSeconds));
      if (!keySplits) {
        assert.equal(r.rows[0].elapsedSeconds, firstKm);
        assert.equal(r.rows[21].elapsedSeconds, afterHalfway);
      }
    }
  }
});

test('split delta accepts whole seconds up to the goal-relative and absolute limits', () => {
  const input = { distance: 10, targetValue: [1, 0, 0], strategy: 'negative' };
  for (const deltaSeconds of [-1, 1.5, '120', null, NaN, 361, 3600]) {
    const r = calculate({ ...input, deltaSeconds });
    assert.equal(r.ok, false);
    assert.match(r.error, /0～360 秒/);
    assert.deepEqual(r.rows, []);
  }
  assert.equal(calculate({ ...input, deltaSeconds: 360 }).ok, true);
  assert.equal(calculate({ ...input, targetValue: [6, 0, 0], deltaSeconds: 1800 }).ok, true);
  assert.match(calculate({ ...input, targetValue: [6, 0, 0], deltaSeconds: 1801 }).error, /0～1800 秒/);
  assert.equal(calculate({ ...input, strategy: 'invalid' }).ok, false);
  const pace = { distance: 10, paceValue: [0, 6, 0] };
  assert.deepEqual(calculate({ ...pace, strategy: 'negative', deltaSeconds: 120 }), calculate(pace));
});

test('copy includes selected strategy and both half times, including odd totals', () => {
  const input = { distance: 42.195, targetValue: [4, 0, 0], strategy: 'negative', deltaSeconds: 120 };
  const plan = formatPacePlan(input);
  assert.match(plan, /配速策略 负分段（前半程 02:01:00 \/ 后半程 01:59:00）/);
  assert.match(plan, /半程 21\.0975 公里  02:01:00/);
  assert.match(formatPacePlan({ ...input, targetValue: [4, 0, 1], strategy: 'positive' }),
    /配速策略 正分段（前半程 01:59:01 \/ 后半程 02:01:00）/);
});

test('segment pace uses unrounded times and reports the actual key split distances', () => {
  const input = { distance: 42.195, targetValue: [4, 0, 0] };
  const key = calculate({ ...input, keySplits: true });
  assert.deepEqual(key.rows.map(row => row.segmentKm),
    ['5', '5', '5', '5', '1.0975', '3.9025', '5', '5', '5', '2.195']);
  assert.ok(key.rows.every(row => row.segmentPaceText === '05:41'));
  const kilometers = calculate(input);
  assert.ok(kilometers.rows.every(row => row.segmentPaceText === '05:41'));
  assert.equal(kilometers.rows.at(-1).segmentKm, '0.195');
  const negative = calculate({ ...input, strategy: 'negative', deltaSeconds: 120 });
  assert.equal(negative.rows[20].segmentPaceText, '05:44');
  assert.equal(negative.rows[21].segmentPaceText, '05:39');
  assert.equal(negative.rows[22].segmentPaceText, '05:38');
  const tiny = calculate({ distance: 1.0001, paceValue: [0, 6, 0] }).rows.at(-1);
  assert.equal(tiny.elapsedSeconds, 360);
  assert.equal(tiny.segmentPaceText, '06:00');
});

test('pace tolerance uses inclusive unrounded bounds, recalculates, and can be cleared', () => {
  const input = { distance: 10, targetValue: [0, 10, 0], strategy: 'negative', deltaSeconds: 50 };
  const narrow = calculate({ ...input, paceTolerance: 3 });
  assert.equal(narrow.paceRangeText, '00:57 ~ 01:03');
  assert.ok(narrow.rows.every(row => row.outsidePaceRange));
  const wide = calculate({ ...input, paceTolerance: 5 });
  assert.equal(wide.paceRangeText, '00:55 ~ 01:05');
  assert.ok(wide.rows.every(row => !row.outsidePaceRange));
  assert.equal(calculate({ ...input, paceValue: [0, 5, 0], paceTolerance: 10 }).paceRangeText, '04:50 ~ 05:10');
  assert.equal(calculate({ distance: 42.195, targetValue: [4, 0, 0], paceTolerance: 5 }).paceRangeText, '05:36 ~ 05:46');
  assert.equal(calculate({ ...input, targetValue: [0, 10, 10], paceTolerance: 5 }).paceRangeText, '00:56 ~ 01:06');
  assert.equal(calculate({ distance: 1000, targetValue: [0, 0, 1], paceTolerance: 3 }).paceRangeText, '00:00 ~ 00:03');
  const cleared = calculate(input);
  assert.equal(cleared.paceRangeText, '');
  assert.ok(cleared.rows.every(row => !row.outsidePaceRange));
});

test('copy includes the selected pace range and supports opt-in segment pace text', () => {
  const input = { distance: 42.195, targetValue: [4, 0, 0] };
  const plan = formatPacePlan({ ...input, paceTolerance: 5 });
  assert.match(plan, /配速区间 05:36 ~ 05:46 \/ 公里/);
  assert.match(plan, /半程 21\.0975 公里  02:00:00 · 本段 1\.0975 公里，05:41 \/ 公里/);
  assert.doesNotMatch(formatPacePlan(input), /配速区间|本段/);
  assert.match(formatPacePlan(input, { includeSegmentPace: true }), /本段 5 公里，05:41/);
});

test('copied marathon plan uses key splits and includes overnight arrivals when set', () => {
  const input = { distance: 42.195, targetValue: [4, 0, 0], keySplits: false };
  const plan = formatPacePlan(input);
  assert.match(plan, /^配速计划 · 42\.195 公里\n平均配速 05:41 \/ 公里\n完赛用时 04:00:00\n/);
  assert.match(plan, /\n5 公里  00:28:26\n/);
  assert.match(plan, /\n半程 21\.0975 公里  02:00:00\n/);
  assert.match(plan, /终点 42\.195 公里  04:00:00$/);
  assert.doesNotMatch(plan, /\n1 公里|起跑时刻|预计完赛|到达时刻/);

  const scheduledPlan = formatPacePlan({ ...input, startValue: [23, 0, 0] });
  assert.match(scheduledPlan, /起跑时刻 23:00:00\n预计完赛 次日 03:00:00/);
  assert.match(scheduledPlan, /\n半程 21\.0975 公里  02:00:00 \/ 次日 01:00:00\n/);
});

test('copied short custom plan uses the selected pace and preserves the fractional finish', () => {
  const input = { distance: '2.5', paceValue: [0, 6, 0], startValue: [0, 0, 0] };
  const plan = formatPacePlan(input);
  assert.match(plan, /配速计划 · 2\.5 公里\n平均配速 06:00 \/ 公里\n完赛用时 00:15:00/);
  assert.match(plan, /\n1 公里  00:06:00 \/ 00:06:00\n2 公里  00:12:00 \/ 00:12:00\n/);
  assert.match(plan, /终点 2\.5 公里  00:15:00 \/ 00:15:00$/);
  assert.equal(formatPacePlan({ ...input, distance: '2.' }), '');
});

function loadCalculatorPage(query, wxOverrides, { firstVisit = false } = {}) {
  const file = require.resolve('../miniprogram/pages/index/index.js');
  const timers = new Map();
  const viewCallbacks = [];
  const updates = [];
  const scrollRequests = [];
  const viewport = { scrollTop: 0, resultBottom: 250 };
  let nextTimer = 0;
  let definition;
  const wx = {
    getStorageSync() {},
    setStorageSync() {},
    onAppShow() {},
    offAppShow() {},
    setNavigationBarTitle() {},
    showShareMenu() {},
    pageScrollTo(options) { scrollRequests.push({ ...options }); },
    ...wxOverrides
  };
  runInNewContext(readFileSync(file, 'utf8'), {
    require: createRequire(file),
    Page: page => { definition = page; },
    wx,
    setTimeout(callback, delay) {
      assert.equal(delay, 180);
      timers.set(++nextTimer, callback);
      return nextTimer;
    },
    clearTimeout: id => timers.delete(id)
  });
  const page = {
    ...definition,
    data: structuredClone(definition.data),
    createSelectorQuery() {
      return {
        select() { return this; },
        boundingClientRect() { return this; },
        selectViewport() { return this; },
        scrollOffset() { return this; },
        exec(callback) {
          callback([{ bottom: viewport.resultBottom - viewport.scrollTop }, { scrollTop: viewport.scrollTop }]);
        }
      };
    },
    setData(patch, callback) {
      updates.push(patch);
      for (const [key, value] of Object.entries(patch)) {
        const row = /^rows\[(\d+)\]$/.exec(key);
        if (row) this.data.rows[Number(row[1])] = value;
        else this.data[key] = key === 'rows' ? value.slice() : value;
      }
      if (callback) viewCallbacks.push(callback);
    }
  };
  const flushTimers = () => {
    for (const [id, callback] of timers) {
      timers.delete(id);
      callback();
    }
  };
  const flushView = () => {
    while (viewCallbacks.length) viewCallbacks.shift()();
  };
  page.onLoad(query);
  // Unless a test drives the very first visit, the harness behaves like a user
  // returning to a page that already rendered a plan.
  if (page.data.emptyResult && !firstVisit) page.onStrategyChange(tapValue('strategy', 'even'));
  if (!query && !firstVisit) {
    page.onDistanceChange({ currentTarget: { dataset: { index: 4 } } });
    page.onSplitChange({ currentTarget: { dataset: { split: 'kilometers' } } });
  }
  return { page, updates, flushTimers, flushView, viewport, scrollRequests };
}

const putDistance = (page, value) => page.onCustomInput({ detail: { value } });
const tapValue = (key, value) => ({ currentTarget: { dataset: { [key]: value } } });

function generateImage(page, kind) {
  page.onExportImage();
  page.onSelectExportKind(tapValue('kind', kind));
  return page.onGenerateImage();
}

test('a WeChat language change refreshes labels without changing the plan', () => {
  let language = 'zh_CN';
  let navigationTitle;
  let copied;
  const { page, flushTimers } = loadCalculatorPage(undefined, {
    getAppBaseInfo: () => ({ language }),
    setNavigationBarTitle: ({ title }) => { navigationTitle = title; },
    setClipboardData: ({ data }) => { copied = data; }
  });
  putDistance(page, '12,5');
  flushTimers();
  page.onTimeChange({ currentTarget: { dataset: { kind: 'start' } }, detail: { value: [23, 50, 0] } });
  page.onSplitChange({ currentTarget: { dataset: { split: 'custom' } } });
  page.onAddCheckpoint({ detail: { value: '2,5' } });
  page.onAddCheckpoint({ detail: { value: '2,5' } });
  const before = page.onShareAppMessage();
  assert.equal(page.data.customDistance, '12.5');
  assert.match(page.data.checkpointError, /已存在/);

  language = 'en_GB';
  page.onShow();
  const after = page.onShareAppMessage();
  assert.equal(after.path, before.path);
  assert.match(after.title, /^12\.5 km 04:00:00 → Avg pace/);
  assert.equal(navigationTitle, 'Marathon Pace Calculator');
  assert.match(page.data.finishArrival, /^03:50:00 \+1d$/);
  assert.equal(page.data.checkpointError, 'Checkpoint already exists');
  page.onCopyPlan();
  assert.match(copied, /Pace plan · 12\.5 km · Custom splits/);

  language = 'zh_CN';
  page.onShow();
  assert.deepEqual(page.onShareAppMessage(), before);
  assert.equal(navigationTitle, '马拉松配速计算器');
  page.onUnload();
});

test('checkpoint editing rejects invalid or repeated points and shares the same bounded card parameters', () => {
  const { page } = loadCalculatorPage({});
  page.onSplitChange({ currentTarget: { dataset: { split: 'custom' } } });
  for (const value of ['35', '7.5000', '30']) page.onAddCheckpoint({ detail: { value } });
  for (const value of ['-1', '0', '7.5', '2.00001', '42.195', '42.2']) {
    page.onAddCheckpoint({ detail: { value } });
    assert.ok(page.data.checkpointError, value);
    assert.deepEqual([...page.data.checkpointUnits], [75000, 300000, 350000]);
  }
  const card = page.onShareAppMessage();
  const timeline = page.onShareTimeline();
  assert.equal(card.path, `/pages/index/index?${timeline.query}`);
  const query = Object.fromEntries(new URLSearchParams(timeline.query));
  assert.equal(query.split, 'custom');
  const restored = loadCalculatorPage(query).page;
  assert.deepEqual([...restored.data.checkpointUnits], [75000, 300000, 350000]);
  assert.deepEqual(restored.data.rows, page.data.rows);
  for (const points of [undefined, '1/2', 'abcde.'.repeat(20) + 'a', Array(21).fill('1').join('.')]) {
    const malformed = loadCalculatorPage({ ...query, points }).page;
    assert.equal(malformed.data.splitMode, 'custom');
    assert.ok(malformed.data.keySplits);
    assert.equal(malformed.data.rows.length, 10);
  }
  for (let i = 1; i <= 18; i++) page.onAddCheckpoint({ detail: { value: String(i) } });
  assert.equal(page.data.checkpointUnits.length, 20);
  assert.match(page.data.checkpointError, /20/);
  const longest = Array.from({ length: 20 }, (_, i) => (9999998 - i).toString(36)).join('.');
  assert.equal(longest.length, 119);
  const longPlan = loadCalculatorPage({ ...query, distanceKm: '999.9999', points: longest }).page;
  assert.equal(longPlan.data.checkpointUnits.length, 20);
  const longCard = longPlan.onShareAppMessage().path;
  assert.ok(longCard.length < 240, longCard);
  for (const units of [...page.data.checkpointUnits]) page.onRemoveCheckpoint({ currentTarget: { dataset: { units } } });
  assert.equal(page.data.splitMode, 'custom');
  assert.equal(page.data.rows.length, 10);
  assert.doesNotMatch(page.onShareTimeline().query, /points=/);
});

test('pacing settings survive favorites, the last valid plan, and shared links', () => {
  const entries = new Map();
  const wx = {
    getStorageSync: key => entries.get(key),
    setStorageSync: (key, value) => entries.set(key, structuredClone(value)),
    showModal: ({ success }) => success({ confirm: true })
  };
  const { page } = loadCalculatorPage({}, wx);
  page.onStrategyChange(tapValue('strategy', 'negative'));
  page.onTimeChange({ ...tapValue('kind', 'delta'), detail: { value: [2, 0] } });
  page.onPaceToleranceChange(tapValue('seconds', 5));
  page.onSaveFavorite();
  page.onHide();
  const query = Object.fromEntries(new URLSearchParams(page.onShareTimeline().query));
  const shared = loadCalculatorPage(query).page;
  const reopened = loadCalculatorPage({}, wx).page;
  page.onStrategyChange(tapValue('strategy', 'positive'));
  page.onLoadFavorite(tapValue('updatedAt', page.data.favorites[0].updatedAt));
  for (const restored of [shared, reopened, page]) {
    assert.equal(restored.data.strategy, 'negative');
    assert.deepEqual([...restored.data.deltaPickerValue], [2, 0]);
    assert.equal(restored.data.paceTolerance, 5);
    assert.equal(restored.data.halfwayText, '09:01:00');
  }
  for (const oldOrInvalid of [{ s: undefined, d: undefined, t: undefined }, { s: 'other', d: '99999', t: '4' }]) {
    const restored = loadCalculatorPage({ ...query, ...oldOrInvalid }).page;
    assert.equal(restored.data.halfwayText, '09:00:00');
    assert.equal(restored.data.paceTolerance, 0);
  }
});

test('typed times update the picker and keep the last valid result on malformed input', () => {
  assert.equal(parseDurationInput('９０：００'), 5400);
  assert.equal(parseDurationInput('23:59:59'), 86399);
  for (const value of ['50', '1:60', '24:00:00', '0:60:00', '00:00', '1:23:4']) {
    assert.equal(parseDurationInput(value), null);
  }
  const { page } = loadCalculatorPage({});
  page.onTimeInput({ ...tapValue('kind', 'target'), detail: { value: '3:49:34' } });
  page.onTimeCommit(tapValue('kind', 'target'));
  assert.equal(page.data.finishDuration, '03:49:34');
  assert.deepEqual([...page.data.targetPickerValue], [3, 49, 34]);
  page.onTimeInput({ ...tapValue('kind', 'target'), detail: { value: '3:79:34' } });
  page.onTimeCommit(tapValue('kind', 'target'));
  assert.equal(page.data.targetDraft, '03:49:34');
  assert.ok(page.data.targetInputError);
  page.onTimeChange({ ...tapValue('kind', 'target'), detail: { value: [3, 50, 0] } });
  assert.equal(page.data.targetDraft, '03:50:00');
  assert.equal(page.data.targetInputError, false);
});

test('a typed pace matches the picker and a typed start clock time shifts every arrival', () => {
  // The picker path and the typed path share one commit handler and one plan state.
  const picker = loadCalculatorPage({}).page;
  picker.onModeChange(tapValue('mode', 'pace'));
  picker.onTimeChange({ ...tapValue('kind', 'pace'), detail: { value: [0, 5, 30] } });

  const typed = loadCalculatorPage({}).page;
  typed.onModeChange(tapValue('mode', 'pace'));
  typed.onTimeInput({ ...tapValue('kind', 'pace'), detail: { value: '5:30' } });
  typed.onTimeCommit(tapValue('kind', 'pace'));

  assert.deepEqual([...typed.data.pacePickerValue], [0, 5, 30], 'the picker follows the typed pace');
  assert.equal(typed.data.paceDraft, '00:05:30');
  for (const key of ['paceText', 'finishDuration', 'finishArrival', 'rows']) {
    assert.deepEqual(typed.data[key], picker.data[key], key);
  }
  assert.equal(typed.data.paceText, '05:30');
  assert.equal(typed.data.finishDuration, '03:52:04');

  // A start entry reads a clock: 07:00 is seven in the morning, not seven minutes.
  typed.onTimeInput({ ...tapValue('kind', 'start'), detail: { value: '07:00' } });
  typed.onTimeCommit(tapValue('kind', 'start'));
  assert.deepEqual([...typed.data.startValue], [7, 0, 0]);
  assert.deepEqual([...typed.data.startPickerValue], [7, 0, 0]);
  assert.equal(typed.data.startDraft, '07:00:00');
  assert.equal(typed.data.rows.at(-1).finishTime, '10:52:04');
  assert.equal(typed.data.finishArrival, '10:52:04');

  assert.equal(parseClockInput('07:00'), 25200);
  assert.equal(parseClockInput('07:00:00'), 25200);
  assert.equal(parseClockInput('23:59:59'), 86399);
  assert.equal(parseClockInput('0:00'), 0, 'a midnight start stays valid');
  for (const value of ['24:00', '07:60', '7:5', '0700', '']) {
    assert.equal(parseClockInput(value), null, value);
  }
});

test('a malformed typed pace or start time only adds an inline note', () => {
  const { page } = loadCalculatorPage({});
  page.onModeChange(tapValue('mode', 'pace'));
  page.onTimeChange({ ...tapValue('kind', 'pace'), detail: { value: [0, 6, 0] } });
  const plan = { finishDuration: page.data.finishDuration, rows: page.data.rows, paceText: page.data.paceText };

  page.onTimeInput({ ...tapValue('kind', 'pace'), detail: { value: '5:' } });
  page.onTimeCommit(tapValue('kind', 'pace'));
  assert.equal(page.data.paceInputError, true);
  assert.equal(page.data.paceDraft, '00:06:00', 'the field falls back to the committed pace');
  assert.equal(page.data.staleResult, false);
  assert.equal(page.data.error, '');
  for (const key of Object.keys(plan)) assert.deepEqual(page.data[key], plan[key], key);

  // The next keystroke clears the note without touching the plan.
  page.onTimeInput({ ...tapValue('kind', 'pace'), detail: { value: '5' } });
  assert.equal(page.data.paceInputError, false);
  assert.equal(page.data.finishDuration, plan.finishDuration);

  // The start entry falls back to its committed 07:00:00 default.
  const emptyStart = page.data.finishArrival;
  page.onTimeInput({ ...tapValue('kind', 'start'), detail: { value: '24:00' } });
  page.onTimeCommit(tapValue('kind', 'start'));
  assert.equal(page.data.startInputError, true);
  assert.equal(page.data.startDraft, '07:00:00');
  assert.deepEqual([...page.data.startValue], [7, 0, 0]);
  assert.equal(page.data.finishArrival, emptyStart);
  assert.equal(page.data.finishDuration, plan.finishDuration);
});

test('an empty start field is a state, not a typo', () => {
  const { page } = loadCalculatorPage({});
  page.onClearStart();
  assert.equal(page.data.startText, '');
  assert.equal(page.data.startDraft, '');
  const rows = structuredClone(page.data.rows);
  assert.ok(rows.length > 0);

  // Tapping in and out of a field that is legitimately empty invents neither a start time nor an error.
  page.onTimeInput({ ...tapValue('kind', 'start'), detail: { value: '' } });
  page.onTimeCommit(tapValue('kind', 'start'));
  assert.equal(page.data.startDraft, '');
  assert.equal(page.data.startInputError, false);
  assert.equal(page.data.startText, '');
  assert.equal(page.data.finishArrival, '');
  assert.deepEqual(page.data.rows, rows, 'the plan is untouched');

  // Garbage in that same empty field reports, and the fallback stays empty instead of 00:00:00.
  page.onTimeInput({ ...tapValue('kind', 'start'), detail: { value: 'xx' } });
  page.onTimeCommit(tapValue('kind', 'start'));
  assert.equal(page.data.startInputError, true);
  assert.equal(page.data.startDraft, '');
  assert.equal(page.data.startText, '');

  // A typed clock time still applies.
  page.onTimeInput({ ...tapValue('kind', 'start'), detail: { value: '07:00' } });
  page.onTimeCommit(tapValue('kind', 'start'));
  assert.equal(page.data.startInputError, false);
  assert.equal(page.data.startDraft, '07:00:00');
  assert.equal(page.data.startText, '07:00:00');
  assert.equal(page.data.finishArrival, '11:00:00');
  assert.equal(page.data.rows.at(-1).finishTime, '11:00:00');

  // Clearing the text of a set start time is neither restored as 07:00:00 nor treated as a typo,
  // and it does not clear the plan either; the clear button does that.
  page.onTimeInput({ ...tapValue('kind', 'start'), detail: { value: '' } });
  page.onTimeCommit(tapValue('kind', 'start'));
  assert.equal(page.data.startDraft, '');
  assert.equal(page.data.startInputError, false);
  assert.equal(page.data.startText, '07:00:00', 'an empty draft never invents or clears a start');
  assert.equal(page.data.finishArrival, '11:00:00');
});

test('the three time entries share one shell and keep their runtime ids', () => {
  const wxml = readFileSync(new URL('../miniprogram/pages/index/index.wxml', `file://${__filename}`), 'utf8');
  const start = wxml.indexOf('<template name="timeEntry">');
  const template = wxml.slice(start, wxml.indexOf('</template>', start));
  assert.match(template, /class="duration-entry"/);
  assert.match(template, /class="duration-input numeric"/);
  assert.match(template, /class="duration-picker"/);
  assert.match(template, /class="duration-error" aria-role="alert"/);
  assert.equal(wxml.match(/is="timeEntry"/g).length, 3, 'one shell, three call sites');

  // Every id the page, the tests and the simulator use comes from the kind in one place:
  // #target-duration-input / #target-picker / #target-duration-error keep their old names.
  for (const kind of ['target', 'pace', 'start']) assert.match(wxml, new RegExp(`kind: '${kind}'`), kind);
  assert.match(template, /<input id="\{\{kind\}\}-duration-input"/);
  assert.match(template, /<picker id="\{\{kind\}\}-picker"/);
  assert.match(template, /<text wx:if="\{\{error\}\}" id="\{\{kind\}\}-duration-error"/);

  const wxss = readFileSync(new URL('../miniprogram/pages/index/index.wxss', `file://${__filename}`), 'utf8');
  assert.doesNotMatch(wxss, /picker-value|picker-number|picker-action/, 'no bare picker shell is left behind');
});

test('applying an equivalent result changes both the distance and the goal', () => {
  let navigation;
  const { page, scrollRequests } = loadCalculatorPage({}, { navigateTo: options => { navigation = options; } });
  page.onStrategyChange(tapValue('strategy', 'negative'));
  page.onTimeChange({ ...tapValue('kind', 'delta'), detail: { value: [20, 0] } });
  page.onOpenForecast();
  assert.match(navigation.url, /distance=42\.195$/);
  navigation.events.applyTarget({ distanceKm: 21.0975, seconds: 6652 });
  page.onShow();
  assert.equal(page.data.distanceIndex, 2);
  assert.equal(page.data.finishDuration, '01:50:52');
  assert.equal(page.data.targetDraft, '01:50:52');
  assert.deepEqual([...page.data.deltaPickerValue], [0, 0]);
  assert.deepEqual(scrollRequests.at(-1), { scrollTop: 0, duration: 0 });
});

test('the export button uses custom checkpoints or a complete 2 km marathon wristband', async () => {
  const savedImages = [];
  const printHints = [];
  const { page } = loadCalculatorPage({}, {
    async showActionSheet({ itemList, alertText }) {
      assert.deepEqual([...itemList], ['保存到相册', '转发图片']);
      printHints.push(alertText);
      return { tapIndex: 0 };
    },
    async saveImageToPhotosAlbum({ filePath }) { savedImages.push(filePath); },
    showToast({ title }) { assert.equal(title, '已保存到相册'); }
  });
  page.onSplitChange({ currentTarget: { dataset: { split: 'custom' } } });
  for (const value of ['7.5', '30', '35']) page.onAddCheckpoint({ detail: { value } });
  const images = [];
  page.exportPaceImage = async image => {
    images.push(image);
    return `image-${images.length}.png`;
  };

  assert.equal(page.data.exportNeedsAd, false);
  await generateImage(page, 'card');
  await generateImage(page, 'band');
  page.onSplitChange({ currentTarget: { dataset: { split: 'key' } } });
  page.onStrategyChange({ currentTarget: { dataset: { strategy: 'negative' } } });
  page.onTimeChange({ currentTarget: { dataset: { kind: 'delta' } }, detail: { value: [2, 0] } });
  assert.ok(!page.data.rows.some(row => row.km === '2'));
  await generateImage(page, 'band');

  assert.deepEqual(savedImages, ['image-1.png', 'image-2.png', 'image-3.png']);
  assert.deepEqual(printHints, [undefined, '每条建议按 25 × 178 毫米打印', '每条建议按 25 × 178 毫米打印']);
  const [card, customBand, marathonBand] = images.map(image => image.labels.map(({ text }) => text));
  const distances = labels => labels.filter(text => /^(?:\d+(?:\.\d+)?|半程|终点)$/.test(text));
  assert.ok(card.includes('配速卡片'));
  assert.deepEqual(distances(card), ['7.5', '30', '35', '42.195']);
  assert.ok(customBand.includes('全马配速计划'));
  assert.deepEqual(distances(customBand), ['7.5', '30', '35', '终点']);
  assert.equal(distances(marathonBand).length, 23);
  assert.deepEqual(distances(marathonBand).slice(0, 3), ['2', '4', '6']);
  assert.ok(marathonBand.includes('2:01:00'), 'export reflects the page pacing strategy');
});

test('one rewarded video unlocks the selected image and closing early cancels the export', async () => {
  let created = 0;
  let shows = 0;
  let destroyed = false;
  const images = [];
  const feedback = [];
  const closeListeners = new Set();
  const errorListeners = new Set();
  const video = {
    async show() { shows++; },
    onClose: listener => closeListeners.add(listener),
    offClose: listener => closeListeners.delete(listener),
    onError: listener => errorListeners.add(listener),
    offError: listener => errorListeners.delete(listener),
    destroy() { destroyed = true; }
  };
  const { page } = loadCalculatorPage({}, {
    createRewardedVideoAd(options) {
      assert.match(options.adUnitId, /^adunit-[\da-f]+$/);
      assert.equal(options.disableFallbackSharePage, true);
      created++;
      return video;
    },
    async showActionSheet() { return { tapIndex: 1 }; },
    async showShareImageMenu() {},
    showToast({ title }) { feedback.push(title); }
  });
  page.exportPaceImage = async image => {
    images.push(image.labels.map(({ text }) => text));
    return 'export.png';
  };
  const closeVideo = async (exporting, isEnded) => {
    await new Promise(setImmediate);
    assert.equal(closeListeners.size, 1);
    for (const listener of closeListeners) listener({ isEnded });
    await exporting;
    assert.equal(closeListeners.size, 0);
    assert.equal(errorListeners.size, 0);
  };

  page.onExportImage();
  assert.equal(page.data.exportOpen, true);
  assert.equal(page.data.exportNeedsAd, true);
  page.onCloseExport();
  await page.onGenerateImage();
  assert.equal(shows, 0, 'playback requires tapping the generation button');

  const earlyClose = generateImage(page, 'card');
  page.onExportImage();
  assert.equal(page.data.exportOpen, false);
  await page.onGenerateImage();
  await closeVideo(earlyClose, false);
  assert.equal(shows, 1, 'a second tap cannot start another ad');
  assert.equal(images.length, 0);
  assert.deepEqual(feedback, ['看完广告后才能导出']);

  for (const kind of ['card', 'band']) {
    const exporting = generateImage(page, kind);
    const previousCount = images.length;
    await new Promise(setImmediate);
    assert.equal(images.length, previousCount, 'image generation waits for the reward');
    await closeVideo(exporting, true);
  }
  assert.ok(images[0].includes('配速卡片'));
  assert.ok(images[1].includes('全马配速计划'));
  assert.equal(created, 1, 'both formats reuse the same page ad');
  assert.equal(shows, 3);

  const interrupted = generateImage(page, 'card');
  await new Promise(setImmediate);
  page.onUnload();
  await interrupted;
  assert.equal(images.length, 2);
  assert.equal(closeListeners.size, 0);
  assert.equal(errorListeners.size, 0);
  assert.equal(destroyed, true);
});

test('the export entry has a local busy state and the ad condition stays inside the sheet', () => {
  const wxml = readFileSync(new URL('../miniprogram/pages/index/index.wxml', `file://${__filename}`), 'utf8');
  const entry = wxml.slice(wxml.indexOf('<button id="export-image"'), wxml.indexOf('</button>', wxml.indexOf('<button id="export-image"')));
  assert.match(entry, /\{\{m\.exportImage\}\}/, 'the card button never mentions the ad');
  assert.match(entry, /disabled="\{\{staleResult \|\| exporting\}\}"/);
  assert.match(entry, /m\.generatingImage/);
  assert.doesNotMatch(entry, /exportNeedsAd/, 'the card button does not switch on the ad');
  assert.match(wxml, /id="export-ad-note"/, 'the sheet keeps its own reminder');
  assert.match(wxml, /id="generate-image"[^>]*>\{\{exportNeedsAd \? m\.watchExportAd : m\.exportImage\}\}/, 'the sheet still switches on the ad');

  // The shortened label left no copy behind in either language.
  for (const locale of ['zh-CN', 'en']) {
    assert.equal(messagesFor(locale).exportImageWithAd, undefined, locale);
  }

  // The ad object is created with the page so the sheet can report the condition as soon as it opens.
  const video = { onClose() {}, offClose() {}, onError() {}, offError() {}, destroy() {} };
  const withAd = loadCalculatorPage({}, { createRewardedVideoAd: () => video }).page;
  assert.equal(withAd.data.exportNeedsAd, true);
  assert.equal(withAd.data.exportOpen, false, 'no sheet needed to learn about the ad');
  const withoutAd = loadCalculatorPage({}).page;
  assert.equal(withoutAd.data.exportNeedsAd, false);
  assert.notEqual(withAd.data.exportNeedsAd, withoutAd.data.exportNeedsAd);
});

test('a full favorites list asks which plan to replace and stays at ten', () => {
  const entries = new Map();
  const toasts = [];
  const modals = [];
  let modalHandler = ({ success }) => success({ confirm: true, content: '' });
  const wx = {
    getStorageSync: key => entries.get(key),
    setStorageSync: (key, value) => entries.set(key, structuredClone(value)),
    showToast: ({ title }) => toasts.push(title),
    showModal: options => modalHandler(options)
  };
  const { page } = loadCalculatorPage({}, wx);
  for (let second = 0; second < 10; second++) {
    page.onTimeChange({ ...tapValue('kind', 'target'), detail: { value: [3, 0, second] } });
    page.onSaveFavorite();
  }
  assert.equal(page.data.favorites.length, 10);
  const saved = Array.from(page.data.favorites, item => item.updatedAt);
  assert.deepEqual(saved, [...saved].sort((a, b) => b - a), 'the newest save comes first');

  // A full list turns the save entry into a replace entry instead of a toast.
  page.onTimeChange({ ...tapValue('kind', 'target'), detail: { value: [2, 0, 0] } });
  page.onSaveFavorite();
  assert.equal(page.data.replaceMode, true);
  assert.equal(page.data.favorites.length, 10);
  assert.deepEqual(toasts, []);

  // Replacing one slot keeps the count, the slot's name and the order of the other nine.
  const replacedSlot = page.data.favorites[4];
  page.onReplaceFavorite(tapValue('updatedAt', replacedSlot.updatedAt));
  assert.equal(page.data.replaceMode, false);
  assert.equal(page.data.favorites.length, 10);
  const [first, ...rest] = page.data.favorites;
  assert.equal(first.name, replacedSlot.name);
  assert.deepEqual([...first.state.targetValue], [2, 0, 0]);
  assert.equal(rest.some(item => item.updatedAt === replacedSlot.updatedAt), false);
  assert.deepEqual(Array.from(rest, item => item.updatedAt), saved.filter(updatedAt => updatedAt !== replacedSlot.updatedAt));

  // Reopening the sheet leaves the replace prompt behind, and storage keeps the ten most recent plans.
  page.onOpenFavorites();
  assert.equal(page.data.replaceMode, false);
  page.onSaveFavorite();
  page.onCloseSheet();
  assert.equal(page.data.favoritesOpen, false);
  assert.equal(page.data.replaceMode, false);
  const reopened = loadCalculatorPage({}, wx).page;
  assert.deepEqual(Array.from(reopened.data.favorites, item => item.updatedAt), Array.from(page.data.favorites, item => item.updatedAt));

  const wxml = readFileSync(new URL('../miniprogram/pages/index/index.wxml', `file://${__filename}`), 'utf8');
  const head = wxml.slice(wxml.indexOf('id="favorites-sheet"'), wxml.indexOf('id="save-favorite"'));
  assert.match(head, /\{\{m\.favoritesSaved\}\} \{\{favorites\.length\}\}\/\{\{maxFavorites\}\}/);
  const save = wxml.slice(wxml.indexOf('id="save-favorite"'), wxml.indexOf('favorites-list'));
  assert.match(save, /\{\{favorites\.length >= maxFavorites \? m\.replaceFavorite : m\.saveCurrent\}\}/);
  assert.match(wxml, /wx:if="\{\{replaceMode\}\}"[^>]*bindtap="onReplaceFavorite"/);
  assert.match(wxml, /wx:if="\{\{replaceMode\}\}"[^>]*>\{\{m\.replaceHint\}\}/);
  assert.match(wxml, /bindtap="onDeleteFavorite"/, 'deleting a plan still has its own path');
  assert.equal(page.data.maxFavorites, 10);

  // Deleting still asks first, and cancelling keeps the list as it was.
  modalHandler = ({ title, success }) => {
    modals.push(title);
    success({ confirm: false });
  };
  page.onDeleteFavorite(tapValue('updatedAt', page.data.favorites[0].updatedAt));
  assert.deepEqual(modals, ['删除配速计划']);
  assert.equal(page.data.favorites.length, 10);
  modalHandler = ({ success }) => success({ confirm: true });
  page.onDeleteFavorite(tapValue('updatedAt', page.data.favorites[0].updatedAt));
  assert.equal(page.data.favorites.length, 9);
});

test('unavailable video retries once and the export can continue', async () => {
  let shows = 0;
  let loads = 0;
  let errorListener;
  const missingAd = { errCode: 1004, errMsg: 'no suitable ad' };
  const video = {
    async show() {
      shows++;
      errorListener(missingAd);
      throw missingAd;
    },
    async load() { loads++; },
    onClose() {},
    offClose() {},
    onError(listener) { errorListener = listener; },
    offError(listener) {
      assert.equal(errorListener, listener);
      errorListener = undefined;
    }
  };
  const images = [];
  const { page } = loadCalculatorPage({}, {
    createRewardedVideoAd: () => video,
    async showActionSheet() { return { tapIndex: 0 }; },
    async saveImageToPhotosAlbum({ filePath }) { images.push(filePath); },
    showToast({ title }) { assert.equal(title, '已保存到相册'); }
  });
  page.exportPaceImage = async () => 'band.png';
  await generateImage(page, 'band');
  assert.equal(shows, 2);
  assert.equal(loads, 1);
  assert.deepEqual(images, ['band.png']);
  assert.equal(errorListener, undefined);
});

test('checkpoint snapshots survive last-state and favorites restore while an older plan still loads', () => {
  const entries = new Map();
  const api = { getStorageSync: key => entries.get(key), setStorageSync: (key, value) => entries.set(key, structuredClone(value)) };
  const storage = createPlanStorage(api);
  const old = { distanceIndex: 3, customDistance: '', mode: 'target', targetValue: [4, 0, 0],
    paceValue: [0, 6, 0], startValue: [7, 0, 0], splitSelection: 'key' };
  const plan = { ...old, splitSelection: 'custom', checkpointUnits: [75000, 300000, 350000] };
  storage.queueLastState(plan);
  storage.flushLastState();
  const favorites = [{ name: '补给站', updatedAt: 1, state: plan }, { name: '旧计划', updatedAt: 2, state: old }];
  assert.ok(storage.saveFavorites(favorites));
  const reopened = createPlanStorage(api);
  assert.deepEqual(reopened.loadLastState(), plan);
  assert.deepEqual(reopened.loadFavorites(), favorites);
});

test('long distance input debounces and falls back to existing key rows in batches', () => {
  const { page, updates, flushTimers, flushView } = loadCalculatorPage();
  updates.length = 0;
  for (const value of ['1', '10', '100', '1000']) putDistance(page, value);
  assert.equal(updates.length, 0);
  flushTimers();
  assert.equal(page.data.keySplits, true);
  assert.match(page.data.splitLimitText, /超过 300 行.*5 公里/);
  assert.equal(page.data.rows.length, 50);
  assert.equal(page.data.finishDistance, '1000');
  assert.equal(page.data.finishDuration, '04:00:00');
  flushView();
  const expected = calculate({ distance: 1000, targetValue: [4, 0, 0], startValue: [7, 0, 0], keySplits: true });
  assert.deepEqual(page.data.rows, expected.rows);
  assert.deepEqual(updates.map(patch => patch.rows ? patch.rows.length : Object.keys(patch).length), [50, 50, 50, 50]);

  updates.length = 0;
  page.onTimeColumnChange({ currentTarget: { dataset: { kind: 'target' } }, detail: { column: 0, value: 3 } });
  assert.deepEqual(Object.keys(updates[0]), ['targetPickerValue']);
  assert.equal(page.data.finishDuration, '04:00:00');

  putDistance(page, '300');
  flushTimers();
  flushView();
  assert.equal(page.data.keySplits, false);
  assert.equal(page.data.splitLimitText, '');
  assert.equal(page.data.rows.length, 300);
  assert.equal(page.data.rows.at(-1).time, '04:00:00');
});

test('switching distances, invalid input, and unload discard obsolete input and render callbacks', () => {
  const { page, updates, flushTimers, flushView } = loadCalculatorPage();
  putDistance(page, '300');
  flushTimers();
  putDistance(page, '300.');
  flushTimers();
  flushView();
  assert.ok(page.data.error);
  assert.equal(page.data.rows.length, 0);

  putDistance(page, '12.345');
  page.onDistanceChange({ currentTarget: { dataset: { index: 3 } } });
  flushTimers();
  assert.equal(page.data.finishDistance, '42.195');
  page.onDistanceChange({ currentTarget: { dataset: { index: 4 } } });
  assert.equal(page.data.customDistanceInitialValue, '12.345');

  putDistance(page, '1000');
  flushTimers();
  putDistance(page, '990');
  const beforeUnload = updates.length;
  page.onUnload();
  flushTimers();
  flushView();
  assert.equal(updates.length, beforeUnload);
});

test('sticky result tracks the measured card, clears on errors and uses animated page scroll', () => {
  const { page, updates, flushView, viewport, scrollRequests } = loadCalculatorPage({}, {
    getWindowInfo: () => ({ statusBarHeight: 44, windowWidth: 390 }),
    getMenuButtonBoundingClientRect: () => ({ top: 50, height: 32, left: 296 })
  });
  assert.deepEqual({ ...page.data.navigation }, { top: 50, bar: 32, height: 88, right: 102 });
  flushView();
  const stickyThreshold = viewport.resultBottom - page.data.navigation.height;
  page.onPageScroll({ scrollTop: stickyThreshold - 1 });
  assert.equal(page.data.showStickyResult, false);
  page.onPageScroll({ scrollTop: stickyThreshold });
  assert.equal(page.data.showStickyResult, true);
  const before = updates.length;
  page.onPageScroll({ scrollTop: 280 });
  assert.equal(updates.length, before);
  viewport.scrollTop = 280;
  viewport.resultBottom = 388;
  page.onResize();
  flushView();
  assert.equal(page.data.showStickyResult, false);
  page.onPageScroll({ scrollTop: 400 });
  assert.equal(page.data.showStickyResult, true);
  page.onBackToTop();
  assert.deepEqual(scrollRequests, [{ scrollTop: 0, duration: 300 }]);
  page.onDistanceChange({ currentTarget: { dataset: { index: 4 } } });
  assert.ok(page.data.error);
  assert.equal(page.data.showStickyResult, false);
  page.onPageScroll({ scrollTop: 400 });
  assert.equal(page.data.showStickyResult, false);
});

test('a first visit shows a hint instead of a plan the user never chose', () => {
  const entries = new Map();
  let copied = false;
  const wx = {
    getStorageSync: key => entries.get(key),
    setStorageSync: (key, value) => entries.set(key, structuredClone(value)),
    setClipboardData: () => { copied = true; }
  };
  const { page } = loadCalculatorPage({}, wx, { firstVisit: true });
  assert.equal(page.data.emptyResult, true);
  assert.equal(page.data.staleResult, false);
  assert.equal(page.data.m.firstRunHint, '配速与分段会显示在这里');
  assert.ok(Array.from(page.data.m.firstRunHint).length <= 12);
  assert.equal(messagesFor('en').firstRunHint.length > 0, true);
  for (const key of ['finishDuration', 'finishArrival', 'paceText', 'halfwayText', 'finishDistance']) {
    assert.equal(page.data[key], '', key);
  }
  assert.equal(page.data.rows.length, 0);
  assert.equal(page.data.targetDraft, '04:00:00', 'the editable target default stays visible');

  // Nothing to copy, export, share or save before the user picks anything.
  page.onCopyPlan();
  assert.equal(copied, false);
  page.onExportImage();
  assert.equal(page.data.exportOpen, false);
  page.onOpenSplits();
  assert.equal(page.data.splitOpen, false);
  const emptyShare = page.onShareAppMessage();
  assert.equal(emptyShare.title, '马拉松配速计算器');
  assert.equal(emptyShare.path, '/pages/index/index');
  page.onHide();
  assert.equal(entries.size, 0, 'an untouched first visit is not remembered as a plan');

  // The first input change renders the result as usual.
  page.onTimeChange({ ...tapValue('kind', 'target'), detail: { value: [3, 30, 0] } });
  assert.equal(page.data.emptyResult, false);
  assert.equal(page.data.finishDuration, '03:30:00');
  assert.equal(page.data.rows.length, 10);
  assert.match(page.onShareTimeline().query, /seconds=12600/);
  page.onHide();

  // A saved plan or a shared link fills the card straight away.
  const reopened = loadCalculatorPage({}, wx).page;
  assert.equal(reopened.data.emptyResult, false);
  assert.equal(reopened.data.finishDuration, '03:30:00');
  const shared = Object.fromEntries(new URLSearchParams(reopened.onShareTimeline().query));
  const restored = loadCalculatorPage(shared, wx).page;
  assert.equal(restored.data.emptyResult, false);
  assert.equal(restored.data.finishDuration, '03:30:00');
  const wxml = readFileSync(new URL('../miniprogram/pages/index/index.wxml', `file://${__filename}`), 'utf8');
  assert.match(wxml, /wx:elif="\{\{emptyResult\}\}"[^>]*>[\s\S]*?id="result-empty"[^>]*>\{\{m\.firstRunHint\}\}/);
});

test('a mistyped input keeps the last result and only adds an inline note', () => {
  let copied = '';
  const { page } = loadCalculatorPage({}, {
    setClipboardData: ({ data }) => { copied = data; }
  });
  assert.equal(page.data.finishDuration, '04:00:00');

  // A half-typed target time stays next to its field and the result survives.
  page.onTimeInput({ ...tapValue('kind', 'target'), detail: { value: '03:7' } });
  page.onTimeCommit(tapValue('kind', 'target'));
  assert.equal(page.data.finishDuration, '04:00:00');
  assert.equal(page.data.targetInputError, true);
  assert.equal(page.data.staleResult, false);
  assert.equal(page.data.error, '');

  // A calculation the inputs cannot satisfy keeps the previous numbers on screen.
  page.onStrategyChange(tapValue('strategy', 'negative'));
  page.onTimeChange({ ...tapValue('kind', 'delta'), detail: { value: [9, 0] } });
  const lastRows = page.data.rows;
  page.onTimeChange({ ...tapValue('kind', 'target'), detail: { value: [0, 30, 0] } });
  assert.ok(page.data.error);
  assert.equal(page.data.staleResult, true);
  // The gap, not the target, is the entry that cannot be honoured any more.
  assert.equal(page.data.errorField, 'delta');
  assert.equal(page.data.strategyError, '前后半程用时差 ≤ 03:00');
  assert.equal(page.data.finishDuration, '04:00:00');
  assert.equal(page.data.paceText, '05:41');
  assert.equal(page.data.finishArrival, '11:00:00');
  assert.deepEqual(page.data.rows, lastRows);
  page.onCopyPlan();
  assert.equal(copied, '');
  page.onExportImage();
  assert.equal(page.data.exportOpen, false);
  page.onOpenSplits();
  assert.equal(page.data.splitOpen, false);

  // Correcting the input clears the note and renders the new plan.
  page.onStrategyChange(tapValue('strategy', 'even'));
  page.onTimeChange({ ...tapValue('kind', 'target'), detail: { value: [0, 0, 0] } });
  assert.equal(page.data.staleResult, true);
  // A target outside 00:00:01～23:59:59 belongs to the target entry, not to the card below it.
  assert.equal(page.data.errorField, 'target');
  assert.equal(page.data.error, messagesFor('zh-CN').invalidTarget);
  page.onTimeChange({ ...tapValue('kind', 'target'), detail: { value: [2, 0, 0] } });
  assert.equal(page.data.staleResult, false);
  assert.equal(page.data.error, '');
  assert.equal(page.data.errorField, '');
  assert.equal(page.data.finishDuration, '02:00:00');

  // A distance that cannot be parsed still empties the result area, and the message follows the
  // custom distance field it came from.
  page.onDistanceChange(tapValue('index', 4));
  assert.equal(page.data.staleResult, false);
  assert.equal(page.data.finishDuration, '');
  assert.ok(page.data.error);
  assert.equal(page.data.errorField, 'distance');
  assert.equal(page.data.rows.length, 0);

  const wxml = readFileSync(new URL('../miniprogram/pages/index/index.wxml', `file://${__filename}`), 'utf8');
  for (const id of ['copy-plan', 'share-plan', 'open-splits', 'sticky-copy-plan']) {
    assert.match(wxml, new RegExp(`id="${id}"[^>]*disabled="\\{\\{staleResult\\}\\}"`), id);
  }
  // The stale note labels the card; the message sits under the entry that produced it.
  const card = wxml.slice(wxml.indexOf('id="result-card"'), wxml.indexOf('id="result-empty"'));
  assert.match(card, /id="stale-result"[^>]*>\{\{m\.showingLastResult\}\}/);
  for (const [field, id] of [['distance', 'distance-error'], ['target', 'target-input-error'],
    ['pace', 'pace-input-error'], ['start', 'start-input-error']]) {
    assert.match(wxml, new RegExp(`wx:if="\\{\\{errorField === '${field}'\\}\\}" id="${id}" class="duration-error" aria-role="alert"`), id);
  }
  assert.match(wxml, /id="delta-error" class="strategy-error" aria-role="alert"/);
  assert.match(wxml, /wx:if="\{\{strategyError && !advancedOpen\}\}"[^>]*id="advanced-error"/,
    'a collapsed gap hides its picker but not the reason the card is stale');
  assert.doesNotMatch(wxml, /id="result-input-error"|id="error"|class="result result-error"/, 'no notice below the card');
});

test('the favorites header lines up title, count and close as three columns', () => {
  const wxml = readFileSync(new URL('../miniprogram/pages/index/index.wxml', `file://${__filename}`), 'utf8');
  const head = wxml.slice(wxml.indexOf('class="favorites-panel-head"'), wxml.indexOf('id="save-favorite"'));
  ['{{m.savedPlans}}', 'id="favorites-count"', 'id="close-favorites"'].reduce((previous, marker) => {
    const at = head.indexOf(marker);
    assert.ok(at > previous, `${marker} comes after the item before it`);
    return at;
  }, -1);

  const wxss = readFileSync(new URL('../miniprogram/pages/index/index.wxss', `file://${__filename}`), 'utf8');
  // The count is a plain flex item now: an auto margin used to push it against the close button.
  assert.doesNotMatch(wxss, /\.favorites-count \{[^}]*margin/, 'no auto margin glues the count to the close');
  assert.match(wxss, /\.split-panel-head,\s*\.favorites-panel-head \{[^}]*justify-content:\s*space-between/,
    'both sheet headers share one set of flex rules');
  assert.match(wxss, /\.split-close \{[^}]*width:\s*44px;[^}]*min-height:\s*44px;/);
});

test('the preset row is captioned and directly follows the time fields', () => {
  const wxml = readFileSync(new URL('../miniprogram/pages/index/index.wxml', `file://${__filename}`), 'utf8');
  assert.match(wxml, /<text id="preset-label" class="meta preset-label">\{\{mode === 'target' \? m\.presetTargetLabel : m\.presetPaceLabel\}\}<\/text>/);
  assert.ok(wxml.includes('aria-pressed="{{selectedPresetSeconds === item.seconds}}"'));
  const label = wxml.indexOf('id="preset-label"');
  assert.ok(label > wxml.indexOf('id="pace-input-error"'), 'below both mode-specific input fields');
  assert.ok(label < wxml.indexOf('id="result-card"'), 'presets belong to input, not results');
  assert.ok(label < wxml.indexOf('class="options {{mode'), 'the caption sits directly above its row');

  const wxss = readFileSync(new URL('../miniprogram/pages/index/index.wxss', `file://${__filename}`), 'utf8');
  assert.match(wxss, /\.preset-label \{[^}]*display:\s*block;[^}]*margin:[^}]*6px/);
  assert.equal(messagesFor('zh-CN').presetTargetLabel, '常用目标用时');
  assert.equal(messagesFor('zh-CN').presetPaceLabel, '常用配速');
  assert.equal(messagesFor('en').presetTargetLabel, 'Common target times');
  assert.equal(messagesFor('en').presetPaceLabel, 'Common paces');
});

test('the home flow runs distance, mode, time and presets before the result', () => {
  const wxml = readFileSync(new URL('../miniprogram/pages/index/index.wxml', `file://${__filename}`), 'utf8');
  // The three time entries share one template, so the target entry is the second call site.
  const firstScreen = ['class="distance-options"', 'id="mode-target"', "kind: 'target'", 'id="result-card"'];
  firstScreen.reduce((previous, marker) => {
    const at = wxml.indexOf(marker);
    assert.ok(at > previous, `${marker} comes after the control before it`);
    return at;
  }, -1);

  // The route, splits entry, forecast, result actions and training stay below the result.
  const card = wxml.indexOf('id="result-card"');
  for (const marker of ['class="route"', 'id="open-splits"', 'id="open-forecast"',
    'id="copy-plan"', 'id="share-plan"', 'id="export-image"', 'id="open-favorites"', 'id="open-training"']) {
    assert.equal(wxml.slice(0, card).includes(marker), false, `${marker} is not above the card`);
    assert.ok(wxml.indexOf(marker) > card, `${marker} sinks below the card`);
  }
  // The range no longer competes with the main readout or the four actions.
  assert.ok(card < wxml.indexOf('class="pace-range"'));
  assert.ok(wxml.indexOf('class="result-actions"') < wxml.indexOf('class="pace-range"'));
});

test('the home mode tabs are labeled once, with the active mode highlighting its computed result', () => {
  const wxml = readFileSync(new URL('../miniprogram/pages/index/index.wxml', `file://${__filename}`), 'utf8');
  assert.match(wxml, /id="mode-target"[^>]*>\{\{m\.byTarget\}\}<\/button>/);
  assert.match(wxml, /id="mode-pace"[^>]*>\{\{m\.byPace\}\}<\/button>/);
  assert.doesNotMatch(wxml, /result-prefix/);
  const sticky = wxml.slice(wxml.indexOf('id="sticky-result"'), wxml.indexOf('id="sticky-copy-plan"'));
  assert.match(sticky, /m\.averagePacePerKm.*\{\{paceText\}\}.*m\.finishTime.*\{\{finishDuration\}\}/s);
  assert.doesNotMatch(sticky, /finishArrival/);
  const card = wxml.slice(wxml.indexOf('id="result-card"'), wxml.indexOf('id="result-empty"'));
  assert.doesNotMatch(card, /m\.byTarget|m\.byPace/, 'the result does not repeat the mode buttons');
  assert.match(card, /m\.averagePace.*id="pace".*fmt\.pace\(paceText\).*m\.perKm.*m\.finishTime.*id="finish-duration".*\{\{finishDuration\}\}/s);
  assert.match(card, /result-value athletic .*mode === 'target' \? 'computed' : ''/);
  assert.match(card, /mode === 'pace' \? 'computed' : ''/);
  assert.doesNotMatch(card, /finishArrival/, 'arrival has a dedicated place in the ruler');
  const route = wxml.slice(wxml.indexOf('class="route"'), wxml.indexOf('id="open-splits"'));
  assert.match(route, /m\.estimatedArrival.*id="finish-arrival".*finishArrival/s);
  const wxss = readFileSync(new URL('../miniprogram/pages/index/index.wxss', `file://${__filename}`), 'utf8');
  assert.match(wxss, /\.result-grid \{[^}]*grid-template-columns:minmax\(0,1fr\) minmax\(0,1fr\)/);
  assert.equal(messagesFor('zh-CN').averagePace, '平均配速');
  assert.equal(messagesFor('zh-CN').estimatedFinish, '预计完赛');
  assert.equal(messagesFor('en').averagePace, 'Avg pace');
  assert.equal(messagesFor('en').estimatedFinish, 'Est. finish');
});

test('the splits sheet repeats the pace range and changes it with the shared control', () => {
  const wxml = readFileSync(new URL('../miniprogram/pages/index/index.wxml', `file://${__filename}`), 'utf8');
  assert.equal(wxml.match(/bindtap="onPaceToleranceChange"/g).length, 1, 'one control, no copied handler');
  assert.equal(wxml.match(/<template is="paceRangeOptions"/g).length, 2, 'the card and the sheet share it');
  const sheet = wxml.slice(wxml.indexOf('id="splits-sheet"'), wxml.indexOf('id="favorites-sheet"'));
  assert.match(sheet, /class="split-range"/);
  assert.match(sheet, /\{\{m\.paceRange\}\}/);
  assert.match(sheet, /prefix: 'sheet-'/);

  // Changing the range from inside the sheet re-marks the rows without closing the sheet.
  const { page } = loadCalculatorPage({}, {});
  page.onDistanceChange(tapValue('index', 1));
  page.onTimeChange({ ...tapValue('kind', 'target'), detail: { value: [0, 10, 0] } });
  page.onStrategyChange(tapValue('strategy', 'negative'));
  page.onTimeChange({ ...tapValue('kind', 'delta'), detail: { value: [0, 50] } });
  page.onOpenSplits();
  assert.equal(page.data.splitOpen, true);
  assert.equal(page.data.paceTolerance, 0);
  assert.equal(page.data.rows.every(row => !row.outsidePaceRange), true, 'no range, no markers');
  page.onPaceToleranceChange(tapValue('seconds', 3));
  assert.equal(page.data.splitOpen, true, 'the sheet stays open');
  assert.equal(page.data.paceTolerance, 3);
  assert.equal(page.data.paceRangeText, '00:57 ~ 01:03');
  assert.equal(page.data.rows.every(row => row.outsidePaceRange), true, 'rows follow the new range');
  page.onPaceToleranceChange(tapValue('seconds', 5));
  assert.equal(page.data.rows.every(row => !row.outsidePaceRange), true);
  page.onPaceToleranceChange(tapValue('seconds', 0));
  assert.equal(page.data.paceRangeText, '');
});

const atClock = (hour, minute, second = 0) => new Date(2025, 0, 1, hour, minute, second).getTime();

function splitsPage(startSeconds = '25200', wxOverrides) {
  return loadCalculatorPage({
    pacePlan: '1', distanceKm: '42.195', mode: 'target', seconds: '14400', split: 'key',
    ...(startSeconds === null ? {} : { startSeconds })
  }, wxOverrides).page;
}

test('the splits sheet marks the next row and says what is left from a single clock read', () => {
  const page = splitsPage();
  let reads = 0;
  page._now = () => { reads++; return atClock(7, 30); };
  page.onOpenSplits();
  assert.equal(page.data.splitOpen, true);
  assert.equal(reads, 1, 'one clock read when the sheet opens');
  const rows = page.data.rows;
  assert.equal(rows.length, 10);
  assert.equal(rows[0].km, '5');
  assert.equal(page.data.nowKm, '10', '07:30 sits between the 5 km and 10 km rows');
  assert.equal(page.data.nowHint, `下一段 ${rows[1].segmentPaceText} / 公里 · 还剩 4.7 公里`);

  // Rows change while the sheet is open, so the marker follows them — still at the same instant.
  page.onSplitChange(tapValue('split', 'kilometers'));
  assert.equal(reads, 1, 'no timer and no second read');
  assert.equal(page.data.nowKm, page.data.rows.find(row => row.elapsedSeconds >= 1800).km);
  assert.equal(page.data.nowKm, '6');
  const source = readFileSync(new URL('../miniprogram/pages/index/index.js', `file://${__filename}`), 'utf8');
  assert.doesNotMatch(source, /setInterval|requestAnimationFrame/);

  // Closing and reopening reads the clock again.
  page.onCloseSheet();
  assert.equal(page.data.splitOpen, false);
  page._now = () => { reads++; return atClock(9, 30); };
  page.onOpenSplits();
  assert.equal(reads, 2);
  assert.equal(page.data.nowKm, '27', 'the per-kilometer table is still open');
  assert.equal(page.data.nowHint, '下一段 05:41 / 公里 · 还剩 0.6 公里');
});

test('before the start and after the finish the sheet says where it stands instead of marking a row', () => {
  const early = splitsPage();
  early._now = () => atClock(6, 0);
  early.onOpenSplits();
  assert.equal(early.data.nowHint, '还没起跑 · 07:00:00 起跑');
  assert.equal(early.data.nowKm, '');

  const late = splitsPage();
  late._now = () => atClock(12, 0);
  late.onOpenSplits();
  assert.equal(late.data.nowHint, '已过终点 · 完赛时刻 11:00:00');
  assert.equal(late.data.nowKm, '');

  // Exactly on the start line the first row is already the next point.
  const atStart = splitsPage();
  atStart._now = () => atClock(7, 0);
  atStart.onOpenSplits();
  assert.equal(atStart.data.nowKm, '5');
  assert.equal(atStart.data.nowHint, '下一段 05:41 / 公里 · 还剩 5 公里');

  // Exactly on the finish row is still inside the plan, not past it.
  const atFinish = splitsPage();
  atFinish._now = () => atClock(11, 0);
  atFinish.onOpenSplits();
  assert.equal(atFinish.data.nowKm, '42.195');
  assert.equal(atFinish.data.nowHint, '下一段 05:41 / 公里 · 还剩 0 公里');
});

test('a plan crossing midnight keeps marking rows after 00:00 and waits before its start', () => {
  const page = splitsPage('85800');
  page._now = () => atClock(23, 0);
  page.onOpenSplits();
  assert.equal(page.data.nowHint, '还没起跑 · 23:50:00 起跑');
  assert.equal(page.data.nowKm, '');

  // 00:30 is 40 minutes into the run, so the clock wraps by one day instead of going backwards.
  page.onCloseSheet();
  page._now = () => atClock(0, 30);
  page.onOpenSplits();
  assert.equal(page.data.finishArrival, '次日 03:50:00');
  assert.equal(page.data.nowKm, '10');
  assert.equal(page.data.nowHint, '下一段 05:41 / 公里 · 还剩 3 公里');

  // Past the overnight finish the next-day arrival is quoted back.
  page.onCloseSheet();
  page._now = () => atClock(4, 0);
  page.onOpenSplits();
  assert.equal(page.data.nowHint, '已过终点 · 完赛时刻 次日 03:50:00');
  assert.equal(page.data.nowKm, '');
});

test('no start time means no position line and no marked row', () => {
  const page = splitsPage('25200');
  page.onClearStart();
  page._now = () => atClock(7, 30);
  page.onOpenSplits();
  assert.equal(page.data.splitOpen, true);
  assert.equal(page.data.startText, '');
  assert.equal(page.data.nowHint, '');
  assert.equal(page.data.nowKm, '');
  assert.equal(page.data.rows.length, 10);
});

test('the position line and the row marker follow the page language', () => {
  const english = splitsPage('25200', { getAppBaseInfo: () => ({ language: 'en_GB' }) });
  english._now = () => atClock(7, 30);
  english.onOpenSplits();
  assert.equal(english.data.nowHint, 'Next split 05:41 / km · 4.7 km to go');
  assert.equal(messagesFor('en').nowMarker, 'Next');
  assert.equal(messagesFor('zh-CN').nowMarker, '下一段');
});

test('the sheet renders the position line as a status and marks the row from data, using page tokens', () => {
  const wxml = readFileSync(new URL('../miniprogram/pages/index/index.wxml', `file://${__filename}`), 'utf8');
  const sheet = wxml.slice(wxml.indexOf('id="splits-sheet"'), wxml.indexOf('id="favorites-sheet"'));
  assert.match(sheet, /id="now-hint"[^>]*aria-role="status"[^>]*>\{\{nowHint\}\}/);
  assert.match(sheet, /wx:for="\{\{rows\}\}"[^>]*item\.km === nowKm \? 'now-row' : ''/);
  assert.match(sheet, /wx:if="\{\{item\.km === nowKm\}\}" class="split-label now-label"/);

  const wxss = readFileSync(new URL('../miniprogram/pages/index/index.wxss', `file://${__filename}`), 'utf8');
  for (const name of ['now-hint', 'now-row', 'now-label']) {
    const blocks = Array.from(wxss.matchAll(new RegExp(`\\.${name} \\{[^}]*\\}`, 'g')), match => match[0]);
    assert.ok(blocks.length, name);
    for (const block of blocks) assert.doesNotMatch(block, /#[0-9a-fA-F]{3,8}\b|rgba?\(/, `${name} adds no colour`);
    assert.ok(blocks.some(block => /var\(--/.test(block)), `${name} reuses page tokens`);
  }
});

test('Midnight recovery notice has an accessible message next to the existing settings action', () => {
  const wxml = readFileSync(new URL('../miniprogram/pages/index/index.wxml', `file://${__filename}`), 'utf8');
  assert.match(wxml, /wx:if="\{\{needsAlbumPermission\}\}" class="album-recovery"><text aria-role="alert">\{\{m\.allowAlbumFirst\}\}<\/text><button id="album-settings"[^>]*bindtap="onOpenAlbumSetting"/);
  for (const locale of ['zh-CN', 'en']) {
    assert.ok(messagesFor(locale).allowAlbumFirst);
    assert.ok(messagesFor(locale).enableAlbum);
  }
});

test('10 km in 50 minutes agrees across target, pace and all split views', () => {
  const base = { distance: 10, startValue: [7, 0, 0] };
  const target = { ...base, targetValue: [0, 50, 0] };
  const result = calculate(target);
  assert.equal(result.rows.length, 10);
  assert.equal(result.paceText, '05:00');
  assert.deepEqual(calculate({ ...base, paceValue: [0, 5, 0] }).rows, result.rows);
  assert.deepEqual(calculate({ ...target, keySplits: true }).rows.map(row => row.km), ['5', '10']);
  const custom = calculate({ ...target, checkpointUnits: [30000, 70000] });
  assert.deepEqual(custom.rows.map(row => [row.km, row.time, row.finishTime, row.segmentPaceText]), [
    ['3', '00:15:00', '07:15:00', '05:00'],
    ['7', '00:35:00', '07:35:00', '05:00'],
    ['10', '00:50:00', '07:50:00', '05:00']
  ]);
  const negative = { ...target, strategy: 'negative' };
  assert.match(calculate({ ...negative, deltaSeconds: 360 }).strategyError, /300/);
  assert.equal(calculate({ ...negative, deltaSeconds: 300 }).ok, true);
});

test('album cancel is silent even with denied access, explicit denial retries the same image once', async () => {
  const messages = [];
  const saved = [];
  let failure = 'cancel';
  const { page } = loadCalculatorPage(undefined, {
    async saveImageToPhotosAlbum({ filePath }) {
      if (failure) throw { errMsg: 'saveImageToPhotosAlbum:fail ' + failure };
      saved.push(filePath);
    },
    async getSetting() { return { authSetting: { 'scope.writePhotosAlbum': false } }; },
    async openSetting() { return { authSetting: { 'scope.writePhotosAlbum': true } }; },
    showToast({ title }) { messages.push(title); }
  });
  await page.savePaceImage('cancelled.png');
  assert.deepEqual(messages, []);
  assert.ok(!page.data.needsAlbumPermission);
  failure = 'auth deny';
  await page.savePaceImage('plan.png');
  assert.equal(page.data.needsAlbumPermission, true);
  failure = '';
  await Promise.all([page.onOpenAlbumSetting(), page.onOpenAlbumSetting()]);
  assert.deepEqual(saved, ['plan.png']);
  assert.deepEqual(messages, [page.data.m.allowAlbumFirst, page.data.m.albumSaved]);
  assert.equal(page.data.needsAlbumPermission, false);
});

test('card and band forward the generated file and the same recoverable 10 km plan', async () => {
  const forwards = [];
  const feedback = [];
  const { page } = loadCalculatorPage({
    pacePlan: '1', distanceKm: '10', mode: 'target', seconds: '3000', startSeconds: '25200', split: 'kilometers'
  }, {
    async showActionSheet() { return { tapIndex: 1 }; },
    async showShareImageMenu(options) {
      forwards.push(options);
      if (forwards.length === 2) throw { errMsg: 'showShareImageMenu:fail cancel' };
    },
    showToast({ title }) { feedback.push(title); }
  });
  for (const kind of ['card', 'band']) {
    page.exportPaceImage = async () => kind + '.png';
    await generateImage(page, kind);
    assert.equal(page.data.exporting, false);
    const forward = forwards.at(-1);
    assert.equal(forward.path, kind + '.png');
    assert.equal(forward.needShowEntrance, true);
    assert.equal(forward.entrancePath, page.onShareAppMessage().path);
    const query = Object.fromEntries(new URLSearchParams(forward.entrancePath.split('?')[1]));
    const restored = loadCalculatorPage(query).page;
    assert.equal(restored.data.finishDuration, '00:50:00');
    assert.equal(restored.data.finishArrival, page.data.finishArrival);
  }
  assert.deepEqual(feedback, []);
});

for (const reselect of [false, true]) {
  test(`first visit switches modes without a preset (reselect full marathon: ${reselect})`, () => {
    const { page } = loadCalculatorPage({}, {}, { firstVisit: true });
    if (reselect) page.onDistanceChange(tapValue('index', 3));
    assert.equal(page.data.emptyResult, true);
    for (let i = 0; i < 12; i++) {
      const mode = i % 2 ? 'target' : 'pace';
      page.onModeChange(tapValue('mode', mode));
      assert.equal(page.data.mode, mode, `switch ${i + 1}`);
      assert.equal(page.data.emptyResult, false);
      assert.equal(page.data.animateMode, true);
      assert.equal(page.data.selectedPresetSeconds, mode === 'pace' ? 341 : 14400);
      assert.equal(page.data.targetDraft, '04:00:00');
      assert.equal(page.data.paceDraft, '00:05:41');
      assert.equal(page.data.finishDuration, mode === 'pace' ? '03:59:48' : '04:00:00');
    }
  });
}

test('rapid mode changes preserve the original marathon target until the pace is edited', () => {
  const { page } = loadCalculatorPage({});
  page.onDistanceChange(tapValue('index', 3));
  page.onTimePreset({ currentTarget: { dataset: { kind: 'target', seconds: 14400 } } });
  assert.equal(page.data.animateMode, false);
  for (let i = 0; i < 12; i++) {
    const mode = i % 2 ? 'target' : 'pace';
    page.onModeChange(tapValue('mode', mode));
    assert.equal(page.data.mode, mode);
    assert.equal(page.data.animateMode, true);
    assert.equal(page.data.targetDraft, '04:00:00');
    assert.equal(page.data.timePresets.length, mode === 'target' ? 3 : 6);
  }
  assert.equal(page.data.finishDuration, '04:00:00');
  page.onModeChange(tapValue('mode', 'pace'));
  page.onTimePreset({ currentTarget: { dataset: { kind: 'pace', seconds: 300 } } });
  page.onModeChange(tapValue('mode', 'target'));
  assert.equal(page.data.targetDraft, '03:30:59');
  page.onResize();
  assert.equal(page.data.animateMode, false);
});

test('reversing custom distance during debounce keeps the draft and the final selection', () => {
  const { page, flushTimers } = loadCalculatorPage({});
  page.onDistanceChange(tapValue('index', 4));
  page.onCustomInput({ detail: { value: '12.345' } });
  page.onDistanceChange(tapValue('index', 3));
  flushTimers();
  assert.equal(page.data.distanceIndex, 3);
  assert.equal(page.data.timePresets.length, 3);
  page.onDistanceChange(tapValue('index', 4));
  assert.equal(page.data.customDistanceInitialValue, '12.345');
  assert.equal(page.data.timePresets.length, 0);
});

test('a late disclosure transition only refreshes the current sticky threshold', () => {
  const { page, flushView, viewport } = loadCalculatorPage({});
  page.onDistanceChange(tapValue('index', 4));
  page.onDistanceChange(tapValue('index', 3));
  viewport.resultBottom = 600;
  viewport.scrollTop = 400;
  flushView();
  assert.equal(page.data.showStickyResult, false);
  viewport.resultBottom = 380;
  page.onDistanceTransitionEnd();
  assert.equal(page.data.showStickyResult, true);
  assert.equal(page.data.distanceIndex, 3);
  page.onUnload();
  page.onDistanceTransitionEnd();
  assert.equal(page.data.distanceIndex, 3);
});

test('a closed distance panel ignores late input and keyboard events', () => {
  let hides = 0;
  const { page, flushTimers } = loadCalculatorPage(undefined, { hideKeyboard() { hides++; } });
  putDistance(page, '12.3');
  page.dismissKeyboard();
  page.onDistanceChange(tapValue('index', 3));
  putDistance(page, '99');
  page.dismissKeyboard();
  flushTimers();
  assert.equal(hides, 1);
  assert.equal(page.data.customDistance, '12.3');
});

test('half marathon at 4:30 keeps five splits across disclosure reversals and reload', () => {
  const entries = new Map();
  const wx = {
    getStorageSync: key => entries.get(key),
    setStorageSync: (key, value) => entries.set(key, structuredClone(value))
  };
  const { page, flushTimers } = loadCalculatorPage({}, wx, { firstVisit: true });
  const distance = index => page.onDistanceChange(tapValue('index', index));
  const check = ({ data }) => {
    assert.equal(data.distanceIndex, 2);
    assert.equal(data.mode, 'pace');
    assert.equal(data.paceText, '04:30');
    assert.equal(data.finishDuration, '01:34:56');
    assert.deepEqual(Array.from(data.rows, row => row.time),
      ['00:22:30', '00:45:00', '01:07:30', '01:30:00', '01:34:56']);
  };
  distance(2);
  page.onModeChange(tapValue('mode', 'pace'));
  page.onTimePreset({ currentTarget: { dataset: { kind: 'pace', seconds: 270 } } });
  check(page);
  for (const value of ['', '12.3']) {
    distance(4);
    putDistance(page, value);
    distance(2);
    putDistance(page, '99');
    flushTimers();
    check(page);
    distance(4);
    assert.equal(page.data.customDistanceInitialValue, value);
    distance(2);
  }
  page.onHide();
  check(loadCalculatorPage({}, wx).page);
});
