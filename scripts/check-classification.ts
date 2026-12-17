// Publish check: stops a render when a post's classification is unresolved.
//
// Runs by itself before every render (_quarto.yml, project: pre-render).
//   One post rendered   -> only that post is checked.
//   Full render/preview -> every post is checked.
// To check every post without rendering, from the project root:
//   quarto run scripts/check-classification.ts
//
// It only reads the YAML at the top of each post. It never changes a file.
// Runs with the Deno that ships inside Quarto: nothing to install. Keep it free
// of imports: importing a library makes Deno write a deno.lock file in the repo.
//
// WHAT IT DOES NOT PREVENT
// - Unfinished posts next to the one you render. They only give a warning, but
//   Quarto still adds their cards to the gallery pages and the homepage. If you
//   commit and push _site after that warning, those cards reach production.
// - Anything after the render. Netlify publishes the committed _site and does
//   not run this check, so a push is never stopped here.
//
// YAML IT CAN READ
// It has its own small reader for chart-type, component-chart-types, technique,
// project-format and categories. Every other line is ignored. Accepted forms:
//   technique: "Modeling"      'Modeling'      Modeling      (comments allowed)
//   technique:                 ""      null      ~           (all mean blank)
//   categories: ["A", "B"]     on one line or several
//   categories:                one "- A" per line
// Stops with a message, rather than guess: text blocks (| or >), {a: b} maps,
// nested lists, anchors (& and *), tags such as !expr, values that continue on
// the next line, unclosed quotes or brackets, a field written twice, and a
// classification field that is indented (categories is not checked for this).
// Not detected:
// - A misspelled field name ("techniques:") is ignored like any other line. For
//   a required field the post then stops as "missing"; for technique it passes.
// - YAML outside the first block of the post (a later block, _metadata.yml).
// - Errors in the rest of the YAML. Quarto reports those itself.

// ---- Approved values ------------------------------------------------------

const CHART_TYPES = [
  "Bar", "Line", "Scatter / dot", "Distribution", "Slope / dumbbell",
  "Heatmap / matrix", "Area", "Map", "Table", "Network / flow",
  "Composition", "Mixed panels", "Other",
];
const MIXED = "Mixed panels";
const COMPONENTS = CHART_TYPES.filter((t) => t !== MIXED);
const TECHNIQUES = [
  "Statistical analysis", "Modeling", "Simulation", "Text analysis",
  "Geospatial analysis",
];
const FORMATS = ["Chart", "Shiny app", "Interactive story", "R package"];

// A new topic only gives a warning. Add it here to silence the warning.
const TOPICS = [
  "Bob's Burgers", "Business & Finance", "Community Challenge",
  "Pharma & Healthcare", "Transport & Energy", "Probability & Chance",
  "Science & Environment",
];
// Project categories that are not topics (years are recognized separately).
const NOT_TOPICS = ["Standalone Visualization", "Shiny", "R Package"];

const FIELDS = [
  "chart-type", "component-chart-types", "technique", "project-format",
];
const FOLDERS = ["data_visualizations", "projects"];

// Index page, not a chart: counted in the gallery but not classified.
const EXEMPT = ["30dcc_2026_gallery.qmd"];

// ---- Helpers --------------------------------------------------------------

type Problem = { file: string; field: string; text: string };
const problems: Problem[] = [];
const warnings: Problem[] = [];

const baseName = (file: string) => file.split("/").pop() ?? file;
const isTodo = (value: string) => /\bTODO\b/i.test(value);
const list = (values: string[]) => values.join(", ");

// Posts in the two galleries, without files or folders that Quarto skips.
function isPost(file: string): boolean {
  const parts = file.split("/");
  return FOLDERS.includes(parts[0]) && parts.length > 1 &&
    file.endsWith(".qmd") && !parts.some((p) => /^[_.]/.test(p)) &&
    !EXEMPT.includes(baseName(file));
}

function exists(path: string): boolean {
  try {
    Deno.statSync(path);
    return true;
  } catch {
    return false;
  }
}

function walk(folder: string, found: string[] = []): string[] {
  for (const entry of Deno.readDirSync(folder)) {
    const path = `${folder}/${entry.name}`;
    if (entry.isDirectory) walk(path, found);
    else found.push(path);
  }
  return found;
}

// Reads only the classification fields. A form it doesn't recognize stops the
// render with a message; it is never skipped in silence.
type Fields = Record<string, string[]>;

