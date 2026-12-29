import { ReactSharedError } from '../errors.js';

export interface RGBColor {
	r: number;
	g: number;
	b: number;
}

/** An RGB object with channels from 0 to 255, or a `#rgb` or `#rrggbb` string. */
export type ColorValue = RGBColor | string;

const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

export function parseColor(color: ColorValue): RGBColor {
	if (typeof color === 'object' && color !== null) return color;
	const text = typeof color === 'string' ? color.trim() : '';
	if (!HEX.test(text)) throw new ReactSharedError('Invalid colour: expected #rgb, #rrggbb or an RGB object', 'INVALID_COLOR');
	const digits = text.length === 4 ? [...text.slice(1)].map((c) => c + c).join('') : text.slice(1);
	const value = Number.parseInt(digits, 16);
	return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
}

/** Hue in degrees and saturation from 0 to 1. */
export function hueAndSaturation({ r, g, b }: RGBColor): { h: number; s: number } {
	const max = Math.max(r, g, b);
	const delta = max - Math.min(r, g, b);
	let h = 0;
	if (delta !== 0) {
		if (max === r) h = ((g - b) / delta) % 6;
		else if (max === g) h = (b - r) / delta + 2;
		else h = (r - g) / delta + 4;
		h = (h * 60 + 360) % 360;
	}
	return { h, s: max === 0 ? 0 : delta / max };
}

/** `s` and `v` from 0 to 1. */
export function hsvToRgb(h: number, s: number, v: number): RGBColor {
	const channel = (n: number) => {
		const k = (n + h / 60) % 6;
		return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255);
	};
	return { r: channel(5), g: channel(3), b: channel(1) };
}

/** The CSS colour at `t` (clamped to 0..1) between two colours. */
export function mix(start: RGBColor, end: RGBColor, t: number): string {
	const amount = Math.min(1, Math.max(0, t));
	const at = (a: number, b: number) => Math.round(a + (b - a) * amount);
	return `rgb(${at(start.r, end.r)}, ${at(start.g, end.g)}, ${at(start.b, end.b)})`;
}
