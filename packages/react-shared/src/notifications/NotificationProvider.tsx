import { Alert, Snackbar, useMediaQuery, useTheme, type AlertColor } from '@mui/material';
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { ReactSharedError } from '../errors.js';

const DEFAULT_DURATION_MS = 6000;
const MAX_VISIBLE = 3;

export interface NotificationOptions {
	/** Milliseconds before the notification closes itself. Defaults to 6000. */
	duration?: number;
}

export interface NotificationContextValue {
	showNotification: (message: string, severity: AlertColor, options?: NotificationOptions) => void;
}

export interface NotificationProviderProps {
	children: ReactNode;
}

interface Notification {
	id: number;
	message: string;
	severity: AlertColor;
	duration: number;
}

const NotificationContext = createContext<NotificationContextValue | null>(null);

/** Shows up to three notifications at once and queues the rest. */
export function NotificationProvider({ children }: NotificationProviderProps) {
	const theme = useTheme();
	const narrow = useMediaQuery(theme.breakpoints.down('sm'));
	const [queue, setQueue] = useState<Notification[]>([]);
	const nextId = useRef(0);

	const showNotification = useCallback<NotificationContextValue['showNotification']>((message, severity, options) => {
		const notification = { id: nextId.current++, message, severity, duration: options?.duration ?? DEFAULT_DURATION_MS };
		setQueue((old) => [...old, notification]);
	}, []);
	const close = (id: number) => setQueue((old) => old.filter((item) => item.id !== id));
	const value = useMemo(() => ({ showNotification }), [showNotification]);

	return (
		<NotificationContext value={value}>
			{children}
			<div
				style={{
					position: 'fixed',
					bottom: 16,
					left: narrow ? '50%' : 16,
					transform: narrow ? 'translateX(-50%)' : undefined,
					display: 'flex',
					flexDirection: 'column',
					gap: theme.spacing(1),
					zIndex: theme.zIndex.snackbar,
				}}
			>
				{queue.slice(0, MAX_VISIBLE).map((item) => (
					<Snackbar
						key={item.id}
						open
						autoHideDuration={item.duration}
						onClose={(_event, reason) => {
							if (reason !== 'clickaway') close(item.id);
						}}
						// Stacked by the container, not each pinned to the same corner.
						sx={{ position: 'static', transform: 'none' }}
					>
						<Alert
							severity={item.severity}
							variant="filled"
							onClose={() => close(item.id)}
							sx={{ width: narrow ? '90vw' : '100%', minWidth: narrow ? undefined : 400, maxWidth: narrow ? '90vw' : 500 }}
						>
							{item.message}
						</Alert>
					</Snackbar>
				))}
			</div>
		</NotificationContext>
	);
}

export function useNotification(): NotificationContextValue {
	const context = useContext(NotificationContext);
	if (!context) {
		throw new ReactSharedError('useNotification must be used within a NotificationProvider', 'NOTIFICATION_CONTEXT_ERROR');
	}
	return context;
}
