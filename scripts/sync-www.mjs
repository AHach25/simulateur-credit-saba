import { copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const files = ['index.html', 'styles.css', 'app.js', 'engine.js'];
mkdirSync('www', { recursive: true });
for (const file of files) {
  copyFileSync(file, join('www', file));
}
console.log(`Synced ${files.length} web files to www/`);
