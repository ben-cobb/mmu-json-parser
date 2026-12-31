import * as XLSX from "xlsx";
import {
  buildFormattedWorkbook,
  getFormattedFilename,
} from "./exportFormattedExcel";
import parseGridCallouts from "./parseGridCallouts";

function formatMultiline(label, text, indent) {
  return text
    .split(/\r?\n/)
    .map((line, idx) => (idx === 0 ? `${label}: ${line}` : `${indent}${line}`));
}

describe("exportFormattedExcel", () => {
  test("getFormattedFilename appends _formatted.xlsx cleanly", () => {
    expect(
      getFormattedFilename("Callout Formatting Website Changes.xlsx")
    ).toBe("Callout Formatting Website Changes_formatted.xlsx");
    expect(getFormattedFilename("grid_job.xls")).toBe(
      "grid_job_formatted.xlsx"
    );
    expect(getFormattedFilename("data.csv")).toBe("data_formatted.xlsx");
    expect(getFormattedFilename("")).toBe("formatted_callouts.xlsx");
  });

  test("GRID export updates Column B in place and preserves sheets, headers, and Column C", () => {
    const wb = XLSX.utils.book_new();
    const sheet1 = XLSX.utils.aoa_to_sheet([
      ["WELCOME ALL W1132-AHB PKG 2 (NORTH)", "", "", "", "", "", "", "GRID"],
      ["Work Location Number", "Callout Text", "Note to Crews"],
      ["WL 1", "REMOVE REC# XP3000\n\nRM: G&W SWITCH\n\n*TOP POLE", "TREE TRIM"],
      ["WL 2", "INSTALL NEW REC# 1\n\nIN: VAULT & PAD", ""],
    ]);
    const sheet2 = XLSX.utils.aoa_to_sheet([["Engineering", "GIS"]]);
    XLSX.utils.book_append_sheet(wb, sheet1, "PRE");
    XLSX.utils.book_append_sheet(wb, sheet2, "How to Use");

    const buf = XLSX.write(wb, { type: "array", bookType: "xlsx" });
    const rows = XLSX.utils.sheet_to_json(sheet1, { header: 1 });
    const { structured } = parseGridCallouts(rows, formatMultiline);

    const exportedWb = buildFormattedWorkbook({
      originalBuffer: buf,
      parsedExcelData: structured,
      isGrid: true,
      isGPC: true,
    });

    // Roundtrip through XLSX write + read to verify actual serialized output
    const outBuf = XLSX.write(exportedWb, {
      type: "array",
      bookType: "xlsx",
      compression: true,
    });
    const roundtripWb = XLSX.read(outBuf, { type: "array" });

    expect(roundtripWb.SheetNames).toEqual(["PRE", "How to Use"]);
    const pre = roundtripWb.Sheets["PRE"];
    expect(pre["A1"].v).toBe("WELCOME ALL W1132-AHB PKG 2 (NORTH)");
    expect(pre["H1"].v).toBe("GRID");
    expect(pre["A3"].v).toBe("WL 1");
    expect(pre["B3"].v).toBe(
      '<FNT style="Bold">WL 1\nREMOVE REC# XP3000</FNT>\n\nRM: G&amp;W SWITCH\n\n*TOP POLE'
    );
    expect(pre["C3"].v).toBe("TREE TRIM");
    expect(pre["B4"].v).toBe(
      '<FNT style="Bold">WL 2\nINSTALL NEW REC# 1</FNT>\n\nIN: VAULT &amp; PAD'
    );
  });

  test("non-GRID export prepends a Formatted Callouts sheet and preserves original sheet", () => {
    const wb = XLSX.utils.book_new();
    const origSheet = XLSX.utils.aoa_to_sheet([
      ["LOC", "TAG", "RM", "IN", "TX", "NOTE", "TO CREW", "GPC"],
      ["1", "REC# 10", "G&W SWITCH", "", "", "TOP POLE", "EASEMENT", ""],
    ]);
    XLSX.utils.book_append_sheet(wb, origSheet, "Callouts");
    const buf = XLSX.write(wb, { type: "array", bookType: "xlsx" });

    const exportedWb = buildFormattedWorkbook({
      originalBuffer: buf,
      parsedExcelData: [
        {
          rowIndex: 1,
          rawWlNumber: "1",
          poleCount: "1",
          formattedCallout:
            '<FNT style="Bold">WL 1\nREC# 10</FNT>\n\nRM: G&amp;W SWITCH\n\n*TOP POLE',
          gText: "EASEMENT",
          hText: "",
          njunsNumber: "",
        },
      ],
      isGrid: false,
      isGPC: true,
    });

    expect(exportedWb.SheetNames).toEqual(["Formatted Callouts", "Callouts"]);
    const formattedRows = XLSX.utils.sheet_to_json(
      exportedWb.Sheets["Formatted Callouts"],
      { header: 1 }
    );
    expect(formattedRows[0]).toEqual([
      "Work Location Number",
      "Formatted Callout Text",
      "Note To Crew",
    ]);
    expect(formattedRows[1]).toEqual([
      "1",
      '<FNT style="Bold">WL 1\nREC# 10</FNT>\n\nRM: G&amp;W SWITCH\n\n*TOP POLE',
      "EASEMENT",
    ]);
  });
});
