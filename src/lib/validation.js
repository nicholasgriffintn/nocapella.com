import { normalizeWhitespace } from "./strings.js";

export function boundedText(value, maxLength) {
  if (typeof value !== "string") return "";

  const text = normalizeWhitespace(value);
  return text.length <= maxLength ? text : "";
}

export function isHttpUrl(value) {
  if (!value) return true;

  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}
