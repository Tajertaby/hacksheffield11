// Project documentation, built from the code's own comments so it can't drift from the code.
//   npm run docs:check   lists every source file or export that has no comment (fails if any)
//   npm run docs         builds the PDF (CI commits it to docs/ when the documentation changes)
// A file is documented by a comment at its top; an export by the comment right above it.
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import ts from "typescript";

interface Entry {
  name: string;
  signature: string;
  doc: string;
}
interface FileDoc {
  file: string;
  header: string;
  entries: Entry[];
  missing: string[];
}

const ROOT = path.resolve(import.meta.dirname, "..");
const HASH_FILE = "docs/documentation.sha256";

// Next.js reads these by name; their meaning is fixed by the framework, so they need no comment.
const FRAMEWORK_EXPORTS = new Set([
  "config",
  "metadata",
  "viewport",
  "dynamic",
  "runtime",
  "revalidate",
  "generateMetadata",
  "generateStaticParams",
]);

/** Sections of the PDF, in order: the first prefix a file matches decides where it goes. */
const SECTIONS: [prefix: string, title: string][] = [
  ["src/app/api/", "API routes"],
  ["src/app/", "Pages"],
  ["src/components/", "Components"],
  ["src/mastra/", "Agents, workflows and tools (Mastra)"],
  ["src/guardrails/", "Guardrails"],
  ["src/shared/", "Shared contract and engine"],
  ["src/lib/", "Libraries"],
  ["src/", "Other app code"],
  ["scripts/", "Scripts"],
  ["ml-service/", "ML service (Python)"],
  ["db/", "Database schema"],
];

function sourceFiles(): string[] {
  const listed = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], {
    cwd: ROOT,
    encoding: "utf8",
  });
  return listed
    .split("\n")
    .filter((f) => existsSync(path.join(ROOT, f)))
    .filter(
      (f) =>
        (/^(src|scripts)\/.*\.(ts|tsx)$/.test(f) && !/\.test\.tsx?$|\.d\.ts$/.test(f)) ||
        /^ml-service\/app\/.*\.py$/.test(f) ||
        f === "db/schema.sql",
    )
    .sort();
}

/** Comment text without its markers. Lint directives and other tool pragmas aren't documentation. */
function cleanComment(raw: string): string {
  const lines = raw.startsWith("/*")
    ? raw
        .replace(/^\/\*\*?/, "")
        .replace(/\*\/$/, "")
        .split("\n")
        .map((l) => l.replace(/^\s*\* ?/, ""))
    : raw.split("\n").map((l) => l.replace(/^\s*\/\/ ?/, ""));
  const text = lines.join("\n").trim();
  return /^(eslint-|@ts-|prettier-ignore|istanbul)/.test(text) ? "" : text;
}

/** The comment blocks right before a node, oldest first. A blank line separates blocks. */
function commentBlocks(text: string, pos: number): string[] {
  const ranges = ts.getLeadingCommentRanges(text, pos) ?? [];
  const blocks: string[][] = [];
  let lastEnd = -1;
  for (const r of ranges) {
    const raw = text.slice(r.pos, r.end);
    const gap = lastEnd < 0 ? "" : text.slice(lastEnd, r.pos);
    const startsNew = lastEnd < 0 || /\n\s*\n/.test(gap) || raw.startsWith("/*");
    if (startsNew) blocks.push([raw]);
    else blocks[blocks.length - 1].push(raw);
    lastEnd = r.end;
  }
  return blocks.map((b) => b.map(cleanComment).filter(Boolean).join("\n")).filter(Boolean);
}

const oneLine = (s: string, max = 160) => {
  const flat = s.replace(/\s+/g, " ").trim();
  return flat.length > max ? flat.slice(0, max - 1) + "…" : flat;
};

const isExported = (node: ts.Node) =>
  ts.canHaveModifiers(node) && !!ts.getModifiers(node)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);

function signatureOf(node: ts.Node, sf: ts.SourceFile): string {
  if (ts.isFunctionDeclaration(node) && node.body) {
    return oneLine(sf.text.slice(node.getStart(sf), node.body.getStart(sf)).replace(/^export\s+(default\s+)?/, ""));
  }
  if (ts.isVariableDeclaration(node)) {
    const init = node.initializer;
    const head = sf.text.slice(node.getStart(sf), init ? init.getStart(sf) : node.end);
    if (init && (ts.isArrowFunction(init) || ts.isFunctionExpression(init))) {
      const arrow = sf.text.slice(init.getStart(sf), init.body.getStart(sf));
      return oneLine(`const ${head}${arrow}`);
    }
    return oneLine(`const ${head.replace(/=\s*$/, "")}`);
  }
  const text = sf.text.slice(node.getStart(sf), node.end);
  return oneLine(text.split("{")[0].replace(/^export\s+(default\s+)?/, ""));
}

