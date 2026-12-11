import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, "..");
const dartI18nDir = path.resolve(
  projectRoot,
  "../OASX/lib/config/translation"
);
const outDir = path.resolve(projectRoot, "src/i18n/locales");

function parseDartStringLiteral(src, start) {
  let i = start;
  let isRaw = false;
  if (src[i] === "r" && (src[i + 1] === "'" || src[i + 1] === '"')) {
    isRaw = true;
    i += 1;
  }
  const quote = src[i];
  const triple = src.slice(i, i + 3) === quote.repeat(3);
  const delim = triple ? quote.repeat(3) : quote;
  i += delim.length;

  let value = "";
  while (i < src.length) {
    if (src.startsWith(delim, i)) {
      i += delim.length;
      return { value, next: i };
    }
    if (!isRaw && src[i] === "\\") {
      const esc = src[i + 1];
      if (esc === "n") value += "\n";
      else if (esc === "r") value += "\r";
      else if (esc === "t") value += "\t";
      else if (esc === "\\") value += "\\";
      else if (esc === "'") value += "'";
      else if (esc === '"') value += '"';
      else if (esc === "$") value += "$";
      else value += esc ?? "";
      i += 2;
      continue;
    }
    value += src[i];
    i += 1;
  }
  throw new Error(`Unterminated string literal at offset ${start}`);
}

function skipWhitespaceAndComments(src, idx) {
  let i = idx;
  while (i < src.length) {
    if (/\s/.test(src[i])) {
      i += 1;
    } else if (src.startsWith("//", i)) {
      const nl = src.indexOf("\n", i);
      i = nl === -1 ? src.length : nl + 1;
    } else if (src.startsWith("/*", i)) {
      const end = src.indexOf("*/", i + 2);
      i = end === -1 ? src.length : end + 2;
    } else {
      break;
    }
  }
  return i;
}

function parseAdjacentStrings(src, idx) {
  let i = skipWhitespaceAndComments(src, idx);
  let combined = "";
  let found = false;
  while (i < src.length) {
    const ch = src[i];
    if (
      ch === "'" ||
      ch === '"' ||
      (ch === "r" && (src[i + 1] === "'" || src[i + 1] === '"'))
    ) {
      const parsed = parseDartStringLiteral(src, i);
      combined += parsed.value;
      i = skipWhitespaceAndComments(src, parsed.next);
      found = true;
    } else {
      break;
    }
  }
  return found ? { value: combined, next: i } : null;
}

function parseI18nConstants(filePath) {
  const src = fs.readFileSync(filePath, "utf8");
  const constants = {};
  const regex = /static\s+const\s+String\s+([A-Za-z0-9_]+)\s*=/g;
  let match;
  while ((match = regex.exec(src)) !== null) {
    const name = match[1];
    const str = parseAdjacentStrings(src, regex.lastIndex);
    if (str) {
      constants[name] = str.value;
      regex.lastIndex = str.next;
    }
  }
  return constants;
}

function parseDartTranslationMaps(filePath, constants) {
  const src = fs.readFileSync(filePath, "utf8");
  const result = {};
  const mapDecl = /final\s+Map<String,\s*String>\s+([A-Za-z0-9_]+)\s*=\s*\{/g;
  let match;

  while ((match = mapDecl.exec(src)) !== null) {
    let i = mapDecl.lastIndex;
    while (i < src.length) {
      i = skipWhitespaceAndComments(src, i);
      if (src[i] === "}") {
        i += 1;
        break;
      }
      if (src.startsWith("...", i)) {
        // Spread entry like ..._us_ui,
        const commaOrEnd = src.indexOf(",", i);
        const braceEnd = src.indexOf("}", i);
        if (commaOrEnd !== -1 && (braceEnd === -1 || commaOrEnd < braceEnd)) {
          i = commaOrEnd + 1;
        } else {
          i = braceEnd === -1 ? src.length : braceEnd;
        }
        continue;
      }

      let key = null;
      if (src.startsWith("I18n.", i)) {
        const idMatch = /^I18n\.([A-Za-z0-9_]+)/.exec(src.slice(i));
        if (!idMatch) {
          throw new Error(`Invalid I18n key in ${filePath} at ${i}`);
        }
        const constName = idMatch[1];
        key = constants[constName] ?? constName;
        i += idMatch[0].length;
      } else {
        const keyStr = parseAdjacentStrings(src, i);
        if (!keyStr) {
          // Advance safely to next comma or closing brace
          i += 1;
          continue;
        }
        key = keyStr.value;
        i = keyStr.next;
      }

      i = skipWhitespaceAndComments(src, i);
      if (src[i] !== ":") {
        continue;
      }
      i = skipWhitespaceAndComments(src, i + 1);

      const valStr = parseAdjacentStrings(src, i);
      if (valStr) {
        result[key] = valStr.value;
        i = valStr.next;
      } else if (src.startsWith("I18n.", i)) {
        const idMatch = /^I18n\.([A-Za-z0-9_]+)/.exec(src.slice(i));
        if (idMatch) {
          result[key] = constants[idMatch[1]] ?? idMatch[1];
          i += idMatch[0].length;
        }
      }

      i = skipWhitespaceAndComments(src, i);
      if (src[i] === ",") {
        i += 1;
      }
    }
    mapDecl.lastIndex = i;
  }

  return result;
}

function upperFirstWord(str) {
  return str
    .split(" ")
    .map((word) =>
      word.length > 0 ? word[0].toUpperCase() + word.slice(1) : word
    )
    .join(" ");
}

const constants = parseI18nConstants(path.join(dartI18nDir, "i18n_content.dart"));
const zhCn = parseDartTranslationMaps(path.join(dartI18nDir, "i18n_cn.dart"), constants);
const enUsBase = parseDartTranslationMaps(path.join(dartI18nDir, "i18n_us.dart"), constants);

// Also merge additional OAS bundled translations if present
const oasAddZhPath = path.resolve(
  projectRoot,
  "../OnmyojiAutoScript/assets/i18n/zh-CN.json"
);
if (fs.existsSync(oasAddZhPath)) {
  const oasAddZh = JSON.parse(fs.readFileSync(oasAddZhPath, "utf8"));
  Object.assign(zhCn, oasAddZh);
}

const enUs = { ...enUsBase };
for (const key of Object.keys(zhCn)) {
  if (!(key in enUs)) {
    enUs[key] = upperFirstWord(key.replace(/_/g, " "));
  }
}

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(
  path.join(outDir, "zh-CN.json"),
  JSON.stringify(zhCn, null, 2) + "\n",
  "utf8"
);
fs.writeFileSync(
  path.join(outDir, "en-US.json"),
  JSON.stringify(enUs, null, 2) + "\n",
  "utf8"
);

console.log(
  `Synced i18n dictionaries: zh-CN=${Object.keys(zhCn).length} keys, en-US=${Object.keys(enUs).length} keys`
);
