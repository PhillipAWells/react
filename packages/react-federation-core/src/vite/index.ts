import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { isAbsolute, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Plugin } from 'vite';
import { SHARED_SCOPE_KEY } from '../loader/shared/index.js';

const PREFIX = '\0federation-shared:';
const ALWAYS_SHARED = ['react', 'react/jsx-runtime'];

export interface FederatedRemoteOptions {
	/** Module whose exports the remote exposes. Defaults to `src/index.ts`. */
	entry?: string;
	/** Specifiers taken from the host, besides `react` and `react/jsx-runtime`. */
	shared?: readonly string[];
	/** Defaults to `remote-entry.js`. */
	fileName?: string;
}

/** The code of the virtual module standing in for a shared specifier. */
function shim(specifier: string, names: readonly string[]): string {
	const exported = names.filter((name) => name !== 'default' && name !== '__esModule');
	const name = JSON.stringify(specifier);
	return [
		`const scope = globalThis[Symbol.for(${JSON.stringify(SHARED_SCOPE_KEY)})];`,
		`const m = scope?.[${name}];`,
		`if (!m) throw new Error('Shared dependency ' + ${name} + ' is not provided by the host');`,
		'export default m.default ?? m;',
		...exported.map((key, i) => `const _${i} = m[${JSON.stringify(key)}];\nexport { _${i} as ${JSON.stringify(key)} };`),
	].join('\n');
}

/**
 * Builds a remote module: one self-contained ES module file that takes shared
 * dependencies from the host, and its integrity value in `<file>.integrity`.
 */
export function federatedRemote(options: FederatedRemoteOptions = {}): Plugin {
	const shared = new Set([...ALWAYS_SHARED, ...(options.shared ?? [])]);
	const fileName = options.fileName ?? 'remote-entry.js';
	let root = process.cwd();
	let outDir = 'dist';

	return {
		name: 'pawells:federated-remote',
		apply: 'build',
		enforce: 'pre',
		config: () => ({
			// Library builds leave this to the consumer, and a remote has none.
			define: { 'process.env.NODE_ENV': JSON.stringify('production') },
			// The host provides the production JSX runtime only, whatever NODE_ENV the build runs in.
			oxc: { jsx: { development: false } },
			publicDir: false,
			build: {
				lib: { entry: options.entry ?? 'src/index.ts', formats: ['es'], fileName: () => fileName },
				sourcemap: false,
			},
		}),
		configResolved(config) {
			root = config.root;
			outDir = resolve(root, config.build.outDir);
		},
		resolveId(source) {
			return shared.has(source) ? PREFIX + source : null;
		},
		async load(id) {
			if (!id.startsWith(PREFIX)) return null;
			const specifier = id.slice(PREFIX.length);
			// The export names come from the module installed for this build.
			const require = createRequire(join(root, 'package.json'));
			let namespace: object;
			try {
				namespace = require(require.resolve(specifier)) as object;
			} catch {
				const resolved = await this.resolve(specifier, join(root, 'package.json'), { skipSelf: true });
				const file = resolved?.id.split('?')[0];
				if (!file || !isAbsolute(file)) return this.error(`Cannot resolve shared dependency "${specifier}"`);
				namespace = (await import(/* @vite-ignore */ pathToFileURL(file).href)) as object;
			}
			return shim(specifier, Object.keys(namespace));
		},
		generateBundle: {
			// After Vite's own plugins have added their assets, such as extracted CSS.
			order: 'post',
			handler(output, bundle) {
				const files = Object.values(bundle);
				const [chunk] = files;
				if (output.format !== 'es' || files.length !== 1 || chunk?.type !== 'chunk') {
					this.error(`A remote must be a single ES module file, but the build emits: ${Object.keys(bundle).join(', ')}`);
				}
				const imports = [...chunk.imports, ...chunk.dynamicImports];
				if (imports.length > 0) this.error(`A remote must not import other files: ${imports.join(', ')}`);
			},
		},
		async writeBundle() {
			const digest = createHash('sha384')
				.update(await readFile(join(outDir, fileName)))
				.digest('base64');
			await writeFile(join(outDir, `${fileName}.integrity`), `sha384-${digest}\n`);
			this.info(`${fileName} integrity: sha384-${digest}`);
		},
	};
}
