Component({
  options: { styleIsolation: 'apply-shared' },
  properties: {
    title: { type: String, value: '' },
    submitLabel: { type: String, value: '' },
    error: { type: String, value: '' },
    compact: { type: Boolean, value: false },
  },
  methods: {
    close() {
      this.triggerEvent('close');
    },
    submit() {
      this.triggerEvent('submit');
    },
    stopBackdropScroll() {},
  },
});
