// Pure CommonJS: shared by the native Mini Program and node --test.
const DISTANCE_SCALE = 10000;
const MAX_DISTANCE_KM = 1000;
const MAX_TARGET_SECONDS = 86399;
const MARATHON_UNITS = 421950;
const MAX_CHECKPOINTS = 20;
const STRATEGY_KEYS = { even: 'evenPace', negative: 'negativeSplit', positive: 'positiveSplit' };
const PACE_TOLERANCES = [0, 3, 5, 10];
const MAX_SPLIT_DELTA = 1800;
const splitDeltaLimit = seconds => Math.min(Math.floor(seconds / 10), MAX_SPLIT_DELTA);

// The independent WeChat AI package also uses the calculator with these defaults.
const paceMessages = {
  invalidDistance: '请输入有效距离',
  distancePrecision: '请输入有效距离，最多保留 4 位小数',
  distanceRange: '距离须在 0.0001～1000 公里之间',
  invalidPace: '配速须在 00:00:01～23:59:59 之间',
  invalidTarget: '目标用时须在 00:00:01～23:59:59 之间',
  invalidStart: '请选择有效的起跑时刻（00:00:00～23:59:59）',
  invalidFinish: '按此配速计算的完赛用时须在 00:00:01～23:59:59 之间',
  invalidStrategy: '请选择有效的配速策略',
  invalidDelta: '前后半程用时差须为 0～{limit} 秒',
  evenPace: '均匀配速',
  negativeSplit: '负分段',
  positiveSplit: '正分段',
  nextDay: '次日 {time}',
  planHeading: '配速计划 · {distance} 公里',
  planCustom: '自定义分段',
  planPace: '平均配速 {pace} / 公里',
  planFinish: '完赛用时 {time}',
  planStrategy: '配速策略 {strategy}（前半程 {first} / 后半程 {second}）',
  planRange: '配速区间 {range} / 公里',
  planStart: '起跑时刻 {time}',
  planArrival: '预计完赛 {time}',
  planScheduledSplits: '分段（累计用时 / 到达时刻）',
  planElapsedSplits: '分段（累计用时）',
  planSegment: '本段 {km} 公里，{pace} / 公里',
  kmValue: '{km} 公里',
  finish: '终点',
  halfway: '半程'
};

function formatMessage(message, values) {
  return values ? message.replace(/\{(\w+)\}/g, (_, key) => values[key]) : message;
}

function paceText(key, values) {
  return formatMessage(paceMessages[key], values);
}

function parseDistance(raw, t = paceText) {
  if (typeof raw !== 'string' && typeof raw !== 'number') return { error: t('invalidDistance') };
  const text = String(raw);
  if (!/^(?:\d+|\d*\.\d{1,4})$/.test(text)) {
    return { error: t('distancePrecision') };
  }
  const km = Number(text);
  if (!Number.isFinite(km) || km < 0.0001 || km > MAX_DISTANCE_KM) {
    return { error: t('distanceRange') };
  }
  return { units: Math.round(km * DISTANCE_SCALE) };
}

function secondsFromTime(value) {
  if (!Array.isArray(value) || value.length !== 3 ||
      !value.every(Number.isInteger) || value[0] < 0 || value[0] > 23 ||
      value[1] < 0 || value[1] > 59 || value[2] < 0 || value[2] > 59) return null;
  return value[0] * 3600 + value[1] * 60 + value[2];
}

const pad = n => String(n).padStart(2, '0');

function timeFromSeconds(seconds) {
  const rounded = Math.round(seconds);
  return [Math.floor(rounded / 3600), Math.floor(rounded / 60) % 60, rounded % 60];
}

function formatDuration(seconds) {
  return timeFromSeconds(seconds).map(pad).join(':');
}

function formatPace(seconds) {
  const value = timeFromSeconds(seconds);
  return value[0] ? value.map(pad).join(':') : value.slice(1).map(pad).join(':');
}

function formatArrival(seconds, t) {
  const rounded = Math.round(seconds);
  const days = Math.floor(rounded / 86400);
  const time = formatDuration(rounded % 86400);
  return days ? t('nextDay', { time }) : time;
}

