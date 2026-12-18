/// <reference types="bun" />
import { createHash } from "node:crypto";
import { mkdir, open, readFile, rename, rm, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { USER_AGENT } from "../../src/lib/data/constants";
import {
  dictRowsFromAsyncLines,
  fieldsToRow,
  hasOddQuoteCount,
  parseCsvLine,
  type Row,
} from "../../src/lib/data/csv";

export const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);
export const CACHE_DIR = path.join(ROOT, ".cache", "data");
export const STATCAN_CACHE_DIR = path.join(CACHE_DIR, "statcan");
export const BOREALIS_CACHE_DIR = path.join(CACHE_DIR, "borealis");
export const DEFAULT_LABOUR_OUTPUT = path.join(
  ROOT,
  "public",
  "data",
  "labour.json",
);
export const DEFAULT_QUESTIONS_OUTPUT = path.join(
  ROOT,
  "public",
  "data",
  "questions.json",
);

export function log(message: string): void {
  console.log(message);
}

export async function fileExists(filePath: string): Promise<boolean> {
  try {
    await stat(filePath);
    return true;
  } catch {
    return false;
  }
}

interface DownloadOptions {
  accept: string;
  timeoutSeconds: number;
  hashMd5?: boolean;
}

async function streamResponseToFile(
  response: Response,
  filePath: string,
  hashMd5: boolean,
): Promise<{ size: number; md5: string | null }> {
  await mkdir(path.dirname(filePath), { recursive: true });
  const handle = await open(filePath, "w");
  const hash = hashMd5 ? createHash("md5") : null;
  let size = 0;
  try {
    if (!response.body) {
      throw new Error("response has no body");
    }
    const reader = response.body.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }
      const buffer = Buffer.from(value);
      await handle.write(buffer);
      hash?.update(buffer);
      size += buffer.length;
    }
  } catch (error) {
    await handle.close().catch(() => {});
    await rm(filePath, { force: true });
    throw error;
  }
  await handle.close();
  return { size, md5: hash ? hash.digest("hex") : null };
}

export async function downloadToTemp(
  url: string,
  tmpPath: string,
  options: DownloadOptions,
): Promise<{ size: number; md5: string | null }> {
  const response = await fetch(url, {
    headers: {
      "User-Agent": USER_AGENT,
      Accept: options.accept,
    },
    signal: AbortSignal.timeout(options.timeoutSeconds * 1000),
  });
  if (!response.ok) {
    throw new Error(
      `HTTP ${response.status} ${response.statusText} for ${url}`,
    );
  }
  return streamResponseToFile(response, tmpPath, options.hashMd5 ?? false);
}

export async function downloadAtomic(
  url: string,
  dest: string,
  options: DownloadOptions,
): Promise<{ size: number; md5: string | null }> {
  const tmp = `${dest}.part`;
  const result = await downloadToTemp(url, tmp, options);
  await rename(tmp, dest);
  return result;
}

export async function downloadStatcanTable(
  id: string,
  useCache: boolean,
): Promise<string> {
  await mkdir(STATCAN_CACHE_DIR, { recursive: true });
  const dest = path.join(STATCAN_CACHE_DIR, `${id}-eng.zip`);
  if (useCache && (await fileExists(dest))) {
    const info = await stat(dest);
    log(
      `  using cached ${path.basename(dest)} (${(info.size / 1e6).toFixed(1)} MB)`,
    );
    return dest;
  }
  const url = `https://www150.statcan.gc.ca/n1/tbl/csv/${id}-eng.zip`;
  log(`  downloading ${id} ...`);
  const result = await downloadAtomic(url, dest, {
    accept: "application/zip,*/*",
    timeoutSeconds: 180,
  });
  log(`  saved ${path.basename(dest)} (${(result.size / 1e6).toFixed(1)} MB)`);
  return dest;
}

