import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import * as XLSX from "xlsx";
import App from "./App";

function createXlsxFile(aoa, filename = "test_grid.xlsx", sheetName = "PRE") {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  const buf = XLSX.write(wb, { type: "array", bookType: "xlsx" });
  const file = new File([buf], filename, {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  file.arrayBuffer = () => Promise.resolve(buf);
  return file;
}

test("renders the MMU Parser header", () => {
  render(<App />);
  expect(
    screen.getByRole("heading", { name: /mmu parser/i })
  ).toBeInTheDocument();
});

test("uploads a GRID spreadsheet, formats bold WL header & ampersands, copies preserving tag case, and downloads formatted xlsx", async () => {
  const writeText = jest.fn();
  Object.defineProperty(navigator, "clipboard", {
    value: { writeText },
    configurable: true,
  });

  const createObjectURL = jest.fn(() => "blob:mock-url");
  const revokeObjectURL = jest.fn();
  global.URL.createObjectURL = createObjectURL;
  global.URL.revokeObjectURL = revokeObjectURL;
  const clickSpy = jest
    .spyOn(HTMLAnchorElement.prototype, "click")
    .mockImplementation(() => {});

  render(<App />);

  const gridFile = createXlsxFile([
    ["WELCOME ALL", "", "", "", "", "", "", "GRID"],
    ["Work Location Number", "Callout Text", "Note to Crews"],
    [
      "WL 2",
      "INSTALL NEW REC# XXXXXX\n\nIN: P-96 VAULT\n       G&W PADMOUNTED RECLOSER\n\n*NOTE: ELBOW & CABLE",
      "TREE TRIM",
    ],
  ]);

  const input = screen.getByLabelText(/upload json or excel file/i);
  fireEvent.change(input, { target: { files: [gridFile] } });

  await waitFor(() => {
    expect(
      screen.getByRole("button", { name: /download formatted spreadsheet/i })
    ).toBeInTheDocument();
  });

  expect(screen.getByText(/<FNT style="Bold">WL 2/)).toBeInTheDocument();
  expect(screen.getByText(/G&amp;W PADMOUNTED RECLOSER/)).toBeInTheDocument();
  expect(screen.getByText(/ELBOW &amp; CABLE/)).toBeInTheDocument();

  // Clicking Copy must preserve `<FNT style="Bold">` and `&amp;` casing
  fireEvent.click(screen.getByRole("button", { name: /^copy$/i }));
  expect(writeText).toHaveBeenCalledWith(
    [
      '<FNT style="Bold">WL 2',
      "INSTALL NEW REC# XXXXXX</FNT>",
      "",
      "IN: P-96 VAULT",
      "      G&amp;W PADMOUNTED RECLOSER",
      "",
      "*NOTE: ELBOW &amp; CABLE",
    ].join("\n")
  );

  // Clicking Download Formatted Spreadsheet triggers a Blob download
  fireEvent.click(
    screen.getByRole("button", { name: /download formatted spreadsheet/i })
  );
  expect(createObjectURL).toHaveBeenCalledTimes(1);
  expect(clickSpy).toHaveBeenCalledTimes(1);
  expect(revokeObjectURL).toHaveBeenCalledWith("blob:mock-url");

  clickSpy.mockRestore();
});

test("uploads a GPC spreadsheet with bold WL header and escaped ampersands, and preserves LOC formatting for APC spreadsheets", async () => {
  render(<App />);
  const input = screen.getByLabelText(/upload json or excel file/i);

  // GPC mode
  const gpcFile = createXlsxFile(
    [
      ["LOC", "TAG", "RM", "IN", "TX", "NOTE", "TO CREW", "GPC"],
      ["WL 5", "REC# 500", "G&W SWITCH", "", "", "ELBOW & CABLE", "", ""],
    ],
    "gpc_job.xlsx"
  );
  fireEvent.change(input, { target: { files: [gpcFile] } });

  await waitFor(() => {
    expect(screen.getByText(/<FNT style="Bold">WL 5/)).toBeInTheDocument();
  });
  expect(screen.getByText(/REC# 500<\/FNT>/)).toBeInTheDocument();
  expect(screen.getByText(/RM: G&amp;W SWITCH/)).toBeInTheDocument();
  expect(screen.getByText(/\*ELBOW &amp; CABLE/)).toBeInTheDocument();

  // APC (standard) mode
  const apcFile = createXlsxFile(
    [
      ["LOC", "TAG", "RM", "IN", "TX", "NOTE", "TO CREW", "TO GIS"],
      ["10", "1-234", "POLE & ARM", "", "", "TOP POLE", "", ""],
    ],
    "apc_job.xlsx"
  );
  fireEvent.change(input, { target: { files: [apcFile] } });

  await waitFor(() => {
    expect(screen.getByText(/LOC 10 - POLE TAG# 1-234/)).toBeInTheDocument();
  });
  expect(screen.getByText(/RM: POLE & ARM/)).toBeInTheDocument();
  expect(screen.queryByText(/<FNT style="Bold">/)).not.toBeInTheDocument();
});
