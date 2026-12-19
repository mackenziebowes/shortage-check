import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { decideWrite, formatGeneratedAt } from "../../src/lib/data/compare";
import {
  BOREALIS_API,
  IMMIGRANT_TABLE,
  TABLES,
  type TableKey,
} from "../../src/lib/data/constants";
import { parseImmigrants } from "../../src/lib/data/immigrants";
import {
  buildLabourDataset,
  buildQuestionsDataset,
  pickPreviousPumf,
} from "../../src/lib/data/labour";
import {
  type PumfMeta,
  type PumfResult,
  parsePumf,
} from "../../src/lib/data/pumf";
import { pythonRound } from "../../src/lib/data/rounding";
import {
  LabourDatasetSchema,
  QuestionsDatasetSchema,
} from "../../src/lib/data/schemas";
import {
  parseJv,
  parseLfs,
  parseRates,
  parseSectors,
} from "../../src/lib/data/statcan";
import {
  validateLabour,
  validateQuestions,
} from "../../src/lib/data/validation";
import {
  BOREALIS_CACHE_DIR,
  DEFAULT_LABOUR_OUTPUT,
  DEFAULT_QUESTIONS_OUTPUT,
  downloadStatcanTable,
  downloadToTemp,
  fetchJson,
  fileExists,
  log,
  openTabRows,
  readJsonFile,
  zipCsvRows,
} from "./io";

type JsonObj = Record<string, unknown>;

function asObject(value: unknown): JsonObj {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error("Expected JSON object");
  }
  return value as JsonObj;
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

async function discoverLfsPumf(): Promise<PumfMeta> {
  const query = new URLSearchParams({
    q: '"Labour Force Survey"',
    type: "dataset",
    per_page: "30",
    sort: "date",
    order: "desc",
  });
  const search = asObject(
    await fetchJson(`${BOREALIS_API}/search?${query.toString()}`),
  );
  const searchData = asObject(search.data ?? {});
  const items = Array.isArray(searchData.items)
    ? (searchData.items as JsonObj[])
    : [];
  const candidates = items.filter((item) => {
    const name = typeof item.name === "string" ? item.name : "";
    const globalId = typeof item.global_id === "string" ? item.global_id : "";
    return (
      item.type === "dataset" &&
      name.startsWith("Labour Force Survey,") &&
      globalId.startsWith("doi:")
    );
  });
  if (candidates.length === 0) {
    throw new Error(
      "Borealis search returned no English Labour Force Survey dataset",
    );
  }

  let lastError: unknown = null;
  for (const item of candidates) {
    const persistentId = item.global_id as string;
    try {
      const params = new URLSearchParams({ persistentId });
      const response = asObject(
        await fetchJson(
          `${BOREALIS_API}/datasets/:persistentId/?${params.toString()}`,
        ),
      );
      const dataset = asObject(response.data);
      const version = asObject(dataset.latestVersion);
      const files = Array.isArray(version.files)
        ? (version.files as JsonObj[]).map((entry) => asObject(entry.dataFile))
        : [];
      let tab =
        files.find((file) => {
          const filename =
            typeof file.filename === "string"
              ? file.filename.toLowerCase()
              : "";
          const contentType =
            typeof file.contentType === "string" ? file.contentType : "";
          return (
            filename.endsWith(".tab") &&
            contentType.toLowerCase().includes("tab-separated")
          );
        }) ?? null;
      if (!tab) {
        tab =
          files.find(
            (file) =>
              typeof file.filename === "string" &&
              file.filename.toLowerCase().endsWith(".tab"),
          ) ?? null;
      }
      if (!tab) {
        throw new Error("Latest LFS PUMF dataset has no .tab file");
      }
      let title = typeof item.name === "string" ? item.name : "";
      try {
        const metadata = asObject(version.metadataBlocks);
        const citation = asObject(metadata.citation);
        const fields = Array.isArray(citation.fields)
          ? (citation.fields as JsonObj[])
          : [];
        for (const field of fields) {
          if (field.typeName === "title" && typeof field.value === "string") {
            title = field.value;
            break;
          }
        }
      } catch {
        // Metadata title is optional; fall back to the search item name.
      }
      const publicationDate =
        (typeof dataset.publicationDate === "string" &&
          dataset.publicationDate) ||
        (typeof item.published_at === "string"
          ? item.published_at.slice(0, 10)
          : "");
      return {
        persistent_id: persistentId,
        doi: persistentId,
        doi_url: `https://doi.org/${persistentId.slice(4)}`,
        title,
        publication_date: publicationDate,
        version:
          typeof version.versionNumber === "number"
            ? version.versionNumber
            : null,
        file_id: tab.id as number,
        filename: tab.filename as string,
        filesize: typeof tab.filesize === "number" ? tab.filesize : null,
        md5: typeof tab.md5 === "string" ? tab.md5 : null,
      };
    } catch (error) {
      lastError = error;
    }
  }
  throw new Error(
    `Could not resolve an LFS PUMF .tab file on Borealis: ${errorMessage(lastError)}`,
  );
}

