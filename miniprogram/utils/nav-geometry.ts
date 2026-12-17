interface NativeCapsule {
  height: number;
  width: number;
  right: number;
  top: number;
}

export function navGeometry(width: number, statusBarHeight: number, capsule?: NativeCapsule) {
  const valid =
    capsule &&
    capsule.width >= 60 &&
    capsule.width <= 160 &&
    capsule.height >= 24 &&
    capsule.height <= 48 &&
    capsule.top >= statusBarHeight &&
    capsule.top < statusBarHeight + 32 &&
    capsule.right >= capsule.width &&
    capsule.right <= width;
  const size = valid
    ? capsule
    : { width: 86, height: 32, top: statusBarHeight + 6, right: width - 8 };
  const edge = width - size.right;
  return {
    width: size.width,
    height: size.height,
    top: size.top,
    edge,
    barHeight: size.top + size.height + Math.max(4, size.top - statusBarHeight),
    titleInset: edge + size.width + 8,
  };
}

export const HOME_ROUTE = 'pages/index/index';

export function homeDelta(routes: readonly string[]) {
  const index = routes.lastIndexOf(HOME_ROUTE);
  return index >= 0 ? routes.length - index - 1 : 0;
}
