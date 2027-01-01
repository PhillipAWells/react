# @pawells/react-auth specification

One entry point, `@pawells/react-auth`. Peer: `react` 19. Dependency: `oidc-client-ts`.

## `AuthProvider`

Props (`AuthProviderProps`) are `KeycloakAuthConfig` plus `children`. They are read on the first render only, except `onSigninCallback`: the newest one is used.

| Field                                            | Meaning                                                                                                                     |
| ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------- |
| `authority`                                      | Issuer URL. `https`, or `http` on `localhost`, `127.0.0.1` or `[::1]`; no user information. Otherwise `AuthError` is thrown |
| `client_id`, `redirect_uri`                      | Required                                                                                                                    |
| `post_logout_redirect_uri`, `popup_redirect_uri` | Optional                                                                                                                    |
| `scope`                                          | Default `openid profile email`                                                                                              |
| `loadUserInfo`                                   | Default `false`                                                                                                             |
| `storageType` (`StorageType`)                    | `sessionStorage` (default) or `localStorage`. Sign-in state always uses `sessionStorage`                                    |
| `onSigninCallback(user)`                         | Called once after a redirect sign-in                                                                                        |

No other value reaches the OIDC client. The response type is `code` and PKCE is on.

Behaviour:

- A callback is recognised when the address matches the origin and path of `redirect_uri` (or of `popup_redirect_uri`, in a window with an opener) and has `state` with `code` or `error`. It is handled once, also under `StrictMode`.
- The callback parameters are removed from the address before the code is exchanged.
- A failed or refused callback sets `error` and ends loading. A popup window stays loading until it closes.
- Tokens are refreshed shortly before and after expiry, and by `getAccessToken`. All share one request in flight. Without a refresh token nothing is refreshed.
- Iframe renewal is disabled. If the stored session has been removed by something else (for example another tab, with `localStorage`), the next timed refresh fails and sets `error`.

## `useAuth(): AuthContextValue`

Throws `AuthError` (`OUTSIDE_PROVIDER`) outside the provider.

`AuthState`: `isAuthenticated`, `isLoading`, `user` (`oidc-client-ts` `User` or `null`), `error`.

| Action             | Effect                                                                                     |
| ------------------ | ------------------------------------------------------------------------------------------ |
| `login()`          | Redirects to sign in                                                                       |
| `loginWithPopup()` | Signs in in a popup; needs `popup_redirect_uri`                                            |
| `logout()`         | Signs out at the identity provider                                                         |
| `getAccessToken()` | Current access token, refreshed if expired, or `null`. Never rejects; failures set `error` |
| `clearSession()`   | Removes the local session only                                                             |

## `createAuthFetch(getAccessToken, options?: AuthFetchOptions): typeof fetch`

- `allowedOrigins`: exact serialised origins, such as `https://api.example.com`. Default: the page's origin; without `window`, none. A value that is not an array throws `AuthError` (`INVALID_CONFIG`).
- `fetch`: the function that sends. Default: the global `fetch`.

The URL is resolved as `fetch` resolves it, for string, `URL` and `Request` inputs. `Authorization: Bearer <token>` is added only when its origin is allowed, the request has no `Authorization` header and the token is not `null`; `getAccessToken` is not called otherwise. Other headers are kept. Unparsable URLs are passed on unchanged.

Redirects are followed by `fetch`, which by the Fetch standard drops `Authorization` on a cross-origin redirect.

## Errors

`AuthError extends Error` with `code: AuthErrorCode` (`AUTH_ERROR`, `INVALID_CONFIG`, `OUTSIDE_PROVIDER`) and optional `cause`. Errors from `oidc-client-ts` are passed through.
