import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { StrictMode, Suspense, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	FederationProvider,
	RemoteComponent,
	RemoteErrorBoundary,
	useFederatedModule,
	useFederationRegistry,
	type FederationConfig,
} from '../../src/index.js';
import { loadVerifiedNamespace } from '../../src/loader/load-module.js';

vi.mock('../../src/loader/load-module.js', async (original) => ({
	...(await original<typeof import('../../src/loader/load-module.js')>()),
	loadVerifiedNamespace: vi.fn(),
}));

const load = vi.mocked(loadVerifiedNamespace);
const Hello = ({ who = 'world' }: { who?: string }) => <p>hello {who}</p>;
const Other = () => <p>other export</p>;

const module = (name: string) => ({
	name: name === 'liar' ? 'someone-else' : name,
	version: '1.0.0',
	entryUrl: `https://cdn.example.com/${name}.js`,
	integrity: 'x',
	exposes: ['default', 'Other'],
	description: null,
	tags: [],
});

const answer = (data: object) => new Response(JSON.stringify({ data }));
const registry = vi.fn(async (_url: unknown, init?: RequestInit) => {
	const { variables } = JSON.parse(init!.body as string) as { variables: { name?: string; filter?: { search: string } } };
	if (variables.name !== undefined) return answer({ module: module(variables.name) });
	const nodes = [module(variables.filter?.search ?? 'all')];
	return answer({ modules: { nodes, pageInfo: { hasNextPage: false, endCursor: null } } });
});

const config: FederationConfig = { registryUrl: 'https://registry.example.com/graphql', allowedOrigins: ['https://cdn.example.com'] };
const wrapper = ({ children }: { children: ReactNode }) => (
	<StrictMode>
		<FederationProvider config={{ ...config }}>{children}</FederationProvider>
	</StrictMode>
);

beforeEach(() => {
	vi.stubGlobal('fetch', registry);
	registry.mockClear();
	load.mockReset().mockResolvedValue({ default: Hello, Other });
});
afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

describe('RemoteComponent', () => {
	it('loads each module once for many consumers', async () => {
		render(
			<>
				<RemoteComponent name="shop" fallback="loading" />
				<RemoteComponent name="shop" componentProps={{ who: 'there' }} />
				<RemoteComponent name="shop" exportName="Other" />
			</>,
			{ wrapper },
		);
		expect(await screen.findByText('hello there')).toBeDefined();
		expect(await screen.findByText('other export')).toBeDefined();
		expect(screen.getByText('hello world')).toBeDefined();
		expect(load).toHaveBeenCalledOnce();
		expect(load.mock.calls[0]![0]).toMatchObject({ url: 'https://cdn.example.com/shop.js', integrity: 'x' });
	});

	it('can retry a failed load', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		load.mockRejectedValueOnce(new Error('offline'));
		const onError = vi.fn();
		render(
			<RemoteComponent
				name="shop"
				onError={onError}
				errorFallback={(error, reset) => <button onClick={reset}>retry {error.message}</button>}
			/>,
			{ wrapper },
		);
		fireEvent.click(await screen.findByText('retry offline'));
		expect(await screen.findByText('hello world')).toBeDefined();
		expect(load).toHaveBeenCalledTimes(2);
		expect(onError).toHaveBeenCalledOnce();
	});

	it('can retry when the hook is called above the boundary', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		load.mockRejectedValueOnce(new Error('offline'));
		function Shop() {
			const Loaded = useFederatedModule('shop');
			return (
				<RemoteErrorBoundary fallback={(_error, reset) => <button onClick={reset}>retry</button>}>
					<Suspense fallback="loading">
						<Loaded />
					</Suspense>
				</RemoteErrorBoundary>
			);
		}
		render(<Shop />, { wrapper });
		const retry = await screen.findByText('retry');
		// Eviction alone must not start another load.
		await act(async () => {});
		expect(load).toHaveBeenCalledOnce();
		fireEvent.click(retry);
		expect(await screen.findByText('hello world')).toBeDefined();
		expect(load).toHaveBeenCalledTimes(2);
	});

	const good = module('shop');
	it.each([
		['another name', { ...good, name: 'someone-else' }, { default: Hello }],
		['a missing exposes entry', { ...good, exposes: [] }, { default: Hello }],
		['a failed download', good, new Error('404')],
		['a missing export', good, {}],
	])('queries the registry again after %s', async (_name, first, outcome) => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		// The first answer is stale; the retry must see the republished module.
		registry.mockImplementationOnce(async () => answer({ module: { ...first, integrity: 'old' } }));
		load.mockImplementation(async ({ integrity }) => {
			if (integrity !== 'old') return { default: Hello };
			if (outcome instanceof Error) throw outcome;
			return outcome;
		});
		render(<RemoteComponent name="shop" errorFallback={(_error, reset) => <button onClick={reset}>retry</button>} />, { wrapper });
		fireEvent.click(await screen.findByText('retry'));
		expect(await screen.findByText('hello world')).toBeDefined();
		expect(registry).toHaveBeenCalledTimes(2);
	});

	it.each([
		['liar', 'default'],
		['shop', 'hidden'],
	])('refuses module %s export %s without loading', async (name, exportName) => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		render(<RemoteComponent name={name} exportName={exportName} />, { wrapper });
		expect(await screen.findByText('Failed to load remote module')).toBeDefined();
		expect(load).not.toHaveBeenCalled();
	});

	it('resets when the module or export changes', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const { rerender } = render(<RemoteComponent name="shop" exportName="hidden" />, { wrapper });
		await screen.findByText('Failed to load remote module');
		rerender(<RemoteComponent name="shop" exportName="Other" />);
		expect(await screen.findByText('other export')).toBeDefined();
	});
});

