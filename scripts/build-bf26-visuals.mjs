import { writeFile } from 'node:fs/promises';
import { bf26VisualData } from '../server/bf26-visual-data.mjs';

await writeFile('dist/assets/bf26-visual-data.json', JSON.stringify(bf26VisualData()));
