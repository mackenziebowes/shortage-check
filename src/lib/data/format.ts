/** Format a number inside a prose note the way Python f-strings print a float. */
export function formatPythonFloat(value: number): string {
  if (Number.isInteger(value)) {
    return `${value}.0`;
  }
  return String(value);
}

/** Format a number for prose, printing Python's None for missing values. */
export function formatNoteNumber(value: number | null | undefined): string {
  if (value === null || value === undefined) {
    return "None";
  }
  return formatPythonFloat(value);
}

/** Format an integer count with thousands separators (Python ",."). */
export function formatWithCommas(value: number): string {
  const text = Math.trunc(value).toString();
  return text.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}