async function fetchPumf(
  useCache: boolean,
): Promise<{ meta: PumfMeta; tabPath: string }> {
  await mkdir(BOREALIS_CACHE_DIR, { recursive: true });
  const metaPath = path.join(BOREALIS_CACHE_DIR, "latest_pumf.json");
  if (useCache && (await fileExists(metaPath))) {
    try {
      const meta = JSON.parse(await readFile(metaPath, "utf8")) as PumfMeta;
      if (!meta.filename) {
        throw new Error("cached PUMF metadata has no filename");
      }
      const tabPath = path.join(BOREALIS_CACHE_DIR, meta.filename);
      if (await fileExists(tabPath)) {
        const info = await stat(tabPath);
        log(
          `  using cached ${path.basename(tabPath)} (${(info.size / 1e6).toFixed(1)} MB)`,
        );
        return { meta, tabPath };
      }
    } catch {
      // Fall through to a fresh discovery/download.
    }
  }

  log("  discovering latest LFS PUMF on Borealis ...");
  const meta = await discoverLfsPumf();
  if (!meta.filename) {
    throw new Error("Resolved LFS PUMF metadata has no filename");
  }
  const tabPath = path.join(BOREALIS_CACHE_DIR, meta.filename);
  log(`  downloading ${meta.filename} (${meta.doi}) ...`);
  const tmpPath = `${tabPath}.part`;
  const { size, md5: servedMd5 } = await downloadToTemp(
    `${BOREALIS_API}/access/datafile/${meta.file_id}`,
    tmpPath,
    {
      accept: "text/tab-separated-values,*/*",
      timeoutSeconds: 240,
      hashMd5: true,
    },
  );
  const md5 = servedMd5 as string;
  if (size < 1_000_000) {
    await rm(tmpPath, { force: true });
    throw new Error("Downloaded LFS PUMF is implausibly small");
  }
  if (meta.md5 && md5 !== meta.md5) {
    log(
      "  note: Borealis metadata checksum differs from served .tab; validating parsed data",
    );
  }
  meta.served_md5 = md5;
  meta.served_filesize = size;
  await rename(tmpPath, tabPath);
  await writeFile(metaPath, JSON.stringify(meta, null, 2), "utf8");
  log(`  saved ${path.basename(tabPath)} (${(size / 1e6).toFixed(1)} MB)`);
  return { meta, tabPath };
}

async function writeJson(
  outputPath: string,
  data: unknown,
  label: string,
): Promise<boolean> {
  await mkdir(path.dirname(outputPath), { recursive: true });
  let previousText: string | null = null;
  if (await fileExists(outputPath)) {
    try {
      previousText = await readFile(outputPath, "utf8");
    } catch {
      previousText = null;
    }
  }
  const decision = decideWrite(previousText, data);
  if (!decision.write) {
    log(`No data changes in ${path.basename(outputPath)}; nothing to rewrite.`);
    return false;
  }
  const tmpPath = `${outputPath}.part`;
  await writeFile(tmpPath, decision.text, "utf8");
  await rename(tmpPath, outputPath);
  const size = (await stat(outputPath)).size / 1024;
  log(`Wrote ${outputPath} (${pythonRound(size)} KB) | ${label}`);
  return true;
}

interface CliOptions {
  useCache: boolean;
  output: string;
  questionsOutput: string;
}

