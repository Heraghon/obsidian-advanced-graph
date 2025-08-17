import { Application, Container, Graphics, Text } from 'pixi.js';
import Graph from 'graphology';
import { AdvancedGraphSettings } from '../settings/types';
import { StyleManager } from './managers/StyleManager';
import { InteractionManager, InteractionCallbacks } from './managers/InteractionManager';
import { NodeRenderer } from './renderers/NodeRenderer';
import { EdgeRenderer } from './renderers/EdgeRenderer';
import { LabelRenderer } from './renderers/LabelRenderer';
import { HoverAnimator } from './animations/HoverAnimator';

export class PixiStage {
	private app: Application;
	private settings: AdvancedGraphSettings;
	private currentGraph: Graph | null = null;
	
	// Scene layers
	private worldContainer: Container;
	private edgesContainer: Container;
	private pulsesContainer: Container;
	private nodesContainer: Container;
	private labelsContainer: Container;
	
	// Graphics maps
	private nodeGraphics = new Map<string, Graphics>();
	private edgeGraphics = new Map<string, Graphics>();
	private labelTexts = new Map<string, Text>();
	private nodeRenderRadius = new Map<string, number>();
	
	// Specialized managers and renderers
	private styleManager: StyleManager;
	private interactionManager: InteractionManager;
	private nodeRenderer: NodeRenderer;
	private edgeRenderer: EdgeRenderer;
	private labelRenderer: LabelRenderer;
	private hoverAnimator: HoverAnimator;
	
	// External callbacks
	private nodeClickHandler: ((nodeId: string) => void) | null = null;
	private dragStartHandler: ((nodeId: string) => void) | null = null;
	private dragMoveHandler: ((nodeId: string, x: number, y: number) => void) | null = null;
	private dragEndHandler: ((nodeId: string) => void) | null = null;

