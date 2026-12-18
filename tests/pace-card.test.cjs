const test = require('node:test');
const assert = require('node:assert/strict');
const { calculate } = require('../miniprogram/utils/pace');
const { createPaceImage, drawPaceImage } = require('../miniprogram/utils/pace-card');

function texts(image) {
  return image.labels.map(label => label.text);
}

function bandPoints(image) {
  return texts(image).filter(value => /^(?:\d+(?:\.\d+)?|半程|终点)$/.test(value));
}

function bandTimes(image) {
  return image.labels.filter(label => label.align === 'right' && label.size === 26).map(label => label.text);
}

function assertFits(image) {
  assert.ok(image.width <= 2048);
  assert.ok(image.height <= 2048);
  for (const { x, y, width, height } of image.rectangles) {
    assert.ok(x >= 0 && y >= 0 && x + width <= image.width + 1e-8 && y + height <= image.height);
  }
  const labelsByBaseline = new Map();
  for (const { x, y, size, align, maxWidth } of image.labels) {
    const left = x - (align === 'right' ? maxWidth : align === 'center' ? maxWidth / 2 : 0);
    const right = left + maxWidth;
    assert.ok(left >= 0 && right <= image.width + 1e-8, `${align} text at ${x} must fit`);
    assert.ok(y - size / 2 >= 0 && y + size / 2 <= image.height);
    const neighbors = labelsByBaseline.get(y) || [];
    for (const block of neighbors) assert.ok(left >= block.right || right <= block.left, 'columns must stay separate');
    labelsByBaseline.set(y, [...neighbors, { left, right }]);
  }
}

test('card selects existing key rows and preserves full-marathon halfway and overnight times', () => {
  const input = { distance: 42.195, targetValue: [4, 0, 0], startValue: [23, 0, 0] };
  const result = calculate(input);
  const card = createPaceImage(result, { kind: 'card', startText: '23:00:00' });
  assert.deepEqual(card, createPaceImage(calculate({ ...input, keySplits: true }), {
    kind: 'card', startText: '23:00:00'
  }));
  const labels = texts(card);
  for (const text of ['42.195 公里', '05:41 / 公里', '04:00:00', '23:00:00', '次日 03:00:00',
    '21.0975', result.halfway.time, result.halfway.finishTime]) {
    assert.ok(labels.includes(text), text);
  }
  assert.ok(!labels.includes('1'));
  assert.deepEqual(card.rectangles[0], { x: 0, y: 0, width: card.width, height: card.height, color: '#04111b' });
  assertFits(card);
});

test('wristband exports a vertical marathon table at the agreed print ratio', () => {
  const input = { distance: 42.195, targetValue: [4, 0, 0] };
  const result = calculate(input);
  const band = createPaceImage(result, { kind: 'band' });
  assert.deepEqual([band.width, band.height], [200, 1424]);
  assertFits(band);
  const points = [2, 4, 6, 8, 10, 12, 14, 16, 18, 20, '半程', 22, 24, 26, 28, 30, 32, 34, 36, 38, 40, 42, '终点'];
  assert.deepEqual(bandPoints(band), points.map(String));
  const expected = points.map(point => point === '半程' ? result.halfway : point === '终点' ? result.rows.at(-1) : result.rows[point - 1]);
  assert.deepEqual(bandTimes(band), expected.map(row => row.time.replace(/^0/, '')));
  assert.ok(band.labels.every(label => label.y - label.size / 2 >= 72 && label.y + label.size / 2 < 1360));
  assert.ok(band.rectangles.some(({ y, width, height }) => y === 1360 && width === 6 && height === 1));
  for (const text of ['全马配速计划', '4:00:00', '均配 05:41 / km', '公里', '累计用时']) {
    assert.ok(texts(band).includes(text));
  }
  const overnight = calculate({ ...input, startValue: [22, 0, 0] });
  assert.deepEqual(createPaceImage(overnight, { kind: 'band', startText: '22:00:00' }), band);
});

test('short and half marathon wristbands retain their checkpoints and use the same print size', () => {
  for (const [distance, points] of [[0.0001, []], [5, [1, 2, 3, 4]], [21.0975, [2, 4, 6, 8, 10, 12, 14, 16, 18, 20]]]) {
    const result = calculate({ distance, targetValue: [4, 0, 0] });
    const band = createPaceImage(result, { kind: 'band' });
    assert.deepEqual([band.width, band.height], [200, 1424]);
    assertFits(band);
    assert.deepEqual(bandPoints(band), [...points.map(String), '终点']);
    assert.equal(bandTimes(band).at(-1), '4:00:00');
  }
});

