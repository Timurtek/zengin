/** Saves part of a page as a picture: what is on screen, redrawn as plain SVG with the colors filled in. */

const SVG = "http://www.w3.org/2000/svg";
const DRAWN = ["fill", "fill-opacity", "stroke", "stroke-width", "stroke-dasharray", "stroke-linecap", "stroke-linejoin", "stroke-opacity", "opacity", "stop-color", "stop-opacity", "paint-order", "vector-effect"];

interface Words { text: string; x: number; y: number; font: string; size: number; weight: string; spacing: number; width: number; fill: string; halo: string; haloWidth: number }
export interface Picture { svg: SVGSVGElement; words: Words[]; width: number; height: number }

let pen: CanvasRenderingContext2D | null = null;
/** Mixed colors come back from the browser in a form many drawing programs cannot read. */
function plain(color: string): string {
  if (!/^(color|oklab|oklch|lab|lch)\(/.test(color)) return color;
  pen ??= Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true });
  if (!pen) return color;
  pen.clearRect(0, 0, 1, 1);
  pen.fillStyle = color;
  pen.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = pen.getImageData(0, 0, 1, 1).data;
  return `rgba(${r}, ${g}, ${b}, ${Number((a! / 255).toFixed(3))})`;
}

const clear = (color: string): boolean => color === "transparent" || /,\s*0\)$/.test(color);

function shape(name: string, attributes: Record<string, string | number>): SVGElement {
  const el = document.createElementNS(SVG, name);
  for (const [k, v] of Object.entries(attributes)) el.setAttribute(k, String(v));
  return el;
}

/**
 * Everything visible in `root`, with a caption under it: a picture leaves the page, so it has to say which days it
 * shows. Parts marked `data-picture="skip"`, and what only assistive tech reads, stay out.
 */
export function takePicture(root: HTMLElement, caption = "", pad = 24): Picture {
  // The content, without the root's own padding.
  const boxes = [...root.children].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
  const edge = (pick: (r: DOMRect) => number, of: (...n: number[]) => number): number => of(...boxes.map(pick));
  const [left, top, right, bottom] = [edge((r) => r.left, Math.min), edge((r) => r.top, Math.min), edge((r) => r.right, Math.max), edge((r) => r.bottom, Math.max)];
  const [dx, dy] = [pad - left, pad - top];
  const [width, height] = [Math.ceil(right - left + pad * 2), Math.ceil(bottom - top + pad * 2 + (caption ? 28 : 0))];
  const svg = shape("svg", { xmlns: SVG, width, height, viewBox: `0 0 ${width} ${height}` }) as SVGSVGElement;
  const words: Words[] = [];
  let ground = "";
  for (let el: Element | null = root; el && !ground; el = el.parentElement) {
    const c = plain(getComputedStyle(el).backgroundColor);
    if (!clear(c)) ground = c;
  }
  svg.append(shape("rect", { width, height, fill: ground || "#fff" }));

  const say = (text: string, x: number, y: number, css: CSSStyleDeclaration, fill: string, length: number, halo = false, scale = 1): void =>
    void words.push({ text, x, y, font: css.fontFamily, size: parseFloat(css.fontSize) * scale, weight: css.fontWeight, spacing: (parseFloat(css.letterSpacing) || 0) * scale, width: length, fill: plain(fill), halo: halo ? plain(css.stroke) : "none", haloWidth: halo ? (parseFloat(css.strokeWidth) || 0) * scale : 0 });

  const drawing = (source: SVGSVGElement): void => {
    const box = source.getBoundingClientRect();
    const copy = source.cloneNode(true) as SVGSVGElement;
    const [from, to] = [[...source.querySelectorAll<SVGElement>("*")], [...copy.querySelectorAll<SVGElement>("*")]];
    // Children come after their parents, so what is inside something hidden is hidden too.
    const gone = new Set<Element>();
    from.forEach((el, i) => {
      const [css, out] = [getComputedStyle(el), to[i]!];
      if (gone.has(el.parentElement!) || css.display === "none" || css.visibility === "hidden" || (css.opacity === "0" && !el.closest("defs"))) {
        gone.add(el);
        return out.setAttribute("data-gone", "");
      }
      for (const p of DRAWN) {
        const v = css.getPropertyValue(p);
        if (v) out.setAttribute(p, plain(v));
      }
      if (css.transform !== "none" && !el.hasAttribute("transform")) out.setAttribute("transform", css.transform);
      out.removeAttribute("class");
      out.removeAttribute("style");
      if (el instanceof SVGTextElement && el.textContent) {
        const m = el.getScreenCTM();
        if (!m) return;
        const at = new DOMPoint(el.getStartPositionOfChar(0).x, el.getStartPositionOfChar(0).y).matrixTransform(m);
        say(el.textContent, at.x + dx, at.y + dy, css, css.fill, el.getComputedTextLength() * m.a, css.stroke !== "none", m.a);
      }
    });
    copy.querySelectorAll("[data-gone], text").forEach((el) => el.remove());
    copy.removeAttribute("class");
    for (const [k, v] of Object.entries({ x: box.left + dx, y: box.top + dy, width: box.width, height: box.height, color: plain(getComputedStyle(source).color), overflow: "visible" })) copy.setAttribute(k, String(v));
    // An icon draws with its own colors; they sit on the element that is being copied.
    for (const p of ["fill", "stroke", "stroke-width"]) copy.setAttribute(p, plain(getComputedStyle(source).getPropertyValue(p)));
    const turned = getComputedStyle(source).transform;
    if (turned === "none") return void svg.append(copy);
    const [cx, cy] = [box.left + dx + box.width / 2, box.top + dy + box.height / 2];
    const g = shape("g", { transform: `translate(${cx} ${cy}) ${turned} translate(${-cx} ${-cy})` });
    g.append(copy);
    svg.append(g);
  };

  const walk = (el: Element, above = 1): void => {
    const css = getComputedStyle(el);
    if (css.display === "none" || css.visibility === "hidden" || css.opacity === "0" || el.matches(".z-sr-only, [data-picture='skip']")) return;
    if (el instanceof SVGSVGElement) return drawing(el);
    const opacity = above * Number(css.opacity);
    const box = el.getBoundingClientRect();
    const fill = plain(css.backgroundColor);
    if (el !== root && !clear(fill) && box.width > 0) svg.append(shape("rect", { x: box.left + dx, y: box.top + dy, width: box.width, height: box.height, rx: Math.min(parseFloat(css.borderTopLeftRadius) || 0, box.height / 2), fill, opacity }));
    if (parseFloat(css.borderBottomWidth) > 0 && css.borderBottomStyle !== "none") svg.append(shape("rect", { x: box.left + dx, y: box.bottom + dy - 1, width: box.width, height: 1, fill: plain(css.borderBottomColor) }));
    for (const node of el.childNodes) {
      if (node instanceof Element) walk(node, opacity);
      else if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) lines(node as Text, css);
    }
  };

  /** One entry for each line the browser broke the text into. */
  const lines = (node: Text, css: CSSStyleDeclaration): void => {
    const range = document.createRange();
    let line: { text: string; left: number; right: number; top: number; bottom: number } | null = null;
    const done = (): void => {
      if (line?.text.trim()) say(line.text.trim(), line.left + dx, line.bottom + dy - (line.bottom - line.top - parseFloat(css.fontSize) * 0.72) / 2, css, css.color, line.right - line.left);
    };
    for (const m of node.data.matchAll(/\S+\s*/g)) {
      range.setStart(node, m.index);
      range.setEnd(node, m.index + m[0].trimEnd().length);
      const r = range.getBoundingClientRect();
      if (!r.width) continue;
      if (line && Math.abs(r.top - line.top) < 2) Object.assign(line, { text: line.text + m[0].replace(/\s+/g, " "), right: r.right });
      else {
        done();
        line = { text: m[0].replace(/\s+/g, " "), left: r.left, right: r.right, top: r.top, bottom: r.bottom };
      }
    }
    done();
  };
  walk(root);
  if (caption) {
    const css = getComputedStyle(root);
    words.push({ text: caption, x: pad, y: height - pad, font: css.fontFamily, size: 12, weight: "400", spacing: 0, width: 0, fill: plain(css.color), halo: "none", haloWidth: 0 });
  }
  return { svg, words, width, height };
}

