import { accessSync, constants, lstatSync, realpathSync } from "node:fs";
import { isAbsolute, join, sep } from "node:path";

export type RootSnapshot = Readonly<{ path: string; dev: bigint; ino: bigint }>;

export class InvalidRoot extends Error {
  constructor() { super("Invalid filesystem root"); }
}

function directory(path: string) {
  const stat = lstatSync(path, { bigint: true });
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw new InvalidRoot();
  accessSync(path, constants.X_OK);
  return stat;
}

export function validateRoot(path: string, original?: RootSnapshot): RootSnapshot {
  try {
    if (!isAbsolute(path)) throw new InvalidRoot();
    let current: string = sep;
    let stat = directory(current);
    for (const component of path.split(sep)) {
      if (!component) continue;
      current = join(current, component);
      stat = directory(current);
    }
    if (current !== path || realpathSync(path) !== path) throw new InvalidRoot();
    const { dev, ino } = stat;
    if (original && (original.path !== path || original.dev !== dev || original.ino !== ino)) throw new InvalidRoot();
    return original ?? Object.freeze({ path, dev, ino });
  } catch {
    throw new InvalidRoot();
  }
}
