function createExportAd(api, adUnitId) {
  if (!adUnitId || typeof api.createRewardedVideoAd !== 'function') return null;

  let video;
  try {
    video = api.createRewardedVideoAd({ adUnitId, disableFallbackSharePage: true });
  } catch {
    return null;
  }
  if (!video) return null;

  let cancelPending;
  return {
    play() {
      return new Promise(resolve => {
        let settled = false;
        let showing = false;

        function finish(canExport) {
          if (settled) return;
          settled = true;
          cancelPending = undefined;
          video.offClose(onClose);
          video.offError(onError);
          resolve(canExport);
        }

        function onClose(result) {
          finish(result?.isEnded === true);
        }

        function onError() {
          // A failed show() or load() rejects. Handle playback errors after show().
          if (showing) finish(true);
        }

        async function show() {
          try {
            await video.show();
          } catch {
            if (settled) return;
            await video.load();
            if (settled) return;
            await video.show();
          }
          showing = true;
        }

        cancelPending = () => finish(false);
        video.onClose(onClose);
        video.onError(onError);
        show().catch(() => finish(true));
      });
    },
    dispose() {
      cancelPending?.();
      video.destroy?.();
    }
  };
}

module.exports = { createExportAd };
