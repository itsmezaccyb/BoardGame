/**
 * Pick a font size so a card's text (e.g. a two-word song title) fits its box,
 * wrapping only between words. Never goes above maxPx; shrinks for long words or many lines.
 * Measures the real bold text with a canvas in the browser, with an estimate as a fallback.
 */
const REF_PX = 100;
const LINE_EM = 1.1;
let ctx: CanvasRenderingContext2D | null | undefined;
const widthCache = new Map<string, number>();

/** Width of `text` in bold at REF_PX, in the page's own font. */
function measure(text: string): number {
  const cached = widthCache.get(text);
  if (cached !== undefined) return cached;
  if (ctx === undefined) {
    ctx = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null;
    if (ctx) ctx.font = `bold ${REF_PX}px ${getComputedStyle(document.body).fontFamily || 'sans-serif'}`;
  }
  const w = ctx ? ctx.measureText(text).width : text.length * REF_PX * 0.68;
  widthCache.set(text, w);
  return w;
}

export function fitFontSize(text: string, boxWidth: number, boxHeight: number, maxPx: number): number {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return maxPx;
  const wordW = words.map(measure);
  const spaceW = measure(' ');

  const fits = (px: number) => {
    const k = px / REF_PX;
    if (wordW.some((w) => w * k > boxWidth)) return false;
    let lines = 1;
    let used = 0;
    for (const w of wordW) {
      const need = used === 0 ? w * k : used + spaceW * k + w * k;
      if (need <= boxWidth) used = need;
      else { lines++; used = w * k; }
    }
    return lines * px * LINE_EM <= boxHeight;
  };

  let px = maxPx;
  while (px > 6 && !fits(px)) px *= 0.95;
  return Math.floor(px);
}
