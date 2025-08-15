import { AdvancedGraphSettings } from '../../settings/types';

export class StyleManager {
	private settings: AdvancedGraphSettings;

	constructor(settings: AdvancedGraphSettings) {
		this.settings = settings;
	}

	updateSettings(settings: AdvancedGraphSettings) {
		this.settings = settings;
	}

	computeLabelFontSize(radius: number): number {
		const baseSize = (this.settings.visual as any).labelFontSize ?? 12;
		if (!(this.settings.visual as any).scaleLabelsWithNodeSize) return baseSize;
		// Map radius range [minR..maxR] to a scaling factor [0.8..1.2]
		const minR = (this.settings.visual as any).nodeRadiusMin ?? 3.0;
		const maxR = (this.settings.visual as any).nodeRadiusMax ?? 12.0;
		const t = Math.max(0, Math.min(1, (radius - minR) / Math.max(1e-6, (maxR - minR))));
		const scale = 0.8 + 0.4 * t;
		return Math.max(8, Math.round(baseSize * scale));
	}

	getAccentColor(): number {
		const css = getComputedStyle(document.body).getPropertyValue('--interactive-accent')?.trim();
		if (css) {
			// Hex #RRGGBB or #RGB
			if (css.startsWith('#')) {
				const hex = css.replace('#', '').trim();
				const full = hex.length === 3 ? hex.split('').map(c => c + c).join('') : hex;
				const num = Number.parseInt(full, 16);
				if (!Number.isNaN(num)) return num;
			}
			// rgb/rgba(r,g,b,...)
			const m = css.match(/rgba?\((\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
			if (m) {
				const r = Number(m[1])|0, g = Number(m[2])|0, b = Number(m[3])|0;
				return (r << 16) + (g << 8) + b;
			}
		}
		return 0x7c3aed; // fallback violet
	}

	// Color helpers
	private simpleHashLocal(s: string): number { 
		let h = 0; 
		for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0; 
		return Math.abs(h); 
	}

	private hashToHueLocal(s: string): number { 
		return this.simpleHashLocal(s) % 360; 
	}

	hashToColor(path: string): number { 
		const hue = this.hashToHueLocal(path); 
		return this.hslToHexLocal(hue, 60, 60); 
	}

	hslToHexLocal(h: number, s: number, l: number): number {
		l /= 100; 
		const a = s * Math.min(l, 1 - l) / 100; 
		const f = (n: number) => { 
			const k = (n + h / 30) % 12; 
			const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1); 
			return Math.round(255 * color); 
		};
		const r = f(0), g = f(8), b = f(4); 
		return (r << 16) + (g << 8) + b;
	}

	blendColors(a: number, b: number, t: number): number { 
		const ar=(a>>16)&255,ag=(a>>8)&255,ab=a&255; 
		const br=(b>>16)&255,bg=(b>>8)&255,bb=b&255; 
		const rr=Math.round(ar+(br-ar)*t), rg=Math.round(ag+(bg-ag)*t), rb=Math.round(ab+(bb-ab)*t); 
		return (rr<<16)+(rg<<8)+rb; 
	}
}
