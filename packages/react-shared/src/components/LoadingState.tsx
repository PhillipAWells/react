import { Box, CircularProgress, Typography } from '@mui/material';
import type { Ref } from 'react';

const SPINNER_SIZE = { small: 24, medium: 40, large: 60 } as const;

export interface LoadingStateProps {
	/** Spinner size. Defaults to `medium`. */
	size?: keyof typeof SPINNER_SIZE;
	/** Message shown below the spinner. */
	message?: string;
	ref?: Ref<HTMLDivElement>;
}

/** Centred spinner with an optional message, for example as a Suspense fallback. */
export function LoadingState({ size = 'medium', message, ref }: LoadingStateProps) {
	return (
		<Box
			ref={ref}
			role="status"
			aria-live="polite"
			sx={{
				display: 'flex',
				flexDirection: 'column',
				alignItems: 'center',
				justifyContent: 'center',
				gap: 2,
				width: '100%',
				height: '100%',
				minHeight: 200,
			}}
		>
			<CircularProgress size={SPINNER_SIZE[size]} color="primary" />
			{message && (
				<Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center' }}>
					{message}
				</Typography>
			)}
		</Box>
	);
}
