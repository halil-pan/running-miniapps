import type { TrackShape } from '../../models/index';
import { trackVisualGeometry } from '../../utils/track-visual';

Component({
  properties: { shape: { type: Object, value: null } },
  data: { drawing: null as ReturnType<typeof trackVisualGeometry> },
  observers: {
    shape(shape: TrackShape | null) {
      this.setData({ drawing: trackVisualGeometry(shape) });
    },
  },
});
