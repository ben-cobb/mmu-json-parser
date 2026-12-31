import parseGridCallouts from "./parseGridCallouts";

function formatMultiline(label, text, indent, isStar = false) {
  const lines = text.split(/\r?\n/);
  return lines.map((line, idx) => {
    if (isStar) {
      return `*${indent}${line}`;
    }
    return idx === 0 ? `${label}: ${line}` : `${indent}${line}`;
  });
}

describe("parseGridCallouts", () => {
  test("formats all three examples from Callout Formatting Website Changes.xlsx", () => {
    const rows = [
      ["WELCOME ALL W1132-AHB PKG 2 (NORTH)", "", "", "", "", "", "", "GRID"],
      ["Work Location Number", "Callout Text", "Note to Crews"],
      [
        "WL 1",
        "REMOVE REC# XP3000\n\nRM: PTP W/ 2PH 8' DDE FIBERGLASS ARM \n        (3) PKR SWITCH \n        3PH STEEL T-HANGER \n        VERSATECH RECLOSER\n        PHASE MARKERS: PH1, PH2, PH3\n        (28') 3-1/0 XXXX (TO WL 202)\n\n*TOP POLE",
        "ADHERE TO EASEMENT",
      ],
      [
        "WL 2",
        'INSTALL NEW REC# XXXXXX\n\nIN: P-96 VAULT + PAD (ACTING AS VAPOR BARRIER)\n       G&W PADMOUNTED VIPER ELECTRONIC RECLOSER\n       (6) 1000 MCM SPLICES\n\nGPS:  33°38\'46.26"N, 84°32\'28.70"W\n\n*VIPER TO INTERCEPT EXISTING 3-1000MCM CABLE\n*SEE SETTINGS SHEET FOR PROGRAMMING INFO\n*NOTE TO CREW: T-BODY, 1/0 ELBOW & 1/0 CABLE ARE USED TO POWER THE PT AT WL 201.55\n\n*SPEC: SUH-21.005\n*SPEC: SUL-30.001',
        "",
      ],
      [
        "WL 3",
        '\nREMOVE T# 7780\n\nRM: PTP W/ 2PH FIBERGLASS BRACKET\n        FIBERGLASS JUMPER PIN\n        1PH STEEL T-HANGER \n        CO, LA \n        25KVA XFMR \n        STREETLIGHT \n        1/0 TRIPLEX \n        3" RISER SHIELD\n\n*TOP POLE',
        "",
      ],
    ];

    const { structured } = parseGridCallouts(rows, formatMultiline);
    expect(structured).toHaveLength(3);

    // Row 3 (WL 1)
    expect(structured[0].rowIndex).toBe(2);
    expect(structured[0].poleCount).toBe("1");
    expect(structured[0].hText).toBe("ADHERE TO EASEMENT");
    expect(structured[0].formattedCallout).toBe(
      [
        '<FNT style="Bold">WL 1',
        "REMOVE REC# XP3000</FNT>",
        "",
        "RM: PTP W/ 2PH 8' DDE FIBERGLASS ARM",
        "        (3) PKR SWITCH",
        "        3PH STEEL T-HANGER",
        "        VERSATECH RECLOSER",
        "        PHASE MARKERS: PH1, PH2, PH3",
        "        (28') 3-1/0 XXXX (TO WL 202)",
        "",
        "*TOP POLE",
      ].join("\n")
    );

    // Row 4 (WL 2 - IN without RM, ampersands, GPS, blank line before *SPEC)
    expect(structured[1].rowIndex).toBe(3);
    expect(structured[1].poleCount).toBe("2");
    expect(structured[1].formattedCallout).toBe(
      [
        '<FNT style="Bold">WL 2',
        "INSTALL NEW REC# XXXXXX</FNT>",
        "",
        "IN: P-96 VAULT + PAD (ACTING AS VAPOR BARRIER)",
        "      G&amp;W PADMOUNTED VIPER ELECTRONIC RECLOSER",
        "      (6) 1000 MCM SPLICES",
        "",
        'GPS:  33°38\'46.26"N, 84°32\'28.70"W',
        "",
        "*VIPER TO INTERCEPT EXISTING 3-1000MCM CABLE",
        "*SEE SETTINGS SHEET FOR PROGRAMMING INFO",
        "*NOTE TO CREW: T-BODY, 1/0 ELBOW &amp; 1/0 CABLE ARE USED TO POWER THE PT AT WL 201.55",
        "",
        "*SPEC: SUH-21.005",
        "*SPEC: SUL-30.001",
      ].join("\n")
    );

    // Row 5 (WL 3 - leading newline before device line)
    expect(structured[2].rowIndex).toBe(4);
    expect(structured[2].poleCount).toBe("3");
    expect(structured[2].formattedCallout).toBe(
      [
        '<FNT style="Bold">WL 3',
        "REMOVE T# 7780</FNT>",
        "",
        "RM: PTP W/ 2PH FIBERGLASS BRACKET",
        "        FIBERGLASS JUMPER PIN",
        "        1PH STEEL T-HANGER",
        "        CO, LA",
        "        25KVA XFMR",
        "        STREETLIGHT",
        "        1/0 TRIPLEX",
        '        3" RISER SHIELD',
        "",
        "*TOP POLE",
      ].join("\n")
    );
  });

  test("does not duplicate WL # when callout already begins with WL #", () => {
    const rows = [
      ["JOB", "", "", "", "", "", "", "GRID"],
      ["WL", "Callout"],
      ["WL 10", "WL 10\nREMOVE REC# 555\n\nRM: SWITCH\n\n*NOTE"],
      ["11", "RM: POLE 40/4"],
    ];

    const { structured } = parseGridCallouts(rows, formatMultiline);
    expect(structured[0].formattedCallout).toBe(
      '<FNT style="Bold">WL 10\nREMOVE REC# 555</FNT>\n\nRM: SWITCH\n\n*NOTE'
    );
    expect(structured[1].formattedCallout).toBe(
      '<FNT style="Bold">WL 11</FNT>\n\nRM: POLE 40/4'
    );
  });

  test("handles RM:/IN:/TX: followed by items on subsequent lines and is idempotent", () => {
    const rows = [
      ["JOB", "", "", "", "", "", "", "GRID"],
      ["WL", "Callout"],
      ["4", "DEVICE #12345\n\nRM:\nITEM A & B\nITEM C\nTX: WIRE 1\nWIRE 2"],
    ];

    const first = parseGridCallouts(rows, formatMultiline);
    expect(first.structured[0].formattedCallout).toBe(
      [
        '<FNT style="Bold">WL 4',
        "DEVICE #12345</FNT>",
        "",
        "RM: ITEM A &amp; B",
        "        ITEM C",
        "TX: WIRE 1",
        "       WIRE 2",
      ].join("\n")
    );

    // Re-parsing already-formatted output produces identical text
    const secondRows = [
      rows[0],
      rows[1],
      ["WL 4", first.structured[0].formattedCallout],
    ];
    const second = parseGridCallouts(secondRows, formatMultiline);
    expect(second.structured[0].formattedCallout).toBe(
      first.structured[0].formattedCallout
    );
  });
});
