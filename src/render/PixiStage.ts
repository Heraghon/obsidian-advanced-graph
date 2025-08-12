import { Application, Container, Graphics, Text } from 'pixi.js';
import { Graph } from 'graphology';
import { AdvancedGraphSettings } from '../settings/types';

export class PixiStage {
	private app: Application;
	private settings: AdvancedGraphSettings;
	private currentGraph: Graph | null = null;
	
	// Scene layers
	private worldContainer: Container;
	private edgesContainer: Container;
	private nodesContainer: Container;
	private labelsContainer: Container;
	
	// Node and edge graphics maps
	private nodeGraphics = new Map<string, Graphics>();
	private edgeGraphics = new Map<string, Graphics>();
	private labelTexts = new Map<string, Text>();
	
	// Interaction state
	private hoveredNode: string | null = null;
	private draggedNode: string | null = null;
	private isDragging = false;
	
	constructor(app: Application, settings: AdvancedGraphSettings) {
		this.app = app;
		this.settings = settings;
		this.setupStage();
	}

	private setupStage() {
		// Ensure stage receives events across the full canvas
		this.app.stage.eventMode = 'static';
		this.app.stage.hitArea = this.app.screen;
		// Create main world container (will be panned and zoomed)
		this.worldContainer = new Container();
		this.app.stage.addChild(this.worldContainer);

		// Create layers in proper z-order
		this.edgesContainer = new Container();
		this.nodesContainer = new Container();
		this.labelsContainer = new Container();

		this.worldContainer.addChild(this.edgesContainer);
		this.worldContainer.addChild(this.nodesContainer);
		this.worldContainer.addChild(this.labelsContainer);

		// Only nodes should capture pointer events; edges/labels must not block background panning
		this.edgesContainer.eventMode = 'none';
		this.labelsContainer.eventMode = 'none';

		// World container is manipulated (pan/zoom) but doesn't need its own hit area
		this.worldContainer.eventMode = 'passive';
		this.worldContainer.hitArea = null as unknown as any;

		// Center the world container
		this.worldContainer.x = this.app.screen.width / 2;
		this.worldContainer.y = this.app.screen.height / 2;
		this.worldContainer.scale.set(1, 1);
	}

	updateHitArea() {
		this.app.stage.hitArea = this.app.screen;
		this.worldContainer.hitArea = null as unknown as any;
	}

	getStage(): Container {
		return this.app.stage as Container;
	}

	renderGraph(graph: Graph) {
		console.log('Rendering graph with PixiJS...');
		
		// Store current graph reference
		this.currentGraph = graph;
		
		// Clear existing graphics
		this.clearAll();

		// Render edges first (behind nodes)
		graph.forEachEdge((edge, attributes, source, target) => {
			this.renderEdge(edge, source, target, attributes);
		});

		// Render nodes
		graph.forEachNode((node, attributes) => {
			this.renderNode(node, attributes);
		});

		// Render labels if enabled
		if (this.settings.visual.showLabels) {
			graph.forEachNode((node, attributes) => {
				this.renderLabel(node, attributes);
			});
		}

		console.log(`Rendered ${graph.order} nodes and ${graph.size} edges`);
	}

	private renderNode(nodeId: string, attributes: any) {
		const graphics = new Graphics();
		
		// Get position
		const x = attributes.x || 0;
		const y = attributes.y || 0;
		const baseRadius = attributes.radius || 5;
		const sizeScale = (this.settings.visual as any).sizeScaleFactor ?? 1.0;
		const radius = baseRadius * sizeScale;
		const color = attributes.color || 0x6366f1;

		// Draw circle
		graphics.circle(0, 0, radius);
		graphics.fill({ color });

		// Add subtle stroke
		graphics.circle(0, 0, radius);
		graphics.stroke({ color: 0xffffff, width: 0.5, alpha: 0.3 });

		// Position the graphics
		graphics.x = x;
		graphics.y = y;

		// Make interactive
		graphics.eventMode = 'static';
		graphics.cursor = 'pointer';

		// Add interaction handlers
		this.setupNodeInteractions(graphics, nodeId);

		// Store reference
		this.nodeGraphics.set(nodeId, graphics);
		this.nodesContainer.addChild(graphics);
	}