describe('FederationProvider', () => {
	function Named() {
		const Loaded = useFederatedModule('shop', { range: '^1' });
		return (
			<Suspense fallback="loading">
				<Loaded />
			</Suspense>
		);
	}
	const getAccessToken = async () => 'tok';
	const shared = { 'host-lib': {} };
	const tree = (change: Partial<FederationConfig> = {}) => (
		<StrictMode>
			{/* A new object with new arrays every time. */}
			<FederationProvider
				config={{ ...config, allowedOrigins: [...config.allowedOrigins], getAccessToken, shared: { ...shared }, ...change }}
			>
				<Named />
			</FederationProvider>
		</StrictMode>
	);

	it('keeps the cache for equal values and empties it on a change', async () => {
		const { rerender } = render(tree());
		await screen.findByText('hello world');
		rerender(tree());
		await act(async () => {});
		expect(load).toHaveBeenCalledOnce();

		// Changes accumulate, so that each step alters exactly one value.
		const change: Partial<FederationConfig> = { allowedOrigins: ['https://cdn2.example.com'] };
		rerender(tree(change));
		await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
		change.getAccessToken = async () => 'other';
		rerender(tree(change));
		await waitFor(() => expect(load).toHaveBeenCalledTimes(3));
		change.shared = { 'host-lib': {} };
		rerender(tree(change));
		await waitFor(() => expect(load).toHaveBeenCalledTimes(4));
	});

	it('is required', () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		expect(() => renderHook(() => useFederatedModule('shop'))).toThrow(/FederationProvider is required/);
		const { container } = render(<RemoteErrorBoundary fallback="caught">fine</RemoteErrorBoundary>);
		expect(container.textContent).toBe('fine');
	});
});

describe('useFederationRegistry', () => {
	const names = (modules: readonly { name: string }[]) => modules.map((item) => item.name);

	it('lists and refetches', async () => {
		const { result } = renderHook(() => useFederationRegistry(), { wrapper });
		await waitFor(() => expect(result.current.isLoading).toBe(false));
		expect(names(result.current.modules)).toEqual(['all']);
		expect(result.current.pageInfo).toEqual({ hasNextPage: false, endCursor: null });
		const before = registry.mock.calls.length;
		act(() => result.current.refetch());
		await waitFor(() => expect(result.current.isLoading).toBe(false));
		expect(registry.mock.calls.length).toBe(before + 1);
	});

	it('never applies a stale response', async () => {
		const held: (() => void)[] = [];
		vi.stubGlobal('fetch', async (url: unknown, init?: RequestInit) => {
			if (init!.body!.toString().includes('"old"')) await new Promise<void>((resolve) => held.push(resolve));
			return registry(url, init);
		});
		const { result, rerender } = renderHook(({ search }) => useFederationRegistry({ search }), {
			wrapper,
			initialProps: { search: 'old' },
		});
		await waitFor(() => expect(held.length).toBeGreaterThan(0));
		rerender({ search: 'new' });
		await waitFor(() => expect(names(result.current.modules)).toEqual(['new']));
		await act(async () => held.forEach((release) => release()));
		expect(names(result.current.modules)).toEqual(['new']);
	});

	it('reports errors', async () => {
		vi.stubGlobal('fetch', async () => new Response('', { status: 500 }));
		const { result } = renderHook(() => useFederationRegistry(), { wrapper });
		await waitFor(() => expect(result.current.error?.message).toMatch(/status 500/));
		expect(result.current.modules).toEqual([]);
	});
});
