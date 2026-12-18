// The existing recipe is authoritative. Expand its repetitions only for the visual bar.
function timeline(stages) {
  const work = stages.find(stage => stage.id === 'work');
  const recovery = stages.find(stage => stage.id === 'recovery');
  const phases = [];
  function add(stage) {
    phases.push({ id: phases.length, kind: stage.id, minutes: stage.minutes });
  }
  for (const stage of stages) {
    if (stage.id === 'recovery') continue;
    if (stage !== work) add(stage);
    else for (let i = 0; i < work.count; i++) {
      add(work);
      if (recovery && i < recovery.count) add(recovery);
    }
  }
  return phases;
}
module.exports = { timeline };
