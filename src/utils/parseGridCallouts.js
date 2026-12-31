import {
  escapeAmpersands,
  formatGpcCallout,
  normalizeWlNumber,
  stripFntTags,
  toUpperCasePreservingMarkup,
} from "./calloutFormatting";

const BODY_MARKER_REGEX = /^(?:(?:RM|IN|TX|GPS)\s*:|\*)/i;

const parseGridCallouts = (rows, formatMultiline) => {
  if (typeof formatMultiline !== "function") {
    throw new Error("formatMultiline must be passed into parseGridCallouts");
  }

  const structured = [];
  const outputLines = [];

  for (let i = 2; i < rows.length; i++) {
    const colA = rows[i]?.[0]; // WL number (Column A)
    const colB = rows[i]?.[1]; // Callout text (Column B)
    const colC = rows[i]?.[2]; // Note to Tech → hText

    if (colB === undefined || colB === null || !colB.toString().trim()) {
      continue;
    }

    const rawWlNumber = colA?.toString().trim() || "";
    const raw = stripFntTags(colB.toString().replace(/\r/g, ""));
    const noteToTech = colC?.toString().trim() || "";

    // -------------------------------
    // SPLIT HEADER (pre-body) + BODY
    // -------------------------------
    const rawLines = raw.split("\n");
    const firstBodyIndex = rawLines.findIndex((line) =>
      BODY_MARKER_REGEX.test(line.trim())
    );

    let headerRawLines = [];
    let bodyLines = [];

    if (firstBodyIndex !== -1) {
      headerRawLines = rawLines.slice(0, firstBodyIndex);
      bodyLines = rawLines.slice(firstBodyIndex);
    } else {
      // No explicit RM:/IN:/TX:/GPS:/* marker: treat first non-empty block as header
      const firstNonEmpty = rawLines.findIndex((line) => line.trim() !== "");
      if (firstNonEmpty !== -1) {
        let headerEnd = rawLines.length;
        for (let idx = firstNonEmpty; idx < rawLines.length; idx++) {
          if (rawLines[idx].trim() === "") {
            headerEnd = idx;
            break;
          }
        }
        headerRawLines = rawLines.slice(firstNonEmpty, headerEnd);
        bodyLines = rawLines.slice(headerEnd);
      }
    }

    const headerLines = headerRawLines.map((l) => l.trim()).filter(Boolean);

    // -------------------------------
    // PARSE BODY SECTIONS
    // -------------------------------
    let rm = "";
    let install = "";
    let tx = "";
    const gpsLines = [];
    const notes = [];

    let currentSection = null;
    let pendingBlankInNotes = false;

    for (const rawLine of bodyLines) {
      const line = rawLine.trim();

      if (!line) {
        if (currentSection === "NOTES" && notes.length > 0) {
          pendingBlankInNotes = true;
        } else if (
          (currentSection === "RM" && rm) ||
          (currentSection === "IN" && install) ||
          (currentSection === "TX" && tx) ||
          (currentSection === "GPS" && gpsLines.length > 0)
        ) {
          currentSection = null;
        }
        continue;
      }

      if (/^RM\s*:/i.test(line)) {
        const rest = line.replace(/^RM\s*:\s*/i, "").trim();
        currentSection = "RM";
        if (rest) {
          rm = rm ? `${rm}\n${rest}` : rest;
        }
      } else if (/^IN\s*:/i.test(line)) {
        const rest = line.replace(/^IN\s*:\s*/i, "").trim();
        currentSection = "IN";
        if (rest) {
          install = install ? `${install}\n${rest}` : rest;
        }
      } else if (/^TX\s*:/i.test(line)) {
        const rest = line.replace(/^TX\s*:\s*/i, "").trim();
        currentSection = "TX";
        if (rest) {
          tx = tx ? `${tx}\n${rest}` : rest;
        }
      } else if (/^GPS\s*:/i.test(line)) {
        currentSection = "GPS";
        gpsLines.push(line);
      } else if (line.startsWith("*")) {
        if (pendingBlankInNotes && notes.length > 0) {
          notes.push("");
        }
        pendingBlankInNotes = false;
        currentSection = "NOTES";
        notes.push(line);
      } else if (currentSection === "RM") {
        rm = rm ? `${rm}\n${line}` : line;
      } else if (currentSection === "IN") {
        install = install ? `${install}\n${line}` : line;
      } else if (currentSection === "TX") {
        tx = tx ? `${tx}\n${line}` : line;
      } else if (currentSection === "GPS") {
        gpsLines.push(line);
      } else {
        if (pendingBlankInNotes && notes.length > 0) {
          notes.push("");
        }
        pendingBlankInNotes = false;
        currentSection = "NOTES";
        notes.push(line);
      }
    }

    // -------------------------------
    // BUILD FORMATTED BODY
    // -------------------------------
    const workLines = [];

    if (rm) {
      workLines.push(...formatMultiline("RM", rm, "        "));
    }

    if (install) {
      workLines.push(...formatMultiline("IN", install, "      "));
    }

    if (tx) {
      workLines.push(...formatMultiline("TX", tx, "       "));
    }

    const formattedNotes = notes.map((note) => {
      if (note === "") return "";
      return note.startsWith("*") ? note : `*${note}`;
    });

    while (formattedNotes.length > 0 && formattedNotes[0] === "") {
      formattedNotes.shift();
    }
    while (
      formattedNotes.length > 0 &&
      formattedNotes[formattedNotes.length - 1] === ""
    ) {
      formattedNotes.pop();
    }

    const bodySections = [
      workLines.join("\n"),
      gpsLines.join("\n"),
      formattedNotes.join("\n"),
    ].filter(Boolean);

    const rawBodyText = bodySections.join("\n\n");
    const formattedBodyText = rawBodyText
      ? escapeAmpersands(toUpperCasePreservingMarkup(rawBodyText))
      : "";

    const formattedCallout = formatGpcCallout({
      wlNumber: rawWlNumber,
      headerLines,
      bodyText: rawBodyText,
    });

    const headerWlLine = headerLines.find((line) =>
      /^WL(?:\s*#?\s*\d|[\s#-]+\S)/i.test(line)
    );
    const displayWlNumber =
      normalizeWlNumber(rawWlNumber || headerWlLine) || `ROW_${i + 1}`;

    outputLines.push(formattedCallout, "");

    structured.push({
      rowIndex: i,
      rawWlNumber,
      poleCount: displayWlNumber,
      poleTag: headerLines.join("\n"),
      constructionNotes: [
        rm,
        install,
        tx,
        gpsLines.join("\n"),
        notes.filter(Boolean).join("\n"),
      ]
        .filter(Boolean)
        .join(", "),
      constructionNotesFormatted: formattedBodyText,
      formattedCallout,
      njunsNumber: "",
      gText: "",
      hText: noteToTech,
    });
  }

  return {
    structured,
    output: outputLines.join("\n"),
  };
};

export default parseGridCallouts;
