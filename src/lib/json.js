export function parseJson(value, fallback) {
  if (typeof value !== "string" || value.trim() === "") return fallback;

  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}