function documentTs(file: string): FileDoc {
  const text = readFileSync(path.join(ROOT, file), "utf8");
  const sf = ts.createSourceFile(
    file,
    text,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const statements = [...sf.statements];
  // Skip "use client" / "use server": the header comes right after them.
  const isDirective = (s: ts.Statement | undefined) =>
    !!s && ts.isExpressionStatement(s) && ts.isStringLiteral(s.expression);
  let first = 0;
  while (isDirective(statements[first])) first++;
  // The header is the first comment at the top: before "use client", before the imports, or among
  // them. After the imports, a lone comment belongs to the code below it, unless nothing came before.
  let header = first > 0 ? (commentBlocks(text, statements[0].getFullStart())[0] ?? "") : "";
  let i = first;
  for (; !header && i < statements.length && ts.isImportDeclaration(statements[i]); i++) {
    header = commentBlocks(text, statements[i].getFullStart())[0] ?? "";
  }
  if (!header && statements[i]) {
    const blocks = commentBlocks(text, statements[i].getFullStart());
    if (blocks.length >= 2 || (i === first && blocks.length === 1)) header = blocks[0];
  }

  const entries: Entry[] = [];
  const missing: string[] = [];
  const add = (node: ts.Node, name: string, required: boolean, docNode: ts.Node = node) => {
    // The last comment right above the export. When it's also the file header (a one-export file
    // with a single comment), it documents both.
    const doc = commentBlocks(text, docNode.getFullStart()).at(-1) ?? "";
    entries.push({ name, signature: signatureOf(node, sf), doc });
    if (required && !doc) missing.push(name);
  };

  for (const s of statements) {
    if (ts.isExportAssignment(s)) {
      const blocks = commentBlocks(text, s.getFullStart());
      entries.push({ name: "default", signature: oneLine(s.getText(sf), 120), doc: blocks.at(-1) ?? "" });
      continue;
    }
    if (!isExported(s)) continue;
    const isDefault =
      ts.canHaveModifiers(s) && !!ts.getModifiers(s)?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword);
    if (ts.isFunctionDeclaration(s) || ts.isClassDeclaration(s)) {
      const name = s.name?.text ?? "default";
      add(s, isDefault ? `${name} (default)` : name, !FRAMEWORK_EXPORTS.has(name));
    } else if (ts.isVariableStatement(s)) {
      for (const d of s.declarationList.declarations) {
        const name = d.name.getText(sf);
        add(d, name, !FRAMEWORK_EXPORTS.has(name), s);
      }
    } else if (ts.isInterfaceDeclaration(s) || ts.isTypeAliasDeclaration(s) || ts.isEnumDeclaration(s)) {
      add(s, s.name.text, false); // types are listed, but their names usually say enough
    }
  }
  if (!header) missing.unshift("(file header)");
  return { file, header, entries, missing };
}

