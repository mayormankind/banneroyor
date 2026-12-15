import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SearchExcerpt } from "@/components/search-excerpt";
import {
  EXCERPT_START,
  EXCERPT_STOP,
  parseExcerpt,
  stripExcerptMarkers,
} from "./search-excerpt";

const S = EXCERPT_START;
const E = EXCERPT_STOP;

describe("parseExcerpt", () => {
  it("parses sentinel-delimited highlights from migration 0013", () => {
    expect(parseExcerpt(`we chose ${S}pagination${E} today`)).toEqual([
      { text: "we chose ", highlighted: false },
      { text: "pagination", highlighted: true },
      { text: " today", highlighted: false },
    ]);
  });

  it("parses legacy <mark> highlights from before migration 0013", () => {
    expect(parseExcerpt("we chose <mark>pagination</mark> today")).toEqual([
      { text: "we chose ", highlighted: false },
      { text: "pagination", highlighted: true },
      { text: " today", highlighted: false },
    ]);
  });

  it("keeps HTML in the source text as literal text", () => {
    const excerpt = `<script>alert(1)</script> ${S}decision${E}`;
    expect(parseExcerpt(excerpt)).toEqual([
      { text: "<script>alert(1)</script> ", highlighted: false },
      { text: "decision", highlighted: true },
    ]);
  });

  it("handles plain excerpts and unbalanced delimiters", () => {
    expect(parseExcerpt("no highlights")).toEqual([
      { text: "no highlights", highlighted: false },
    ]);
    expect(parseExcerpt(`${S}open ended`)).toEqual([
      { text: "open ended", highlighted: true },
    ]);
    expect(parseExcerpt("")).toEqual([]);
  });
});

describe("stripExcerptMarkers", () => {
  it("removes delimiters but keeps content, including literal HTML", () => {
    expect(stripExcerptMarkers(`a ${S}<b>bold</b>${E} claim`)).toBe(
      "a <b>bold</b> claim",
    );
    expect(stripExcerptMarkers("a <mark>bold</mark> claim")).toBe(
      "a bold claim",
    );
  });
});

describe("SearchExcerpt rendering", () => {
  it("renders stored HTML as text, never as elements (XSS regression)", () => {
    const excerpt =
      `<img src=x onerror="alert(1)"> <script>alert(2)</script> ` +
      `${S}decision${E}`;
    const { container } = render(<SearchExcerpt excerpt={excerpt} />);
    expect(container.querySelector("img")).toBeNull();
    expect(container.querySelector("script")).toBeNull();
    expect(container.textContent).toContain(
      '<img src=x onerror="alert(1)"> <script>alert(2)</script> decision',
    );
    const marks = container.querySelectorAll("mark");
    expect(marks).toHaveLength(1);
    expect(marks[0].textContent).toBe("decision");
  });

  it("renders legacy excerpts safely too", () => {
    const { container } = render(
      <SearchExcerpt excerpt={'<b onmouseover="x()">hi</b> <mark>there</mark>'} />,
    );
    expect(container.querySelector("b")).toBeNull();
    expect(container.querySelector("mark")?.textContent).toBe("there");
    expect(container.textContent).toContain('<b onmouseover="x()">hi</b> there');
  });
});
