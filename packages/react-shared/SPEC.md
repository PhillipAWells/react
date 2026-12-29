# @pawells/react-shared specification

## Entry points

| Import                          | Contents                                                                                                            |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `@pawells/react-shared`         | Components, notifications, inactivity warning, `ReactSharedError`                                                   |
| `@pawells/react-shared/voronoi` | `VoronoiBackground`, `VoronoiBackgroundProps`, `ColorValue`, `RGBColor`, `ReactSharedError`, `ReactSharedErrorCode` |

Peers: `react`, `react-dom` 19; `@mui/material` 9; `@emotion/react`, `@emotion/styled` 11; `d3-delaunay` 6 (optional, `./voronoi` only).

## Components

Every component accepts `ref` to its outer element.

| Component                 | Props                                                                                                                                                                                |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `LoadingState`            | `size?: 'small' \| 'medium' \| 'large'` (default `medium`), `message?: string`                                                                                                       |
| `PageHeader`              | `title: string` (rendered as `h1`), `subtitle?: string`, `actions?: ReactNode`                                                                                                       |
| `StatCard`                | `title: string`, `value: string \| number`, `icon: ReactNode`, `color?: 'primary' \| 'success' \| 'warning' \| 'error' \| 'info'`, `change?: number` (percent, with trend indicator) |
| `InactivityWarningDialog` | `open: boolean`, `countdownSeconds: number`, `onStayLoggedIn: () => void`, `onLogout: () => void \| Promise<void>`, `onError?: (error: unknown) => void`                             |
| `VoronoiBackground`       | See below                                                                                                                                                                            |

Each has a props type named `<Component>Props`.

`InactivityWarningDialog`: Escape counts as "Stay Logged In"; a press on the backdrop does nothing. When `onLogout` fails, the dialog shows a generic message, never the error's text, and passes the error to `onError`.

### `VoronoiBackground`

`primaryColor: ColorValue` (RGB object, `#rgb` or `#rrggbb`), `secondaryColor?`, `seed?` (read once), `zIndex?` (-1), `opacity?` (1), `overlay?` (CSS colour, not validated), `blur?` (0), `className?`, `style?`, `pointerEventsNone?` (true), `pointCount?` (98), `edgePointCount?` (20), `minAreaDivisor?` (750), `maxPruningIterations?` (10).

The same seed, viewport size and point settings give the same mesh. It is rebuilt 150 ms after the last resize. During server rendering the mesh is empty.

## Notifications

- `NotificationProvider` (`NotificationProviderProps`): at most three notifications are visible; later ones wait in order.
- `useNotification(): NotificationContextValue` with `showNotification(message, severity, options?: NotificationOptions)`. `severity` is MUI's `AlertColor`; `options.duration` is in milliseconds (default 6000).

## Inactivity warning

`useInactivityWarning(config: InactivityWarningConfig): UseInactivityWarningReturn`

Config: `onTimeout`, `onError?`, `timeoutMinutes?` (60), `warningSeconds?` (300).

Returns `isWarningActive`, `countdownSeconds`, `extendSession()`, `dismissWarning()`.

- Expiry is a wall-clock deadline. A tab shown, or used, after the deadline expires at once.
- `mousedown`, `keydown`, `scroll` and `touchstart` restart the timeout only before the warning starts.
- `extendSession` restarts the timeout. Called after the deadline but before expiry was noticed, it expires the session instead. Called after `onTimeout`, it starts a new session.
- `dismissWarning` hides the warning without moving the deadline.
- `onTimeout` runs at most once per session, also under `StrictMode`.

It is per tab and client-side, and **not a security control**.

## Errors

`ReactSharedError extends Error` with `code: ReactSharedErrorCode` and optional `cause`.

| Code                         | Cause                                                  |
| ---------------------------- | ------------------------------------------------------ |
| `INVALID_COLOR`              | Malformed colour given to `VoronoiBackground`          |
| `INVALID_INACTIVITY_CONFIG`  | `warningSeconds` negative or not less than the timeout |
| `NOTIFICATION_CONTEXT_ERROR` | `useNotification` outside a `NotificationProvider`     |