function normalizeCheckpointUnits(points, finish = MAX_DISTANCE_KM * DISTANCE_SCALE) {
  return [...new Set(points.filter(units => Number.isInteger(units) && units > 0 && units < finish))]
    .sort((a, b) => a - b)
    .slice(0, MAX_CHECKPOINTS);
}

function splitUnits(finish, keySplits, points) {
  if (points?.length) return [...points, finish];
  if (points) keySplits = true;
  const step = (keySplits ? 5 : 1) * DISTANCE_SCALE;
  const splits = [];
  for (let units = step; units < finish; units += step) splits.push(units);
  if (keySplits && finish === MARATHON_UNITS) {
    const halfway = finish / 2;
    splits.splice(Math.floor(halfway / step), 0, halfway);
  }
  splits.push(finish);
  return splits;
}

/** @param {{distance?: string | number, targetValue?: string | number, paceValue?: string | number,
 * startValue?: string | number, keySplits?: boolean, checkpointUnits?: number[],
 * strategy?: string, deltaSeconds?: number, paceTolerance?: number}} [input] */
function calculate({ distance, targetValue, paceValue, startValue, keySplits = false, checkpointUnits,
  strategy = 'even', deltaSeconds = 0, paceTolerance = 0 } = {}, t = paceText) {
  const parsed = parseDistance(distance, t);
  const byPace = paceValue !== undefined;
  const inputSeconds = secondsFromTime(byPace ? paceValue : targetValue);
  const hasStart = startValue !== undefined;
  const startSeconds = hasStart ? secondsFromTime(startValue) : null;
  const error = parsed.error ||
    (!inputSeconds ? t(byPace ? 'invalidPace' : 'invalidTarget') : '') ||
    (hasStart && startSeconds === null ? t('invalidStart') : '');
  if (error) return { ok: false, error, paceText: '', rows: [] };

  const distanceKm = parsed.units / DISTANCE_SCALE;
  const inputDistanceUnits = byPace ? DISTANCE_SCALE : parsed.units;
  const paceSeconds = inputSeconds * DISTANCE_SCALE / inputDistanceUnits;
  const targetSeconds = Math.round(inputSeconds * parsed.units / inputDistanceUnits);
  if (targetSeconds < 1 || targetSeconds > MAX_TARGET_SECONDS) {
    return { ok: false, error: t('invalidFinish'), paceText: '', rows: [] };
  }

  const activeStrategy = byPace ? 'even' : strategy;
  const delta = activeStrategy === 'even' ? 0 : deltaSeconds;
  const deltaLimit = splitDeltaLimit(targetSeconds);
  if (!Object.keys(STRATEGY_KEYS).includes(activeStrategy)) {
    return { ok: false, error: t('invalidStrategy'), paceText: '', rows: [] };
  }
  if (!Number.isInteger(delta) || delta < 0 || delta >= targetSeconds || delta > deltaLimit) {
    const error = t('invalidDelta', { limit: deltaLimit });
    return { ok: false, error, strategyError: error, paceText: '', rows: [] };
  }
  const signedDelta = activeStrategy === 'positive' ? -delta : delta;
  const halfwayUnits = parsed.units / 2;
  const halfElapsed = Math.round((targetSeconds + signedDelta) / 2);

  // All points share the same denominator. Subtract the unrounded numerators
  // before dividing, so even a very short last segment retains its precision.
  function elapsedNumeratorAt(units) {
    if (!signedDelta) return inputSeconds * units;
    if (units <= halfwayUnits) return (targetSeconds + signedDelta) * units;
    const remaining = (targetSeconds - signedDelta) * (parsed.units - units);
    return targetSeconds * parsed.units - remaining;
  }

  function splitAt(units, elapsedNumerator = elapsedNumeratorAt(units)) {
    const elapsedSeconds = Math.round(elapsedNumerator / inputDistanceUnits);
    return {
      km: String(units / DISTANCE_SCALE),
      elapsedSeconds,
      time: formatDuration(elapsedSeconds),
      finishTime: hasStart ? formatArrival(startSeconds + elapsedSeconds, t) : ''
    };
  }
  const tolerance = PACE_TOLERANCES.includes(paceTolerance) ? paceTolerance : 0;
  const minPace = Math.max(0, paceSeconds - tolerance);
  const maxPace = paceSeconds + tolerance;
  const paceRangeText = tolerance ? `${formatPace(minPace)} ~ ${formatPace(maxPace)}` : '';
  let previousUnits = 0;
  let previousNumerator = 0;
  const points = Array.isArray(checkpointUnits) ? normalizeCheckpointUnits(checkpointUnits, parsed.units) : undefined;
  const rows = splitUnits(parsed.units, keySplits, points).map(units => {
    const elapsedNumerator = elapsedNumeratorAt(units);
    const segmentUnits = units - previousUnits;
    const segmentPace = (elapsedNumerator - previousNumerator) * DISTANCE_SCALE / (inputDistanceUnits * segmentUnits);
    previousUnits = units;
    previousNumerator = elapsedNumerator;
    return {
      ...splitAt(units, elapsedNumerator),
      segmentKm: String(segmentUnits / DISTANCE_SCALE),
      segmentPaceText: formatPace(segmentPace),
      outsidePaceRange: Boolean(tolerance && (segmentPace < minPace || segmentPace > maxPace))
    };
  });
  const halfway = parsed.units === MARATHON_UNITS ? splitAt(MARATHON_UNITS / 2) : null;
  const pacing = activeStrategy === 'even' ? null : {
    strategyLabel: t(STRATEGY_KEYS[activeStrategy]),
    firstHalfTime: formatDuration(halfElapsed),
    secondHalfTime: formatDuration(targetSeconds - halfElapsed)
  };
  return { ok: true, error: '', distanceKm, targetSeconds, paceSeconds, paceText: formatPace(paceSeconds),
    paceRangeText, rows, halfway, pacing, customSplits: Boolean(points?.length) };
}

