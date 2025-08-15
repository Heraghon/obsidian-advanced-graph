import { Text } from 'pixi.js';
import { StyleManager } from '../managers/StyleManager';

export class LabelRenderer {
	private styleManager: StyleManager;

	constructor(styleManager: StyleManager) {
		this.styleManager = styleManager;
	}

	render(nodeId: string, attributes: any, radius: number): Text {
		const x = attributes.x || 0;
		const y = attributes.y || 0;
		const title = attributes.title || nodeId;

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
