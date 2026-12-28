import { existsSync } from "node:fs";
import { resolve } from "node:path";

// NOTES_DIR (the notes repo folder, e.g. Dereck's local Obsidian checkout) can live in a git-ignored .env.
if (!process.env.NOTES_DIR && existsSync(".env")) process.loadEnvFile(".env");

/** Folder inside the notes repo that holds the vault. */
const VAULT_SUBDIR = "Software Development Engineering and Data Science";

/** Absolute path to the vault root: inside NOTES_DIR when set, otherwise the copy fetched by scripts/fetch-notes.mjs. */
export function vaultDir(): string {
  return resolve(process.env.NOTES_DIR ?? ".notes/vault", VAULT_SUBDIR);
}
