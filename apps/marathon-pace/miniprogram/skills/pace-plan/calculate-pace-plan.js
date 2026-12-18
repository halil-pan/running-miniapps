const { calculate, formatDuration, timeFromSeconds, MAX_TARGET_SECONDS } = require('./pace');

const MAX_REPLY_SPLITS = 50;

function inputError(message) {
  return { isError: true, content: [{ type: 'text', text: message }] };
}

function validSeconds(value, minimum) {
  return Number.isInteger(value) && value >= minimum && value <= MAX_TARGET_SECONDS;
}

function calculatePacePlan(input) {
  const { distanceKm, targetSeconds, paceSeconds, startSeconds, split } = input || {};
  if (typeof distanceKm !== 'number') return inputError('请提供以公里为单位的距离。');
  const byPace = paceSeconds !== undefined;
  if (byPace === (targetSeconds !== undefined)) {
    return inputError('请确认按目标完赛用时计算，还是按每公里配速计算，并提供对应的数值。');
  }

  const seconds = byPace ? paceSeconds : targetSeconds;
  if (!validSeconds(seconds, 1)) return inputError('目标用时或每公里配速须在 00:00:01～23:59:59 之间。');
  if (startSeconds !== undefined && !validSeconds(startSeconds, 0)) {
    return inputError('起跑时刻须在 00:00:00～23:59:59 之间。');
  }
  if (split !== undefined && split !== 'key' && split !== 'kilometers') {
    return inputError('请选择关键分段或逐公里分段。');
  }

  const keySplits = distanceKm > 5 && (split === undefined ? distanceKm > 10 : split === 'key');
  const value = timeFromSeconds(seconds);
  const result = calculate({
    distance: distanceKm,
    targetValue: byPace ? undefined : value,
    paceValue: byPace ? value : undefined,
    startValue: startSeconds === undefined ? undefined : timeFromSeconds(startSeconds),
    keySplits
  });
  if (!result.ok) return inputError(result.error);

  const finish = result.rows[result.rows.length - 1];
  const hasMoreSplits = result.rows.length > MAX_REPLY_SPLITS;
  const replyRows = hasMoreSplits ? [...result.rows.slice(0, MAX_REPLY_SPLITS - 1), finish] : result.rows;
  const splitType = keySplits ? 'key' : 'kilometers';
  const mode = byPace ? 'pace' : 'target';
  const startQuery = startSeconds === undefined ? '' : `&startSeconds=${startSeconds}`;
  const query = `pacePlan=1&distanceKm=${result.distanceKm}&mode=${mode}&seconds=${seconds}&split=${splitType}${startQuery}`;

  return {
    isError: false,
    content: [{
      type: 'text',
      text: hasMoreSplits
        ? `已按均匀配速计算。分段只列出前 ${MAX_REPLY_SPLITS - 1} 段和终点，打开小程序可查看完整分段。`
        : '已按均匀配速计算。可打开小程序查看、调整或复制配速计划。'
    }],
    structuredContent: {
      distanceKm: result.distanceKm,
      pace: result.paceText,
      finishDuration: finish.time,
      ...(startSeconds === undefined ? {} : {
        startTime: formatDuration(startSeconds),
        finishArrival: finish.finishTime
      }),
      splitType,
      splitCount: result.rows.length,
      splits: replyRows.map(row => ({
        distanceKm: Number(row.km),
        elapsed: row.time,
        ...(row.finishTime ? { arrival: row.finishTime } : {})
      }))
    },
    handoff: () => ({ query, payload: {} })
  };
}

module.exports = calculatePacePlan;
