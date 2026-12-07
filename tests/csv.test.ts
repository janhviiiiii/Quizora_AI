import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { safeFileName, toCsv } from "@/lib/csv";

describe("toCsv", () => {
  test("joins rows with CRLF and leaves empty cells blank", () => {
    assert.equal(toCsv(["Name", "Score"], [["Asha", 9], ["Ravi", null]]), "Name,Score\r\nAsha,9\r\nRavi,");
  });

  test("quotes commas, quotes and line breaks", () => {
    assert.equal(toCsv(["Q"], [['Say "hi", then\nleave']]), 'Q\r\n"Say ""hi"", then\nleave"');
  });

  test("neutralises spreadsheet formulas in text cells", () => {
    assert.equal(toCsv(["Name"], [["=HYPERLINK(1)"], ["@cmd"], ["+1"]]), "Name\r\n'=HYPERLINK(1)\r\n'@cmd\r\n'+1");
  });

  test("keeps negative numbers as numbers", () => {
    assert.equal(toCsv(["n"], [[-5]]), "n\r\n-5");
  });
});

describe("safeFileName", () => {
  test("strips unsafe characters and falls back to 'results'", () => {
    assert.equal(safeFileName("Biology: Cells / Unit 1"), "Biology-Cells-Unit-1");
    assert.equal(safeFileName("///"), "results");
    assert.equal(safeFileName("a".repeat(80)).length, 60);
  });
});
