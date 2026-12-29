import { Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from '@mui/material';
import { useId, useState, type Ref } from 'react';

export interface InactivityWarningDialogProps {
	open: boolean;
	/** Seconds left before the session expires. */
	countdownSeconds: number;
	onStayLoggedIn: () => void;
	onLogout: () => void | Promise<void>;
	/** Receives the error when `onLogout` fails. The dialog shows a generic message only. */
	onError?: (error: unknown) => void;
	ref?: Ref<HTMLDivElement>;
}

/** Controlled dialog warning of an upcoming session timeout. */
export function InactivityWarningDialog({ open, countdownSeconds, onStayLoggedIn, onLogout, onError, ref }: InactivityWarningDialogProps) {
	const titleId = useId();
	const [isLoggingOut, setIsLoggingOut] = useState(false);
	const [failed, setFailed] = useState(false);

	const logout = async () => {
		setIsLoggingOut(true);
		setFailed(false);
		try {
			await onLogout();
		} catch (error) {
			setFailed(true);
			onError?.(error);
		} finally {
			setIsLoggingOut(false);
		}
	};
	const stay = () => {
		setFailed(false);
		onStayLoggedIn();
	};
	const countdown = `${Math.floor(countdownSeconds / 60)}:${String(countdownSeconds % 60).padStart(2, '0')}`;

	return (
		<Dialog
			ref={ref}
			open={open}
			maxWidth="sm"
			fullWidth
			// A press on the backdrop is not a decision to stay.
			onClose={(_event, reason) => {
				if (reason === 'escapeKeyDown') stay();
			}}
			slotProps={{ paper: { role: 'alertdialog' } }}
			aria-labelledby={titleId}
		>
			<DialogTitle id={titleId}>Session Timeout Warning</DialogTitle>
			<DialogContent>
				<Box sx={{ py: 2 }}>
					{failed && (
						<Typography variant="body2" color="error" role="alert" sx={{ mb: 2 }}>
							Logout failed. Please try again.
						</Typography>
					)}
					<Typography variant="body1" sx={{ mb: 2 }}>
						Your session will expire due to inactivity. You will be logged out in:
					</Typography>
					<Typography variant="h3" align="center" aria-live="polite" sx={{ fontWeight: 'bold', color: 'warning.main', my: 2 }}>
						{countdown}
					</Typography>
					<Typography variant="body2" color="text.secondary">
						Select "Stay Logged In" to continue your session.
					</Typography>
				</Box>
			</DialogContent>
			<DialogActions>
				<Button onClick={() => void logout()} variant="outlined" color="error" disabled={isLoggingOut}>
					Logout Now
				</Button>
				<Button onClick={stay} variant="contained" color="primary" disabled={isLoggingOut}>
					Stay Logged In
				</Button>
			</DialogActions>
		</Dialog>
	);
}
