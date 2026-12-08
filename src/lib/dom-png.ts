/**
 * Draws a piece of the page as a PNG, with no library: the element is copied into an SVG picture (foreignObject) together with the
 * page's own rules for the classes it uses, drawn on a canvas at `scale`, and read back. Used for the widget's pictures of the day
 * clock (src/lib/widget-render.tsx). Canvas elements inside it are copied as pictures first. Returns base64 (no prefix), or null when
 * the web view refuses (a tainted canvas): the widget then draws its plain sky, never a blank.
 */
const XHTML = "http://www.w3.org/1999/xhtml";

/** The page's rules that the picture needs: the day clock's and the box's classes, and the colour variables they read. */
function pageCss(keep: RegExp): string {
  const out: string[] = [];
  const take = (rules: CSSRuleList) => {
    for (const r of Array.from(rules)) {
      if (r instanceof CSSMediaRule) {
        // dark and reduced-motion queries are kept as they are: the picture is made in the same web view
        const inner: string[] = [];
        for (const x of Array.from(r.cssRules)) if (keep.test(x.cssText)) inner.push(x.cssText);
        if (inner.length) out.push(`@media ${r.conditionText}{${inner.join("")}}`);
      } else if (keep.test(r.cssText)) out.push(r.cssText);
    }
  };
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      take(sheet.cssRules);
    } catch {
      // a sheet from another site cannot be read; the day clock's own are ours
    }
  }
  return out.join("\n");
}

/** Copies the element, turning each canvas into a still picture and each form control's state into attributes. */
function copyOf(el: HTMLElement): HTMLElement {
  const clone = el.cloneNode(true) as HTMLElement;
  const from = el.querySelectorAll("canvas");
  const to = clone.querySelectorAll("canvas");
  from.forEach((c, i) => {
    try {
      const img = document.createElement("img");
      img.setAttribute("src", c.toDataURL("image/png"));
      img.setAttribute("class", c.getAttribute("class") ?? "");
      img.setAttribute("style", c.getAttribute("style") ?? "");
      img.setAttribute("width", String(c.width));
      img.setAttribute("height", String(c.height));
      to[i].replaceWith(img);
    } catch {
      to[i].remove();
    }
  });
  // A copy does not keep how far a box was scrolled (the day clock's line is a scrolled track): move what is inside it by the same amount
  const all = el.querySelectorAll<HTMLElement>("*");
  const copies = clone.querySelectorAll<HTMLElement>("*");
  all.forEach((o, i) => {
    if (!o.scrollLeft && !o.scrollTop) return;
    for (const child of Array.from(copies[i].children) as HTMLElement[]) child.style.translate = `${-o.scrollLeft}px ${-o.scrollTop}px`;
  });
  return clone;
}

export async function elementToPng(el: HTMLElement, width: number, height: number, scale: number, keep: RegExp): Promise<string | null> {
  try {
    const clone = copyOf(el);
    clone.setAttribute("xmlns", XHTML);
    const css = pageCss(keep).replace(/\]\]>/g, "] ]>"); // CSS can hold & and <: it goes in as text, not markup
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width * scale}" height="${height * scale}" viewBox="0 0 ${width} ${height}">` +
      `<foreignObject x="0" y="0" width="${width}" height="${height}"><div xmlns="${XHTML}" style="width:${width}px;height:${height}px;overflow:hidden">` +
      `<style><![CDATA[${css}\n*,*::before,*::after{animation:none!important;transition:none!important}]]></style>${new XMLSerializer().serializeToString(clone)}</div></foreignObject></svg>`;
    const img = new Image();
    img.decoding = "sync";
    await new Promise<void>((ok, no) => {
      img.onload = () => ok();
      img.onerror = () => no(new Error("picture not drawn"));
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    });
    const canvas = document.createElement("canvas");
    canvas.width = width * scale;
    canvas.height = height * scale;
    const g = canvas.getContext("2d");
    if (!g) return null;
    g.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/png").replace(/^data:image\/png;base64,/, "");
  } catch (e) {
    // why it failed, for a person debugging a phone (nothing is logged or sent)
    (window as unknown as { __domPngError?: string }).__domPngError = e instanceof Error ? `${e.name}: ${e.message}` : String(e);
    return null;
  }
}
