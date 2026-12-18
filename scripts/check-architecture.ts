import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

const ROOT = process.cwd();
const IGNORED_DIRS = new Set([
  ".astro",
  ".cache",
  ".git",
  ".stryker-tmp",
  ".wrangler",
  "dist",
  "node_modules",
  "reports",
]);

interface Violation {
  file: string;
  rule: string;
  detail: string;
}

function walk(
  dir: string,
  accept: (name: string) => boolean,
  out: string[] = [],
): string[] {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir)) {
    if (IGNORED_DIRS.has(entry)) continue;
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) {
      walk(full, accept, out);
    } else if (accept(entry)) {
      out.push(full);
    }
  }
  return out;
}

const violations: Violation[] = [];
const rel = (file: string) => relative(ROOT, file).split(sep).join("/");

// 1. Zero Python files in the project.
for (const file of walk(ROOT, (name) => name.endsWith(".py"))) {
  violations.push({
    file: rel(file),
    rule: "zero-python",
    detail: "Python files are not part of the Bun pipeline",
  });
}

// 2. Pure domain boundary for src/lib (load-data is the server-only JSON adapter).
const libDir = join(ROOT, "src", "lib");
for (const file of walk(
  libDir,
  (name) => name.endsWith(".ts") && !name.endsWith(".test.ts"),
)) {
  const relativePath = rel(file);
  if (
    relativePath === "src/lib/load-data.ts" ||
    relativePath.startsWith("src/lib/data/test-")
  )
    continue;
  if (relativePath.startsWith("src/lib/data/") && existsSync(file)) {
    // Data-library modules are pure too, but allow no I/O imports.
  }
  const source = readFileSync(file, "utf8");
  if (/from\s+["'](?:react|react-dom|astro|@ui-sdk\/)/.test(source)) {
    violations.push({
      file: relativePath,
      rule: "lib-no-ui-imports",
      detail: "src/lib must not import UI frameworks",
    });
  }
  if (
    /\b(?:window\.[A-Za-z_$]|document\.[A-Za-z_$]|localStorage\b|sessionStorage\b|navigator\.[A-Za-z_$])/.test(
      source,
    )
  ) {
    violations.push({
      file: relativePath,
      rule: "lib-no-browser-io",
      detail: "src/lib must stay free of browser I/O",
    });
  }
  if (/\bfetch\s*\(/.test(source)) {
    violations.push({
      file: relativePath,
      rule: "lib-no-network",
      detail: "src/lib must not perform network I/O",
    });
  }
  if (/:\s*any\b|\bas\s+any\b/.test(source)) {
    violations.push({
      file: relativePath,
      rule: "no-explicit-any",
      detail: "Use specific types or unknown",
    });
  }
}

// 3. No console.log in src outside tests.
for (const file of walk(
  join(ROOT, "src"),
  (name) =>
    (name.endsWith(".ts") || name.endsWith(".tsx")) &&
    !name.endsWith(".test.ts") &&
    !name.endsWith(".test.tsx"),
)) {
  if (/\bconsole\.log\(/.test(readFileSync(file, "utf8"))) {
    violations.push({
      file: rel(file),
      rule: "no-console-log",
      detail: "Use a linter-safe test or remove debug logging",
    });
  }
}

// 4. UI primitives: folder-per-component, index with componentMeta, max 5,000 bytes.
const uiDir = join(ROOT, "src", "components", "ui");
const registryPath = join(uiDir, "registry.md");
const registry = existsSync(registryPath)
  ? readFileSync(registryPath, "utf8")
  : "";
for (const entry of readdirSync(uiDir)) {
  const dir = join(uiDir, entry);
  if (!statSync(dir).isDirectory()) continue;
  const indexFile = join(dir, "index.ts");
  if (
    !existsSync(indexFile) ||
    !readFileSync(indexFile, "utf8").includes("componentMeta")
  ) {
    violations.push({
      file: rel(dir),
      rule: "ui-component-meta",
      detail: "Add index.ts exporting componentMeta",
    });
  }
  if (!registry.includes(`\`${entry}\``)) {
    violations.push({
      file: rel(dir),
      rule: "ui-registry",
      detail: "Register the primitive in src/components/ui/registry.md",
    });
  }
}
for (const file of walk(uiDir, () => true)) {
  if (statSync(file).size > 5000) {
    violations.push({
      file: rel(file),
      rule: "ui-max-5000-bytes",
      detail: `${statSync(file).size} bytes exceeds the 5,000-byte primitive limit`,
    });
  }
}

// 5. No component file grows past 20 KB.
for (const file of walk(
  join(ROOT, "src", "components"),
  (name) =>
    name.endsWith(".ts") || name.endsWith(".tsx") || name.endsWith(".astro"),
)) {
  if (statSync(file).size > 20000) {
    violations.push({
      file: rel(file),
      rule: "component-max-20000-bytes",
      detail: `${statSync(file).size} bytes exceeds the 20,000-byte component limit`,
    });
  }
}

// 6. Package scripts use bun/bunx only; no npm lockfile.
const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as {
  scripts?: Record<string, string>;
  packageManager?: string;
};
for (const [name, command] of Object.entries(pkg.scripts ?? {})) {
  if (/\b(?:npm|npx)\b/.test(command)) {
    violations.push({
      file: "package.json",
      rule: "bun-only-scripts",
      detail: `script "${name}" uses npm/npx: ${command}`,
    });
  }
}
if (!pkg.packageManager?.startsWith("bun@")) {
  violations.push({
    file: "package.json",
    rule: "bun-package-manager",
    detail: "Set packageManager to bun@<version>",
  });
}
if (existsSync(join(ROOT, "package-lock.json"))) {
  violations.push({
    file: "package-lock.json",
    rule: "no-npm-lockfile",
    detail: "Use bun.lock only",
  });
}

if (violations.length > 0) {
  for (const violation of violations) {
    console.error(`${violation.file}: [${violation.rule}] ${violation.detail}`);
  }
  console.error(`\n${violations.length} architecture violation(s).`);
  process.exit(1);
}
console.log("Architecture checks passed.");
