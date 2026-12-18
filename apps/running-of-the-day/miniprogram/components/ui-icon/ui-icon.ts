const ICONS = new Set([
  'chevron-down',
  'chevron-up',
  'chevron-right',
  'plus',
  'arrow-up',
  'arrow-down',
  'x',
  'circle',
  'circle-check',
  'circle-help',
  'share',
  'download',
  'image',
  'camera',
  'pencil',
  'shirt',
  'check',
  'eye',
  'eye-off',
  'trash',
  'file-text',
  'refresh-cw',
  'layout',
  'bar-chart',
  'corner-tl',
  'corner-tr',
  'corner-bl',
  'corner-br',
]);
const DARK = new Set(['download', 'file-text', 'camera', 'image', 'plus']);

Component({
  properties: {
    name: { type: String, value: '' },
    tone: { type: String, value: 'light' },
    size: { type: String, value: '20' },
  },
  data: { iconSrc: '', iconSize: 20, iconTone: 'light' },
  observers: {
    'name,tone,size'(name: string, tone: string, size: string) {
      const suffix =
        tone === 'accent' && name === 'circle-check'
          ? 'accent'
          : tone === 'dark' && DARK.has(name)
            ? 'dark'
            : 'light';
      this.setData({
        iconTone: suffix,
        iconSrc: ICONS.has(name) ? `/assets/ui-icons/${name}-${suffix}.svg` : '',
        iconSize: Math.min(24, Math.max(12, Number(size) || 20)),
      });
    },
  },
});
