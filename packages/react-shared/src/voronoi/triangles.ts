import { Delaunay } from 'd3-delaunay';

export type Point = [x: number, y: number];
export type Triangle = readonly [Point, Point, Point];

export interface TriangleOptions {
	width: number;
	height: number;
	seed: number;
	pointCount: number;
	edgePointCount: number;
	minAreaDivisor: number;
	maxPruningIterations: number;
}

/** Mulberry32, a small seeded generator of numbers in [0, 1). */
export function mulberry32(seed: number): () => number {
	let state = seed;
	return () => {
		state = (state + 0x6d2b79f5) | 0;
		let t = Math.imul(state ^ (state >>> 15), state | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

const area = ([a, b, c]: Triangle) => Math.abs((a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1])) / 2);
const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function triangulate(points: Point[]): Triangle[] {
	const { triangles } = Delaunay.from(points);
	const result: Triangle[] = [];
	for (let i = 0; i + 2 < triangles.length; i += 3) {
		result.push([points[triangles[i]!]!, points[triangles[i + 1]!]!, points[triangles[i + 2]!]!]);
	}
	return result;
}

/** Triangles covering the viewport and a margin around it. Equal options give equal results. */
export function generateTriangles(options: TriangleOptions): Triangle[] {
	const { width, height, edgePointCount } = options;
	const random = mulberry32(options.seed);
	const margin = Math.min(width, height) * 0.3;
	const jitter = () => (random() - 0.5) * margin * 0.2;

	// Boundary points are never pruned, so the mesh always covers the viewport.
	const boundary: Point[] = [
		[-margin, -margin],
		[width + margin, -margin],
		[-margin, height + margin],
		[width + margin, height + margin],
	];
	for (let i = 1; i <= edgePointCount; i++) {
		const t = i / (edgePointCount + 1);
		boundary.push(
			[width * t, -margin + jitter()],
			[width * t, height + margin + jitter()],
			[-margin + jitter(), height * t],
			[width + margin + jitter(), height * t],
		);
	}
	const fixed = new Set(boundary);
	let points = [...boundary];
	for (let i = 0; i < options.pointCount; i++) points.push([random() * width, random() * height]);

	const minArea = (width * height) / options.minAreaDivisor;
	for (let iteration = 0; iteration < options.maxPruningIterations; iteration++) {
		const removed = new Set<Point>();
		for (const triangle of triangulate(points)) {
			if (area(triangle) >= minArea) continue;
			const [a, b, c] = triangle;
			const sides: [Point, Point][] = [
				[a, b],
				[a, c],
				[b, c],
			];
			const shortest = sides.reduce((min, side) => (distance(...side) < distance(...min) ? side : min));
			const victim = shortest.find((point) => !fixed.has(point));
			if (victim) removed.add(victim);
		}
		if (removed.size === 0) break;
		points = points.filter((point) => !removed.has(point));
	}
	return triangulate(points);
}