	private renderEdge(edgeId: string, sourceId: string, targetId: string, attributes: any) {
		const graphics = new Graphics();

		// Get source and target positions from the graph
		if (!this.currentGraph || !this.currentGraph.hasNode(sourceId) || !this.currentGraph.hasNode(targetId)) {
			return;
		}

		const sourceAttrs = this.currentGraph.getNodeAttributes(sourceId);
		const targetAttrs = this.currentGraph.getNodeAttributes(targetId);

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

		// Store reference
		this.edgeGraphics.set(edgeId, graphics);
		this.edgesContainer.addChild(graphics);
	}

	private renderLabel(nodeId: string, attributes: any) {
		const x = attributes.x || 0;
		const y = attributes.y || 0;
		const radius = attributes.radius || 5;
		const title = attributes.title || nodeId;

		const text = new Text({
			text: title,
			style: {
				fontFamily: 'Arial',
				fontSize: this.settings.visual.labelFontSize,
				fill: 0xffffff,
				alpha: 0.8,
			}
		});

		// Position label below node
		text.anchor.set(0.5);
		text.x = x;
		text.y = y + radius + 8;

		// Store reference
		this.labelTexts.set(nodeId, text);
		this.labelsContainer.addChild(text);
	}

	private getNodeAttributes(nodeId: string): any {
		if (!this.currentGraph || !this.currentGraph.hasNode(nodeId)) {
			return null;
		}
		return this.currentGraph.getNodeAttributes(nodeId);
	}

	updateNodePosition(nodeId: string, x: number, y: number) {
		const nodeGraphics = this.nodeGraphics.get(nodeId);
		if (nodeGraphics) {
			nodeGraphics.x = x;
			nodeGraphics.y = y;
		}

		const labelText = this.labelTexts.get(nodeId);
		if (labelText) {
			labelText.x = x;
			labelText.y = y + (nodeGraphics ? 5 : 0) + 8; // Approximate radius + offset
		}

		// Update connected edges
		this.updateConnectedEdges(nodeId);
	}

	private updateConnectedEdges(nodeId: string) {
		if (!this.currentGraph) return;

		// Update all edges connected to this node
		this.currentGraph.forEachEdge(nodeId, (edge, attributes, source, target) => {
			const edgeGraphics = this.edgeGraphics.get(edge);
			if (!edgeGraphics) return;

			// Get updated positions
			const sourceAttrs = this.currentGraph!.getNodeAttributes(source);
			const targetAttrs = this.currentGraph!.getNodeAttributes(target);

			const x1 = sourceAttrs.x || 0;
			const y1 = sourceAttrs.y || 0;
			const x2 = targetAttrs.x || 0;
			const y2 = targetAttrs.y || 0;

			// Redraw the edge
			edgeGraphics.clear();
			edgeGraphics.moveTo(x1, y1);
			edgeGraphics.lineTo(x2, y2);
			edgeGraphics.stroke({ 
				color: 0x64748b, 
				width: attributes.thickness || 1, 
				alpha: attributes.opacity || 0.5 
			});
		});
	}

	private setupNodeInteractions(graphics: Graphics, nodeId: string) {
		let isDraggingNode = false;
		let dragStart = { x: 0, y: 0 };

		graphics.on('pointerover', () => {
			this.hoveredNode = nodeId;
			this.updateNodeHover(nodeId, true);
		});

		graphics.on('pointerout', () => {
			if (this.hoveredNode === nodeId) {
				this.hoveredNode = null;
				this.updateNodeHover(nodeId, false);
			}
		});

		graphics.on('pointerdown', (event) => {
			event.stopPropagation();
			isDraggingNode = true;
			this.draggedNode = nodeId;
			dragStart = { x: event.global.x, y: event.global.y };
			graphics.alpha = 0.8;
		});

		graphics.on('pointermove', (event) => {
			if (isDraggingNode && this.draggedNode === nodeId) {
				const deltaX = event.global.x - dragStart.x;
				const deltaY = event.global.y - dragStart.y;
				
				// Convert to world coordinates
				const worldDelta = this.worldContainer.toLocal({ x: deltaX, y: deltaY });
				const worldStart = this.worldContainer.toLocal({ x: 0, y: 0 });
				
				const newX = graphics.x + (worldDelta.x - worldStart.x);
				const newY = graphics.y + (worldDelta.y - worldStart.y);
				
				this.updateNodePosition(nodeId, newX, newY);
				
				dragStart = { x: event.global.x, y: event.global.y };
				this.isDragging = true;
			}
		});

		graphics.on('pointerup', () => {
			if (isDraggingNode) {
				isDraggingNode = false;
				this.draggedNode = null;
				graphics.alpha = 1.0;
				this.isDragging = false;
			}
		});

		graphics.on('pointerupoutside', () => {
			if (isDraggingNode) {
				isDraggingNode = false;
				this.draggedNode = null;
				graphics.alpha = 1.0;
				this.isDragging = false;
			}
		});
	}

