/**
 * Colors of the code windows, after Dereck's editor (desing_reference/elements/code.png). Written for this site:
 * the VS Code theme in that screenshot is GPL, so none of its files are copied here.
 */
const ink = "#c5c5cb";
const teal = "#14e5d4";
const orange = "#ffb638";
const blue = "#28a9ff";
const purple = "#a95eff";
const magenta = "#e66dff";
const pink = "#ff478d";
const red = "#ff5c5c";
const green = "#42dd76";
const olive = "#b3c47a";
const gray = "#8a8a96";

const rule = (scope: string[], foreground: string, fontStyle?: string) => ({
  scope,
  settings: { foreground, ...(fontStyle && { fontStyle }) },
});

export const codeTheme = {
  name: "dereck-dark",
  type: "dark" as const,
  colors: {
    "editor.background": "#141417",
    "editor.foreground": ink,
    "terminal.background": "#141417",
    "titleBar.activeBackground": "#141417",
    "titleBar.activeForeground": ink,
    "editorLineNumber.foreground": "#80808d",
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
