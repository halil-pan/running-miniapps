const { createTranslator } = require('../i18n/index');

const defaultText = createTranslator('zh-CN');

// Keep the card within the canvas limit, including 1000 km routes.
const MAX_ROWS_PER_COLUMN = 40;
const BAND_WIDTH = 200; // 25 mm at 8 pixels per millimeter
const BAND_HEIGHT = 1424; // 170 mm around the wrist plus an 8 mm overlap
const BAND_SEAM_Y = 1360;
const BAND_LEAD_IN = 72;
const BAND_TABLE_TOP = 254;
const BAND_ROWS_PER_STRIP = 23;
const BAND_GAP = 24;
// Share cards use the screen's Midnight palette. A paper band is the
// high-contrast, low-ink form of the same design, never a reversed-out table.
const card = {
  background: '#04111b', panel: '#0a1b29', raised: '#102535',
  ink: '#f8fafc', muted: '#b5c2cf', accent: '#eaff43', rule: '#294254'
};
const band = {
  paper: '#ffffff', ink: '#111820', stripe: '#f2f4f5',
  highlight: '#e1e5e8', rule: '#c4c9cc', seam: '#5a6064'
};
const system = 'sans-serif';
const athletic = '"Arial Narrow",sans-serif';

function imageRows(result, interval = 5) {
  if (result.customSplits || result.distanceKm <= 10) return result.rows;
  const finish = result.rows[result.rows.length - 1];
  const rows = result.rows.filter(row => row !== finish && Number(row.km) % interval === 0);
  if (result.halfway) {
    const next = rows.findIndex(row => Number(row.km) > Number(result.halfway.km));
    rows.splice(next === -1 ? rows.length : next, 0, result.halfway);
  }
  return [...rows, finish];
}

function createLayout(width, height, pad, ink) {
  const rectangles = [];
  const labels = [];
  return {
    image: { width, height, rectangles, labels },
    rect(x, y, w, h, color) {
      rectangles.push({ x, y, width: w, height: h, color });
    },
    label(text, x, y, options = {}) {
      const { color = ink, size = 18, bold = false, align = 'left', maxWidth = width - pad * 2, family = system, italic = false } = options;
      labels.push({ text, x, y, color, size, bold, align, maxWidth, family, italic });
    }
  };
}

function createCard(result, rows, finish, startText, t) {
  const hasStart = Boolean(finish.finishTime);
  const columns = Math.max(rows.length > 8 ? 2 : 1, Math.ceil(rows.length / MAX_ROWS_PER_COLUMN));
  const rowsPerColumn = Math.ceil(rows.length / columns);
  const pad = 32;
  const gap = 16;
  const width = Math.max(640, pad * 2 + columns * 242 + (columns - 1) * gap);
  const columnWidth = (width - pad * 2 - (columns - 1) * gap) / columns;
  const tableTop = hasStart ? 276 : 224;
  const headerHeight = 30;
  const rowHeight = 25;
  const height = tableTop + headerHeight + rowsPerColumn * rowHeight + pad;
  const { image, rect, label } = createLayout(width, height, pad, card.ink);

  rect(0, 0, width, height, card.background);
  rect(pad, 24, 22, 3, card.accent);
  rect(pad + 30, 25, width - 2 * pad - 30, 1, card.rule);
  label(t('paceCard'), pad, 46, { color: card.muted, size: 17, bold: true });
  label(t('kmValue', { km: result.distanceKm }), pad, 85, {
    size: 43, bold: true, italic: true, family: athletic
  });
  const metrics = [
    [t('averagePace'), `${result.paceText} ${t('perKm')}`], [t('finishTime'), finish.time]
  ];
  if (hasStart) metrics.push([t('startTime'), startText], [t('estimatedFinish'), finish.finishTime]);
  const metricWidth = (width - 2 * pad - gap) / 2;
  for (const [index, [title, value]] of metrics.entries()) {
    const x = pad + (index % 2) * (metricWidth + gap);
    const y = 126 + Math.floor(index / 2) * 62;
    if (index < 2) rect(x, y - 15, metricWidth, 1, card.rule);
    label(title, x, y, { color: card.muted, size: 17, maxWidth: metricWidth });
    label(value, x, y + 29, {
      color: index === 0 ? card.accent : card.ink,
      size: index < 2 ? 30 : 25, bold: true, maxWidth: metricWidth
    });
  }
  const splitKey = result.customSplits ? 'customCheckpoints' : result.distanceKm > 10 ? 'keySplits' : 'imageSplits';
  label(t(splitKey), pad, tableTop - 14, { bold: true });

  for (let column = 0; column < columns; column++) {
    const x = pad + column * (columnWidth + gap);
    const left = x + 7;
    const right = x + columnWidth - 7;
    const elapsedX = hasStart ? x + columnWidth * 0.44 : right;
    const elapsedAlign = hasStart ? 'center' : 'right';
    const kmWidth = columnWidth * (hasStart ? 0.23 : 0.34);
    const elapsedWidth = columnWidth * (hasStart ? 0.29 : 0.56);
    const arrivalWidth = columnWidth * 0.37;
    rect(x, tableTop, columnWidth, headerHeight, card.raised);
    label(t('km'), left, tableTop + headerHeight / 2, { color: card.muted, size: 16, maxWidth: kmWidth });
    label(t('elapsed'), elapsedX, tableTop + headerHeight / 2, {
      color: card.muted, size: 16, align: elapsedAlign, maxWidth: elapsedWidth
    });
    if (hasStart) {
      label(t('arrival'), right, tableTop + headerHeight / 2, {
        color: card.muted, size: 16, align: 'right', maxWidth: arrivalWidth
      });
    }

    const run = rows.slice(column * rowsPerColumn, (column + 1) * rowsPerColumn);
    for (const [index, row] of run.entries()) {
      const top = tableTop + headerHeight + index * rowHeight;
      const y = top + rowHeight / 2;
      const bold = row === finish || row.km === result.halfway?.km;
      const color = bold ? card.accent : card.ink;
      if (bold || index % 2 === 0) rect(x, top, columnWidth, rowHeight, bold ? card.raised : card.panel);
      if (bold) rect(x, top, 2, rowHeight, card.accent);
      rect(x, top + rowHeight - 1, columnWidth, 1, card.rule);
      label(row.km, left, y, { color, bold, maxWidth: kmWidth });
      label(row.time, elapsedX, y, { color, bold, align: elapsedAlign, maxWidth: elapsedWidth });
      if (hasStart) {
        label(row.finishTime, right, y, { color, bold, align: 'right', maxWidth: arrivalWidth });
      }
    }
  }
  return image;
}

