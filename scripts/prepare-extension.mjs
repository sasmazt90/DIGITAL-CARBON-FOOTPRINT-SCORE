import fs from 'node:fs/promises';
import path from 'node:path';

const rootDir = process.cwd();
const sourceDir = path.join(rootDir, 'extension');
const targetDir = path.join(rootDir, 'dist', 'browser-extension');

await fs.rm(targetDir, { recursive: true, force: true });
await fs.mkdir(targetDir, { recursive: true });

const copyRecursive = async (fromDir, toDir) => {
  const entries = await fs.readdir(fromDir, { withFileTypes: true });

  for (const entry of entries) {
    const fromPath = path.join(fromDir, entry.name);
    const toPath = path.join(toDir, entry.name);

    if (entry.isDirectory()) {
      await fs.mkdir(toPath, { recursive: true });
      await copyRecursive(fromPath, toPath);
      continue;
    }

    await fs.copyFile(fromPath, toPath);
  }
};

await copyRecursive(sourceDir, targetDir);
console.log(`Prepared browser extension at ${targetDir}`);
