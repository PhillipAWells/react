import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { federatedRemote, type FederatedRemoteOptions } from '../../src/vite/index.js';

export const fixtureRoot = fileURLToPath(new URL('./fixture', import.meta.url));

/** Builds a fixture and returns the emitted file and integrity value. */
export async function buildRemote(outDir: string, options: FederatedRemoteOptions, root = fixtureRoot) {
	await build({ root, configFile: false, logLevel: 'silent', plugins: [federatedRemote(options)], build: { outDir } });
	const fileName = options.fileName ?? 'remote-entry.js';
	return {
		code: await readFile(join(outDir, fileName), 'utf8'),
		integrity: (await readFile(join(outDir, `${fileName}.integrity`), 'utf8')).trim(),
	};
}
