import { Graphics, FillGradient } from 'pixi.js';
import { AdvancedGraphSettings } from '../../settings/types';
import { StyleManager } from '../managers/StyleManager';

export class NodeRenderer {
	private settings: AdvancedGraphSettings;
	private styleManager: StyleManager;

	constructor(settings: AdvancedGraphSettings, styleManager: StyleManager) {
		this.settings = settings;
		this.styleManager = styleManager;
	}

	updateSettings(settings: AdvancedGraphSettings) {
		this.settings = settings;
	}

	render(nodeId: string, attributes: any): { graphics: Graphics; radius: number } {
		const graphics = new Graphics();
		
		// Get position
		const x = attributes.x || 0;
		const y = attributes.y || 0;
		
		// Compute radius from growth model (gamma) rather than post-multiplying
		const minR = (this.settings.visual as any).nodeRadiusMin ?? 3.0;
		const maxR = (this.settings.visual as any).nodeRadiusMax ?? 12.0;
		const gammaS = (this.settings.visual as any).sizeGrowthGamma ?? 0.5;
		const B = Math.max(0, attributes.backlinks || 0);
		const base = Math.pow(B + 1, gammaS);
		let radius = minR + base; // linear map; will clamp
		radius = Math.max(minR, Math.min(maxR, radius));

		const colorMode = (this.settings.visual as any).colorMode ?? 'folder-blend';
		const folder = attributes.folder as string;

		if (colorMode === 'concentric') {
			this.renderConcentricRings(graphics, folder, radius);
		} else if (colorMode === 'radial-gradient') {
			this.renderRadialGradient(graphics, folder, radius);
		} else {
			this.renderSolidColor(graphics, attributes.color || 0x6366f1, radius);
		}

		// Position the graphics
		graphics.x = x;
		graphics.y = y;

		// Make interactive
		graphics.eventMode = 'static';
		graphics.cursor = 'pointer';

		return { graphics, radius };
	}

	private renderConcentricRings(graphics: Graphics, folder: string, radius: number) {
		// Draw up to 3 rings using strokes so bands are clearly visible
		const parts = (folder ? folder.split('/').filter(Boolean) : []);
		const ringColors: number[] = [];
		if (parts.length >= 1) ringColors.push(this.styleManager.hashToColor(parts[0]));
		if (parts.length >= 2) ringColors.push(this.styleManager.hashToColor(parts.slice(0,2).join('/')));
		if (parts.length >= 3) ringColors.push(this.styleManager.hashToColor(parts.slice(0,3).join('/')));
		if (ringColors.length === 0) ringColors.push(0x6366f1);
		
		const ringCount = ringColors.length;
		const band = radius / ringCount;
		for (let i = 0; i < ringCount; i++) {
			const rCenter = radius - (i + 0.5) * band;
			graphics.circle(0, 0, rCenter);
			graphics.stroke({ color: ringColors[i], width: Math.max(1, band * 2), alpha: 1 });
		}
		// thin outer outline
		graphics.circle(0, 0, radius);
		graphics.stroke({ color: 0xffffff, width: 0.5, alpha: 0.3 });
	}

	private renderRadialGradient(graphics: Graphics, folder: string, radius: number) {
		// Use native radial gradient fill with derived colors close to parent hue
		const parts = (folder ? folder.split('/').filter(Boolean) : []);
		const baseHue = parts[0] ? this.styleManager.hashToColor(parts[0]) : 260;
		const baseSat = 65, baseLig = 58;
		const hueOffsetMid = 28;   // ensure visible hue delta
		const hueOffsetCenter = 56; // stronger hue delta for center
		const cEdge = this.styleManager.hslToHexLocal(baseHue, baseSat, baseLig);
		
		if (parts.length < 2) {
			// Only top-level folder: no gradient, solid color
			graphics.circle(0, 0, radius);
			graphics.fill({ color: cEdge });
			graphics.circle(0, 0, radius);
			graphics.stroke({ color: 0xffffff, width: 0.5, alpha: 0.3 });
		} else {
			const cMidHue = (baseHue + hueOffsetMid) % 360;
			const cMid = this.styleManager.hslToHexLocal(cMidHue, baseSat - 4, baseLig + 2);
			const hasThird = parts.length >= 3;
			const cCenterHue = (baseHue + hueOffsetCenter) % 360;
			const cCenter = hasThird ? this.styleManager.hslToHexLocal(cCenterHue, baseSat + 2, baseLig - 3) : cMid;
			
			graphics.circle(0, 0, radius);
			graphics.fill(new FillGradient({
				type: 'radial',
				center: { x: 0.5, y: 0.5 },
				innerRadius: 0,
				outerCenter: { x: 0.5, y: 0.5 },
				outerRadius: 0.5,
				colorStops: hasThird ? [
					{ offset: 0, color: cCenter },
					{ offset: 0.6, color: cMid },
					{ offset: 1, color: cEdge },
				] : [
					{ offset: 0, color: cMid },
					{ offset: 1, color: cEdge },
				],
				textureSpace: 'local',
			}));
			graphics.circle(0, 0, radius);
			graphics.stroke({ color: 0xffffff, width: 0.5, alpha: 0.3 });
		}
	}

	private renderSolidColor(graphics: Graphics, color: number, radius: number) {
		graphics.circle(0, 0, radius);
		graphics.fill({ color });
		graphics.circle(0, 0, radius);
		graphics.stroke({ color: 0xffffff, width: 0.5, alpha: 0.3 });
	}
}
