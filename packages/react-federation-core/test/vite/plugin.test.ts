// @vitest-environment node
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { provideShared } from '../../src/loader/shared/index.js';
import { buildRemote } from '../browser/build-remote.js';

// Inside the package, so that the fixtures resolve its dependencies.
let root: string;
let out: string;

beforeAll(async () => {
	root = await mkdtemp(join(fileURLToPath(new URL('../..', import.meta.url)), '.tmp-fixture-'));
	out = await mkdtemp(join(tmpdir(), 'federation-'));
	// Without the package's own `sideEffects: false`, which would drop bare imports.
	await mkdir(join(root, 'node_modules/esm-only'), { recursive: true });
	await writeFile(join(root, 'package.json'), JSON.stringify({ name: 'fixture', type: 'module' }));
	await writeFile(
		join(root, 'node_modules/esm-only/package.json'),
		JSON.stringify({ name: 'esm-only', type: 'module', exports: { '.': { import: './index.js' } } }),
	);
	await writeFile(join(root, 'node_modules/esm-only/index.js'), 'export const greet = 1; export default 2;');
	await writeFile(join(root, 'esm.ts'), "import value, { greet } from 'esm-only';\nexport const sum = greet + value;\n");
	await writeFile(join(root, 'lazy.ts'), "export default () => import('./other');\n");
	await writeFile(join(root, 'other.ts'), 'export default 1;\n');
	await writeFile(join(root, 'styles.ts'), "import './styles.css';\nexport default 1;\n");
	await writeFile(join(root, 'styles.css'), 'body { color: red; }');
});

afterAll(async () => {
	await rm(root, { recursive: true, force: true });
	await rm(out, { recursive: true, force: true });
});

describe('federatedRemote', () => {
	it('emits one file without imports and its sha384 value', async () => {
		const directory = join(out, 'one');
		const { code, integrity } = await buildRemote(directory, { entry: 'remote.tsx' });
		expect((await readdir(directory)).sort()).toEqual(['remote-entry.js', 'remote-entry.js.integrity']);
		expect(code).not.toMatch(/^\s*import[\s{*'"]/m);
		expect(code).not.toContain('process.env');
		expect(integrity).toBe(`sha384-${createHash('sha384').update(code).digest('base64')}`);
	});

	it('offers every export of react and react/jsx-runtime', async () => {
		await writeFile(join(root, 'all.ts'), "export * as react from 'react';\nexport * as jsx from 'react/jsx-runtime';\n");
		const require = createRequire(import.meta.url);
		const host = { react: require('react') as object, 'react/jsx-runtime': require('react/jsx-runtime') as object };
		await buildRemote(join(out, 'all'), { entry: 'all.ts', fileName: 'all.mjs' }, root);
		provideShared(host);
		const built = (await import(/* @vite-ignore */ pathToFileURL(join(out, 'all/all.mjs')).href)) as Record<string, object>;
		// The build reads React's production exports; the development build has more.
		const development = ['act', 'captureOwnerStack'];
		for (const [name, namespace] of [
			['react', host.react],
			['jsx', host['react/jsx-runtime']],
		] as const) {
			const missing = Object.keys(namespace).filter((key) => !(key in built[name]!) && !development.includes(key));
			expect(missing).toEqual([]);
		}
	});

	it('takes an ES-module-only shared dependency from the host', async () => {
		await buildRemote(join(out, 'esm'), { entry: 'esm.ts', shared: ['esm-only'], fileName: 'esm.mjs' }, root);
		provideShared({ 'esm-only': { greet: 40, default: 2 } });
		const built = (await import(/* @vite-ignore */ pathToFileURL(join(out, 'esm/esm.mjs')).href)) as { sum: number };
		expect(built.sum).toBe(42);
	});

	it.each([
		['a second chunk', 'lazy.ts'],
		['an asset', 'styles.ts'],
	])('fails a build with %s', async (_name, entry) => {
		await expect(buildRemote(join(out, entry), { entry }, root)).rejects.toThrow(/single ES module file/);
	});

	it('fails for a shared dependency that is not installed', async () => {
		await writeFile(join(root, 'unknown.ts'), "import value from 'not-installed';\nexport default value;\n");
		await expect(buildRemote(join(out, 'unknown'), { entry: 'unknown.ts', shared: ['not-installed'] }, root)).rejects.toThrow(
			/Cannot resolve/,
		);
	});
});
