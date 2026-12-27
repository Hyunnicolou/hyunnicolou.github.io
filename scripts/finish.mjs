// Publish the generated static files directly, without a second rendering pass.
import { writeFile } from 'node:fs/promises';
await writeFile(new URL('../docs/.nojekyll', import.meta.url), '');
