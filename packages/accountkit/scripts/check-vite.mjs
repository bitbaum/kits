/* global process, console */
// Refuse a workspace whose installed vite 8 is older than 8.3.7.
//
// better-auth depends on vitest, so vite (and its dev server) sits in the
// production dependency tree of every product that installs accountkit.
// vite before 8.3.7 has a critical dev-server advisory (remote code
// execution). Products pin it with the pnpm override `vite@8: ^8.3.7`; this
// check makes accountkit's own verify fail when the resolved copy is older,
// so the floor cannot slip here unnoticed.
import { existsSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const FLOOR = [8, 3, 7];

/** Is `version` (x.y.z) at or above the floor, for vite 8? Other majors are not this advisory's. */
export function meetsFloor(version) {
  const parts = version.split("-")[0].split(".").map(Number);
  if (parts[0] !== FLOOR[0]) return true;
  for (let i = 1; i < 3; i++) {
    if ((parts[i] ?? 0) > FLOOR[i]) return true;
    if ((parts[i] ?? 0) < FLOOR[i]) return false;
  }
  return true;
}

/** Every vite version installed in pnpm's store above `start`. */
export function installedVites(start) {
  const found = new Set();
  for (let dir = start; ; dir = dirname(dir)) {
    const store = join(dir, "node_modules", ".pnpm");
    if (existsSync(store))
      for (const entry of readdirSync(store)) {
        const match = /^vite@(\d+\.\d+\.\d+[^_]*)/.exec(entry);
        if (match) found.add(match[1]);
      }
    if (dirname(dir) === dir) break;
  }
  return [...found];
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const versions = installedVites(dirname(fileURLToPath(import.meta.url)));
  const old = versions.filter((v) => !meetsFloor(v));
  if (old.length) {
    console.error(
      `vite ${old.join(", ")} is installed: below ${FLOOR.join(".")}, which fixes a critical dev-server advisory. ` +
        "Add the pnpm override `vite@8: ^8.3.7` and reinstall.",
    );
    process.exit(1);
  }
  console.log(
    `vite floor ${FLOOR.join(".")}: ${versions.length ? versions.join(", ") : "no vite installed"}, ok`,
  );
}
