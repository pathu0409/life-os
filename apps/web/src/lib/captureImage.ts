import { getFontEmbedCSS, toBlob } from 'html-to-image';

/** Marks a node that must not appear in an exported image — buttons, hover hints. */
export const CAPTURE_HIDE_ATTR = 'data-capture-hide';

/** Doubles the pixel density so the text in a screenshot stays sharp when zoomed. */
const PIXEL_RATIO = 2;

/**
 * Ceiling on the exported width in pixels.
 *
 * Rasterising costs one pass per output pixel, and at 2× a wide monitor asks
 * for a canvas of ten megapixels or more. On a laptop this cap never binds
 * (1512 × 2 is under it); on an ultrawide it stops the export from growing to
 * a size nobody views the image at anyway.
 */
const MAX_OUTPUT_WIDTH = 3000;

/**
 * Base64 of every web font on the page, computed at most once per session.
 *
 * This is the expensive half of a capture and it has nothing to do with the
 * calendar: html-to-image fetches the Google Fonts and Font Awesome
 * stylesheets, walks their `@font-face` rules, downloads each font file and
 * base64-encodes it. Left alone it redoes all of that on *every* button press,
 * even though the answer is identical every time.
 */
let fontEmbedCssPromise: Promise<string> | null = null;

/**
 * Starts building the font cache without waiting for it.
 *
 * Called when the calendar goes full screen, which is always some seconds
 * before anyone reaches for the export buttons — so the slow part is usually
 * finished by the time it is needed, and the first capture is no longer the
 * expensive one.
 */
export function primeCaptureFonts(node: HTMLElement): Promise<string> {
  if (!fontEmbedCssPromise) {
    fontEmbedCssPromise = Promise.all([
      getFontEmbedCSS(node, { preferredFontFormat: 'woff2' }).catch(() => ''),
      buildAppFontCss().catch(() => ''),
    ]).then(([generic, appFont]) => {
      // A failure here is not fatal — the export falls back to system fonts —
      // but it should not be remembered, or one flaky network moment would
      // leave every later capture unstyled.
      if (!appFont) fontEmbedCssPromise = null;
      // The app font goes last so its faces win over anything generic.
      return `${generic}\n${appFont}`;
    });
  }
  return fontEmbedCssPromise;
}

/** Subsets of the app font a Vietnamese UI actually draws from. */
const APP_FONT_SUBSETS = new Set(['latin', 'latin-ext', 'vietnamese']);

async function toDataUrl(url: string): Promise<string> {
  const blob = await (await fetch(url)).blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

/**
 * The app's own web font (Inter, from Google Fonts) as inline `@font-face`
 * rules with the font files embedded.
 *
 * An exported picture is drawn from an SVG image, which cannot load anything
 * from the network — a font not embedded in it is silently replaced by the
 * system font (Segoe UI on Windows), and the picture stops looking like the
 * app. html-to-image's generic pass did not reliably pick Inter up from the
 * cross-origin stylesheet, so it is done here explicitly: fetch the
 * stylesheet the page links (Google serves it with CORS), keep the Latin and
 * Vietnamese subsets, and inline each font file once. Inter is a variable
 * font, so that is three files for every weight.
 */
async function buildAppFontCss(): Promise<string> {
  const link = document.querySelector<HTMLLinkElement>('link[href*="fonts.googleapis.com/css"]');
  if (!link) return '';
  const css = await (await fetch(link.href)).text();
  const blocks: string[] = [];
  for (const match of css.matchAll(/\/\*\s*([\w-]+)\s*\*\/\s*(@font-face\s*\{[^}]*\})/g)) {
    if (APP_FONT_SUBSETS.has(match[1]!)) blocks.push(match[2]!);
  }
  if (blocks.length === 0) return '';

  const urls = new Set<string>();
  for (const block of blocks) {
    for (const m of block.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) urls.add(m[1]!);
  }
  const dataByUrl = new Map(await Promise.all([...urls].map(async (u) => [u, await toDataUrl(u)] as const)));
  return blocks
    .map((block) =>
      block.replace(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g, (whole, u: string) => {
        const data = dataByUrl.get(u);
        return data ? `url(${data})` : whole;
      })
    )
    .join('\n');
}

