import { Text } from 'pixi.js';
import { StyleManager } from '../managers/StyleManager';
import { AdvancedGraphSettings } from '../../settings/types';

export class LabelRenderer {
	private styleManager: StyleManager;
	private settings: AdvancedGraphSettings | null = null;

	constructor(styleManager: StyleManager) {
		this.styleManager = styleManager;
	}

	setSettings(settings: AdvancedGraphSettings) {
		this.settings = settings;
	}

	private lorem(wordCount: number): string {
		const words = 'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua'.split(' ');
		const result: string[] = [];
		for (let i = 0; i < wordCount; i++) {
			const idx = Math.floor(Math.random() * words.length);
			result.push(words[idx]);
		}
		const s = result.join(' ');
		return s.charAt(0).toUpperCase() + s.slice(1) + '.';
	}

	render(nodeId: string, attributes: any, radius: number): Text {
		const x = attributes.x || 0;
		const y = attributes.y || 0;
		const anonymize = Boolean((this.settings as any)?.visual?.anonymizeLabels);
		const title = anonymize ? this.lorem(2) : (attributes.title || nodeId);

		const text = new Text({
			text: title,
			style: {
				fontFamily: 'Arial',
				fontSize: this.styleManager.computeLabelFontSize(radius),
				fill: 0xffffff,
			}
		});
		text.alpha = 0.8;

		// Position label below node
		text.anchor.set(0.5);
		text.x = x;
		text.y = y + radius + 8;

		return text;
	}

	updatePosition(text: Text, x: number, y: number, radius: number) {
		text.x = x;
		text.y = y + radius + 8;
	}

	updateScale(text: Text, worldScale: number, threshold: number = 1.5) {
		// Prevent label pixelation at high zoom: scale labels inversely after a threshold
		const scale = worldScale > threshold ? (threshold / worldScale) : 1;
		text.scale.set(scale, scale);
	}
}
