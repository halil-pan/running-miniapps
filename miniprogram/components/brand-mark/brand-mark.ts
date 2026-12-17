Component({
  properties: {
    src: String,
    initial: String,
  },
  data: { failedSrc: '' },
  observers: {
    src() {
      this.setData({ failedSrc: '' });
    },
  },
  methods: {
    onImageError(event: WechatMiniprogram.BaseEvent) {
      const src = String(event.currentTarget.dataset.src || '');
      if (src === this.data.src) this.setData({ failedSrc: src });
    },
  },
});
