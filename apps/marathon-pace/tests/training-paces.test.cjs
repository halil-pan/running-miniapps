const assert = require('node:assert/strict');
const test = require('node:test');
const { racePerformance } = require('../miniprogram/utils/forecast');
const { formatPace } = require('../miniprogram/utils/pace');
const { trainingPaces } = require('../miniprogram/utils/training-paces');

function displayedPaces(vdot) {
  const { E, M, T, I, R } = trainingPaces(vdot);
  return [E.fast, E.slow, M, T, I, R].map(formatPace);
}

test('training paces use the full race VDOT and round only for display', () => {
  const { vdot } = racePerformance(10, 3000);
  assert.deepEqual(displayedPaces(vdot), ['06:07', '06:38', '05:26', '05:05', '04:41', '04:25']);
  assert.equal(displayedPaces(40)[3], '05:06');
  assert.ok(trainingPaces(vdot).M > 326 && trainingPaces(vdot).M < 327);
  assert.deepEqual(displayedPaces(racePerformance(5, 1200).vdot),
    ['05:08', '05:35', '04:32', '04:16', '03:56', '03:38']);
});

test('lower VDOT results and the transition through 39 use the documented rule', () => {
  assert.deepEqual(displayedPaces(racePerformance(10, 3360).vdot),
    ['06:47', '07:22', '06:04', '05:40', '05:13', '04:59']);
  assert.deepEqual(displayedPaces(38.999), ['06:14', '06:46', '05:33', '05:12', '04:47', '04:31']);
  assert.deepEqual(displayedPaces(39), displayedPaces(38.999));
});

test('the supported range yields ordered paces that get faster with fitness', () => {
  let previous = [];
  for (let vdot = 30; vdot <= 85; vdot += 0.25) {
    const { E, M, T, I, R } = trainingPaces(vdot);
    const slowToFast = [E.slow, E.fast, M, T, I, R];
    assert.ok(slowToFast.every((pace, i) => pace > 0 && (!i || pace < slowToFast[i - 1])));
    assert.ok(slowToFast.every((pace, i) => !previous.length || pace < previous[i]));
    previous = slowToFast;
  }
  for (const invalid of [29.999, 85.001, null, undefined, '40', NaN, Infinity]) {
    assert.equal(trainingPaces(invalid), null);
  }
});
