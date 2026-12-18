const assert = require('node:assert/strict');
const test = require('node:test');
const { workouts } = require('../miniprogram/utils/workouts');
const { trainingForBaseline } = require('../miniprogram/utils/training-paces');

test('workout templates account for warm-up, main set, recovery and cool-down', () => {
  const [easy, threshold, interval] = workouts;
  assert.deepEqual(workouts.map(({ type, mainMinutes, totalMinutes }) => [type, mainMinutes, totalMinutes]),
    [['E', 30, 30], ['T', 20, 40], ['I', 12, 38]]);
  assert.deepEqual(easy.stages, [{ id: 'work', type: 'E', minutes: 30, count: 1 }]);
  assert.deepEqual(threshold.stages, [
    { id: 'warmup', type: 'E', minutes: 10, count: 1 },
    { id: 'work', type: 'T', minutes: 20, count: 1 },
    { id: 'cooldown', type: 'E', minutes: 10, count: 1 }
  ]);
  assert.deepEqual(interval.stages, [
    { id: 'warmup', type: 'E', minutes: 10, count: 1 },
    { id: 'work', type: 'I', minutes: 3, count: 4 },
    { id: 'recovery', type: 'E', minutes: 2, count: 3 },
    { id: 'cooldown', type: 'E', minutes: 10, count: 1 }
  ]);
});

test('shared pace display uses the saved baseline and leaves unsupported paces empty', () => {
  const first = trainingForBaseline({ distanceKm: 10, seconds: 3000 });
  assert.equal(first.vdot.toFixed(3), '40.012');
  assert.deepEqual(first.paces, { E: '06:07–06:38', M: '05:26', T: '05:05', I: '04:41', R: '04:25' });
  const updated = trainingForBaseline({ distanceKm: 10, seconds: 3360 });
  assert.equal(updated.vdot.toFixed(3), '35.023');
  assert.equal(updated.paces.E, '06:47–07:22');
  assert.equal(updated.paces.T, '05:40');
  assert.equal(updated.paces.I, '05:13');
  assert.deepEqual(trainingForBaseline(null), { vdot: null, paces: null });
  assert.equal(trainingForBaseline({ distanceKm: 5, seconds: 2400 }).paces, null);
});

test('Midnight phase bar derives exact minutes in reading order from the workout recipes', () => {
  const { timeline } = require('../miniprogram/pages/workouts/timeline');
  const { workouts } = require('../miniprogram/utils/workouts');
  const [easy, threshold, interval] = workouts.map(workout => timeline(workout.stages));
  assert.deepEqual(easy.map(phase => phase.minutes), [30]);
  assert.deepEqual(threshold.map(phase => phase.minutes), [10, 20, 10]);
  assert.deepEqual(interval.map(phase => phase.minutes), [10, 3, 2, 3, 2, 3, 2, 3, 10]);
  assert.equal(interval.at(-2).kind, 'work');
  assert.equal(interval.at(-1).kind, 'cooldown');
});