export async function fetchJson(url: string): Promise<unknown> {
  const response = await fetch(url, {
    headers: {
      "User-Agent": USER_AGENT,
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(90_000),
  });
  if (!response.ok) {
    throw new Error(
      `HTTP ${response.status} ${response.statusText} for ${url}`,
    );
  }
  return response.json();
}

export async function readJsonFile(filePath: string): Promise<unknown | null> {
  if (!(await fileExists(filePath))) {
    return null;
  }
  try {
    return JSON.parse(await readFile(filePath, "utf8")) as unknown;
  } catch {
    return null;
  }
}

async function spawnUnzip(
  args: string[],
): Promise<{ stdout: string; stderr: string; code: number }> {
  const proc = Bun.spawn(["unzip", ...args], {
    stdout: "pipe",
    stderr: "pipe",
  });
  const [stdout, stderr, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  return { stdout, stderr, code };
}

export async function listZipCsvEntry(zipPath: string): Promise<string> {
  const { stdout, stderr, code } = await spawnUnzip(["-Z1", zipPath]);
  if (code !== 0) {
    throw new Error(`unzip -Z1 failed for ${zipPath}: ${stderr.trim()}`);
  }
  const entry = stdout
    .split(/\r?\n/)
    .find((name) => name.endsWith(".csv") && !name.includes("_MetaData"));
  if (!entry) {
    throw new Error(`No CSV entry found in ${zipPath}`);
  }
  return entry;
}

export async function* decodeLines(
  stream: ReadableStream<Uint8Array>,
): AsyncGenerator<string> {
  const decoder = new TextDecoder("utf-8");
  let carry = "";
  for await (const chunk of stream as unknown as AsyncIterable<Uint8Array>) {
    const text = decoder.decode(chunk, { stream: true });
    const combined = carry + text;
    let start = 0;
    while (true) {
      const index = combined.indexOf("\n", start);
      if (index === -1) {
        break;
      }
      yield combined.slice(start, index);
      start = index + 1;
    }
    carry = combined.slice(start);
  }
  const tail = decoder.decode();
  if (tail) {
    carry += tail;
  }
  if (carry.length > 0) {
    yield carry;
  }
}

export async function* zipCsvRows(
  zipPath: string,
  delimiter = ",",
): AsyncGenerator<Row> {
  const entry = await listZipCsvEntry(zipPath);
  const proc = Bun.spawn(["unzip", "-p", zipPath, entry], {
    stdout: "pipe",
    stderr: "pipe",
  });
  const stderrPromise = new Response(proc.stderr).text();
  try {
    yield* dictRowsFromAsyncLines(
      decodeLines(proc.stdout as unknown as ReadableStream<Uint8Array>),
      delimiter,
    );
    const code = await proc.exited;
    const stderr = await stderrPromise;
    if (code !== 0) {
      throw new Error(`unzip -p failed for ${zipPath}: ${stderr.trim()}`);
    }
  } finally {
    if (proc.exitCode === null) {
      proc.kill();
    }
  }
}

export async function openTabRows(
  tabPath: string,
  delimiter = "\t",
): Promise<{ headers: string[]; rows: AsyncIterable<Row> }> {
  const stream = Bun.file(
    tabPath,
  ).stream() as unknown as ReadableStream<Uint8Array>;
  const lineIterator = decodeLines(stream)[Symbol.asyncIterator]();
  let headerRecord = "";
  while (true) {
    const next = await lineIterator.next();
    if (next.done) {
      throw new Error(`LFS PUMF file is empty: ${tabPath}`);
    }
    const rawLine = next.value.endsWith("\r")
      ? next.value.slice(0, -1)
      : next.value;
    const combined = headerRecord ? `${headerRecord}\n${rawLine}` : rawLine;
    if (hasOddQuoteCount(combined)) {
      headerRecord = combined;
      continue;
    }
    headerRecord = combined;
    break;
  }
  const first =
    headerRecord.charCodeAt(0) === 0xfeff
      ? headerRecord.slice(1)
      : headerRecord;
  const headers = parseCsvLine(first, delimiter);

  async function* rows(): AsyncGenerator<Row> {
    let pending = "";
    while (true) {
      const next = await lineIterator.next();
      if (next.done) {
        break;
      }
      const rawLine = next.value.endsWith("\r")
        ? next.value.slice(0, -1)
        : next.value;
      const combined = pending ? `${pending}\n${rawLine}` : rawLine;
      if (hasOddQuoteCount(combined)) {
        pending = combined;
        continue;
      }
      pending = "";
      if (combined.length === 0) {
        continue;
      }
      yield fieldsToRow(headers, parseCsvLine(combined, delimiter));
    }
    if (pending) {
      yield fieldsToRow(headers, parseCsvLine(pending, delimiter));
    }
  }

  return { headers, rows: rows() };
}
