import type { ExpressiveCodePlugin } from "astro-expressive-code";
import { h, select } from "@expressive-code/core/hast";

const NAMES: Record<string, string> = {
  bash: "Bash",
  sh: "Shell",
  shell: "Shell",
  powershell: "PowerShell",
  python: "Python",
  sql: "SQL",
  dax: "DAX",
  yaml: "YAML",
  json: "JSON",
  toml: "TOML",
  ini: "INI",
  env: ".env",
  csv: "CSV",
  xml: "XML",
  html: "HTML",
  scss: "SCSS",
  r: "R",
  javascript: "JavaScript",
  java: "Java",
  csharp: "C#",
  matlab: "MATLAB",
  cql: "CQL",
  dockerfile: "Dockerfile",
  markdown: "Markdown",
  nginx: "Nginx",
  redis: "Redis",
  jinja: "Jinja",
  excel: "Excel",
  mermaid: "Mermaid",
};

/** Blocks that aren't code: folder trees, program output, sketches. */
const PLAIN = ["", "plaintext", "text", "txt", "plain"];
/** Commands are typed one by one: no line numbers. */
const TERMINAL = ["bash", "sh", "shell", "zsh", "console", "powershell", "ps1", "cmd", "bat"];

/** Name shown on a code window, or undefined when the block has no language. */
export function languageName(lang: string): string | undefined {
  const key = lang.toLowerCase();
  if (PLAIN.includes(key)) return undefined;
  return NAMES[key] ?? lang;
}

/**
 * Gives every block the terminal's window frame, with its language at the right end of the title bar, and decides
 * which ones get line numbers. Goes before the line numbers plugin, which reads that choice.
 */
export function codeWindow(): ExpressiveCodePlugin {
  return {
    name: "Code window",
    hooks: {
      preprocessLanguage: ({ codeBlock }) => {
        const lang = codeBlock.language.toLowerCase();
        codeBlock.props.showLineNumbers ??= !PLAIN.includes(lang) && !TERMINAL.includes(lang);
      },
      postprocessRenderedBlock: ({ codeBlock, renderData }) => {
        const frame = select("figure.frame", renderData.blockAst) ?? renderData.blockAst;
        const header = select("figcaption", frame);
        if (!header) return;
        const classes = frame.properties.className;
        if (Array.isArray(classes) && !classes.includes("is-terminal")) classes.push("is-terminal");
        const name = languageName(codeBlock.language);
        if (name) header.children.push(h("span", { className: "code-lang" }, name));
      },
    },
  };
}
