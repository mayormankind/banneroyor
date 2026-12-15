/**
 * Search excerpts come from Postgres ts_headline over user-controlled text
 * (meeting titles, descriptions, transcripts, report content). ts_headline
 * does NOT escape HTML in the source text, so an excerpt must never be
 * injected as HTML — a title like `<img onerror=...>` would otherwise run
 * in the viewer's browser (stored XSS).
 *
 * Migration 0013 makes ts_headline delimit matches with the control
 * characters U+0001 / U+0002 instead of <mark> tags. This parser turns an
 * excerpt into plain-text segments so React can render the text nodes and
 * only the <mark> elements we create ourselves. It also understands the
 * legacy <mark>...</mark> delimiters returned before 0013 is applied;
 * either way, every other character — including any HTML in the source —
 * is treated as literal text.
 */

export const EXCERPT_START = "\u0001";
export const EXCERPT_STOP = "\u0002";

export interface ExcerptSegment {
  text: string;
  highlighted: boolean;
}

const LEGACY_MARK = /<mark>([\s\S]*?)<\/mark>/g;

export function parseExcerpt(excerpt: string): ExcerptSegment[] {
  const segments: ExcerptSegment[] = [];
  const push = (text: string, highlighted: boolean) => {
    if (text) segments.push({ text, highlighted });
  };

  if (excerpt.includes(EXCERPT_START) || excerpt.includes(EXCERPT_STOP)) {
    let highlighted = false;
    let buffer = "";
    for (const ch of excerpt) {
      if (ch === EXCERPT_START || ch === EXCERPT_STOP) {
        push(buffer, highlighted);
        buffer = "";
        highlighted = ch === EXCERPT_START;
      } else {
        buffer += ch;
      }
    }
    push(buffer, highlighted);
    return segments;
  }

  let lastIndex = 0;
  for (const match of excerpt.matchAll(LEGACY_MARK)) {
    push(excerpt.slice(lastIndex, match.index), false);
    push(match[1], true);
    lastIndex = match.index + match[0].length;
  }
  push(excerpt.slice(lastIndex), false);
  return segments;
}

/** Excerpt as plain text (highlight delimiters removed, content kept). */
export function stripExcerptMarkers(excerpt: string): string {
  return parseExcerpt(excerpt)
    .map((s) => s.text)
    .join("");
}
