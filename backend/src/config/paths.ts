import fs from 'fs';
import path from 'path';

/**
 * The backend folder (the one with package.json). Found by walking up, because
 * __dirname differs between src/, dist/ and the single-file production bundle.
 */
const findBackendRoot = (): string => {
  let dir = __dirname;
  while (!fs.existsSync(path.join(dir, 'package.json'))) {
    const parent = path.dirname(dir);
    if (parent === dir) return process.cwd();
    dir = parent;
  }
  return dir;
};

export const BACKEND_ROOT = findBackendRoot();
