import { parseExcerpt } from "@/lib/search-excerpt";

/**
 * Renders a ts_headline excerpt as text nodes with <mark> highlights.
 * Never uses dangerouslySetInnerHTML: excerpt content is user-controlled
 * and ts_headline does not escape HTML (see lib/search-excerpt.ts).
 */
export function SearchExcerpt({ excerpt }: { excerpt: string }) {
  return (
    <span>
      {parseExcerpt(excerpt).map((segment, i) =>
        segment.highlighted ? (
          <mark key={i}>{segment.text}</mark>
        ) : (
          <span key={i}>{segment.text}</span>
        ),
      )}
    </span>
  );
}
