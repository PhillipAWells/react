import { act, cleanup, render } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { hsvToRgb, hueAndSaturation, mix, parseColor } from '../../src/voronoi/color.js';
import { ReactSharedError, VoronoiBackground } from '../../src/voronoi/index.js';
import { generateTriangles } from '../../src/voronoi/triangles.js';

afterEach(() => {
	cleanup();
	vi.useRealTimers();
});

const options = { width: 800, height: 600, seed: 7, pointCount: 40, edgePointCount: 5, minAreaDivisor: 750, maxPruningIterations: 10 };

describe('colour', () => {
	it('parses both hex forms and objects', () => {
		expect(parseColor('#f00')).toEqual({ r: 255, g: 0, b: 0 });
		expect(parseColor(' #102030 ')).toEqual({ r: 16, g: 32, b: 48 });
		expect(parseColor({ r: 1, g: 2, b: 3 })).toEqual({ r: 1, g: 2, b: 3 });
	});

	it.each(['#xyz', '#12345', '#1g2233', 'red', ''])('rejects %j', (value) => {
		expect(() => parseColor(value)).toThrowError(expect.objectContaining({ code: 'INVALID_COLOR' }) as Error);
	});

	it('round-trips hue and saturation', () => {
		for (const color of ['#ff0000', '#00ff00', '#0000ff', '#ff00ff', '#ffffff', '#000000']) {
			const rgb = parseColor(color);
			const { h, s } = hueAndSaturation(rgb);
			expect(hsvToRgb(h, s, Math.max(rgb.r, rgb.g, rgb.b) / 255)).toEqual(rgb);
		}
		expect(mix({ r: 0, g: 0, b: 0 }, { r: 10, g: 20, b: 30 }, 2)).toBe('rgb(10, 20, 30)');
	});
});

describe('generateTriangles', () => {
	it('is deterministic for a seed and size', () => {
		expect(generateTriangles(options)).toEqual(generateTriangles(options));
		expect(generateTriangles(options)).not.toEqual(generateTriangles({ ...options, seed: 8 }));
	});
});

describe('VoronoiBackground', () => {
	const polygons = (container: HTMLElement) => [...container.querySelectorAll('polygon')].map((p) => p.getAttribute('points'));

	it('draws the same mesh for the same seed, with a black overlay', () => {
		const first = render(<VoronoiBackground primaryColor="#123456" seed={1} overlay="#000" blur={2} />, { wrapper: StrictMode });
		const second = render(<VoronoiBackground primaryColor="#123456" secondaryColor="#fff" seed={1} pointerEventsNone={false} />);
		expect(polygons(first.container).length).toBeGreaterThan(0);
		expect(polygons(second.container)).toEqual(polygons(first.container));
		expect(first.container.innerHTML).toContain('background-color');
	});

	it('regenerates after a debounced resize', () => {
		vi.useFakeTimers();
		const { container } = render(<VoronoiBackground primaryColor="#123456" seed={1} />);
		const before = polygons(container);
		window.innerWidth = 500;
		act(() => {
			window.dispatchEvent(new Event('resize'));
			window.dispatchEvent(new Event('resize'));
			vi.advanceTimersByTime(150);
		});
		expect(polygons(container)).not.toEqual(before);
	});

	it('throws ReactSharedError for an invalid colour', () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		expect(() => render(<VoronoiBackground primaryColor="#nope" />)).toThrow(ReactSharedError);
	});
});
