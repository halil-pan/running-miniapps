const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const calculatePacePlan = require('../miniprogram/skills/pace-plan/calculate-pace-plan');

test('AI independent package contains the same pace engine as the calculator', () => {
  const read = relative => readFileSync(path.join(__dirname, '../miniprogram', relative));
  assert.deepEqual(read('skills/pace-plan/pace.js'), read('utils/pace.js'));
});

test('AI plan returns full-marathon timing and a link with the original parameters', () => {
  const result = calculatePacePlan({ distanceKm: 42.195, targetSeconds: 12600, startSeconds: 27000 });
  assert.equal(result.isError, false);
  const { pace, finishDuration, finishArrival, splits } = result.structuredContent;
  assert.equal(pace, '04:59');
  assert.equal(finishDuration, '03:30:00');
  assert.equal(finishArrival, '11:00:00');
  assert.deepEqual(splits.find(row => row.distanceKm === 21.0975), {
    distanceKm: 21.0975,
    elapsed: '01:45:00',
    arrival: '09:15:00'
  });
  assert.deepEqual(Object.fromEntries(new URLSearchParams(result.handoff().query)), {
    pacePlan: '1', distanceKm: '42.195', mode: 'target', seconds: '12600', split: 'key', startSeconds: '27000'
  });
});

test('AI pace mode accepts custom distances, explicit splits and a midnight start', () => {
  const result = calculatePacePlan({ distanceKm: 12.345, paceSeconds: 330, startSeconds: 0, split: 'kilometers' });
  assert.equal(result.isError, false);
  assert.equal(result.structuredContent.pace, '05:30');
  assert.equal(result.structuredContent.finishArrival, '01:07:54');
  assert.equal(result.structuredContent.splitCount, 13);
  assert.equal(new URLSearchParams(result.handoff().query).get('startSeconds'), '0');

  const noStart = calculatePacePlan({ distanceKm: 21.0975, paceSeconds: 330 });
  assert.equal(noStart.structuredContent.finishDuration, '01:56:02');
  assert.equal('finishArrival' in noStart.structuredContent, false);
  assert.equal(new URLSearchParams(noStart.handoff().query).has('startSeconds'), false);
});

test('AI response bounds long split lists while retaining the finish and total count', () => {
  const result = calculatePacePlan({ distanceKm: 1000, targetSeconds: 86399, startSeconds: 1, split: 'kilometers' });
  const { splitCount, splits } = result.structuredContent;
  assert.equal(splitCount, 1000);
  assert.equal(splits.length, 50);
  assert.equal(splits.at(-2).distanceKm, 49);
  assert.deepEqual(splits.at(-1), { distanceKm: 1000, elapsed: '23:59:59', arrival: '次日 00:00:00' });
});

test('AI returns actionable errors without a handoff for malformed or ambiguous inputs', () => {
  for (const input of [
    null,
    { distanceKm: '10', targetSeconds: 3600 },
    { distanceKm: 10 },
    { distanceKm: 10, targetSeconds: 3600, paceSeconds: 360 },
    { distanceKm: 10, paceSeconds: 0 },
    { distanceKm: 10, targetSeconds: 5.5 },
    { distanceKm: 10, targetSeconds: 3600, startSeconds: null },
    { distanceKm: 10, targetSeconds: 3600, split: 'quarter' },
    { distanceKm: 10.00001, targetSeconds: 3600 },
    { distanceKm: 1000, paceSeconds: 360 }
  ]) {
    const result = calculatePacePlan(input);
    assert.equal(result.isError, true, JSON.stringify(input));
    assert.equal('structuredContent' in result, false);
    assert.equal('handoff' in result, false);
    assert.ok(result.content[0].text);
  }
});
