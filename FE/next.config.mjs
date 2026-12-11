import path from 'node:path';
import { fileURLToPath } from 'node:url';
const directory = path.dirname(fileURLToPath(import.meta.url));
export default {
  output: 'export',
  transpilePackages: ['gradepath-core'],
  turbopack: { root: path.resolve(directory, '..') },
  images: { unoptimized: true },
};
