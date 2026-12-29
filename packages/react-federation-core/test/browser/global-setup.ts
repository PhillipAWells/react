import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { TestProject } from 'vitest/node';
import { buildRemote } from './build-remote.js';

declare module 'vitest' {
	export interface ProvidedContext {
		remote: { origin: string; integrity: string; missingIntegrity: string };
	}
}

/** Builds the fixtures and serves them, with a registry, from a second origin. */
export default async function setup(project: TestProject) {
	const directory = await mkdtemp(join(tmpdir(), 'federation-'));
	const remote = await buildRemote(join(directory, 'remote'), { entry: 'remote.tsx' });
	const missing = await buildRemote(join(directory, 'missing'), { entry: 'needs-react-dom.ts', shared: ['react-dom'] });
	const files: Record<string, string> = {
		'/remote.js': remote.code,
		'/tampered.js': `${remote.code}\n;globalThis.tampered = true;`,
		'/missing.js': missing.code,
	};
	let origin = '';
	const server = createServer((request, response) => {
		response.setHeader('access-control-allow-origin', '*');
		response.setHeader('access-control-allow-headers', 'content-type, authorization');
		const path = request.url ?? '';
		if (request.method === 'OPTIONS') return void response.writeHead(204).end();
		if (path === '/redirect.js') return void response.writeHead(302, { location: '/remote.js' }).end();
		if (path === '/graphql') {
			const module = {
				name: 'counter',
				version: '1.0.0',
				entryUrl: `${origin}/remote.js`,
				integrity: remote.integrity,
				exposes: ['default'],
				description: null,
				tags: [],
			};
			response.setHeader('content-type', 'application/json');
			return void response.end(JSON.stringify({ data: { module } }));
		}
		const file = files[path];
		if (file === undefined) return void response.writeHead(404).end();
		response.setHeader('content-type', 'text/javascript');
		response.end(file);
	});
	await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
	origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
	project.provide('remote', { origin, integrity: remote.integrity, missingIntegrity: missing.integrity });

	return async () => {
		server.closeAllConnections();
		server.close();
		await rm(directory, { recursive: true, force: true });
	};
}