function readFields(file: string): Fields {
  const text = Deno.readTextFileSync(file).replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const block = text.match(/^---[ \t]*\n([\s\S]*?)\n(?:---|\.\.\.)[ \t]*(?:\n|$)/);
  if (!block) throw new Error("no YAML block at the top of the file");
  const lines = block[1].split("\n");
  const fields: Fields = {};
  for (const name of [...FIELDS, "categories"]) {
    const key = new RegExp(`^(["']?)${name}\\1[ \\t]*:(?=[ \\t]|$)`);
    const at = lines.flatMap((line, i) => key.test(line) ? [i] : []);
    if (at.length > 1) throw new Error(`"${name}" appears ${at.length} times`);
    if (name !== "categories" && lines.some((l) => key.test(l.trimStart()) && /^\s/.test(l))) {
      throw new Error(`"${name}" is indented. Move it to the start of the line`);
    }
    if (at.length === 1) {
      const rest = [lines[at[0]].replace(key, ""), ...lines.slice(at[0] + 1)];
      fields[name] = readValue(rest, name);
    }
  }
  return fields;
}

// One value, ["a", "b"], or a list with one "- a" per line.
function readValue(lines: string[], name: string): string[] {
  const bad = () => new Error(`"${name}" is written in a form this check can't read`);
  const quoted = `"(?:[^"\\\\]|\\\\.)*"|'(?:[^']|'')*'`;
  const clean = (raw: string) => {
    const v = raw.trim();
    if (v.startsWith('"')) return v.slice(1, -1).replace(/\\(.)/g, "$1").trim();
    if (v.startsWith("'")) return v.slice(1, -1).replaceAll("''", "'").trim();
    return /^(~|null)$/i.test(v) ? "" : v;
  };
  const scalar = (raw: string) => {
    const v = raw.trim();
    if (v === "" || v.startsWith("#")) return "";
    const found = v.match(new RegExp(`^(${quoted}|[^"'\\[\\]{}|>&*!%@\`#].*?)(?:\\s+#.*)?$`));
    if (!found) throw bad();
    return clean(found[1]);
  };

  // ["a", "b"], on one line or several
  if (lines[0].trim().startsWith("[")) {
    const item = new RegExp(`^(?:${quoted}|[^"'\\[\\]{},#][^\\[\\]{},#]*)`);
    let rest = lines.join("\n").trimStart().slice(1);
    const values: string[] = [];
    while (true) {
      rest = rest.replace(/^(?:\s+|,|#[^\n]*)+/, "");
      if (rest.startsWith("]")) return values.filter((v) => v !== "");
      const found = rest.match(item);
      if (!found) throw bad();
      values.push(clean(found[0]));
      rest = rest.slice(found[0].length);
      if (!/^\s*(?:#[^\n]*\s*)?[,\]]/.test(rest)) throw bad();
    }
  }

  // Lines that belong to this field: indented, or starting with "- "
  const more: string[] = [];
  for (const line of lines.slice(1)) {
    if (/^\s*(#.*)?$/.test(line)) continue;
    if (!/^(\s|-(\s|$))/.test(line)) break;
    more.push(line.trim());
  }
  const first = scalar(lines[0]);
  if (more.length === 0) return first === "" ? [] : [first];
  if (first !== "" || !more.every((l) => /^-(\s|$)/.test(l))) throw bad();
  return more.map((l) => scalar(l.slice(1))).filter((v) => v !== "");
}

// ---- The rules ------------------------------------------------------------

function checkPost(file: string) {
  const stop = (field: string, text: string) => problems.push({ file, field, text });
  const warn = (field: string, text: string) => warnings.push({ file, field, text });

  let yaml: Fields;
  try {
    yaml = readFields(file);
  } catch (error) {
    const reason = error instanceof Error ? error.message.split("\n")[0] : String(error);
    stop("YAML", reason);
    return;
  }

  const texts = (field: string) => yaml[field] ?? [];

  // TODO in any classification field, whatever the kind of post.
  for (const field of FIELDS) {
    if (texts(field).some(isTodo)) {
      stop(field, "is still TODO. Choose a value" +
        (field === "technique" ? ", or delete the line if no technique applies" : ""));
    }
  }

  // One approved value. Blank passes when the field is optional.
  const single = (field: string, allowed: string[], required: boolean) => {
    const values = texts(field);
    if (values.some(isTodo)) return;
    if (values.length === 0) {
      if (required) stop(field, `is missing. Use one of: ${list(allowed)}`);
    } else if (values.length > 1) {
      stop(field, `has ${values.length} values. Only one is allowed`);
    } else if (!allowed.includes(values[0])) {
      stop(field, `"${values[0]}" is not an approved value. Use one of: ${list(allowed)}`);
    }
  };

  const categories = texts("categories");
  single("technique", TECHNIQUES, false);

  if (file.startsWith("projects/")) {
    single("project-format", FORMATS, true);
    const topics = categories.filter((c) => !/^\d{4}$/.test(c) && !NOT_TOPICS.includes(c));
    if (topics.some(isTodo)) {
      stop("categories", "the project topic is still TODO. Choose a topic");
    } else if (topics.length === 0) {
      warn("categories", "has no project topic, so the Topic filter won't find this project");
    }
    for (const topic of topics.filter((t) => !isTodo(t) && !TOPICS.includes(t))) {
      warn("categories", `"${topic}" is not a known topic. Fine if it is new; otherwise check the spelling`);
    }
    return;
  }

  if (categories.some(isTodo)) stop("categories", "is still TODO. Choose a value");
  single("chart-type", CHART_TYPES, true);

  const type = texts("chart-type");
  const parts = texts("component-chart-types");
  if (parts.some(isTodo) || type.some(isTodo)) return;
  for (const part of parts.filter((p) => !COMPONENTS.includes(p))) {
    stop("component-chart-types", `"${part}" is not an approved value. Use: ${list(COMPONENTS)}`);
  }
  if (type[0] === MIXED && new Set(parts).size < 2) {
    stop("component-chart-types", `needs at least two different types when chart-type is "${MIXED}"`);
  } else if (type.length === 1 && type[0] !== MIXED && parts.length > 0) {
    stop("component-chart-types", `is only for "${MIXED}". Delete the line, or change chart-type`);
  }
}

// ---- Run ------------------------------------------------------------------

const input = Deno.env.get("QUARTO_PROJECT_INPUT_FILES");
const checkAll = Deno.env.get("QUARTO_PROJECT_RENDER_ALL") === "1" || !input;

const root = Deno.cwd().replaceAll("\\", "/") + "/";
const files = checkAll
  ? FOLDERS.flatMap((folder) => walk(folder))
  : input.split("\n").map((f) => f.trim().replaceAll("\\", "/").replace(root, "").replace(/^\.\//, ""));

const posts = files.filter(isPost).sort();
posts.forEach(checkPost);

// Other posts with something unresolved don't stop a single-post render. But
// Quarto still adds their cards to the gallery pages, so they are pointed out.
const others: Problem[] = [];
if (!checkAll && posts.length > 0) {
  const [ownProblems, ownWarnings] = [problems.splice(0), warnings.splice(0)];
  FOLDERS.flatMap((folder) => walk(folder))
    .filter((file) => isPost(file) && !posts.includes(file)).sort().forEach(checkPost);
  others.push(...problems.splice(0));
  warnings.splice(0);
  problems.push(...ownProblems);
  warnings.push(...ownWarnings);
}

function report(items: Problem[]) {
  for (const file of new Set(items.map((i) => i.file))) {
    console.error(`\n  ${file}`);
    for (const item of items.filter((i) => i.file === file)) {
      console.error(`    - ${item.field}: ${item.text}`);
    }
  }
}

if (warnings.length > 0) {
  console.error("\nClassification check: to look at (doesn't stop the render)");
  report(warnings);
}

if (others.length > 0 && problems.length === 0) {
  console.error("\nClassification check: other posts are unfinished. This render goes on,");
  console.error("but Quarto adds their cards to the gallery pages. This warning does NOT keep them");
  console.error("off the live site. Finish or move them, and render again, before you commit _site:");
  report(others);
}

if (problems.length > 0) {
  const count = new Set(problems.map((p) => p.file)).size;
  console.error(`\nCLASSIFICATION CHECK: STOPPED. Nothing was rendered.`);
  console.error(`${problems.length} to fix in ${count} ${count === 1 ? "file" : "files"}:`);
  report(problems);
  console.error("\nFix the YAML at the top of each file, save it, and render again.\n");
  if (Deno.env.get("QUARTO_PROJECT_RENDER_ALL") === "1" && !exists("_site")) {
    console.error("WARNING: this was a full render, so Quarto had already deleted _site.");
    console.error("Rendered pages you had not committed are gone, and Git can't bring them back.");
    console.error("  1. Read the whole list first:    git status --short");
    console.error("  2. Last committed version back:  git restore _site/");
    console.error("Step 2 also discards any uncommitted change still in _site. If a line in the");
    console.error("list could be real work, copy or commit it first. Posts (.qmd) are not affected.\n");
  }
  Deno.exit(1);
}

if (posts.length > 0) {
  console.error(`Classification check passed: ${posts.length} ${posts.length === 1 ? "post" : "posts"}.`);
}
