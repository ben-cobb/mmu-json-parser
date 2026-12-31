import * as XLSX from "xlsx";
import { formatWlLabel } from "./calloutFormatting";

/**
 * Trims over-expanded `!cols` arrays (SheetJS expands `<col min="6" max="16384"/>`
 * into 16k entries when `cellStyles: true` is used, bloating output size).
 */
function trimColumnMetadata(sheet) {
  if (!sheet || !sheet["!cols"] || !sheet["!ref"]) return;
  const range = XLSX.utils.decode_range(sheet["!ref"]);
  const maxColCount = range.e.c + 1;
  if (sheet["!cols"].length > maxColCount) {
    sheet["!cols"] = sheet["!cols"].slice(0, maxColCount);
  }
}

/**
 * Ensures the sheet's `!ref` range covers the target row and column.
 */
function expandRangeIfNeeded(sheet, rowIndex, colIndex) {
  if (!sheet["!ref"]) {
    sheet["!ref"] = XLSX.utils.encode_range({
      s: { r: rowIndex, c: colIndex },
      e: { r: rowIndex, c: colIndex },
    });
    return;
  }
  const range = XLSX.utils.decode_range(sheet["!ref"]);
  if (rowIndex < range.s.r) range.s.r = rowIndex;
  if (colIndex < range.s.c) range.s.c = colIndex;
  if (rowIndex > range.e.r) range.e.r = rowIndex;
  if (colIndex > range.e.c) range.e.c = colIndex;
  sheet["!ref"] = XLSX.utils.encode_range(range);
}

/**
 * Builds a newly formatted copy of the uploaded Excel workbook:
 * - For GRID spreadsheets, preserves the workbook and writes each formatted
 *   callout back into Column B on its corresponding row in the first sheet.
 * - For standard (GPC / APC) multi-column spreadsheets, preserves all original
 *   sheets and prepends a `Formatted Callouts` sheet with the formatted output.
 */
export function buildFormattedWorkbook({
  originalBuffer,
  parsedExcelData = [],
  isGrid = false,
  isGPC = false,
}) {
  const wb = originalBuffer
    ? XLSX.read(originalBuffer, { type: "array", cellStyles: true })
    : XLSX.utils.book_new();

  for (const sheetName of wb.SheetNames) {
    trimColumnMetadata(wb.Sheets[sheetName]);
  }

  if (isGrid && wb.SheetNames.length > 0) {
    const firstSheetName = wb.SheetNames[0];
    const sheet = wb.Sheets[firstSheetName];

    parsedExcelData.forEach((item, idx) => {
      const targetRow =
        typeof item.rowIndex === "number" ? item.rowIndex : idx + 2;
      const cellAddress = XLSX.utils.encode_cell({ r: targetRow, c: 1 });
      sheet[cellAddress] = {
        t: "s",
        v: item.formattedCallout || "",
      };
      expandRangeIfNeeded(sheet, targetRow, 1);
    });

    if (!sheet["!cols"]) {
      sheet["!cols"] = [];
    }
    const existingColB = sheet["!cols"][1];
    if (!existingColB || (existingColB.wch && existingColB.wch < 55)) {
      sheet["!cols"][1] = { ...(existingColB || {}), wch: 60 };
    }

    trimColumnMetadata(sheet);
    return wb;
  }

  const hasNoteToCrew = parsedExcelData.some((item) => item.gText?.trim());
  const hasLocationNotes = parsedExcelData.some((item) => item.hText?.trim());
  const hasNjuns = parsedExcelData.some((item) => item.njunsNumber?.trim());

  const headers = [
    isGPC ? "Work Location Number" : "Loc Number",
    "Formatted Callout Text",
  ];
  if (hasNoteToCrew) headers.push("Note To Crew");
  if (hasLocationNotes) headers.push("Notes About Location");
  if (hasNjuns) headers.push("NJUNS#");

  const aoa = [headers];
  parsedExcelData.forEach((item) => {
    const locationLabel = isGPC
      ? item.rawWlNumber || formatWlLabel(item.poleCount)
      : item.poleCount;
    const row = [locationLabel, item.formattedCallout || ""];
    if (hasNoteToCrew) {
      row.push(item.gText ? item.gText.toUpperCase() : "");
    }
    if (hasLocationNotes) {
      row.push(item.hText || "");
    }
    if (hasNjuns) {
      row.push(
        item.njunsNumber?.trim()
          ? `NJUNS# ${item.njunsNumber.trim().toUpperCase()}`
          : ""
      );
    }
    aoa.push(row);
  });

  const formattedSheet = XLSX.utils.aoa_to_sheet(aoa);
  const cols = [{ wch: 22 }, { wch: 65 }];
  if (hasNoteToCrew) cols.push({ wch: 30 });
  if (hasLocationNotes) cols.push({ wch: 30 });
  if (hasNjuns) cols.push({ wch: 18 });
  formattedSheet["!cols"] = cols;

  const formattedSheetName = "Formatted Callouts";
  const existingIdx = wb.SheetNames.indexOf(formattedSheetName);
  if (existingIdx !== -1) {
    wb.SheetNames.splice(existingIdx, 1);
  }
  wb.SheetNames.unshift(formattedSheetName);
  wb.Sheets[formattedSheetName] = formattedSheet;

  return wb;
}

/**
 * Generates the download filename (e.g. `my-job.xlsx` -> `my-job_formatted.xlsx`).
 */
export function getFormattedFilename(originalFilename) {
  const trimmed = (originalFilename || "").trim();
  if (!trimmed) return "formatted_callouts.xlsx";
  const baseName = trimmed.replace(/\.(xlsx|xls|csv)$/i, "");
  return `${baseName}_formatted.xlsx`;
}

/**
 * Serializes a workbook and triggers a browser file download.
 */
export function downloadFormattedWorkbook(workbook, filename) {
  const xlsxData = XLSX.write(workbook, {
    bookType: "xlsx",
    type: "array",
    compression: true,
  });
  const blob = new Blob([xlsxData], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
