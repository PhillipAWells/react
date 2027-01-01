# @pawells/react-auth

OpenID Connect Authorization Code + PKCE authentication for React, built on [`oidc-client-ts`](https://github.com/authts/oidc-client-ts), with a `fetch` that sends the token only where you allow it. Written for Keycloak.

[![npm](https://img.shields.io/npm/v/@pawells/react-auth)](https://www.npmjs.com/package/@pawells/react-auth)
[![License](https://img.shields.io/badge/license-MIT-blue)](./LICENSE)

## Installation

Only dev builds of 4.0.0 are published so far. Without `@dev` you get an empty placeholder.

```sh
npm install @pawells/react-auth@dev react
```

Requires React 19 and Node 22 or later. ESM only.

## Usage

```tsx
import { AuthProvider, useAuth } from '@pawells/react-auth';

export const Root = () => (
	<AuthProvider
		authority="https://id.example.com/realms/demo"
		client_id="my-app"
		redirect_uri={`${window.location.origin}/auth/callback`}
		post_logout_redirect_uri={window.location.origin}
	>
		<App />
	</AuthProvider>
);

function App() {
	const { isLoading, isAuthenticated, login, logout } = useAuth();
	if (isLoading) return <p>Loading</p>;
	return isAuthenticated ? <button onClick={() => void logout()}>Sign out</button> : <button onClick={() => void login()}>Sign in</button>;
}
```

### Authenticated requests

```ts
import { createAuthFetch, useAuth } from '@pawells/react-auth';

const { getAccessToken } = useAuth();
const authFetch = createAuthFetch(getAccessToken, { allowedOrigins: ['https://api.example.com'] });
await authFetch('https://api.example.com/items');
```

Without `allowedOrigins`, only the page's own origin receives the token.

### Apollo Client

```ts
const httpLink = new HttpLink({ uri: 'https://api.example.com/graphql', fetch: authFetch });
```

For a WebSocket, pass the token when connecting:

```ts
const wsLink = new GraphQLWsLink(
	createClient({
		url: 'wss://api.example.com/graphql',
		connectionParams: async () => ({ authorization: `Bearer ${await getAccessToken()}` }),
	}),
);
```

A WebSocket has no origin check: give it only a URL you trust.

## Security

- Tokens are kept in `sessionStorage`. `storageType="localStorage"` keeps the session across tabs and restarts, and leaves the refresh token readable by any script injected into your origin for as long as it stays there.
- Use a public client. There is no setting for a client secret or for disabling PKCE.
- Tokens are refreshed only with a refresh token. The hidden-iframe renewal of `oidc-client-ts` is not used.

## Migration from 3.x

- `useAuthAxios` and `createAuthApolloLink` are replaced by `createAuthFetch`. For Axios, use its `fetch` adapter with `createAuthFetch`, or call `getAccessToken` in your own interceptor after checking the request's origin.
- `parseJwt` and `isTokenExpired` are gone: use `user.profile` and `user.expired`.
- `AuthContextProvider` and the `./context`, `./hooks`, `./integrations` and `./utils` entry points are gone. Import from the package root.
- `AuthProvider` accepts only the settings in [SPEC.md](./SPEC.md); other `oidc-client-ts` settings are ignored.
- `AuthError` is a plain `Error` with `code` and `cause`: use `error.code`.

## License

MIT. See [LICENSE](./LICENSE).