	private updateNodeHover(nodeId: string, isHovered: boolean) {
		const graphics = this.nodeGraphics.get(nodeId);
		if (!graphics) return;

		if (isHovered) {
			// Add glow effect
			graphics.filters = [];
			graphics.alpha = 1.0;
			
			// Show connected edges more prominently
			this.highlightConnectedEdges(nodeId, true);
		} else {
			// Remove hover effects
			graphics.filters = null;
			
			// Reset connected edges
			this.highlightConnectedEdges(nodeId, false);
		}
	}

	private highlightConnectedEdges(nodeId: string, highlight: boolean) {
		if (!this.currentGraph) return;

		this.currentGraph.forEachEdge(nodeId, (edge, attributes) => {
			const edgeGraphics = this.edgeGraphics.get(edge);
			if (!edgeGraphics) return;

			if (highlight) {
				edgeGraphics.alpha = Math.min(1.0, (attributes.opacity || 0.5) + 0.3);
			} else {
				edgeGraphics.alpha = attributes.opacity || 0.5;
			}
		});
	}

	// Pan and zoom methods
	pan(deltaX: number, deltaY: number) {
		this.worldContainer.x += deltaX;
		this.worldContainer.y += deltaY;
	}

	zoom(factor: number, centerX: number, centerY: number) {
		const before = this.worldContainer.toLocal({ x: centerX, y: centerY });
		// Clamp zoom to sensible bounds
		const current = this.worldContainer.scale.x;
		const next = Math.max(0.1, Math.min(10, current * factor));
		const applied = next / current;
		this.worldContainer.scale.x = next;
		this.worldContainer.scale.y = next;
		const after = this.worldContainer.toLocal({ x: centerX, y: centerY });
		this.worldContainer.x += (after.x - before.x) * next;
		this.worldContainer.y += (after.y - before.y) * next;
	}

	fitToScreen() {
		if (!this.currentGraph || this.currentGraph.order === 0) return;
		// Compute graph bounds
		let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
		this.currentGraph.forEachNode((nodeId, attrs) => {
			const x = attrs.x || 0;
			const y = attrs.y || 0;
			minX = Math.min(minX, x);
			minY = Math.min(minY, y);
			maxX = Math.max(maxX, x);
			maxY = Math.max(maxY, y);
		});
		const graphWidth = Math.max(10, maxX - minX);
		const graphHeight = Math.max(10, maxY - minY);
		const viewWidth = this.app.screen.width;
		const viewHeight = this.app.screen.height;
		const scaleX = (viewWidth * 0.9) / graphWidth;
		const scaleY = (viewHeight * 0.9) / graphHeight;
		const scale = Math.min(scaleX, scaleY);
		this.worldContainer.scale.set(scale, scale);
		// Center graph
		const centerGraphX = (minX + maxX) / 2;
		const centerGraphY = (minY + maxY) / 2;
		this.worldContainer.x = viewWidth / 2 - centerGraphX * scale;
		this.worldContainer.y = viewHeight / 2 - centerGraphY * scale;
	}

	resetView() {
		this.worldContainer.scale.set(1, 1);
		this.worldContainer.x = this.app.screen.width / 2;
		this.worldContainer.y = this.app.screen.height / 2;
	}

	// Hit testing
	getNodeAt(x: number, y: number): string | null {
		const worldPos = this.worldContainer.toLocal({ x, y });
		
		for (const [nodeId, graphics] of this.nodeGraphics) {
			const dx = graphics.x - worldPos.x;
			const dy = graphics.y - worldPos.y;
			const distance = Math.sqrt(dx * dx + dy * dy);
			
			if (distance <= 10) { // Approximate radius + margin
				return nodeId;
			}
		}
		
		return null;
	}

	private clearAll() {
		// Clear containers
		this.edgesContainer.removeChildren();
		this.nodesContainer.removeChildren();
		this.labelsContainer.removeChildren();

		// Clear maps
		this.nodeGraphics.clear();
		this.edgeGraphics.clear();
		this.labelTexts.clear();
	}

	getWorldContainer(): Container {
		return this.worldContainer;
	}

	isDraggingNode(): boolean {
		return this.isDragging;
	}

	destroy() {
		this.clearAll();
	}
}