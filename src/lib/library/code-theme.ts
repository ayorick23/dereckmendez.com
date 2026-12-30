/**
 * Colors of the code windows, one theme per site theme, after Dereck's editor (desing_reference/elements/code.png). Written for this site:
 * the VS Code theme in that screenshot is GPL, so none of its files are copied here.
 */
interface Palette {
  background: string;
  lineNumber: string;
  ink: string;
  teal: string;
  orange: string;
  blue: string;
  purple: string;
  magenta: string;
  pink: string;
  red: string;
  green: string;
  olive: string;
  gray: string;
}

const dark: Palette = {
  background: "#141417",
  lineNumber: "#80808d",
  ink: "#c5c5cb",
  teal: "#14e5d4",
  orange: "#ffb638",
  blue: "#28a9ff",
  purple: "#a95eff",
  magenta: "#e66dff",
  pink: "#ff478d",
  red: "#ff5c5c",
  green: "#42dd76",
  olive: "#b3c47a",
  gray: "#8a8a96",
};

/** The same hues, darkened until they read on white. */
const light: Palette = {
  background: "#ffffff",
  lineNumber: "#6b7280",
  ink: "#2b2f38",
  teal: "#0b7a70",
  orange: "#a34f00",
  blue: "#0b62c4",
  purple: "#6d32d1",
  magenta: "#a21caf",
  pink: "#c2185b",
  red: "#c62828",
  green: "#177245",
  olive: "#5c6b1f",
  gray: "#666b78",
};

const rule = (scope: string[], foreground: string, fontStyle?: string) => ({
  scope,
  settings: { foreground, ...(fontStyle && { fontStyle }) },
});

const buildTheme = (name: string, type: "dark" | "light", palette: Palette) => {
  const { background, lineNumber, ink, teal, orange, blue, purple, magenta, pink, red, green, olive, gray } = palette;
  return {
    name,
    type,
    colors: {
      "editor.background": background,
      "editor.foreground": ink,
      "terminal.background": background,
      "titleBar.activeBackground": background,
      "titleBar.activeForeground": ink,
      "editorLineNumber.foreground": lineNumber,
    },
    tokenColors: [
      { settings: { foreground: ink } },
      rule(["string", "string.quoted", "punctuation.definition.string"], green),
      rule(["constant.character.escape", "constant.other.placeholder", "string.regexp"], teal),
      rule(["meta.fstring storage.type.string", "storage.type.string.python"], purple),
      rule(["constant.character.format.placeholder", "punctuation.section.embedded"], red),
      rule(["meta.template.expression", "meta.embedded.line"], ink),
      rule(["constant.numeric", "constant.language", "support.constant"], red),
      rule(["variable.other.constant", "constant.other.caps"], pink),
      rule(["keyword", "keyword.control", "keyword.operator", "storage.modifier"], orange),
      rule(["keyword.operator.comparison"], blue),
      rule(["storage.type", "storage.type.function", "storage.type.class", "storage.type.function.async"], teal),
      rule(["entity.name.function", "support.function", "meta.function-call.generic", "variable.function"], blue),
      rule(["entity.name.type", "entity.name.class", "entity.other.inherited-class", "support.class"], purple),
      rule(["support.type", "storage.type.numeric", "support.type.python"], purple),
      rule(["variable.parameter", "entity.other.attribute-name"], magenta, "italic"),
      rule(["variable.language"], magenta, "italic"),
      rule(["entity.name.function.decorator", "punctuation.definition.decorator", "meta.decorator"], magenta, "italic"),
      rule(["variable.other.readwrite", "variable.other.normal", "punctuation.definition.variable"], pink),
      rule(["entity.name.tag", "support.type.property-name"], pink),
      rule(["entity.name.section", "markup.heading"], blue, "bold"),
      rule(["markup.bold"], orange, "bold"),
      rule(["markup.italic"], olive, "italic"),
      rule(["comment", "punctuation.definition.comment"], gray, "italic"),
      rule(["string.quoted.docstring", "string.quoted.docstring punctuation.definition.string"], olive, "italic"),
    ],
  };
};

export const codeThemes = [buildTheme("dereck-dark", "dark", dark), buildTheme("dereck-light", "light", light)];
