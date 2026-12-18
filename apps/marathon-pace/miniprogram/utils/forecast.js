const { DISTANCE_SCALE, MAX_TARGET_SECONDS, parseDistance } = require('./pace');
const { createTranslator } = require('../i18n/index');

const MIN_RACE_UNITS = 15000;
const MAX_RACE_UNITS = 421950;
const MIN_RACE_SECONDS = 210;
const MAX_RACE_SECONDS = 12600;
const defaultText = createTranslator('zh-CN');
const OXYGEN_OFFSET = -4.6;
const OXYGEN_LINEAR = 0.182258;
const OXYGEN_QUADRATIC = 0.000104;

// Daniels–Gilbert: speed in metres per minute, duration in minutes.
function vdotAt(units, seconds) {
  const minutes = seconds / 60;
  const speed = units / (DISTANCE_SCALE / 1000) / minutes;
  const oxygenCost = OXYGEN_OFFSET + OXYGEN_LINEAR * speed + OXYGEN_QUADRATIC * speed ** 2;
  const fraction = 0.8 + 0.1894393 * Math.exp(-0.012778 * minutes)
    + 0.2989558 * Math.exp(-0.1932605 * minutes);
  return oxygenCost / fraction;
}

function paceAtOxygenCost(oxygenCost) {
  const speed = (Math.sqrt(OXYGEN_LINEAR ** 2 + 4 * OXYGEN_QUADRATIC * (oxygenCost - OXYGEN_OFFSET))
    - OXYGEN_LINEAR) / (2 * OXYGEN_QUADRATIC);
  return 60000 / speed;
}

function racePerformance(distance, seconds, t = defaultText) {
  const { units, error } = parseDistance(distance, t);
  if (error) return { error };
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > MAX_TARGET_SECONDS) {
    return { error: t('sourceTimeError') };
  }
  if (units < MIN_RACE_UNITS || units > MAX_RACE_UNITS) return { error: t('sourceDistanceRange') };
  if (seconds < MIN_RACE_SECONDS || seconds > MAX_RACE_SECONDS) return { error: t('sourceTimeRange') };
  const vdot = vdotAt(units, seconds);
  if (vdot < 10 || vdot > 100) return { error: t('sourcePaceRange') };
  return { units, seconds, vdot };
}

// Return the unrounded time so callers can round a duration or a pace once.
function equivalentSeconds(vdot, units) {
  let low = 0.5;
  let high = MAX_TARGET_SECONDS + 0.5;
  if (vdotAt(units, low) < vdot || vdotAt(units, high) >= vdot) return null;
  while (high - low > 0.000001) {
    const middle = (low + high) / 2;
    if (vdotAt(units, middle) > vdot) low = middle;
    else high = middle;
  }
  return (low + high) / 2;
}

function equivalentTime(race, distance, t = defaultText) {
  const { units, error } = parseDistance(distance, t);
  if (error) return { error };
  const equivalent = units === race.units ? race.seconds : equivalentSeconds(race.vdot, units);
  if (equivalent === null) return { error: t('forecastTimeError') };
  const seconds = Math.round(equivalent);
  return {
    seconds,
    paceSeconds: seconds * DISTANCE_SCALE / units,
    extrapolated: units < MIN_RACE_UNITS || units > MAX_RACE_UNITS ||
      seconds < MIN_RACE_SECONDS || seconds > MAX_RACE_SECONDS
  };
}

module.exports = { racePerformance, equivalentTime, equivalentSeconds, paceAtOxygenCost };
