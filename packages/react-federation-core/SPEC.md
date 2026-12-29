# @pawells/react-federation-core specification

Entry points: `@pawells/react-federation-core` (host) and `@pawells/react-federation-core/vite` (build plugin). Peers: `react` 19; `vite` 8 (optional, plugin only).

## Registry contract

The registry is a GraphQL endpoint offering at least the schema in [`schema/federation-registry.graphql`](https://github.com/PhillipAWells/react/blob/main/schema/federation-registry.graphql). The server resolves version ranges and returns `null` for a module the caller may not see.

Requests are `POST` with static documents and variables, `credentials: 'omit'`, `redirect: 'error'`, no referrer, and `Authorization: Bearer` only when `getAccessToken` returns a token.

## `FederationRegistryClient`

`new FederationRegistryClient({ registryUrl, getAccessToken?, timeoutMs?, fetch? })` (`FederationRegistryClientOptions`). `registryUrl` must pass the URL policy without an allowlist.

| Method                                                        | Result                                                |
| ------------------------------------------------------------- | ----------------------------------------------------- |
| `getModule(name, range?, { signal? })`                        | `FederationModule`; `ModuleNotFoundError` when `null` |
| `listModules({ search?, tag?, first?, after? }, { signal? })` | `ModulePage`: `nodes`, `pageInfo`                     |

HTTP errors, GraphQL errors, invalid JSON, a wrong response shape and timeout (default 10 s, including the token) give `ServiceConnectionError`. A caller's abort rejects with the signal's reason. Related types: `ListModulesParams`, `RequestOptions`.

## URL policy

`checkUrl(url, allowedOrigins?)` returns a `URL` or throws `OriginError` with a `reason`, checked in this order:

1. `too-long`: more than 8192 bytes of UTF-8.
2. `not-absolute`: not parsable without a base.
3. `scheme`: not `https`, or `http` on `localhost`, `127.0.0.1` or `[::1]`.
4. `userinfo`: a user name or password.
5. `origin`: the serialised origin is not exactly an entry of `allowedOrigins`. Entries are not normalised, so write them as `https://host[:port]`: lower case, punycode, no default port, no trailing slash. No wildcards.

Without `allowedOrigins` the `origin` check is skipped. A value that is given but is not an array allows no origin.

Parsing follows the WHATWG URL standard.

## Integrity

`verifyIntegrity(bytes, integrity)` accepts exactly one `sha256-`, `sha384-` or `sha512-` token with padded base64 and nothing around it. A malformed value, a different digest or missing WebCrypto (insecure context) rejects with `IntegrityError`.

Shared cases for both rules are in [`testdata/vectors/`](https://github.com/PhillipAWells/react/tree/main/testdata/vectors). Other implementations must give the same results.

## Load sequence

`loadVerifiedModule(options)` is the only loader. `LoadModuleOptions`: `url`, `integrity`, `allowedOrigins` (`VerifiedModuleSource`), `shared?`, `timeoutMs?` (10000), `maxModuleBytes?` (5 MiB), plus `exportName`. An optional second argument, `LoaderDependencies`, replaces `fetch` and evaluation for tests; do not use it in production.

1. Check the URL against the policy. `allowedOrigins` is mandatory: anything but an array is refused with `OriginError` (`origin`).
2. Fetch with `credentials: 'omit'`, `redirect: 'error'`, `referrerPolicy: 'no-referrer'`, a timeout and a size limit. No `Authorization` header.
3. Verify the integrity of the received bytes.
4. Publish the shared modules, `import()` a Blob URL of those bytes and revoke it.
5. Return the named own export. There is no fallback to `default`.

Nothing is evaluated after a failure. The timeout covers fetch and evaluation; evaluation that has started cannot be stopped.

Through the provider, the registry is queried first; the answer's name must match the request, and `exportName` must be in `exposes`.

## Remote module format

One ES module file with no imports. Each shared specifier is replaced by a shim reading the host's instance from `globalThis[Symbol.for('@pawells/react-federation.shared')]`; a missing entry throws, naming the specifier. The shim's export names are those of the module installed when the remote is built, so hosts and remotes should use compatible versions.

`federatedRemote({ entry?, shared?, fileName? })` (`FederatedRemoteOptions`): `entry` defaults to `src/index.ts`, `fileName` to `remote-entry.js`. It writes `<fileName>.integrity` with the `sha384` value and fails the build on a second chunk or any asset.

## React API

`FederationProvider` (`FederationProviderProps`) takes `config: FederationConfig`: `registryUrl`, `allowedOrigins`, `getAccessToken?`, `shared?`, `timeoutMs?`, `maxModuleBytes?`.

- Metadata and modules are cached per provider, one load per module version. A change of any value, or of the identity of `getAccessToken` or a shared module, empties the cache. New objects with equal values do not.
- Failed loads are not kept. When the name, `exposes`, download, verification, evaluation or export check fails, the registry's answer is dropped too, so the next attempt queries it again.
- A failed lazy component is replaced once a `RemoteErrorBoundary` has caught its error, and callers of `useFederatedModule` render again to receive the new one. The boundary may therefore be below the hook call. With another error boundary it stays failed until the configuration changes.
- Unmounting does not abort a shared load.

| Export                                              | Contract                                                                                                                                                                           |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `useFederatedModule(name, { range?, exportName? })` | Lazy component; `exportName` defaults to `default` (`UseFederatedModuleOptions`)                                                                                                   |
| `useFederationRegistry(filter?)`                    | `modules`, `pageInfo`, `isLoading`, `error`, `refetch` (`UseFederationRegistryResult`). A superseded response is never applied                                                     |
| `RemoteComponent`                                   | `name`, `range?`, `exportName?`, `componentProps?`, `fallback?`, `errorFallback?`, `onError?` (`RemoteComponentProps`)                                                             |
| `RemoteErrorBoundary`                               | `fallback` (node or `(error, reset)`), `onError?`, `resetKey?` (`RemoteErrorBoundaryProps`). Resets when `resetKey` changes; `RemoteComponent` sets it from name, range and export |

## Errors

All extend `FederationError` (`code: FederationErrorCode`, optional `cause`). Messages carry no user information or token.

| Class                                      | Code                       | When                                               |
| ------------------------------------------ | -------------------------- | -------------------------------------------------- |
| `FederationError`                          | `INVALID_CONFIG`           | No `FederationProvider`                            |
| `ModuleLoadError`                          | `MODULE_LOAD_ERROR`        | Fetch, size, timeout, evaluation or export failure |
| `OriginError` extends `ModuleLoadError`    | `ORIGIN_ERROR`             | URL policy; `reason: UrlRejection`                 |
| `IntegrityError` extends `ModuleLoadError` | `INTEGRITY_ERROR`          | Verification failed                                |
| `ModuleNotFoundError`                      | `MODULE_NOT_FOUND`         | Registry has no such module; `moduleName`          |
| `ServiceConnectionError`                   | `SERVICE_CONNECTION_ERROR` | Registry failure; `status?`                        |

`SharedModules` is the type of `shared`.

## Limits

Verification stops tampering with module files and loading from unlisted origins. It does **not** stop a malicious publisher or a compromised registry, which supplies both the URL and the hash. A loaded module has the page's full privileges. Only the entry file is verified, which is why it must be the only file.
