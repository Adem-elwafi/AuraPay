import { describe, expect, it } from "vitest";
import { buildCsv, csvCell } from "../csv";

describe("csvCell", () => {
  it.each(["=1+1", "+1", "-1", "@SUM(A1)", "\tx", "\rx"])("neutralizes the formula prefix in %j", (value) => {
    expect(csvCell(value)).toBe(`"'${value}"`);
  });

  it("leaves safe text unprefixed", () => {
    expect(csvCell("Coffee = good")).toBe('"Coffee = good"');
  });

  it("doubles quotes and keeps delimiters and line breaks inside the field", () => {
    expect(csvCell('a "b", c;\nd')).toBe('"a ""b"", c;\nd"');
  });

  it("neutralizes before quoting", () => {
    expect(csvCell('=HYPERLINK("x")')).toBe('"\'=HYPERLINK(""x"")"');
  });

  it("writes null and undefined as empty fields", () => {
    expect(csvCell(null)).toBe('""');
    expect(csvCell(undefined)).toBe('""');
  });

  it("stringifies other values and keeps negative numbers numeric", () => {
    expect(csvCell(-15.5)).toBe('"-15.5"');
    expect(csvCell(0)).toBe('"0"');
    expect(csvCell(false)).toBe('"false"');
  });
});

describe("buildCsv", () => {
  it("joins headers and rows with commas and CRLF", () => {
    expect(buildCsv(["A", "B"], [[1, "x"], [2, null]])).toBe('"A","B"\r\n"1","x"\r\n"2",""');
  });

  it("accepts another delimiter and protects headers too", () => {
    expect(buildCsv(["=A", "B"], [["1;2", 3]], ";")).toBe('"\'=A";"B"\r\n"1;2";"3"');
  });

  it("returns only the header line when there are no rows", () => {
    expect(buildCsv(["A"], [])).toBe('"A"');
  });
});
