import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';

const projectRoot = process.cwd();
const distDir = path.join(projectRoot, 'dist');
const staticFiles = ['app-ads.txt', 'assets/social-preview.png'];

if (!existsSync(distDir)) {
  process.exit(0);
}

for (const fileName of staticFiles) {
  const sourcePath = path.join(projectRoot, fileName);
  const targetPath = path.join(distDir, path.basename(fileName));

  if (!existsSync(sourcePath)) {
    continue;
  }

  mkdirSync(path.dirname(targetPath), { recursive: true });
  copyFileSync(sourcePath, targetPath);
}
