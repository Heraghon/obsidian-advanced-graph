import { Application, Container, FillGradient, Graphics, Text } from 'pixi.js';
import { Graph } from 'graphology';
import { AdvancedGraphSettings } from '../settings/types';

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
	
	// Node and edge graphics maps
	private nodeGraphics = new Map<string, Graphics>();
	private edgeGraphics = new Map<string, Graphics>();
	private labelTexts = new Map<string, Text>();
	private labelOriginalAlpha = new Map<string, number>();
	private nodeRenderRadius = new Map<string, number>();
	private nodeClickHandler: ((nodeId: string) => void) | null = null;
	private dragStartHandler: ((nodeId: string) => void) | null = null;
	private dragMoveHandler: ((nodeId: string, x: number, y: number) => void) | null = null;
	private dragEndHandler: ((nodeId: string) => void) | null = null;
  private suppressClickUntil: number = 0;
	
	// Interaction state
	private hoveredNode: string | null = null;
	private draggedNode: string | null = null;
	private isDragging = false;

  // Hover highlight state
  private adjacencyNeighbors = new Map<string, Set<string>>();
  private adjacencyEdges = new Map<string, Set<string>>();
  private nodeOriginalAlpha = new Map<string, number>();
  private edgeOriginalAlpha = new Map<string, number>();
  private hoverHalo: Graphics | null = null;
  private activePulses: Array<{ edgeId: string; graphic: Graphics; start: number; duration: number; source: string; target: string }>= [];
  private animationPhase: number = 0;
  private tickerActive: boolean = false;
  // Hover animation state
  private hoverProgress: number = 0; // 0..1
  private hoverDir: 1 | -1 = 1;
  private hoverStart: number = 0;
  private readonly hoverDurationMs: number = 500;
	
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
		this.pulsesContainer = new Container();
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

	updateHitArea() {
		this.app.stage.hitArea = this.app.screen;
		this.worldContainer.hitArea = null as unknown as any;
	}

	getStage(): Container {
		return this.app.stage as Container;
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
    this.clearHoverState();

    // Build adjacency maps and default alphas
    this.buildAdjacency(graph);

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
            this.updateLabelScaling();
		}

		console.log(`Rendered ${graph.order} nodes and ${graph.size} edges`);
	}

	private renderNode(nodeId: string, attributes: any) {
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
			// Draw up to 3 rings using strokes so bands are clearly visible
			const parts = (folder ? folder.split('/').filter(Boolean) : []);
			const ringColors: number[] = [];
			if (parts.length >= 1) ringColors.push(this.hashToColor(parts[0]));
			if (parts.length >= 2) ringColors.push(this.hashToColor(parts.slice(0,2).join('/')));
			if (parts.length >= 3) ringColors.push(this.hashToColor(parts.slice(0,3).join('/')));
			if (ringColors.length === 0) ringColors.push(attributes.color || 0x6366f1);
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
		} else if (colorMode === 'radial-gradient') {
			// Use native radial gradient fill with derived colors close to parent hue
			const parts = (folder ? folder.split('/').filter(Boolean) : []);
			const baseHue = parts[0] ? this.hashToHueLocal(parts[0]) : 260;
			const baseSat = 65, baseLig = 58;
			const hueOffsetMid = 28;   // ensure visible hue delta
			const hueOffsetCenter = 56; // stronger hue delta for center
			const cEdge = this.hslToHexLocal(baseHue, baseSat, baseLig);
			if (parts.length < 2) {
				// Only top-level folder: no gradient, solid color
				graphics.circle(0, 0, radius);
				graphics.fill({ color: cEdge });
				graphics.circle(0, 0, radius);
				graphics.stroke({ color: 0xffffff, width: 0.5, alpha: 0.3 });
			} else {
				const cMidHue = (baseHue + hueOffsetMid) % 360;
				const cMid = this.hslToHexLocal(cMidHue, baseSat - 4, baseLig + 2);
				const hasThird = parts.length >= 3;
				const cCenterHue = (baseHue + hueOffsetCenter) % 360;
				const cCenter = hasThird ? this.hslToHexLocal(cCenterHue, baseSat + 2, baseLig - 3) : cMid;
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
		} else {
		const color = attributes.color || 0x6366f1;
		graphics.circle(0, 0, radius);
		graphics.fill({ color });
		graphics.circle(0, 0, radius);
		graphics.stroke({ color: 0xffffff, width: 0.5, alpha: 0.3 });
		}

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
        this.nodeRenderRadius.set(nodeId, radius);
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
        const radius = this.nodeRenderRadius.get(nodeId) ?? (attributes.radius || 5);
		const title = attributes.title || nodeId;

		const text = new Text({
			text: title,
			style: {
				fontFamily: 'Arial',
				fontSize: this.computeLabelFontSize(radius),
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

	private computeLabelFontSize(radius: number): number {
		const baseSize = (this.settings.visual as any).labelFontSize ?? 12;
		if (!(this.settings.visual as any).scaleLabelsWithNodeSize) return baseSize;
		// Map radius range [minR..maxR] to a scaling factor [0.8..1.2]
		const minR = (this.settings.visual as any).nodeRadiusMin ?? 3.0;
		const maxR = (this.settings.visual as any).nodeRadiusMax ?? 12.0;
		const t = Math.max(0, Math.min(1, (radius - minR) / Math.max(1e-6, (maxR - minR))));
		const scale = 0.8 + 0.4 * t;
		return Math.max(8, Math.round(baseSize * scale));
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

		if (this.currentGraph && this.currentGraph.hasNode(nodeId)) {
			try {
				this.currentGraph.setNodeAttribute(nodeId, 'x', x);
				this.currentGraph.setNodeAttribute(nodeId, 'y', y);
			} catch {}
		}

		const labelText = this.labelTexts.get(nodeId);
		if (labelText) {
            const r = this.nodeRenderRadius.get(nodeId) ?? 5;
			labelText.x = x;
            labelText.y = y + r + 8;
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
    let dragOffset = { x: 0, y: 0 };
    let dragStartWorld = { x: 0, y: 0 };
    let hadDragMovement = false;

		graphics.on('pointerover', () => {
			if (this.isDragging) return;
			this.startHover(nodeId);
		});

		graphics.on('pointerout', () => {
			this.startUnhover();
		});

		graphics.on('pointerdown', (event) => {
			event.stopPropagation();
			isDraggingNode = true;
			this.draggedNode = nodeId;
      // Compute offset between node position and world-space pointer point
      const worldPt = this.worldContainer.toLocal({ x: (event as any).global.x, y: (event as any).global.y });
      dragOffset = { x: graphics.x - worldPt.x, y: graphics.y - worldPt.y };
      dragStartWorld = { x: worldPt.x, y: worldPt.y };
      hadDragMovement = false;
			graphics.alpha = 0.8;
			// suppress hover while dragging
			this.startUnhover();
      if (this.dragStartHandler) this.dragStartHandler(nodeId);
		});

		graphics.on('pointermove', (event) => {
			if (isDraggingNode && this.draggedNode === nodeId) {
        // Convert current pointer to world coordinates and apply offset
        const worldPt = this.worldContainer.toLocal({ x: (event as any).global.x, y: (event as any).global.y });
        const newX = worldPt.x + dragOffset.x;
        const newY = worldPt.y + dragOffset.y;
				this.updateNodePosition(nodeId, newX, newY);
				this.isDragging = true;
        const dx0 = worldPt.x - dragStartWorld.x;
        const dy0 = worldPt.y - dragStartWorld.y;
        if (!hadDragMovement && (dx0*dx0 + dy0*dy0) > 9) hadDragMovement = true; // >3px
				if (this.dragMoveHandler) this.dragMoveHandler(nodeId, newX, newY);
			}
		});

		graphics.on('pointerup', () => {
			if (isDraggingNode) {
				isDraggingNode = false;
				this.draggedNode = null;
				graphics.alpha = 1.0;
				this.isDragging = false;
				if (hadDragMovement) this.suppressClickUntil = performance.now() + 250;
				if (this.dragEndHandler) this.dragEndHandler(nodeId);
			}
		});

		graphics.on('pointerupoutside', () => {
			if (isDraggingNode) {
				isDraggingNode = false;
				this.draggedNode = null;
				graphics.alpha = 1.0;
				this.isDragging = false;
				if (hadDragMovement) this.suppressClickUntil = performance.now() + 250;
				if (this.dragEndHandler) this.dragEndHandler(nodeId);
			}
		});

    // Click/tap to open file
    graphics.on('pointertap', () => {
      // Suppress click if a drag occurred recently
      if (performance.now() < this.suppressClickUntil) return;
      if (this.isDragging) return;
      if (this.draggedNode !== null) return;
      if (this.nodeClickHandler) this.nodeClickHandler(nodeId);
    });
	}

  // Legacy handler kept for compatibility if called elsewhere
	private updateNodeHover(nodeId: string, isHovered: boolean) {
    if (isHovered) this.startHover(nodeId);
    else this.startUnhover();
  }

  private startHover(nodeId: string) {
    if (!this.currentGraph) return;
    this.hoveredNode = nodeId;
    this.hoverDir = 1;
    this.hoverStart = performance.now();
    this.hoverProgress = 0;
    this.prepareHoverOverlays(nodeId);
    const highlightEdges = Array.from(this.adjacencyEdges.get(nodeId) ?? []);
    this.startPulses(nodeId, highlightEdges);
    this.startTicker();
  }

  private startUnhover() {
    if (!this.hoveredNode) return;
    this.hoverDir = -1;
    this.hoverStart = performance.now();
    this.startTicker();
  }

  private prepareHoverOverlays(nodeId: string) {}

  // No-op after removing overlay layer
  private clearHighlightEdges() {}

  private applyHoverVisuals(nodeId: string) {
		if (!this.currentGraph) return;
    const accent = this.getAccentColor();

    // Compute highlight sets
    const neighbors = this.adjacencyNeighbors.get(nodeId) ?? new Set<string>();
    const highlightNodes = new Set<string>([nodeId, ...neighbors]);
    const highlightEdges = this.adjacencyEdges.get(nodeId) ?? new Set<string>();

    // Nodes: dim others, scale hovered, glow
    for (const [id, g] of this.nodeGraphics) {
      if (!this.nodeOriginalAlpha.has(id)) this.nodeOriginalAlpha.set(id, g.alpha ?? 1);
      if (highlightNodes.has(id)) {
        g.alpha = 1.0;
        if (id === nodeId) {
          g.scale.set(1.12, 1.12);
          let glow = this.nodeGlowFilters.get(id);
          if (!glow) {
            glow = new GlowFilter({ distance: 10, outerStrength: 2.0, color: accent, quality: 0.5 });
            this.nodeGlowFilters.set(id, glow);
          }
          g.filters = [glow];
        }
      } else {
        g.alpha = 0.15;
      }
    }

    // Edges: dim others, glow highlighted
    for (const [edgeId, eg] of this.edgeGraphics) {
      if (!this.edgeOriginalAlpha.has(edgeId)) this.edgeOriginalAlpha.set(edgeId, eg.alpha ?? 1);
      if (highlightEdges.has(edgeId)) {
        eg.alpha = 1.0;
        eg.filters = [new GlowFilter({ distance: 8, outerStrength: 1.8, color: accent, quality: 0.5 })];
			} else {
        eg.alpha = 0.1;
        eg.filters = null as unknown as any;
      }
    }

    // Labels: dim non-related labels as well
    for (const [id, label] of this.labelTexts) {
      if (!this.labelOriginalAlpha.has(id)) this.labelOriginalAlpha.set(id, label.alpha ?? 1);
      label.alpha = highlightNodes.has(id) ? 1.0 : 0.15;
    }

    // Start pulses along highlighted edges
    this.startPulses(nodeId, Array.from(highlightEdges));
  }

  private resetHoverVisuals() {
    // Restore node alphas, scale, and filters
    for (const [id, g] of this.nodeGraphics) {
      const a = this.nodeOriginalAlpha.get(id) ?? 1.0;
      g.alpha = a;
      g.scale.set(1, 1);
      try { (g as any).filters = null; } catch {}
    }
    // Clear halo
    if (this.hoverHalo) {
      try { this.hoverHalo.destroy(); } catch {}
      this.hoverHalo = null;
    }

    // Restore edge alphas and filters
    for (const [edgeId, eg] of this.edgeGraphics) {
      const a = this.edgeOriginalAlpha.get(edgeId) ?? 1.0;
      eg.alpha = a;
      try { (eg as any).filters = null; } catch {}
    }

    // Restore label alphas
    for (const [id, label] of this.labelTexts) {
      const a = this.labelOriginalAlpha.get(id) ?? 1.0;
      label.alpha = a;
    }

    // Remove pulses
    this.stopPulses();
  }

  private startTicker() {
    if (this.tickerActive) return;
    this.tickerActive = true;
    this.app.ticker.add(this.updateHoverAnimations);
  }

  private stopTicker() {
    if (!this.tickerActive) return;
    this.tickerActive = false;
    this.app.ticker.remove(this.updateHoverAnimations);
    this.animationPhase = 0;
  }

  private updateHoverAnimations = () => {
    const now = performance.now();
    const elapsed = Math.min(1, (now - this.hoverStart) / this.hoverDurationMs);
    this.hoverProgress = this.hoverDir === 1 ? elapsed : 1 - elapsed;
    const ease = (t: number) => 1 - Math.pow(1 - t, 3);
    const progress = ease(this.hoverProgress);

    if (this.hoveredNode) this.applyHoverFrame(this.hoveredNode, progress);

    // Halo pulse radius/alpha if present
    if (this.hoverHalo && this.hoveredNode) {
      this.animationPhase += 0.08;
      const pulse = 0.5 + 0.5 * Math.sin(this.animationPhase);
      const baseRadius = 14;
      const r = baseRadius + pulse * 6;
      this.hoverHalo.clear();
      this.hoverHalo.circle(0, 0, r);
      this.hoverHalo.stroke({ color: 0xffffff, alpha: 0.25 * progress, width: 1 });
    }

    // Animate pulses
    if (!this.currentGraph) return;
    for (const p of this.activePulses) {
      const src = this.currentGraph.getNodeAttributes(p.source);
      const tgt = this.currentGraph.getNodeAttributes(p.target);
      const x1 = src.x || 0, y1 = src.y || 0;
      const x2 = tgt.x || 0, y2 = tgt.y || 0;
      const t = ((now - p.start) % p.duration) / p.duration;
      const x = x1 + (x2 - x1) * t;
      const y = y1 + (y2 - y1) * t;
      p.graphic.position.set(x, y);
      const fade = (0.3 + 0.7 * (1 - Math.abs(0.5 - t) * 2)) * progress;
      p.graphic.alpha = fade;
    }

    if (elapsed >= 1 && this.hoverDir === -1) {
      this.finishUnhover();
    }
  };

  private finishUnhover() {
    this.hoveredNode = null;
    this.resetHoverVisuals();
    this.stopTicker();
  }

  private applyHoverFrame(nodeId: string, progress: number) {
    if (!this.currentGraph) return;
    const accent = this.getAccentColor();
    const neighbors = this.adjacencyNeighbors.get(nodeId) ?? new Set<string>();
    const highlightNodes = new Set<string>([nodeId, ...neighbors]);

    // Nodes and labels alpha + hovered node scale/glow
    for (const [id, g] of this.nodeGraphics) {
      if (!this.nodeOriginalAlpha.has(id)) this.nodeOriginalAlpha.set(id, g.alpha ?? 1);
      const base = this.nodeOriginalAlpha.get(id) ?? 1;
      const target = highlightNodes.has(id) ? 1.0 : 0.15;
      g.alpha = base + (target - base) * progress;
      if (id === nodeId) {
        const scale = 1 + (1.12 - 1) * progress;
        g.scale.set(scale, scale);
        // no glow filter; emphasize via scale/alpha only
      }
    }
    for (const [id, label] of this.labelTexts) {
      if (!this.labelOriginalAlpha.has(id)) this.labelOriginalAlpha.set(id, label.alpha ?? 1);
      const base = this.labelOriginalAlpha.get(id) ?? 1;
      const target = highlightNodes.has(id) ? 1.0 : 0.15;
      label.alpha = base + (target - base) * progress;
    }

    // Restyle edges in place: related -> purple; unrelated -> dimmed
    const highlightEdges = this.adjacencyEdges.get(nodeId) ?? new Set<string>();
    for (const [edgeId, eg] of this.edgeGraphics) {
      try {
        const s = this.currentGraph!.source(edgeId) as string;
        const t = this.currentGraph!.target(edgeId) as string;
        const sa = this.currentGraph!.getNodeAttributes(s);
        const ta = this.currentGraph!.getNodeAttributes(t);
        const attrs: any = this.currentGraph!.getEdgeAttributes(edgeId) || {};
        const width = attrs.thickness || 1;
        eg.clear();
        eg.moveTo(sa.x || 0, sa.y || 0);
        eg.lineTo(ta.x || 0, ta.y || 0);
        if (highlightEdges.has(edgeId)) {
          eg.stroke({ color: accent, width, alpha: 0.95 });
        } else {
          const baseA = this.edgeOriginalAlpha.get(edgeId) ?? 0.5;
          const dim = 0.1;
          const a = baseA + (dim - baseA) * progress;
          eg.stroke({ color: 0x64748b, width, alpha: a });
        }
      } catch {}
    }
  }

  private startPulses(hoverNodeId: string, edgeIds: string[]) {
    if (!this.currentGraph) return;
    const accent = this.getAccentColor();
    const maxPulses = 20;
    const ids = edgeIds.slice(0, maxPulses);
    for (const edgeId of ids) {
      const [a, b] = this.getEdgeEndpoints(edgeId);
      if (!a || !b) continue;
      // Read directional counts from edge attributes
      const attrs: any = this.currentGraph.getEdgeAttributes(a, b) || {};
      const ab = Number(attrs.dirAB ?? 0);
      const ba = Number(attrs.dirBA ?? 0);
      // Determine preferred direction based on rule
      let source = a, target = b;
      if (ab > ba) { source = a; target = b; }
      else if (ba > ab) { source = b; target = a; }
      else {
        // tie: prefer pulses toward hovered node
        if (hoverNodeId === a) { source = b; target = a; }
        else { source = a; target = b; }
      }
      const g = new Graphics();
      g.circle(0, 0, 3);
      g.fill({ color: accent });
      g.alpha = 0.9;
      this.pulsesContainer.addChild(g);
      this.activePulses.push({ edgeId, graphic: g, start: performance.now(), duration: 600, source, target });
    }
  }

  private stopPulses() {
    for (const p of this.activePulses) {
      p.graphic.destroy();
    }
    this.activePulses = [];
  }

  private buildAdjacency(graph: Graph) {
    this.adjacencyNeighbors.clear();
    this.adjacencyEdges.clear();
    this.edgeOriginalAlpha.clear();
    graph.forEachNode((nid) => {
      this.adjacencyNeighbors.set(nid, new Set());
      this.adjacencyEdges.set(nid, new Set());
    });
    graph.forEachEdge((edge, _attr, s, t) => {
      this.adjacencyNeighbors.get(s)?.add(t);
      this.adjacencyNeighbors.get(t)?.add(s);
      this.adjacencyEdges.get(s)?.add(edge);
      this.adjacencyEdges.get(t)?.add(edge);
    });
  }

  private getEdgeEndpoints(edgeId: string): [string | null, string | null] {
    if (!this.currentGraph) return [null, null];
    try {
      const s = this.currentGraph.source(edgeId) as string;
      const t = this.currentGraph.target(edgeId) as string;
      return [s, t];
    } catch {
      return [null, null];
    }
  }

  private getAccentColor(): number {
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

  // Color helpers (duplicated from GraphStore minimal variants)
  private simpleHashLocal(s: string): number { let h = 0; for (let i = 0; i < s.length; i++) h = ((h << 5) - h + s.charCodeAt(i)) | 0; return Math.abs(h); }
  private hashToHueLocal(s: string): number { return this.simpleHashLocal(s) % 360; }
  private hashToColor(path: string): number { const hue = this.hashToHueLocal(path); return this.hslToHexLocal(hue, 60, 60); }
  private hslToHexLocal(h: number, s: number, l: number): number {
    l /= 100; const a = s * Math.min(l, 1 - l) / 100; const f = (n: number) => { const k = (n + h / 30) % 12; const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1); return Math.round(255 * color); };
    const r = f(0), g = f(8), b = f(4); return (r << 16) + (g << 8) + b;
  }
  private blendColors(a: number, b: number, t: number): number { const ar=(a>>16)&255,ag=(a>>8)&255,ab=a&255; const br=(b>>16)&255,bg=(b>>8)&255,bb=b&255; const rr=Math.round(ar+(br-ar)*t), rg=Math.round(ag+(bg-ag)*t), rb=Math.round(ab+(bb-ab)*t); return (rr<<16)+(rg<<8)+rb; }

  private clearHoverState() {
    this.hoveredNode = null;
    this.nodeOriginalAlpha.clear();
    this.edgeOriginalAlpha.clear();
    this.labelOriginalAlpha.clear();
    this.clearHighlightEdges();
    this.stopPulses();
    this.stopTicker();
    this.hoverProgress = 0;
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
    const scale = worldScale > threshold ? (threshold / worldScale) : 1;
    for (const [, label] of this.labelTexts) {
      label.scale.set(scale, scale);
    }
    // Also reposition labels to remain below node by current radius
    if (this.currentGraph) {
      this.currentGraph.forEachNode((nodeId, attrs) => {
        const label = this.labelTexts.get(nodeId);
        if (!label) return;
        const r = this.nodeRenderRadius.get(nodeId) ?? 5;
        label.x = attrs.x || 0;
        label.y = (attrs.y || 0) + r + 8;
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