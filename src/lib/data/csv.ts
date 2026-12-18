export type Row = Record<string, string>;

export interface CsvOptions {
  delimiter?: string;
  stripBom?: boolean;
}

/** Parse a single CSV/TSV line (no embedded newlines) into raw fields. */
export function parseCsvLine(line: string, delimiter = ","): string[] {
  const fields: string[] = [];
  let field = "";
  let inQuotes = false;
  let fieldStarted = false;
  let quoted = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"' && !fieldStarted && !quoted) {
      inQuotes = true;
      quoted = true;
      fieldStarted = true;
      continue;
    }
    if (ch === delimiter) {
      fields.push(field);
      field = "";
      fieldStarted = false;
      quoted = false;
      continue;
    }
    field += ch;
    fieldStarted = true;
  }
  fields.push(field);
  return fields;
}

/** Parse a complete CSV/TSV document, including quoted fields with newlines. */
export function parseCsv(text: string, options: CsvOptions = {}): string[][] {
  const delimiter = options.delimiter ?? ",";
  const source =
    options.stripBom && text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let quoted = false;
  let fieldStarted = false;

  const endField = () => {
    row.push(field);
    field = "";
    quoted = false;
    fieldStarted = false;
  };
  const endRow = () => {
    endField();
    rows.push(row);
    row = [];
  };

  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (inQuotes) {
      if (ch === '"') {
        if (source[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }
    if (ch === '"' && !fieldStarted && !quoted) {
      inQuotes = true;
      quoted = true;
      fieldStarted = true;
      continue;
    }
    if (ch === delimiter) {
      endField();
      continue;
    }
    if (ch === "\n") {
      endRow();
      continue;
    }
    if (ch === "\r") {
      if (source[i + 1] === "\n") {
        i += 1;
      }
      endRow();
      continue;
    }
    field += ch;
    fieldStarted = true;
  }
  if (fieldStarted || field.length > 0 || row.length > 0) {
    endRow();
  }
  return rows;
}

/** Parse CSV text into dict rows keyed by the first row's headers. */
export function parseCsvRows(text: string, options: CsvOptions = {}): Row[] {
  const raw = parseCsv(text, options);
  if (raw.length === 0) {
    return [];
  }
  const headers = raw[0] ?? [];
  const rows: Row[] = [];
  for (let r = 1; r < raw.length; r += 1) {
    const fields = raw[r] ?? [];
    if (fields.length === 1 && fields[0] === "" && headers.length !== 1) {
      continue;
    }
    rows.push(fieldsToRow(headers, fields));
  }
  return rows;
}

export function fieldsToRow(headers: string[], fields: string[]): Row {
  const row: Row = {};
  for (let i = 0; i < headers.length; i += 1) {
    const header = headers[i] ?? "";
    row[header] = fields[i] ?? "";
  }
  return row;
}

/** Count quotes on a line to detect a record that continues on the next line. */
export function hasOddQuoteCount(line: string): boolean {
  let count = 0;
  for (let i = 0; i < line.length; i += 1) {
    if (line.charCodeAt(i) === 34) {
      count += 1;
    }
  }
  return count % 2 === 1;
}

/**
 * Turn an iterable of physical lines into CSV dict rows. Lines whose quotes are
 * unbalanced are joined with the next line (handles embedded newlines).
 */
export function* dictRowsFromLines(
  lines: Iterable<string>,
  delimiter = ",",
): Generator<Row, void, void> {
  let headers: string[] | null = null;
  let pending = "";
  for (const rawLine of lines) {
    const line = rawLine.endsWith("\r") ? rawLine.slice(0, -1) : rawLine;
    const combined = pending ? `${pending}\n${line}` : line;
    if (hasOddQuoteCount(combined)) {
      pending = combined;
      continue;
    }
    pending = "";
    if (headers === null) {
      const first =
        combined.charCodeAt(0) === 0xfeff ? combined.slice(1) : combined;
      headers = parseCsvLine(first, delimiter);
      continue;
    }
    if (combined.length === 0) {
      continue;
    }
    yield fieldsToRow(headers, parseCsvLine(combined, delimiter));
  }
  if (pending && headers !== null) {
    yield fieldsToRow(headers, parseCsvLine(pending, delimiter));
  }
}

/** Async version of dictRowsFromLines for streaming file/stdout chunks. */
export async function* dictRowsFromAsyncLines(
  lines: AsyncIterable<string>,
  delimiter = ",",
): AsyncGenerator<Row, void, void> {
  let headers: string[] | null = null;
  let pending = "";
  for await (const rawLine of lines) {
    const line = rawLine.endsWith("\r") ? rawLine.slice(0, -1) : rawLine;
    const combined = pending ? `${pending}\n${line}` : line;
    if (hasOddQuoteCount(combined)) {
      pending = combined;
      continue;
    }
    pending = "";
    if (headers === null) {
      const first =
        combined.charCodeAt(0) === 0xfeff ? combined.slice(1) : combined;
      headers = parseCsvLine(first, delimiter);
      continue;
    }
    if (combined.length === 0) {
      continue;
    }
    yield fieldsToRow(headers, parseCsvLine(combined, delimiter));
  }
  if (pending && headers !== null) {
    yield fieldsToRow(headers, parseCsvLine(pending, delimiter));
  }
}

/** Extract dict rows from a complete document and its headers. */
export function parseTable(
  text: string,
  options: CsvOptions = {},
): { headers: string[]; rows: Row[] } {
  const raw = parseCsv(text, options);
  const headers = raw[0] ?? [];
  const rows: Row[] = [];
  for (let r = 1; r < raw.length; r += 1) {
    const fields = raw[r] ?? [];
    if (fields.length === 1 && fields[0] === "" && headers.length !== 1) {
      continue;
    }
    rows.push(fieldsToRow(headers, fields));
  }
  return { headers, rows };
}
