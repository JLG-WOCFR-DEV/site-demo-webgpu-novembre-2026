import { readFileSync, writeFileSync } from "node:fs";

const source = new URL("../design/tokens.json", import.meta.url);
const tokens = JSON.parse(readFileSync(source, "utf8"));
const banner = "Généré par tools/tokens.mjs à partir de design/tokens.json.";
const float = n => Number.isInteger(n) ? n.toFixed(1) : String(n);
const quoteFont = family => /\s/.test(family) ? JSON.stringify(family) : family;
const hex = ({ components }) => "#" + components.map(channel => Math.round(channel * 255).toString(16).padStart(2, "0")).join("");
const colorCss = value => value.alpha === undefined ? hex(value)
  : `rgba(${value.components.map(n => Math.round(n * 255)).join(", ")}, ${value.alpha})`;
const dimension = value => `${value.value}${value.unit}`;

function cssValue({ $type: type, $value: value }) {
  switch (type) {
    case "color": return colorCss(value);
    case "fontFamily": return value.map(quoteFont).join(", ");
    case "dimension":
    case "duration": return dimension(value);
    case "cubicBezier": return `cubic-bezier(${value.join(", ")})`;
    case "number": return String(value);
    case "shadow": return [value.offsetX, value.offsetY, value.blur, value.spread].map(dimension).join(" ") + " " + colorCss(value.color);
    default: throw new Error(`Type de jeton inconnu ${type}`);
  }
}

function rustToken(name, { $type: type, $value: value }) {
  const ident = name.toUpperCase().replaceAll("-", "_");
  if (type === "color") {
    const rgb = value.components.map(n => Math.round(n * 255)).join(", ");
    return `pub const ${ident}: [f32; 4] = rgba([${rgb}], ${float(value.alpha ?? 1)});`;
  }
  if (type === "number") return `pub const ${ident}: f32 = ${float(value)};`;
  if (type === "cubicBezier") return `pub const ${ident}: [f32; 4] = [${value.map(float).join(", ")}];`;
  if (type === "duration") return `pub const ${ident}_MS: u32 = ${value.value};`;
  if (type === "dimension") return `pub const ${ident}_PX: u32 = ${value.value};`;
  return `pub const ${ident}: &str = ${JSON.stringify(cssValue({ $type: type, $value: value })).replaceAll("\\/", "/")};`;
}

const entries = Object.entries(tokens);
const css = `/* ${banner} */\n:root {\n${entries.map(([name, token]) => `  --cn-${name}: ${cssValue(token)};`).join("\n")}\n}\n`;
const jsTokens = Object.fromEntries(entries.map(([name, token]) => [
  name, token.$type === "number" ? token.$value : token.$type === "duration" ? token.$value.value : cssValue(token),
]));
const motion = Object.fromEntries(Object.entries(jsTokens).filter(([key]) => /^(dur|ease|spring)-/.test(key)));
const js = `// ${banner}\nexport const tokens = ${JSON.stringify(jsTokens, null, 2)} as const;\n`
  + `\nexport const motionTokens = ${JSON.stringify(motion, null, 2)} as const;\n`;
const rgba = `const fn rgba(rgb: [u8; 3], alpha: f32) -> [f32; 4] {
    [
        rgb[0] as f32 / 255.0,
        rgb[1] as f32 / 255.0,
        rgb[2] as f32 / 255.0,
        alpha,
    ]
}`;
const rs = `// ${banner}\n${rgba}\n\n${entries.map(([name, token]) => rustToken(name, token)).join("\n")}\n`;
const outputs = [
  ["../src/carnet/tokens.css", css], ["../src/carnet/tokens.generated.ts", js],
  ["../crates/carnet-theme/src/tokens.rs", rs],
];
for (const [path, expected] of outputs) {
  const target = new URL(path, import.meta.url);
  if (!process.argv.includes("--check")) writeFileSync(target, expected);
  else if (readFileSync(target, "utf8") !== expected) {
    console.error(`${path} est périmé. Lance npm run carnet:tokens.`);
    process.exitCode = 1;
  }
}