	constructor(app: Application, settings: AdvancedGraphSettings) {
		this.app = app;
		this.settings = settings;
		this.setupStage();
		this.initializeManagers();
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
		this.pulsesContainer = new Container();

		this.worldContainer.addChild(this.edgesContainer);
		this.pulsesContainer.eventMode = 'none';
		this.worldContainer.addChild(this.pulsesContainer);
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

	private initializeManagers() {
		// Initialize style manager
		this.styleManager = new StyleManager(this.settings);
		
		// Initialize renderers
		this.nodeRenderer = new NodeRenderer(this.settings, this.styleManager);
		this.edgeRenderer = new EdgeRenderer();
		this.labelRenderer = new LabelRenderer(this.styleManager);
		this.labelRenderer.setSettings(this.settings);
		
		// Initialize interaction manager
		this.interactionManager = new InteractionManager(this.worldContainer);
		this.setupInteractionCallbacks();
		
		// Initialize hover animator
		this.hoverAnimator = new HoverAnimator(
			this.app,
			this.pulsesContainer,
			this.nodeGraphics,
			this.edgeGraphics,
			this.labelTexts,
			this.styleManager
		);
	}

	private setupInteractionCallbacks() {
		const callbacks: InteractionCallbacks = {
			onNodeClick: (nodeId) => this.nodeClickHandler?.(nodeId),
			onNodeDragStart: (nodeId) => this.dragStartHandler?.(nodeId),
			onNodeDragMove: (nodeId, x, y) => {
				this.updateNodePosition(nodeId, x, y);
				this.dragMoveHandler?.(nodeId, x, y);
			},
			onNodeDragEnd: (nodeId) => this.dragEndHandler?.(nodeId),
			onNodeHover: (nodeId) => this.hoverAnimator.startHover(nodeId),
			onNodeUnhover: () => this.hoverAnimator.startUnhover(),
		};
		this.interactionManager.setCallbacks(callbacks);
	}

	updateHitArea() {
		this.app.stage.hitArea = this.app.screen;
		this.worldContainer.hitArea = null as unknown as any;
	}

	getStage(): Container {
		return this.app.stage as Container;
	}

	getWorldContainer(): Container {
		return this.worldContainer;
	}

	setNodeClickHandler(handler: (nodeId: string) => void) {
		this.nodeClickHandler = handler;
	}

	setNodeDragHandlers(
		onStart: (nodeId: string) => void,
		onMove: (nodeId: string, x: number, y: number) => void,
		onEnd: (nodeId: string) => void,
	) {
		this.dragStartHandler = onStart;
		this.dragMoveHandler = onMove;
		this.dragEndHandler = onEnd;
	}

	renderGraph(graph: Graph) {
		console.log('Rendering graph with PixiJS...');
		
		// Store current graph reference
		this.currentGraph = graph;
		
		// Clear existing graphics and hover state
		this.clearAll();
		this.hoverAnimator.clearHoverState();
		this.hoverAnimator.setGraph(graph);

		// Render edges first (behind nodes)
		graph.forEachEdge((edge: string, attributes: any, source: string, target: string) => {
			this.renderEdge(edge, source, target, attributes);
		});

		// Render nodes
		graph.forEachNode((node: string, attributes: any) => {
			this.renderNode(node, attributes);
		});

		// Render labels if enabled
		if (this.settings.visual.showLabels) {
			graph.forEachNode((node: string, attributes: any) => {
				this.renderLabel(node, attributes);
			});
			this.updateLabelScaling();
		}

		console.log(`Rendered ${graph.order} nodes and ${graph.size} edges`);
	}

	private renderNode(nodeId: string, attributes: any) {
		const { graphics, radius } = this.nodeRenderer.render(nodeId, attributes);
		
		// Add interaction handlers
		this.interactionManager.setupNodeInteractions(graphics, nodeId);

		// Store references
		this.nodeGraphics.set(nodeId, graphics);
		this.nodeRenderRadius.set(nodeId, radius);
		this.nodesContainer.addChild(graphics);
	}

	private renderEdge(edgeId: string, sourceId: string, targetId: string, attributes: any) {
		if (!this.currentGraph) return;
		
		const graphics = this.edgeRenderer.render(edgeId, sourceId, targetId, attributes, this.currentGraph);
		
		// Store reference
		this.edgeGraphics.set(edgeId, graphics);
		this.edgesContainer.addChild(graphics);
	}

	private renderLabel(nodeId: string, attributes: any) {
		const radius = this.nodeRenderRadius.get(nodeId) ?? (attributes.radius || 5);
		const text = this.labelRenderer.render(nodeId, attributes, radius);
		
		// Store reference
		this.labelTexts.set(nodeId, text);
		this.labelsContainer.addChild(text);
	}

	updateNodePosition(nodeId: string, x: number, y: number) {
		const nodeGraphics = this.nodeGraphics.get(nodeId);
		if (nodeGraphics) {
			nodeGraphics.x = x;
			nodeGraphics.y = y;
		}

		if (this.currentGraph && this.currentGraph.hasNode(nodeId)) {
			try {
				this.currentGraph.setNodeAttribute(nodeId, 'x', x);
				this.currentGraph.setNodeAttribute(nodeId, 'y', y);
			} catch {}
		}

		const labelText = this.labelTexts.get(nodeId);
		if (labelText) {
			const r = this.nodeRenderRadius.get(nodeId) ?? 5;
			this.labelRenderer.updatePosition(labelText, x, y, r);
		}

		// Update connected edges
		this.updateConnectedEdges(nodeId);
	}

	private updateConnectedEdges(nodeId: string) {
		if (!this.currentGraph) return;

		// Update all edges connected to this node
		this.currentGraph.forEachEdge(nodeId, (edge: string, attributes: any, source: string, target: string) => {
			const edgeGraphics = this.edgeGraphics.get(edge);
			if (!edgeGraphics) return;

			// Get updated positions
			const sourceAttrs = this.currentGraph!.getNodeAttributes(source);
			const targetAttrs = this.currentGraph!.getNodeAttributes(target);

			this.edgeRenderer.updateEdge(edgeGraphics, sourceAttrs, targetAttrs, attributes);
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
		this.updateLabelScaling();
	}

	fitToScreen() {
		if (!this.currentGraph || this.currentGraph.order === 0) return;
		// Compute graph bounds
		let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
		this.currentGraph.forEachNode((nodeId: string, attrs: any) => {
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
		this.updateLabelScaling();
	}

	resetView() {
		this.worldContainer.scale.set(1, 1);
		this.worldContainer.x = this.app.screen.width / 2;
		this.worldContainer.y = this.app.screen.height / 2;
		this.updateLabelScaling();
	}

	private updateLabelScaling() {
		// Prevent label pixelation at high zoom: scale labels inversely after a threshold
		const worldScale = this.worldContainer.scale.x;
		const threshold = (this.settings.visual as any).labelZoomThreshold ?? 1.5;
		for (const [, label] of this.labelTexts) {
			this.labelRenderer.updateScale(label, worldScale, threshold);
		}
		// Also reposition labels to remain below node by current radius
		if (this.currentGraph) {
			this.currentGraph.forEachNode((nodeId: string, attrs: any) => {
				const label = this.labelTexts.get(nodeId);
				if (!label) return;
				const r = this.nodeRenderRadius.get(nodeId) ?? 5;
				this.labelRenderer.updatePosition(label, attrs.x || 0, attrs.y || 0, r);
			});
		}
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

	isDraggingNode(): boolean {
		return this.interactionManager.isDraggingNode();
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

	destroy() {
		this.clearAll();
		this.hoverAnimator.clearHoverState();
	}
}