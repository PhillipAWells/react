import { useEffect, useId, useMemo, useState, type CSSProperties, type Ref } from 'react';
import { hsvToRgb, hueAndSaturation, mix, parseColor, type ColorValue } from './color.js';
import { generateTriangles } from './triangles.js';

const RESIZE_DEBOUNCE_MS = 150;

export interface VoronoiBackgroundProps {
	primaryColor: ColorValue;
	/** If omitted, a dark and a bright shade of `primaryColor` form the gradient. */
	secondaryColor?: ColorValue;
	/** Read on the first render only. Defaults to the current time. */
	seed?: number;
	zIndex?: number;
	opacity?: number;
	/** CSS colour of a layer over the triangles. */
	overlay?: string;
	/** Blur in pixels. */
	blur?: number;
	className?: string;
	style?: CSSProperties;
	/** Lets pointer events pass through. Defaults to `true`. */
	pointerEventsNone?: boolean;
	pointCount?: number;
	edgePointCount?: number;
	/** Triangles smaller than the viewport area divided by this are pruned. */
	minAreaDivisor?: number;
	maxPruningIterations?: number;
	ref?: Ref<HTMLDivElement>;
}

const viewport = () => (typeof window === 'undefined' ? { width: 0, height: 0 } : { width: window.innerWidth, height: window.innerHeight });

function useViewport() {
	const [size, setSize] = useState(viewport);
	useEffect(() => {
		let timer: ReturnType<typeof setTimeout> | undefined;
		const update = () =>
			setSize((old) => {
				const next = viewport();
				return next.width === old.width && next.height === old.height ? old : next;
			});
		const onResize = () => {
			clearTimeout(timer);
			timer = setTimeout(update, RESIZE_DEBOUNCE_MS);
		};
		update();
		window.addEventListener('resize', onResize);
		return () => {
			clearTimeout(timer);
			window.removeEventListener('resize', onResize);
		};
	}, []);
	return size;
}

/** Full-viewport triangle mesh drawn behind the page. */
export function VoronoiBackground({
	primaryColor,
	secondaryColor,
	seed: initialSeed,
	zIndex = -1,
	opacity = 1,
	overlay,
	blur = 0,
	className,
	style,
	pointerEventsNone = true,
	pointCount = 98,
	edgePointCount = 20,
	minAreaDivisor = 750,
	maxPruningIterations = 10,
	ref,
}: VoronoiBackgroundProps) {
	const id = useId();
	const [seed] = useState(() => initialSeed ?? Math.floor(Date.now() / 1000));
	const { width, height } = useViewport();

	let start = parseColor(primaryColor);
	let end = secondaryColor === undefined ? undefined : parseColor(secondaryColor);
	if (end === undefined) {
		const { h, s } = hueAndSaturation(start);
		start = hsvToRgb(h, s, 0.1);
		end = hsvToRgb(h, s, 0.9);
	}

	const triangles = useMemo(
		() =>
			width > 0 && height > 0
				? generateTriangles({ width, height, seed, pointCount, edgePointCount, minAreaDivisor, maxPruningIterations })
				: [],
		[width, height, seed, pointCount, edgePointCount, minAreaDivisor, maxPruningIterations],
	);

	const gradientId = `voronoi-gradient-${id}`;
	const filterId = `voronoi-smooth-${id}`;
	const pointerEvents = pointerEventsNone ? 'none' : 'auto';

	return (
		<div
			ref={ref}
			className={className}
			style={{
				position: 'fixed',
				top: 0,
				left: 0,
				width: '100vw',
				height: '100vh',
				overflow: 'hidden',
				zIndex,
				opacity,
				pointerEvents,
				...style,
			}}
		>
			<svg
				aria-hidden="true"
				viewBox={`0 0 ${width} ${height}`}
				preserveAspectRatio="xMidYMid slice"
				style={{
					position: 'absolute',
					top: '-5vh',
					left: '-5vw',
					width: '110vw',
					height: '110vh',
					filter: blur > 0 ? `blur(${blur}px)` : undefined,
				}}
			>
				<defs>
					<filter id={filterId}>
						<feGaussianBlur in="SourceGraphic" stdDeviation={0.3 + Math.max(0, blur) / 10} />
					</filter>
					<linearGradient id={gradientId} x1="0%" y1="0%" x2="0%" y2="100%">
						<stop offset="0%" stopColor={mix(start, end, 0)} />
						<stop offset="100%" stopColor={mix(start, end, 1)} />
					</linearGradient>
				</defs>
				<rect x="0" y="0" width={width} height={height} fill={`url(#${gradientId})`} />
				{triangles.map((triangle, index) => (
					<polygon
						key={index}
						points={triangle.map((point) => point.join(',')).join(' ')}
						fill={mix(start, end, (triangle[0][1] + triangle[1][1] + triangle[2][1]) / 3 / height)}
						shapeRendering="geometricPrecision"
						filter={`url(#${filterId})`}
					/>
				))}
			</svg>
			{overlay && (
				<div
					aria-hidden="true"
					style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', backgroundColor: overlay, pointerEvents }}
				/>
			)}
		</div>
	);
}