test('both formats include the selected custom checkpoints and finish in order', () => {
  const input = { distance: 42.195, targetValue: [4, 0, 0], startValue: [22, 0, 0] };
  const checkpointUnits = Array.from({ length: 19 }, (_, i) => 75000 + i * 15000).concat(210975);
  const result = calculate({ ...input, checkpointUnits });
  const card = createPaceImage(result, { kind: 'card', startText: '22:00:00' });
  const band = createPaceImage(result, { kind: 'band', startText: '22:00:00' });
  assertFits(card);
  assertFits(band);
  assert.deepEqual([band.width, band.height], [200, 1424]);
  assert.ok(texts(card).includes('自定义检查点'));
  assert.deepEqual(texts(card).filter(value => /^\d+(?:\.\d+)?$/.test(value)), result.rows.map(row => row.km));
  assert.ok(texts(card).includes('次日 02:00:00'));
  assert.deepEqual(bandPoints(band), [...result.rows.slice(0, -1).map(row => row.km === '21.0975' ? '半程' : row.km), '终点']);
  assert.deepEqual(bandTimes(band), result.rows.map(row => row.time.replace(/^0/, '')));
  const fallback = createPaceImage(calculate({ ...input, checkpointUnits: [] }), { kind: 'card' });
  assert.ok(texts(fallback).includes('关键分段'));
  assert.ok(texts(fallback).includes('21.0975'));
});

test('both formats retain all 200 key rows for 1000 km inside the canvas limit', () => {
  const result = calculate({ distance: 1000, targetValue: [23, 59, 59], startValue: [23, 59, 59] });
  const card = createPaceImage(result, { kind: 'card', startText: '23:59:59' });
  const band = createPaceImage(result, { kind: 'band' });
  const keyRows = result.rows.filter(row => Number(row.km) % 5 === 0);
  assertFits(card);
  assertFits(band);
  assert.deepEqual(texts(card).filter(value => /^\d+$/.test(value)), keyRows.map(row => row.km));
  assert.deepEqual(bandPoints(band), [...keyRows.slice(0, -1).map(row => row.km), '终点']);
  assert.deepEqual(bandTimes(band), keyRows.map(row => row.time.replace(/^0/, '')));
  assert.ok(texts(band).includes('1000 km · 1/9'));
  assert.ok(texts(band).includes('1000 km · 9/9'));
});

test('Midnight card and paper band keep text contrast and preserve grayscale landmarks', () => {
  const result = calculate({ distance: 42.195, targetValue: [4, 0, 0] });
  const card = createPaceImage(result, { kind: 'card' });
  const band = createPaceImage(result, { kind: 'band' });
  const luminance = hex => hex.slice(1).match(/../g).reduce((sum, channel, index) => {
    const srgb = parseInt(channel, 16) / 255;
    const linear = srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
    return sum + linear * [0.2126, 0.7152, 0.0722][index];
  }, 0);
  const contrast = (a, b) => {
    const values = [luminance(a), luminance(b)].sort((x, y) => x - y);
    return (values[1] + 0.05) / (values[0] + 0.05);
  };
  const surfaceUnder = (image, label) => image.rectangles.findLast(r =>
    label.x >= r.x && label.x < r.x + r.width && label.y >= r.y && label.y < r.y + r.height
  ).color;
  for (const image of [card, band]) {
    for (const label of image.labels) assert.ok(contrast(label.color, surfaceUnder(image, label)) >= 4.5, label.text);
  }
  assert.equal(band.rectangles[0].color, '#ffffff');
  for (const mark of ['半程', '终点']) {
    const label = band.labels.find(item => item.text === mark);
    assert.ok(label.bold);
    assert.ok(band.rectangles.some(r => r.x === 1 && r.width === 3 && r.y <= label.y &&
      r.y + r.height >= label.y && r.color === label.color));
  }
  assert.ok(band.rectangles.every(r => r.y + r.height <= 1361 || r.width === 1 ||
    r.height === 1 || r.color === '#ffffff'), 'leave the overlap blank for glue');
});

test('drawing fills the canvas and uses system fonts, with no drawing plan for an error', () => {
  assert.equal(createPaceImage(calculate(), { kind: 'card' }), null);
  const result = calculate({ distance: 0.0001, targetValue: [23, 59, 59] });
  const image = createPaceImage(result, { kind: 'card' });
  const fonts = [];
  const context = {
    fillRect() {},
    fillText() { fonts.push(this.font); }
  };
  const canvas = { getContext(type) { assert.equal(type, '2d'); return context; } };
  drawPaceImage(canvas, image);
  assert.equal(canvas.width, image.width);
  assert.equal(canvas.height, image.height);
  assert.equal(fonts.length, image.labels.length);
  assert.ok(fonts.includes('italic bold 43px "Arial Narrow",sans-serif'));
  assert.ok(fonts.every(font => font.endsWith('sans-serif')));
  fonts.length = 0;
  drawPaceImage(canvas, createPaceImage(result, { kind: 'band' }));
  assert.ok(fonts.includes('italic bold 36px "Arial Narrow",sans-serif'));
  assert.ok(fonts.includes('bold 26px sans-serif'));
});