function parseArgs(argv: string[]): CliOptions {
  let useCache = false;
  let output = DEFAULT_LABOUR_OUTPUT;
  let questionsOutput = DEFAULT_QUESTIONS_OUTPUT;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i] as string;
    if (arg === "--use-cache") {
      useCache = true;
    } else if (arg === "--output") {
      const value = argv[i + 1];
      if (!value) throw new Error("--output requires a path");
      output = path.resolve(value);
      i += 1;
    } else if (arg.startsWith("--output=")) {
      output = path.resolve(arg.slice("--output=".length));
    } else if (arg === "--questions-output") {
      const value = argv[i + 1];
      if (!value) throw new Error("--questions-output requires a path");
      questionsOutput = path.resolve(value);
      i += 1;
    } else if (arg.startsWith("--questions-output=")) {
      questionsOutput = path.resolve(arg.slice("--questions-output=".length));
    } else if (arg === "-h" || arg === "--help") {
      console.log(
        "Usage: bun scripts/data/fetch.ts [--use-cache] [--output PATH] [--questions-output PATH]",
      );
      process.exit(0);
    } else {
      throw new Error(`unrecognized argument: ${arg}`);
    }
  }
  return { useCache, output, questionsOutput };
}

export async function main(
  argv: string[] = process.argv.slice(2),
): Promise<number> {
  const options = parseArgs(argv);
  log("Fetching Statistics Canada tables");
  const zips = {} as Record<TableKey, string>;
  for (const key of Object.keys(TABLES) as TableKey[]) {
    zips[key] = await downloadStatcanTable(TABLES[key].id, options.useCache);
  }

  log("Parsing supplementary unemployment rates (R1-R8)");
  const { data: rates, ageContext } = await parseRates(zipCsvRows(zips.rates));
  log("Parsing seasonally adjusted Labour Force Survey series");
  const { data: lfs, genderContext } = await parseLfs(zipCsvRows(zips.lfs));
  log("Parsing monthly job vacancy series");
  const jv = await parseJv(zipCsvRows(zips.jv));
  log("Parsing industry job vacancy series");
  const sectors = await parseSectors(zipCsvRows(zips.sectors));

  const labourData = buildLabourDataset(
    rates,
    ageContext,
    lfs,
    jv,
    sectors,
    formatGeneratedAt(new Date()),
  );
  validateLabour(labourData);
  const validatedLabour = LabourDatasetSchema.parse(labourData);

  log("Building questions dataset");
  log("Fetching immigrant labour force table (14-10-0471)");
  const immZip = await downloadStatcanTable(
    IMMIGRANT_TABLE.id,
    options.useCache,
  );
  log("Parsing immigrant unemployment by years since landing");
  const immigrantLanding = await parseImmigrants(zipCsvRows(immZip));

  const previousQuestions = (await readJsonFile(
    options.questionsOutput,
  )) as JsonObj | null;
  const previousPumf = pickPreviousPumf(previousQuestions);
  let pumfResult: PumfResult | null = null;
  try {
    log("Fetching LFS PUMF for R5 by immigrant status");
    const { meta, tabPath } = await fetchPumf(options.useCache);
    log("Calculating weighted R4/R5 by immigrant status");
    const { headers, rows } = await openTabRows(tabPath);
    pumfResult = await parsePumf(headers, rows, meta, rates.Canada ?? {});
  } catch (error) {
    log(
      `  WARNING: PUMF update failed (${errorMessage(error)}); keeping last good PUMF-derived values.`,
    );
    if (previousPumf) {
      pumfResult = previousPumf;
    } else {
      log(
        "  WARNING: no previous PUMF values exist; PUMF-derived fields will be omitted.",
      );
    }
  }

  const questionsData = buildQuestionsDataset(
    rates,
    ageContext,
    genderContext,
    immigrantLanding,
    pumfResult,
    formatGeneratedAt(new Date()),
  );
  validateQuestions(questionsData, log);
  const validatedQuestions = QuestionsDatasetSchema.parse(questionsData);

  const labourLatest = validatedLabour.meta.latest;
  await writeJson(
    options.output,
    validatedLabour,
    `LFS ${labourLatest.lfs} | JV ${labourLatest.jv} | sectors ${labourLatest.sectors}`,
  );
  const qLatest = validatedQuestions.meta.latest;
  await writeJson(
    options.questionsOutput,
    validatedQuestions,
    `rates ${qLatest.rates} | immigrants ${qLatest.immigrants} | LFS ${qLatest.lfs} | PUMF ${qLatest.pumf}`,
  );
  return 0;
}

if (import.meta.main) {
  try {
    const code = await main();
    process.exit(code);
  } catch (error) {
    console.error(error);
    process.exit(1);
  }
}
