Component({
  properties: {
    src: String,
    initial: String,
  },
  data: { loadedSrc: '', failedSrc: '' },
  observers: {
    src() {
      this.setData({ loadedSrc: '', failedSrc: '' });
    },
  },
  methods: {
    onImageLoad(event: WechatMiniprogram.BaseEvent) {
      const src = String(event.currentTarget.dataset.src || '');
      if (src && src === this.data.src) this.setData({ loadedSrc: src, failedSrc: '' });
    },
    onImageError(event: WechatMiniprogram.BaseEvent) {
      const src = String(event.currentTarget.dataset.src || '');
      if (src && src === this.data.src) this.setData({ loadedSrc: '', failedSrc: src });
    },
  },
});
