const { MAX_TARGET_SECONDS } = require('./pace');

function parseDurationInput(value) {
  const match = /^(?:(\d{1,2}):)?(\d{1,4}):([0-5]\d)$/.exec(value.trim().normalize('NFKC'));
  if (!match) return null;
  const [, hours, minutes, seconds] = match;
  if (hours && (minutes.length > 2 || Number(minutes) > 59)) return null;
  const total = Number(hours || 0) * 3600 + Number(minutes) * 60 + Number(seconds);
  return total > 0 && total <= MAX_TARGET_SECONDS ? total : null;
}

// A start time reads as a clock: "07:00" is seven in the morning.
function parseClockInput(value) {
  const match = /^(\d{1,2}):([0-5]\d)(?::([0-5]\d))?$/.exec(value.trim().normalize('NFKC'));
  if (!match) return null;
  const total = Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3] || 0);
  return total <= MAX_TARGET_SECONDS ? total : null;
}

module.exports = { parseDurationInput, parseClockInput };
