const test = require('node:test');
const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');
const { createPlanStorage, createRaceBaselineStorage, MAX_FAVORITES } = require('../miniprogram/utils/storage');

const LAST = 'pace-plan:last-state';
const FAVORITES = 'pace-plan:favorites';

function plan(overrides = {}) {
  return {
    distanceIndex: 4, customDistance: '12.345', mode: 'pace',
    targetValue: [4, 0, 0], paceValue: [0, 6, 0],
    startValue: [0, 0, 0], splitSelection: 'kilometers',
    ...overrides
  };
}

function localStorage() {
  const entries = new Map();
  let writes = 0;
  return {
    entries,
    get writes() { return writes; },
    getStorageSync(key) { return entries.get(key); },
    setStorageSync(key, value) {
      writes++;
      entries.set(key, structuredClone(value));
    },
    removeStorageSync(key) { entries.delete(key); }
  };
}

test('last-state writes are coalesced and the latest snapshot survives a fresh storage instance', async () => {
  const api = localStorage();
  const store = createPlanStorage(api);
  store.queueLastState(plan({ customDistance: '12' }));
  store.queueLastState(plan({ customDistance: '12.3' }));
  const latest = plan({ startValue: null });
  store.queueLastState(latest);
  assert.equal(api.writes, 0);
  latest.paceValue[1] = 8;
  await delay(450);
  assert.equal(api.writes, 1);
  assert.deepEqual(api.entries.get(LAST), { version: 1, value: plan({ startValue: null }) });

  const reopened = createPlanStorage(api);
  const restored = reopened.loadLastState();
  assert.deepEqual(restored, plan({ startValue: null }));
  reopened.queueLastState(restored);
  reopened.flushLastState();
  assert.equal(api.writes, 1, 'skip rewriting the same state');

  reopened.queueLastState(plan());
  reopened.flushLastState();
  assert.deepEqual(createPlanStorage(api).loadLastState(), plan(), 'flush before hiding preserves midnight');
});

test('missing, unversioned, obsolete and malformed cache data silently falls back', () => {
  const api = localStorage();
  const store = createPlanStorage(api);
  assert.equal(store.loadLastState(), null);
  for (const entry of [
    plan(),
    { version: 0, value: plan() },
    { version: 2, value: plan() },
    ...[
      { mode: 'other' }, { distanceIndex: 5 }, { customDistance: '12.' },
      { paceValue: [0, 60, 0] }, { paceValue: [0, 0, 0] },
      { customDistance: '1000', paceValue: [0, 6, 0] },
      { targetValue: [4, , 0] }, { startValue: [24, 0, 0] },
      { splitSelection: 1 }
    ].map(overrides => ({ version: 1, value: plan(overrides) }))
  ]) {
    api.entries.set(LAST, entry);
    assert.equal(store.loadLastState(), null);
  }
});

test('favorites are restored independently, with valid unique records capped at ten', () => {
  const api = localStorage();
  const store = createPlanStorage(api);
  api.entries.set(LAST, { version: 2, value: plan() });
  const favorites = Array.from({ length: MAX_FAVORITES + 1 }, (_, index) => ({
    name: `计划 ${index + 1}`, updatedAt: index + 1, state: plan()
  }));
  assert.equal(store.saveFavorites([
    null, { name: ' ', updatedAt: 80, state: plan() },
    { name: '非法', updatedAt: 82, state: plan({ distanceIndex: -1 }) },
    favorites[0], ...favorites
  ]), true);
  assert.equal(store.loadLastState(), null);
  assert.deepEqual(store.loadFavorites(), favorites.slice(0, MAX_FAVORITES));

  api.entries.set(FAVORITES, { version: 0, value: favorites });
  assert.deepEqual(store.loadFavorites(), []);
});

test('read and write failures are contained', () => {
  const api = {
    getStorageSync() { throw new Error('unavailable'); },
    setStorageSync() { throw new Error('quota'); }
  };
  const store = createPlanStorage(api);
  assert.equal(store.loadLastState(), null);
  assert.deepEqual(store.loadFavorites(), []);
  store.queueLastState(plan());
  assert.doesNotThrow(() => store.flushLastState());
  assert.equal(store.saveFavorites([]), false);
});

test('the baseline stores one original result, replaces it explicitly and clears only its own data', () => {
  const api = localStorage();
  const store = createRaceBaselineStorage(api);
  const original = { distanceKm: 10, seconds: 3000 };
  const replacement = { distanceKm: 12.345, seconds: 3661 };
  assert.equal(store.load(), null);
  api.entries.set('pace-plan:race-baseline', { version: 1, value: { ...original, date: '2024-02-29' } });
  assert.deepEqual(store.load(), original);
  assert.equal(api.writes, 0, 'loading an old race does not rewrite storage');
  for (const invalid of [{ ...replacement, distanceKm: '12.345' }, { ...replacement, seconds: 20000 }]) {
    assert.equal(store.save(invalid), false);
    assert.deepEqual(store.load(), original);
  }
  assert.equal(store.save({ ...replacement, date: '2024-03-10', vdot: 40.012 }), true);
  assert.deepEqual(api.entries.get('pace-plan:race-baseline'), { version: 1, value: replacement });
  assert.deepEqual(createRaceBaselineStorage(api).load(), replacement);
  const planStore = createPlanStorage(api);
  planStore.queueLastState(plan());
  planStore.flushLastState();
  assert.equal(store.clear(), true);
  assert.equal(createRaceBaselineStorage(api).load(), null);
  assert.deepEqual(createPlanStorage(api).loadLastState(), plan());
});

test('baseline storage failures are contained', () => {
  const fail = () => { throw new Error('unavailable'); };
  const store = createRaceBaselineStorage({ getStorageSync: fail, setStorageSync: fail, removeStorageSync: fail });
  assert.equal(store.load(), null);
  assert.equal(store.save({ distanceKm: 10, seconds: 3000 }), false);
  assert.equal(store.clear(), false);
});
