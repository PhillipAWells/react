import { Box, Card, CardContent, Chip, SvgIcon, Typography } from '@mui/material';
import type { ReactNode, Ref } from 'react';

const TRENDING_UP = 'm16 6 2.29 2.29-4.88 4.88-4-4L2 16.59 3.41 18l6-6 4 4 6.3-6.29L22 12V6z';
const TRENDING_DOWN = 'm16 18 2.29-2.29-4.88-4.88-4 4L2 7.41 3.41 6l6 6 4-4 6.3 6.29L22 12v6z';

export interface StatCardProps {
	title: string;
	value: string | number;
	icon: ReactNode;
	/** Colour of the value and icon. Defaults to `primary`. */
	color?: 'primary' | 'success' | 'warning' | 'error' | 'info';
	/** Percentage change, shown with a trend indicator. */
	change?: number;
	ref?: Ref<HTMLDivElement>;
}

function TrendChip({ change }: { change: number }) {
	const up = change >= 0;
	const tone = up ? 'success' : 'error';
	const amount = Math.abs(change);
	return (
		<Chip
			icon={
				<SvgIcon aria-hidden="true">
					<path d={up ? TRENDING_UP : TRENDING_DOWN} />
				</SvgIcon>
			}
			label={`${up ? '↑' : '↓'} ${amount}%`}
			size="small"
			variant="outlined"
			color={tone}
			aria-label={`Trending ${up ? 'up' : 'down'} ${amount}%`}
			sx={{ backgroundColor: 'background.default', borderColor: `${tone}.main`, color: `${tone}.main` }}
		/>
	);
}

/** Card showing one named metric with an icon and an optional trend. */
export function StatCard({ title, value, icon, color = 'primary', change, ref }: StatCardProps) {
	return (
		<Card
			ref={ref}
			role="article"
			sx={{
				height: '100%',
				display: 'flex',
				flexDirection: 'column',
				transition: 'transform 0.2s ease-in-out, box-shadow 0.2s ease-in-out',
				'&:hover': { transform: 'translateY(-4px)', boxShadow: 4 },
			}}
		>
			<CardContent sx={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 2 }}>
				<Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
					<Typography variant="body2" color="text.secondary" sx={{ fontWeight: 500, textTransform: 'capitalize', letterSpacing: 0.5 }}>
						{title}
					</Typography>
					{change !== undefined && <TrendChip change={change} />}
				</Box>
				<Typography variant="h4" component="div" sx={{ fontWeight: 700, lineHeight: 1.2, color: `${color}.main` }}>
					{value}
				</Typography>
				<Box sx={{ display: 'flex', alignItems: 'center', mt: 'auto' }}>
					<Box
						sx={{
							display: 'flex',
							alignItems: 'center',
							justifyContent: 'center',
							width: 48,
							height: 48,
							borderRadius: 2,
							bgcolor: `${color}.light`,
							color: `${color}.main`,
							'& > *': { fontSize: 28 },
						}}
					>
						{icon}
					</Box>
				</Box>
			</CardContent>
		</Card>
	);
}
