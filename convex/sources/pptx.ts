import { decodeXml, readZipEntry, zipEntries } from "./docx";

/**
 * The text of a slide deck (.pptx), one page per slide, with no PowerPoint
 * library. Like a Word file it is a zip of XML parts: each slide is
 * ppt/slides/slideN.xml, its text in runs (a:t) inside paragraphs (a:p).
 * Speaker notes are left out: they are the presenter's, not the slide's.
 */

/** Lines of one slide's XML: one per paragraph, empty ones dropped. Exported for tests. */
export function slideText(xml: string): string {
  const lines: string[] = [];
  let line = "";
  let inText = false;
  for (const m of xml.matchAll(/<(\/?)a:(p|t|br|tab)\b([^>]*?)(\/?)>|([^<]+)/g)) {
    const [, close, tag, , selfClose, text] = m;
    if (text !== undefined) {
      if (inText) line += decodeXml(text);
      continue;
    }
    const opening = close === "";
    if (tag === "t") inText = opening && selfClose === "";
    else if (tag === "br" && opening) line += " ";
    else if (tag === "tab" && opening) line += "\t";
    else if (tag === "p" && (!opening || selfClose === "/")) {
      lines.push(line.replace(/[ \t]+/g, " ").trim());
      line = "";
    }
  }
  if (line.trim() !== "") lines.push(line.trim());
  return lines.filter((l) => l !== "").join("\n");
}

/** A deck's text, slide by slide in slide order. Throws when the file is not a slide deck. */
export async function pptxPages(bytes: Uint8Array): Promise<string[]> {
  const slides = zipEntries(bytes)
    .flatMap((e) => {
      const m = /^ppt\/slides\/slide(\d+)\.xml$/.exec(e.name);
      return m === null ? [] : [{ entry: e, n: Number(m[1]) }];
    })
    .sort((a, b) => a.n - b.n);
  if (slides.length === 0) throw new Error("not a slide deck");
  const decoder = new TextDecoder();
  const pages: string[] = [];
  for (const s of slides) pages.push(slideText(decoder.decode(await readZipEntry(bytes, s.entry))));
  return pages;
}
