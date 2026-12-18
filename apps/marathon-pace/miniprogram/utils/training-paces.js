const { DISTANCE_SCALE, formatPace } = require('./pace');
const { equivalentSeconds, paceAtOxygenCost, racePerformance } = require('./forecast');

const MARATHON = 421950;
const MILE = 1.609344 * DISTANCE_SCALE;
const MIN_TRAINING_VDOT = 30;
const MAX_TRAINING_VDOT = 85;

// Daniels' Running Formula, 4th ed., ch. 4–5. Product defaults within the
// published intensity ranges. See README for the comparison with V.O2.
// All outputs are unrounded seconds per kilometre, including both E endpoints.
function trainingPaces(vdot) {
  if (!Number.isFinite(vdot) || vdot < MIN_TRAINING_VDOT || vdot > MAX_TRAINING_VDOT) return null;
  return {
    E: { fast: paceAtOxygenCost(vdot * 0.70), slow: paceAtOxygenCost(vdot * 0.63) },
    M: equivalentSeconds(vdot, MARATHON) * DISTANCE_SCALE / MARATHON,
    T: paceAtOxygenCost(vdot * 0.88),
    I: paceAtOxygenCost(vdot * 0.975),
    R: equivalentSeconds(vdot, MILE) * DISTANCE_SCALE / MILE
  };
}

function trainingForBaseline(baseline) {
  const vdot = baseline ? racePerformance(baseline.distanceKm, baseline.seconds).vdot : null;
  const paces = trainingPaces(vdot);
  return {
    vdot,
    paces: paces && {
      E: `${formatPace(paces.E.fast)}–${formatPace(paces.E.slow)}`,
      M: formatPace(paces.M),
      T: formatPace(paces.T),
      I: formatPace(paces.I),
      R: formatPace(paces.R)
    }
  };
}

module.exports = { trainingPaces, trainingForBaseline, MIN_TRAINING_VDOT, MAX_TRAINING_VDOT };
