const templates = {
  E: { work: 30 },
  T: { warmup: 10, work: 20, cooldown: 10 },
  I: { warmup: 10, work: 3, repeats: 4, recovery: 2, cooldown: 10 }
};

const workouts = Object.entries(templates).map(([type, template]) => {
  const { warmup, work, repeats = 1, recovery, cooldown } = template;
  const stages = [];
  if (warmup) stages.push({ id: 'warmup', type: 'E', minutes: warmup, count: 1 });
  stages.push({ id: 'work', type, minutes: work, count: repeats });
  if (recovery) stages.push({ id: 'recovery', type: 'E', minutes: recovery, count: repeats - 1 });
  if (cooldown) stages.push({ id: 'cooldown', type: 'E', minutes: cooldown, count: 1 });
  return {
    type,
    stages,
    mainMinutes: work * repeats,
    totalMinutes: stages.reduce((sum, stage) => sum + stage.minutes * stage.count, 0)
  };
});

module.exports = { workouts };
