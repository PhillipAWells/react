# @pawells/react-federation-core

Load remote React modules after verifying where they come from and what they contain. A GraphQL registry names each module's URL and hash; the code runs only if both pass.

[![npm](https://img.shields.io/npm/v/@pawells/react-federation-core)](https://www.npmjs.com/package/@pawells/react-federation-core)
[![License](https://img.shields.io/badge/license-MIT-blue)](./LICENSE)

Read [what verification does not protect against](./SPEC.md#limits) before using it.

## Installation

Only dev builds of 4.0.0 are published so far. Without `@dev` you get an empty placeholder.

```sh
npm install @pawells/react-federation-core@dev react
# to build remote modules
npm install --save-dev vite
```

Requires React 19 and Node 22 or later. ESM only.

## Host setup

```tsx
import { FederationProvider, RemoteComponent } from '@pawells/react-federation-core';

export const App = ({ getAccessToken }: { getAccessToken: () => Promise<string | null> }) => (
	<FederationProvider
		config={{
			registryUrl: 'https://registry.example.com/graphql',
			allowedOrigins: ['https://modules.example.com'],
			getAccessToken,
		}}
	>
		<RemoteComponent name="shop" range="^1" fallback={<p>Loading</p>} componentProps={{ title: 'Shop' }} />
	</FederationProvider>
);
```

Keep `getAccessToken` the same function between renders (for example from `@pawells/react-auth`, or wrapped in `useCallback`). A new function counts as a configuration change and loads everything again.

To use the hooks directly:

```tsx
import { RemoteErrorBoundary, useFederatedModule, useFederationRegistry } from '@pawells/react-federation-core';
import { Suspense } from 'react';

function Shop() {
	const Loaded = useFederatedModule('shop', { exportName: 'Shop' });
	return (
		<RemoteErrorBoundary fallback={(error, reset) => <button onClick={reset}>Retry</button>}>
			<Suspense fallback="Loading">
				<Loaded />
			</Suspense>
		</RemoteErrorBoundary>
	);
}

function Catalogue() {
	const { modules, isLoading, error } = useFederationRegistry({ tag: 'dashboard' });
	// ...
}
```

`useFederatedModule` needs a `Suspense` boundary below `FederationProvider`. A failed load is retried after a `RemoteErrorBoundary` has caught it: the retry queries the registry again. The boundary can be in the component that calls the hook, as above, or around it.

## Building a remote

```ts
// vite.config.ts
import { federatedRemote } from '@pawells/react-federation-core/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [federatedRemote({ entry: 'src/index.ts', shared: ['@mui/material'] })],
});
```

`vite build` writes `dist/remote-entry.js` and `dist/remote-entry.js.integrity`. Publish the file, and register its URL and integrity value in your registry. Do not set `build.lib` yourself.

The file is self-contained: a build that would produce a second chunk or a separate asset, such as a CSS file, fails. Inline what the module needs.

`react` and `react/jsx-runtime` always come from the host. List every other library that must be a single instance (`react-dom`, a UI library with context) in `shared`, and pass the same modules to the host:

```tsx
import * as ReactDOM from 'react-dom';
import * as Material from '@mui/material';

const shared = { 'react-dom': ReactDOM, '@mui/material': Material };
<FederationProvider config={{ registryUrl, allowedOrigins, shared }}>{children}</FederationProvider>;
```

A shared entry the host does not provide makes the load fail with its name. Specifiers are matched exactly, so subpaths need their own entries.

## Content Security Policy

The host page needs:

- `script-src 'self' blob:`, because the verified bytes are imported from a Blob URL;
- the registry origin and the module origins in `connect-src`.

With this policy a loaded module cannot import further scripts from other origins.

Module servers must allow the host's origin with CORS, and must not redirect.

## Migration from 1.x

- The registry is queried with GraphQL ([contract](./SPEC.md#registry-contract)), not REST. `serviceUrl` is now `registryUrl`, and `allowedOrigins` is required.
- `apiKey` and static `bearerToken` authentication are gone: use `getAccessToken`.
- Webpack and `vite-plugin-federation` remotes are not supported. Rebuild remotes with `federatedRemote`.
- The loaders, `useFederationContext`, `getModuleVersions`, `getRegistryStats` and the subpath entry points are gone.
- `useFederatedModule(name, { range, exportName })` replaces `useFederatedModule(id, exposedPath)`. A missing export is an error; there is no fallback to `default`.
- `RemoteComponent` takes `name` and `exportName` instead of `moduleId` and `exposedPath`.

## License

MIT. See [LICENSE](./LICENSE).
