import { initialLocale, localeUi } from '../../i18n/index';
import type { TrackShape } from '../../models/index';
import { trackVisualGeometry } from '../../utils/track-visual';

Component({
  pageLifetimes: {
    show() {
      const ui = localeUi();
      if (ui.locale !== this.data.locale) this.setData(ui);
    },
  },
  lifetimes: {
    attached() {
      this.setData(localeUi());
    },
  },
  properties: { shape: { type: Object, value: null } },
  data: { ...initialLocale, drawing: null as ReturnType<typeof trackVisualGeometry> },
  observers: {
    shape(shape: TrackShape | null) {
      this.setData({ drawing: trackVisualGeometry(shape) });
    },
  },
});