/** Python: the module docstring, and the docstring of each public top-level def or class. */
function documentPython(file: string): FileDoc {
  const text = readFileSync(path.join(ROOT, file), "utf8");
  const docstring = (from: string) => from.match(/^\s*(?:[rubf]*)("""|''')([\s\S]*?)\1/)?.[2].trim() ?? "";
  const header = docstring(text.replace(/^(#[^\n]*\n|\s*\n)*/, ""));
  const entries: Entry[] = [];
  const missing: string[] = [];
  const re = /^(async\s+def|def|class)\s+([A-Za-z_]\w*)([^\n]*?)(?::\s*\n|\n)/gm;
  for (const m of text.matchAll(re)) {
    const name = m[2];
    if (name.startsWith("_")) continue;
    const rest = text.slice(m.index! + m[0].length);
    // Multi-line signatures: skip to the line that ends the def.
    const body = m[0].trimEnd().endsWith(":") ? rest : rest.slice(rest.search(/\):\s*\n|:\s*\n/) + 2);
    const doc = docstring(body.replace(/^[^\n]*\n/, (l) => (l.trim() ? l : "")));
    entries.push({ name, signature: oneLine(`${m[1]} ${name}${m[3]}`.replace(/:$/, "")), doc });
    if (!doc) missing.push(name);
  }
  if (!header) missing.unshift("(module docstring)");
  return { file, header, entries, missing };
}

/** SQL: the comment above each table and view. */
function documentSql(file: string): FileDoc {
  const lines = readFileSync(path.join(ROOT, file), "utf8").split("\n");
  const header = lines
    .filter((l, i) => i < 5 && l.startsWith("--"))
    .map((l) => l.replace(/^--\s?/, ""))
    .join(" ");
  const entries: Entry[] = [];
  const missing: string[] = [];
  lines.forEach((line, i) => {
    const m = line.match(/^CREATE\s+(TABLE|MATERIALIZED VIEW)\s+(?:IF NOT EXISTS\s+)?(\w+)/i);
    if (!m) return;
    const comments: string[] = [];
    for (let j = i - 1; j >= 0 && lines[j].startsWith("--"); j--) comments.unshift(lines[j].replace(/^--\s?/, ""));
    const doc = comments.join(" ").trim();
    entries.push({ name: m[2], signature: `${m[1].toLowerCase()} ${m[2]}`, doc });
    if (!doc) missing.push(m[2]);
  });
  return { file, header, entries, missing };
}

/** Files that differ from origin/main: commits not pushed yet, staged and unstaged edits, and new files. */
function changedFiles(): Set<string> {
  const git = (...a: string[]) => {
    try {
      return execFileSync("git", a, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    } catch {
      return "";
    }
  };
  const base = git("merge-base", "HEAD", "origin/main").trim() || "HEAD";
  const names = git("diff", "--name-only", base) + git("ls-files", "--others", "--exclude-standard");
  return new Set(names.split("\n").filter(Boolean));
}

function documentAll(): FileDoc[] {
  return sourceFiles().map((f) =>
    f.endsWith(".py") ? documentPython(f) : f.endsWith(".sql") ? documentSql(f) : documentTs(f),
  );
}

// ---- HTML ----

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
/** Comments use a little Markdown: `code`, **bold**, paragraphs and "-" bullets. */
function prose(s: string): string {
  const inline = (t: string) =>
    esc(t)
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  return s
    .split(/\n\s*\n/)
    .map((para) => {
      const lines = para.split("\n").map((l) => l.trim());
      if (lines.every((l) => /^[-*] /.test(l))) {
        return `<ul>${lines.map((l) => `<li>${inline(l.slice(2))}</li>`).join("")}</ul>`;
      }
      if (lines.some((l) => /^[-*] /.test(l))) {
        return lines
          .map((l) => (/^[-*] /.test(l) ? `<p class="bullet">• ${inline(l.slice(2))}</p>` : `<p>${inline(l)}</p>`))
          .join("");
      }
      return `<p>${inline(lines.join(" "))}</p>`;
    })
    .join("");
}

/** docs/overview.md: a short hand-written introduction with "#" headings, paragraphs and lists. */
function overviewHtml(): string {
  const file = path.join(ROOT, "docs/overview.md");
  if (!existsSync(file)) return "";
  return readFileSync(file, "utf8")
    .split(/\n(?=#{1,3} )/)
    .map((chunk) => {
      const [first, ...rest] = chunk.split("\n");
      const h = first.match(/^(#{1,3}) (.*)/);
      if (!h) return prose(chunk);
      const level = h[1].length + 1;
      return `<h${level}>${esc(h[2])}</h${level}>${prose(rest.join("\n"))}`;
    })
    .join("");
}

function renderHtml(docs: FileDoc[]): string {
  const sections = SECTIONS.map(([prefix, title]) => ({
    title,
    files: docs.filter((d) => SECTIONS.find(([p]) => d.file.startsWith(p))?.[0] === prefix),
  })).filter((s) => s.files.length);

  const toc = sections
    .map(
      (s, i) =>
        `<li><a href="#s${i}">${esc(s.title)}</a> <span class="muted">(${s.files.length} file${s.files.length === 1 ? "" : "s"})</span></li>`,
    )
    .join("");
  const body = sections
    .map(
      (s, i) =>
        `<section class="part"><h2 id="s${i}">${esc(s.title)}</h2>${s.files
          .map(
            (d) =>
              `<article><h3><code>${esc(d.file)}</code></h3>${d.header ? prose(d.header) : ""}${
                d.entries.length
                  ? `<dl>${d.entries
                      .map(
                        (e) =>
                          `<dt><code>${esc(e.signature || e.name)}</code></dt><dd>${e.doc ? prose(e.doc) : ""}</dd>`,
                      )
                      .join("")}</dl>`
                  : ""
              }</article>`,
          )
          .join("")}</section>`,
    )
    .join("");

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Clueless: code documentation</title>
<style>
  @page { size: A4; margin: 18mm 16mm; }
  body { font: 10.5pt/1.45 -apple-system, "Segoe UI", Helvetica, Arial, sans-serif; color: #1b1f24; }
  h1 { font-size: 24pt; margin: 0 0 4pt; }
  h2 { font-size: 15pt; border-bottom: 1.5pt solid #1b1f24; padding-bottom: 3pt; margin-top: 0; }
  h3 { font-size: 10.5pt; margin: 14pt 0 4pt; }
  h3 code { background: none; padding: 0; font-weight: 700; }
  .part { break-before: page; }
  article { break-inside: avoid-page; }
  p { margin: 3pt 0; }
  ul { margin: 3pt 0 3pt 14pt; padding: 0; }
  dl { margin: 4pt 0 0 10pt; }
  dt { margin-top: 5pt; }
  dd { margin: 1pt 0 0 12pt; }
  code { font: 8.8pt/1.35 ui-monospace, Menlo, Consolas, monospace; background: #f2f3f5; padding: 0 2pt; border-radius: 2pt; }
  dt code { background: none; padding: 0; color: #0b4f8a; }
  .muted { color: #6b7280; }
  .bullet { margin-left: 8pt; }
  .toc { columns: 1; padding-left: 14pt; }
  a { color: inherit; text-decoration: none; }
</style></head><body>
<header><h1>Clueless</h1><p class="muted">Code documentation, generated from the comments in the code.</p></header>
${overviewHtml()}
<h2>Contents</h2><ol class="toc">${toc}</ol>
${body}
</body></html>`;
}

// ---- PDF ----

function findChrome(): string {
  const candidates = [
    process.env.CHROME_PATH,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "google-chrome",
    "google-chrome-stable",
    "chromium",
    "chromium-browser",
  ].filter((c): c is string => !!c);
  for (const c of candidates) {
    if (c.includes("/") ? existsSync(c) : spawnSync("which", [c]).status === 0) return c;
  }
  throw new Error("Chrome not found: install it or set CHROME_PATH to build the PDF.");
}

function writePdf(html: string, out: string) {
  const htmlFile = path.join(ROOT, ".docs-build/documentation.html");
  mkdirSync(path.dirname(htmlFile), { recursive: true });
  writeFileSync(htmlFile, html);
  mkdirSync(path.dirname(path.resolve(ROOT, out)), { recursive: true });
  const result = spawnSync(
    findChrome(),
    [
      "--headless=new",
      "--disable-gpu",
      "--no-sandbox",
      "--no-pdf-header-footer",
      `--print-to-pdf=${path.resolve(ROOT, out)}`,
      `file://${htmlFile}`,
    ],
    { encoding: "utf8", timeout: 120_000 },
  );
  if (result.status !== 0 || !existsSync(path.resolve(ROOT, out))) {
    throw new Error(`Chrome couldn't print the PDF: ${result.stderr?.slice(0, 500)}`);
  }
}

// ---- CLI ----

function main() {
  const [command = "check", ...args] = process.argv.slice(2);
  const docs = documentAll();

  if (command === "check") {
    // --changed: only files changed since main (committed or not), so new code must be documented
    // without first having to document every older file.
    const changed = args.includes("--changed") ? changedFiles() : null;
    const gaps = docs.filter((d) => d.missing.length && (!changed || changed.has(d.file)));
    const total = gaps.reduce((n, d) => n + d.missing.length, 0);
    for (const d of gaps) console.log(`${d.file}: ${d.missing.join(", ")}`);
    const checked = changed ? docs.filter((d) => changed.has(d.file)).length : docs.length;
    console.log(
      total
        ? `\n${total} undocumented item(s) in ${gaps.length} file(s). Add a short comment that says why it exists.`
        : changed
          ? `Everything you changed is documented (${checked} source file${checked === 1 ? "" : "s"}).`
          : `All ${checked} source files and their exports are documented.`,
    );
    process.exit(total ? 1 : 0);
  }

  if (command === "build") {
    const out =
      args[args.indexOf("--out") + 1] && args.includes("--out")
        ? args[args.indexOf("--out") + 1]
        : ".docs-build/documentation.pdf";
    const html = renderHtml(docs);
    const hash = createHash("sha256").update(html).digest("hex");
    // The PDF itself differs on every print (Chrome stamps the time), so compare the content instead.
    if (args.includes("--if-changed") && existsSync(path.join(ROOT, HASH_FILE))) {
      if (readFileSync(path.join(ROOT, HASH_FILE), "utf8").trim() === hash) {
        console.log("Documentation unchanged: keeping the current PDF.");
        return;
      }
    }
    writePdf(html, out);
    if (args.includes("--if-changed")) writeFileSync(path.join(ROOT, HASH_FILE), hash + "\n");
    console.log(`Wrote ${out}`);
    return;
  }

  console.error("Usage: tsx scripts/docs.ts check | build [--out file.pdf] [--if-changed]");
  process.exit(2);
}

main();
