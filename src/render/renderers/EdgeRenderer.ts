import { Graphics } from 'pixi.js';
import Graph from 'graphology';

export class EdgeRenderer {
	render(edgeId: string, sourceId: string, targetId: string, attributes: any, graph: Graph): Graphics {
		const graphics = new Graphics();

		// Get source and target positions from the graph
		if (!graph.hasNode(sourceId) || !graph.hasNode(targetId)) {
			return graphics;
		}

		const sourceAttrs = graph.getNodeAttributes(sourceId);
		const targetAttrs = graph.getNodeAttributes(targetId);

		const x1 = sourceAttrs.x || 0;
		const y1 = sourceAttrs.y || 0;
		const x2 = targetAttrs.x || 0;
		const y2 = targetAttrs.y || 0;

		const thickness = attributes.thickness || 1;
		const opacity = attributes.opacity || 0.5;

		// Draw line
		graphics.moveTo(x1, y1);
		graphics.lineTo(x2, y2);
		graphics.stroke({ 
			color: 0x64748b, 
			width: thickness, 
			alpha: opacity 
		});

		return graphics;
	}

	updateEdge(graphics: Graphics, sourceAttrs: any, targetAttrs: any, attributes: any) {
		const x1 = sourceAttrs.x || 0;
		const y1 = sourceAttrs.y || 0;
		const x2 = targetAttrs.x || 0;
		const y2 = targetAttrs.y || 0;

		// Redraw the edge
		graphics.clear();
		graphics.moveTo(x1, y1);
		graphics.lineTo(x2, y2);
		graphics.stroke({ 
			color: 0x64748b, 
			width: attributes.thickness || 1, 
			alpha: attributes.opacity || 0.5 
		});
	}
}
