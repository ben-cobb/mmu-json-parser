const MARKUP_TOKEN_REGEX =
  /(<\/?FNT(?:\s+[^>]*)?>|&(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);)/gi;

/**
 * Escapes unescaped ampersands as `&amp;` for ArcGIS text formatting tags,
 * while keeping existing entities idempotent and lowercase.
 */
export function escapeAmpersands(text) {
  if (!text) return "";
  return text
    .replace(/&amp;/gi, "&amp;")
    .replace(/&(?!amp;|lt;|gt;|quot;|apos;|#\d+;|#x[0-9a-f]+;)/g, "&amp;");
}

/**
 * Strips existing ArcGIS `<FNT ...>` / `</FNT>` tags so formatting is idempotent.
 */
export function stripFntTags(text) {
  if (!text) return "";
  return text.replace(/<\/?FNT(?:\s+[^>]*)?>/gi, "");
}

/**
 * Uppercases regular callout text while preserving ArcGIS `<FNT style="Bold">`
 * tags and XML entities such as `&amp;`.
 */
export function toUpperCasePreservingMarkup(text) {
  if (!text) return "";
  return text
    .split(MARKUP_TOKEN_REGEX)
    .map((part) => {
      if (!part) return part;
      if (/^<FNT(?:\s+[^>]*)?>$/i.test(part)) {
        return part.replace(/style\s*=\s*"([^"]*)"/i, (_, styleVal) => {
          const normalized =
            styleVal.toLowerCase() === "bold" ? "Bold" : styleVal;
          return `style="${normalized}"`;
        }).replace(/^<fnt/i, "<FNT");
      }
      if (/^<\/FNT>$/i.test(part)) {
        return "</FNT>";
      }
      if (/^&(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);$/i.test(part)) {
        return part.toLowerCase();
      }
      return part.toUpperCase();
    })
    .join("");
}

/**
 * Extracts the bare work location number from values such as "WL 1", "WL1",
 * "WL# 12", "1", or "201.55".
 */
export function normalizeWlNumber(value) {
  const trimmed = (value ?? "").toString().trim();
  if (!trimmed) return "";
  const match = trimmed.match(/^WL(?:\s*#?\s*(?=\d)|[\s#-]+)(.+)$/i);
  return match ? match[1].trim() : trimmed;
}

/**
 * Formats a work location value as `WL <NUMBER>` without duplicating `WL`.
 */
export function formatWlLabel(value) {
  const num = normalizeWlNumber(value);
  return num ? `WL ${num.toUpperCase()}` : "";
}

/**
 * Returns true if any header line already starts with a WL identifier.
 */
export function hasWlHeader(lines) {
  return lines.some((line) => /^WL(?:\s*#?\s*\d|[\s#-]+\S)/i.test(line.trim()));
}

/**
 * Builds the bold ArcGIS callout header (`<FNT style="Bold">...</FNT>`),
 * inserting `WL <num>` at the top if a WL line is not already present.
 */
export function buildBoldWlHeader(wlValue, headerLines = []) {
  const cleanedLines = headerLines
    .flatMap((line) => stripFntTags((line ?? "").toString()).split(/\r?\n/))
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => escapeAmpersands(toUpperCasePreservingMarkup(line)));

  const wlLabel = formatWlLabel(wlValue);
  const finalLines = [...cleanedLines];

  if (wlLabel && !hasWlHeader(finalLines)) {
    finalLines.unshift(escapeAmpersands(wlLabel));
  }

  if (finalLines.length === 0) {
    return "";
  }

  return `<FNT style="Bold">${finalLines.join("\n")}</FNT>`;
}

/**
 * Formats a GPC/GRID callout with a bold WL header and escaped ampersands.
 */
export function formatGpcCallout({ wlNumber = "", headerLines = [], bodyText = "" }) {
  const header = buildBoldWlHeader(wlNumber, headerLines);
  const formattedBody = bodyText
    ? escapeAmpersands(toUpperCasePreservingMarkup(stripFntTags(bodyText).trimEnd()))
    : "";

  return [header, formattedBody].filter(Boolean).join("\n\n");
}

/**
 * Formats a standard (non-GPC/non-GRID) LOC callout.
 */
export function formatLocCallout({ poleCount = "", poleTag = "", bodyText = "" }) {
  const tag = (poleTag ?? "").toString().trim();
  const header = `LOC ${poleCount}${tag ? ` - ${tag}` : ""}`;
  return bodyText ? `${header}\n\n${bodyText}` : header;
}
