// Brings the Obsidian vault (the Library's only content source, ADR 0016) into .notes/vault.
// With NOTES_DIR set (the notes repo folder, e.g. Dereck's local Obsidian checkout, usually in a git-ignored .env),
// nothing is downloaded: the site reads that folder, unpushed notes included.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";

if (!process.env.NOTES_DIR && existsSync(".env")) process.loadEnvFile(".env");

const REPO = "https://github.com/ayorick23/software-development-engineering-and-data-science.git";
const TARGET = ".notes/vault";

const git = (...args) => execFileSync("git", args, { stdio: "inherit" });

if (process.env.NOTES_DIR) {
  console.log(`[notes] using NOTES_DIR=${process.env.NOTES_DIR}`);
} else if (existsSync(`${TARGET}/.git`)) {
  git("-C", TARGET, "fetch", "--depth", "1", "origin", "HEAD");
  git("-C", TARGET, "reset", "--hard", "FETCH_HEAD");
} else {
  // core.longpaths: some university notes exceed Windows' 260-character path limit.
  git("-c", "core.longpaths=true", "clone", "--depth", "1", REPO, TARGET);
}