/**
 * The filter runs on *every* node in the subtree, not just elements — text
 * nodes reach it too, and those have no `hasAttribute`. Anything that is not
 * an element is kept as-is; only elements can carry the opt-out marker.
 */
function keepInCapture(node: HTMLElement): boolean {
  return node.nodeType !== Node.ELEMENT_NODE || !node.hasAttribute(CAPTURE_HIDE_ATTR);
}

/**
 * Rasterises a live DOM node to a PNG.
 *
 * The background is passed explicitly rather than left transparent: the grid's
 * own surfaces are semi-opaque, so a transparent PNG pasted into a dark chat
 * app turns the whole calendar into unreadable dark-on-dark.
 */
export async function captureNodeToPng(
  node: HTMLElement,
  options: { pixelRatio?: number; maxWidth?: number } = {}
): Promise<Blob> {
  const isDark = document.documentElement.classList.contains('dark');
  // Rounded *up* from the real box: a fractional width truncated to an integer
  // is rescaled by the rasteriser, which is what softens text and edges.
  const rect = node.getBoundingClientRect();
  const width = Math.max(node.clientWidth, Math.ceil(rect.width));
  const height = Math.max(node.clientHeight, Math.ceil(rect.height));
  const ratio = options.pixelRatio ?? PIXEL_RATIO;
  const maxWidth = options.maxWidth ?? MAX_OUTPUT_WIDTH;
  const scale = Math.min(ratio, Math.max(1, maxWidth / width));

  const fontEmbedCSS = await primeCaptureFonts(node);

  /*
   * Why the node is scaled in CSS instead of leaning on `pixelRatio`:
   * html-to-image wraps the node in an SVG sized at 1×, then paints that image
   * onto a bigger canvas. An SVG holding HTML is rendered at its own size
   * first, so the "2× / 3×" canvas is just a 1× picture stretched — soft text,
   * however high the ratio. Scaling the clone with a transform makes the SVG
   * itself `scale` times larger, so the browser draws the text at the full size
   * and the canvas copies it pixel for pixel (`pixelRatio: 1`).
   */
  const blob = await toBlob(node, {
    pixelRatio: 1,
    backgroundColor: isDark ? '#020617' : '#ffffff',
    filter: keepInCapture,
    // Passing the cached CSS makes html-to-image skip its own font pass
    // entirely rather than repeat the downloads.
    fontEmbedCSS,
    // The output box, already multiplied; the clone keeps its layout size and
    // is scaled up to fill it.
    width: Math.ceil(width * scale),
    height: Math.ceil(height * scale),
    style: {
      transform: `scale(${scale})`,
      transformOrigin: 'top left',
      width: `${width}px`,
      height: `${height}px`,
    },
  });
  if (!blob) throw new Error('Trình duyệt không tạo được ảnh.');
  return blob;
}

/**
 * Puts a PNG on the clipboard.
 *
 * Kept separate from the capture so a clipboard refusal (Firefox, an insecure
 * origin, a denied permission) can be reported as "copy failed, save instead"
 * rather than as "the screenshot failed".
 */
export async function copyPngToClipboard(blob: Blob): Promise<void> {
  if (typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
    throw new Error('Trình duyệt này không cho phép chép ảnh vào clipboard.');
  }
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
}

/** Hands the PNG to the browser's downloader under a readable file name. */
export function downloadPng(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  // Must be in the document for the click to count in Firefox.
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Revoking immediately can cancel the download in some builds; one turn of
  // the event loop is enough for the browser to have taken the blob.
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** "lich-tuan-18-8-24-8-2026.png" — a file name that says what is inside it. */
export function imageFileName(label: string, prefix = 'lich'): string {
  const slug = label
    .toLowerCase()
    .normalize('NFD')
    // Combining marks, written as escapes: the literal characters are
    // invisible in a source file and get mangled by tooling that reencodes it.
    .replace(/[\u0300-\u036f]/g, '')
    // `đ` carries no combining mark, so NFD leaves it alone.
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${prefix}-${slug || 'life-os'}.png`;
}