function bandTime(time) {
  return time.replace(/^0/, '');
}

function createBand(result, rows, finish, t) {
  const stripCount = Math.ceil(rows.length / BAND_ROWS_PER_STRIP);
  const width = stripCount * BAND_WIDTH + (stripCount - 1) * BAND_GAP;
  const pad = 12;
  const { image, rect, label } = createLayout(width, BAND_HEIGHT, pad, band.ink);
  const title = result.halfway ? t('bandMarathon') : t('bandDistance', { km: result.distanceKm });
  rect(0, 0, width, BAND_HEIGHT, band.paper);

  for (let index = 0; index < stripCount; index++) {
    const x = index * (BAND_WIDTH + BAND_GAP);
    const center = x + BAND_WIDTH / 2;
    const left = x + pad;
    const right = x + BAND_WIDTH - pad;
    const textWidth = BAND_WIDTH - 2 * pad;
    const start = index * BAND_ROWS_PER_STRIP;
    const stripRows = rows.slice(start, start + BAND_ROWS_PER_STRIP);
    const rowHeight = Math.min(62, Math.floor((BAND_SEAM_Y - BAND_TABLE_TOP - 48) / stripRows.length));
    const heading = stripCount === 1 ? title : `${result.distanceKm} km · ${index + 1}/${stripCount}`;
    const summary = { align: 'center', maxWidth: textWidth };

    rect(left, BAND_LEAD_IN, 22, 3, band.ink);
    rect(left + 28, BAND_LEAD_IN + 1, textWidth - 28, 1, band.seam);
    label(heading, center, 98, { ...summary, size: 19 });
    label(bandTime(finish.time), center, 143, { ...summary, size: 36, bold: true, italic: true, family: athletic });
    label(t('bandPace', { pace: result.paceText }), center, 184, { ...summary, size: 20 });
    rect(x, 215, BAND_WIDTH, BAND_TABLE_TOP - 215, band.highlight);
    label(t('km'), left, 234, { size: 19, maxWidth: 62 });
    label(t('elapsed'), right, 234, { size: 19, align: 'right', maxWidth: 112 });

    for (const [rowIndex, row] of stripRows.entries()) {
      const top = BAND_TABLE_TOP + rowIndex * rowHeight;
      const y = top + rowHeight / 2;
      const isFinish = row === finish;
      const isHalfway = row.km === result.halfway?.km;
      const highlight = isFinish || isHalfway;
      const point = isFinish ? t('finish') : isHalfway ? t('halfway') : row.km;
      if (highlight || rowIndex % 2 === 0) rect(x, top, BAND_WIDTH, rowHeight, highlight ? band.highlight : band.stripe);
      if (highlight) rect(x + 1, top + 2, 3, rowHeight - 4, band.ink);
      label(point, left, y, { size: point.length > 5 ? 17 : 23, bold: highlight, maxWidth: 62 });
      label(bandTime(row.time), right, y, { size: 26, bold: true, align: 'right', maxWidth: 112 });
    }

    for (let dash = 7; dash < BAND_WIDTH - 2; dash += 12) {
      rect(x + dash, BAND_SEAM_Y, Math.min(6, BAND_WIDTH - dash - 2), 1, band.seam);
    }
    rect(x, 0, BAND_WIDTH, 1, band.rule);
    rect(x, BAND_HEIGHT - 1, BAND_WIDTH, 1, band.rule);
    rect(x, 0, 1, BAND_HEIGHT, band.rule);
    rect(x + BAND_WIDTH - 1, 0, 1, BAND_HEIGHT, band.rule);
  }
  return image;
}

function createPaceImage(result, { kind, startText = '', t = defaultText }) {
  if (!result?.ok || !result.rows.length) return null;
  const finish = result.rows[result.rows.length - 1];
  if (kind === 'card') return createCard(result, imageRows(result), finish, startText, t);
  const interval = result.distanceKm <= 42.195 ? 2 : 5;
  return createBand(result, imageRows(result, interval), finish, t);
}

function drawPaceImage(canvas, image) {
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext('2d');
  for (const rect of image.rectangles) {
    context.fillStyle = rect.color;
    context.fillRect(rect.x, rect.y, rect.width, rect.height);
  }
  context.textBaseline = 'middle';
  for (const label of image.labels) {
    context.fillStyle = label.color;
    context.font = `${label.italic ? 'italic ' : ''}${label.bold ? 'bold ' : ''}${label.size}px ${label.family}`;
    context.textAlign = label.align;
    context.fillText(label.text, label.x, label.y, label.maxWidth);
  }
}

module.exports = { createPaceImage, drawPaceImage };
