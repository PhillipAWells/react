import { Box, Typography } from '@mui/material';
import type { ReactNode, Ref } from 'react';

export interface PageHeaderProps {
	/** Page title, rendered as `h1`. */
	title: string;
	subtitle?: string;
	/** Elements shown to the right of the title, below it on narrow screens. */
	actions?: ReactNode;
	ref?: Ref<HTMLDivElement>;
}

export function PageHeader({ title, subtitle, actions, ref }: PageHeaderProps) {
	return (
		<Box
			ref={ref}
			sx={{
				display: 'flex',
				flexDirection: { xs: 'column', sm: 'row' },
				justifyContent: 'space-between',
				alignItems: { xs: 'flex-start', sm: 'center' },
				gap: 2,
				mb: 3,
			}}
		>
			<Box>
				<Typography variant="h4" component="h1" sx={{ fontWeight: 600, mb: subtitle ? 0.5 : 0 }}>
					{title}
				</Typography>
				{subtitle && (
					<Typography variant="body2" color="text.secondary">
						{subtitle}
					</Typography>
				)}
			</Box>
			{actions && <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>{actions}</Box>}
		</Box>
	);
}
