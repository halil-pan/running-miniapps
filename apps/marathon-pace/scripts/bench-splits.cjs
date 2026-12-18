const { mkdirSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const { performance } = require('node:perf_hooks');
const { calculate } = require('../miniprogram/utils/pace');

const cases = [
  { distance: 42.195, keySplits: false },
  { distance: 300, keySplits: false },
  { distance: 1000, keySplits: false },
  { distance: 1000, keySplits: true }
];
const warmupRuns = 50;
const measuredRuns = 250;

const results = cases.map(({ distance, keySplits }) => {
  const input = { distance, keySplits, targetValue: [4, 0, 0], startValue: [7, 0, 0] };
  for (let index = 0; index < warmupRuns; index += 1) calculate(input);

  const samples = [];
  let result;
  for (let index = 0; index < measuredRuns; index += 1) {
    const started = performance.now();
    result = calculate(input);
    samples.push(performance.now() - started);
  }
  samples.sort((a, b) => a - b);
  const percentile = fraction => Number(samples[Math.ceil(fraction * samples.length) - 1].toFixed(3));
  return {
    distanceKm: distance,
    split: keySplits ? 'key' : 'kilometers',
    rows: result.rows.length,
    finishDuration: result.rows.at(-1).time,
    medianMs: percentile(0.5),
    p95Ms: percentile(0.95)
  };
});

const outputDir = path.resolve(__dirname, '../.local');
const output = path.join(outputDir, 'bench-splits.json');
const report = { node: process.version, platform: process.platform, arch: process.arch, warmupRuns, measuredRuns, results };
mkdirSync(outputDir, { recursive: true });
writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
console.log(output);
