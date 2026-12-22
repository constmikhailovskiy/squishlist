/** Світліше за це (у всіх трьох каналах) вважаємо білим тлом. Пара до brightness(1.05) у theme.css: 244 × 1.05 ≥ 255. */
const WHITE = 244;
/** Яка частка краю має бути білою чи прозорою. */
const SHARE = 0.85;

/** Чи знято річ на білому (або прозорому) тлі: дивимось лише на пікселі по краю. */
export function isCutout(rgba: Uint8ClampedArray, w: number, h: number): boolean {
  let edge = 0;
  let clear = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (x > 0 && y > 0 && x < w - 1 && y < h - 1) continue;
      const i = (y * w + x) * 4;
      edge++;
      if (rgba[i + 3]! < 16 || Math.min(rgba[i]!, rgba[i + 1]!, rgba[i + 2]!) >= WHITE) clear++;
    }
  }
  return edge > 0 && clear / edge >= SHARE;
}

/** Те саме для завантаженої картинки. Немає canvas чи картинка чужа — просто «ні». */
export function imageIsCutout(img: HTMLImageElement): boolean {
  const n = 48;
  try {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = n;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return false;
    ctx.drawImage(img, 0, 0, n, n);
    return isCutout(ctx.getImageData(0, 0, n, n).data, n, n);
  } catch {
    return false;
  }
}
