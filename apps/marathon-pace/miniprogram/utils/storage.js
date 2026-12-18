const { calculate, normalizeCheckpointUnits, secondsFromTime, MAX_SPLIT_DELTA, PACE_TOLERANCES } = require('./pace');
const { racePerformance } = require('./forecast');

const VERSION = 1;
const LAST_STATE_KEY = 'pace-plan:last-state';
const FAVORITES_KEY = 'pace-plan:favorites';
const RACE_BASELINE_KEY = 'pace-plan:race-baseline';
const MAX_FAVORITES = 10;
const MAX_NAME_LENGTH = 24;
const WRITE_INTERVAL = 400;
const distances = [5, 10, 21.0975, 42.195];
const splitModes = ['key', 'kilometers', 'custom'];

function planPacing({ strategy, deltaValue, paceTolerance }) {
  const delta = Array.isArray(deltaValue) && deltaValue.length === 2 ? secondsFromTime([0, ...deltaValue]) : null;
  return {
    strategy: ['negative', 'positive'].includes(strategy) ? strategy : 'even',
    deltaValue: delta !== null && delta <= MAX_SPLIT_DELTA ? deltaValue.slice() : [0, 0],
    paceTolerance: PACE_TOLERANCES.includes(paceTolerance) ? paceTolerance : 0
  };
}

function snapshotState(state) {
  const { distanceIndex, customDistance, mode, targetValue, paceValue, startValue, splitSelection, checkpointUnits } = state;
  const { strategy, deltaValue, paceTolerance } = planPacing(state);
  return {
    distanceIndex, customDistance, mode, splitSelection,
    ...(strategy !== 'even' && { strategy }),
    ...((deltaValue[0] || deltaValue[1]) && { deltaValue }),
    ...(paceTolerance && { paceTolerance }),
    ...(Array.isArray(checkpointUnits) && { checkpointUnits: normalizeCheckpointUnits(checkpointUnits) }),
    targetValue: targetValue.slice(),
    paceValue: paceValue.slice(),
    startValue: startValue && startValue.slice()
  };
}

function validState(state) {
  if (!state || typeof state !== 'object') return false;
  const { distanceIndex, customDistance, mode, targetValue, paceValue, startValue, splitSelection } = state;
  if (!Number.isInteger(distanceIndex) || distanceIndex < 0 || distanceIndex > distances.length ||
      typeof customDistance !== 'string' || !/^\d*(?:\.\d*)?$/.test(customDistance) || customDistance.length > 9 ||
      !['target', 'pace'].includes(mode) || (splitSelection !== '' && !splitModes.includes(splitSelection)) ||
      ![targetValue, paceValue, ...(startValue === null ? [] : [startValue])]
        .every(value => Number.isInteger(secondsFromTime(value)))) return false;

  const distance = distances[distanceIndex] ?? customDistance;
  const { strategy, deltaValue, paceTolerance } = planPacing(state);
  return calculate({
    distance, targetValue, paceValue: mode === 'pace' ? paceValue : undefined,
    startValue: startValue ?? undefined, keySplits: true,
    strategy, deltaSeconds: secondsFromTime([0, ...deltaValue]), paceTolerance
  }).ok;
}

function read(api, key) {
  try {
    const entry = api.getStorageSync(key);
    return entry && entry.version === VERSION ? entry.value : undefined;
  } catch {
    return undefined;
  }
}

function write(api, key, value) {
  try {
    api.setStorageSync(key, { version: VERSION, value });
    return true;
  } catch {
    return false;
  }
}

function normalizeBaseline(value) {
  if (!value || typeof value.distanceKm !== 'number') return null;
  const { distanceKm, seconds } = value;
  if (racePerformance(distanceKm, seconds).error) return null;
  return { distanceKm, seconds };
}

function createRaceBaselineStorage(api) {
  return {
    load() {
      return normalizeBaseline(read(api, RACE_BASELINE_KEY));
    },
    save(value) {
      const baseline = normalizeBaseline(value);
      return baseline !== null && write(api, RACE_BASELINE_KEY, baseline);
    },
    clear() {
      try {
        api.removeStorageSync(RACE_BASELINE_KEY);
        return true;
      } catch {
        return false;
      }
    }
  };
}

function createPlanStorage(api) {
  let pendingState;
  let timer;
  let lastWritten;

  function flushLastState() {
    clearTimeout(timer);
    timer = undefined;
    if (!pendingState) return;
    const serialized = JSON.stringify(pendingState);
    if (serialized !== lastWritten && write(api, LAST_STATE_KEY, pendingState)) lastWritten = serialized;
    pendingState = undefined;
  }

  return {
    loadLastState() {
      const value = read(api, LAST_STATE_KEY);
      if (!validState(value)) return null;
      const state = snapshotState(value);
      lastWritten = JSON.stringify(state);
      return state;
    },
    queueLastState(state) {
      pendingState = snapshotState(state);
      if (timer === undefined) timer = setTimeout(flushLastState, WRITE_INTERVAL);
    },
    flushLastState,
    loadFavorites() {
      const value = read(api, FAVORITES_KEY);
      if (!Array.isArray(value)) return [];
      const favorites = [];
      const seen = new Set();
      for (const entry of value) {
        if (!entry || typeof entry.name !== 'string' || !entry.name.trim() ||
            Array.from(entry.name).length > MAX_NAME_LENGTH || !Number.isSafeInteger(entry.updatedAt) ||
            entry.updatedAt <= 0 || seen.has(entry.updatedAt) || !validState(entry.state)) continue;
        seen.add(entry.updatedAt);
        favorites.push({ name: entry.name.trim(), updatedAt: entry.updatedAt, state: snapshotState(entry.state) });
        if (favorites.length === MAX_FAVORITES) break;
      }
      return favorites;
    },
    saveFavorites(favorites) {
      return write(api, FAVORITES_KEY, favorites);
    }
  };
}

module.exports = { createPlanStorage, createRaceBaselineStorage, snapshotState, planPacing, distances, splitModes,
  MAX_FAVORITES, MAX_NAME_LENGTH };