function formatPacePlan(input, { includeSegmentPace = Boolean(input.paceTolerance), t = paceText } = {}) {
  const result = calculate({ ...input, keySplits: Number(input.distance) > 10 }, t);
  if (!result.ok) return '';

  const { distanceKm, paceText, rows } = result;
  const finish = rows[rows.length - 1];
  const hasStart = Boolean(finish.finishTime);
  const lines = [
    t('planHeading', { distance: distanceKm }) + (result.customSplits ? ` · ${t('planCustom')}` : ''),
    t('planPace', { pace: paceText }),
    t('planFinish', { time: finish.time })
  ];
  if (result.pacing) {
    const { strategyLabel, firstHalfTime, secondHalfTime } = result.pacing;
    lines.push(t('planStrategy', { strategy: strategyLabel, first: firstHalfTime, second: secondHalfTime }));
  }
  if (result.paceRangeText) lines.push(t('planRange', { range: result.paceRangeText }));
  if (hasStart) {
    lines.push(t('planStart', { time: formatDuration(secondsFromTime(input.startValue)) }),
      t('planArrival', { time: finish.finishTime }));
  }
  lines.push('', t(hasStart ? 'planScheduledSplits' : 'planElapsedSplits'));
  for (const row of rows) {
    const halfway = distanceKm === MARATHON_UNITS / DISTANCE_SCALE && Number(row.km) === distanceKm / 2;
    const point = row === finish ? `${t('finish')} ` : (halfway ? `${t('halfway')} ` : '');
    const arrival = hasStart ? ` / ${row.finishTime}` : '';
    const segment = includeSegmentPace ? ` · ${t('planSegment', { km: row.segmentKm, pace: row.segmentPaceText })}` : '';
    lines.push(`${point}${t('kmValue', { km: row.km })}  ${row.time}${arrival}${segment}`);
  }
  return lines.join('\n');
}

module.exports = { calculate, parseDistance, secondsFromTime, timeFromSeconds, formatDuration,
  formatPace, formatPacePlan, normalizeCheckpointUnits, DISTANCE_SCALE, MAX_CHECKPOINTS,
  MAX_TARGET_SECONDS, MAX_SPLIT_DELTA, splitDeltaLimit, PACE_TOLERANCES, paceMessages, formatMessage };
