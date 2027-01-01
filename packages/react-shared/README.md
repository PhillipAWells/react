# @pawells/react-shared

MUI-based React components, notifications, an inactivity warning and an optional Voronoi background.

[![npm](https://img.shields.io/npm/v/@pawells/react-shared)](https://www.npmjs.com/package/@pawells/react-shared)
[![License](https://img.shields.io/badge/license-MIT-blue)](./LICENSE)

## Installation

Only dev builds of 4.0.0 are published so far. Without `@dev` you get an empty placeholder.

```sh
npm install @pawells/react-shared@dev react react-dom @mui/material @emotion/react @emotion/styled
# only for the Voronoi background
npm install d3-delaunay
```

Requires React 19, MUI 9 and Node 22 or later. ESM only.

## Usage

```tsx
import { InactivityWarningDialog, NotificationProvider, useInactivityWarning, useNotification } from '@pawells/react-shared';

function Session({ logout }: { logout: () => Promise<void> }) {
	const { showNotification } = useNotification();
	const { isWarningActive, countdownSeconds, extendSession } = useInactivityWarning({
		timeoutMinutes: 30,
		warningSeconds: 60,
		onTimeout: logout,
		onError: () => showNotification('Logout failed', 'error'),
	});
	return (
		<InactivityWarningDialog
			open={isWarningActive}
			countdownSeconds={countdownSeconds}
			onStayLoggedIn={extendSession}
			onLogout={logout}
		/>
	);
}

export const App = ({ logout }: { logout: () => Promise<void> }) => (
	<NotificationProvider>
		<Session logout={logout} />
	</NotificationProvider>
);
```

The background is a separate entry point, so that `d3-delaunay` is needed only when you use it:

```tsx
import { VoronoiBackground } from '@pawells/react-shared/voronoi';

<VoronoiBackground primaryColor="#1a237e" overlay="rgba(0, 0, 0, 0.3)" />;
```

## Security

The inactivity warning runs in the browser, separately in each tab. It is a convenience for the user, **not a security control**: enforce session lifetimes on the server or identity provider.

## Migration from 3.x

- `VoronoiBackground` moved to `@pawells/react-shared/voronoi`, and `d3-delaunay` is now an optional peer.
- `@mui/icons-material` is no longer used.
- Components take `ref` as a prop (React 19). They are no longer wrapped in `forwardRef` or `memo`.
- `ReactSharedError` is a plain `Error` with `code` and `cause`: use `error.code`, not `error.Code` or `ReactSharedError.Code`. `INVALID_OVERLAY_COLOR` is gone; `overlay` is passed to CSS unchecked.
- Activity during the inactivity warning no longer resets the timer, and returning to a tab no longer extends the session.

## License

MIT. See [LICENSE](./LICENSE).