export function toSvg({ svg, words }: Picture): Blob {
  const out = svg.cloneNode(true) as SVGSVGElement;
  for (const w of words) {
    const t = shape("text", { x: w.x, y: w.y, "font-family": w.font, "font-size": w.size, "font-weight": w.weight, fill: w.fill, ...(w.width ? { textLength: w.width } : w.spacing ? { "letter-spacing": w.spacing } : {}), ...(w.halo !== "none" ? { stroke: w.halo, "stroke-width": w.haloWidth, "paint-order": "stroke", "stroke-linejoin": "round" } : {}) });
    t.textContent = w.text;
    out.append(t);
  }
  return new Blob([new XMLSerializer().serializeToString(out)], { type: "image/svg+xml" });
}

/** The words are written onto the canvas itself: a picture inside a picture cannot use the page's fonts. */
export async function toPng(p: Picture, scale = 2): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(p.svg)], { type: "image/svg+xml" }));
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: p.width * scale, height: p.height * scale });
    const c = canvas.getContext("2d")!;
    c.scale(scale, scale);
    c.drawImage(image, 0, 0, p.width, p.height);
    c.lineJoin = "round";
    for (const w of p.words) {
      c.font = `${w.weight} ${w.size}px ${w.font}`;
      // A canvas has no even-width digits, so each line is spread to the width it had on the page.
      if ("letterSpacing" in c) {
        c.letterSpacing = "0px";
        c.letterSpacing = `${w.width && w.text.length > 1 ? (w.width - c.measureText(w.text).width) / w.text.length : w.spacing}px`;
      }
      if (w.halo !== "none") {
        c.strokeStyle = w.halo;
        c.lineWidth = w.haloWidth;
        c.strokeText(w.text, w.x, w.y);
      }
      c.fillStyle = w.fill;
      c.fillText(w.text, w.x, w.y);
    }
    return await new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error("The picture could not be made."))), "image/png"));
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function save(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement("a"), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
