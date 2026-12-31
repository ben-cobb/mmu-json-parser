import {
  buildBoldWlHeader,
  escapeAmpersands,
  formatGpcCallout,
  formatLocCallout,
  formatWlLabel,
  normalizeWlNumber,
  toUpperCasePreservingMarkup,
} from "./calloutFormatting";

describe("calloutFormatting", () => {
  test("escapeAmpersands escapes raw ampersands without double-escaping", () => {
    expect(escapeAmpersands("G&W PADMOUNTED")).toBe("G&amp;W PADMOUNTED");
    expect(escapeAmpersands("1/0 ELBOW & 1/0 CABLE")).toBe(
      "1/0 ELBOW &amp; 1/0 CABLE"
    );
    expect(escapeAmpersands("G&amp;W & AT&T")).toBe("G&amp;W &amp; AT&amp;T");
    expect(escapeAmpersands("G&AMP;W")).toBe("G&amp;W");
  });

  test("toUpperCasePreservingMarkup uppercases text while keeping ArcGIS tags and entities valid", () => {
    const input =
      '<FNT style="Bold">WL 2\ninstall new rec# xxxxxx</FNT>\n\nin: g&amp;w recloser';
    expect(toUpperCasePreservingMarkup(input)).toBe(
      '<FNT style="Bold">WL 2\nINSTALL NEW REC# XXXXXX</FNT>\n\nIN: G&amp;W RECLOSER'
    );
  });

  test("normalizeWlNumber and formatWlLabel avoid duplicate WL prefixes", () => {
    expect(normalizeWlNumber("WL 1")).toBe("1");
    expect(normalizeWlNumber("1")).toBe("1");
    expect(normalizeWlNumber("WL1")).toBe("1");
    expect(normalizeWlNumber("WL# 201.55")).toBe("201.55");
    expect(formatWlLabel("WL 1")).toBe("WL 1");
    expect(formatWlLabel("1")).toBe("WL 1");
    expect(formatWlLabel("wl 3")).toBe("WL 3");
    expect(formatWlLabel("")).toBe("");
  });

  test("buildBoldWlHeader inserts WL # when missing and preserves existing WL #", () => {
    expect(buildBoldWlHeader("WL 1", ["REMOVE REC# XP3000"])).toBe(
      '<FNT style="Bold">WL 1\nREMOVE REC# XP3000</FNT>'
    );

    expect(buildBoldWlHeader("1", ["WL 1", "REMOVE REC# XP3000"])).toBe(
      '<FNT style="Bold">WL 1\nREMOVE REC# XP3000</FNT>'
    );

    expect(buildBoldWlHeader("WL 4", ["WL 4 - REMOVE REC# 9999"])).toBe(
      '<FNT style="Bold">WL 4 - REMOVE REC# 9999</FNT>'
    );

    expect(buildBoldWlHeader("5", [])).toBe('<FNT style="Bold">WL 5</FNT>');

    // Idempotent when already wrapped
    expect(
      buildBoldWlHeader("WL 1", [
        '<FNT style="Bold">WL 1\nREMOVE REC# XP3000</FNT>',
      ])
    ).toBe('<FNT style="Bold">WL 1\nREMOVE REC# XP3000</FNT>');

    // Escapes ampersands inside bold header too
    expect(buildBoldWlHeader("2", ["REPLACE SW & REC# 10"])).toBe(
      '<FNT style="Bold">WL 2\nREPLACE SW &amp; REC# 10</FNT>'
    );
  });

  test("formatGpcCallout combines bold header and ampersand-escaped body", () => {
    expect(
      formatGpcCallout({
        wlNumber: "WL 2",
        headerLines: ["install new rec# xxxxxx"],
        bodyText: "in: g&w recloser\n\n*note: elbow & cable",
      })
    ).toBe(
      '<FNT style="Bold">WL 2\nINSTALL NEW REC# XXXXXX</FNT>\n\nIN: G&amp;W RECLOSER\n\n*NOTE: ELBOW &amp; CABLE'
    );
  });

  test("formatLocCallout preserves standard APC LOC formatting", () => {
    expect(
      formatLocCallout({
        poleCount: "10",
        poleTag: "POLE TAG# 1-234",
        bodyText: "RM: POLE & ARM",
      })
    ).toBe("LOC 10 - POLE TAG# 1-234\n\nRM: POLE & ARM");
  });
});
