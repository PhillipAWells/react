// @vitest-environment node
import { readFileSync } from 'node:fs';
import { buildSchema, parse, validate } from 'graphql';
import { describe, expect, it, vi } from 'vitest';
import { FederationRegistryClient, ModuleNotFoundError, OriginError, ServiceConnectionError } from '../../src/index.js';
import { MODULE_QUERY, MODULES_QUERY } from '../../src/client/documents.js';

const registryUrl = 'https://registry.example.com/graphql';
const module = {
	name: 'shop',
	version: '1.0.0',
	entryUrl: 'https://cdn.example.com/r.js',
	integrity: 'x',
	exposes: ['default'],
	description: null,
	tags: [],
};
const page = { nodes: [module], pageInfo: { hasNextPage: false, endCursor: null } };

function client(body: unknown, init?: ResponseInit, extra: object = {}) {
	const send = vi.fn<typeof fetch>(async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), init));
	const instance = new FederationRegistryClient({ registryUrl, fetch: send, ...extra });
	const sent = () => {
		const [, request] = send.mock.calls[0]!;
		return { request: request!, body: JSON.parse(request!.body as string) as { query: string; variables: unknown } };
	};
	return { instance, send, sent };
}

describe('contract', () => {
	const schema = buildSchema(readFileSync(new URL('../../../../schema/federation-registry.graphql', import.meta.url), 'utf8'));

	it.each([MODULE_QUERY, MODULES_QUERY])('%s validates against the schema', (document) => {
		expect(validate(schema, parse(document))).toEqual([]);
	});
});

describe('FederationRegistryClient', () => {
	it('sends static documents with variables', async () => {
		const one = client({ data: { module } });
		await expect(one.instance.getModule('shop', '^1')).resolves.toEqual(module);
		expect(one.sent().body).toEqual({ query: MODULE_QUERY, variables: { name: 'shop', range: '^1' } });
		expect(one.sent().request).toMatchObject({ method: 'POST', redirect: 'error', credentials: 'omit' });

		const many = client({ data: { modules: page } });
		await expect(many.instance.listModules({ search: 's', tag: 't', first: 5, after: 'c' })).resolves.toEqual(page);
		expect(many.sent().body).toEqual({ query: MODULES_QUERY, variables: { filter: { search: 's', tag: 't' }, first: 5, after: 'c' } });

		const all = client({ data: { modules: page } });
		await all.instance.listModules();
		expect(all.sent().body.variables).toEqual({});
	});

	it.each([
		['a token', async () => 'tok', 'Bearer tok'],
		['no token', async () => null, null],
	])('handles %s', async (_name, getAccessToken, header) => {
		const { instance, sent } = client({ data: { module } }, undefined, { getAccessToken });
		await instance.getModule('shop');
		expect(new Headers(sent().request.headers).get('authorization')).toBe(header);
	});

	it.each(['http://registry.example.com', '/graphql', 'https://u:p@registry.example.com'])('rejects the URL %s', (url) => {
		expect(() => new FederationRegistryClient({ registryUrl: url })).toThrow(OriginError);
	});

	it.each<[string, unknown, ResponseInit?]>([
		['an HTTP error', {}, { status: 500 }],
		['GraphQL errors', { errors: [{ message: 'x' }], data: { module } }],
		['invalid JSON', 'not json'],
		['no data', {}],
		['a wrong module', { data: { module: { ...module, exposes: 'default' } } }],
		['a wrong field', { data: { module: { ...module, version: 1 } } }],
	])('reports %s', async (_name, body, init) => {
		await expect(client(body, init).instance.getModule('shop')).rejects.toBeInstanceOf(ServiceConnectionError);
	});

	it.each([
		{},
		{ modules: { nodes: {}, pageInfo: {} } },
		{ modules: { nodes: [], pageInfo: { hasNextPage: 'no', endCursor: null } } },
		{ modules: { nodes: [null], pageInfo: page.pageInfo } },
	])('rejects the list %j', async (data) => {
		await expect(client({ data }).instance.listModules()).rejects.toBeInstanceOf(ServiceConnectionError);
	});

	it('reports a module that does not exist', async () => {
		await expect(client({ data: { module: null } }).instance.getModule('gone')).rejects.toBeInstanceOf(ModuleNotFoundError);
	});

	it('times out, also while waiting for the token', async () => {
		const { instance, send } = client({}, undefined, { timeoutMs: 20, getAccessToken: () => new Promise(() => {}) });
		await expect(instance.getModule('shop')).rejects.toThrow(/timed out/);
		expect(send).not.toHaveBeenCalled();
	});

	it('lets the caller abort', async () => {
		const { instance } = client({ data: { module } });
		const controller = new AbortController();
		const pending = instance.getModule('shop', undefined, { signal: controller.signal });
		controller.abort();
		await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
		await expect(instance.getModule('shop', undefined, { signal: controller.signal })).rejects.toMatchObject({ name: 'AbortError' });
	});
});
