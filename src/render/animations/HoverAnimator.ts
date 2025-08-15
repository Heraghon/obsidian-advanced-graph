import { Application, Container, Graphics, Text } from 'pixi.js';
import Graph from 'graphology';
import { StyleManager } from '../managers/StyleManager';

export class HoverAnimator {
	private app: Application;
	private currentGraph: Graph | null = null;
	private styleManager: StyleManager;
	
	// Containers
	private pulsesContainer: Container;
	
	// Graphics maps
	private nodeGraphics: Map<string, Graphics>;
	private edgeGraphics: Map<string, Graphics>;
	private labelTexts: Map<string, Text>;
	
	// Adjacency maps
	private adjacencyNeighbors = new Map<string, Set<string>>();
	private adjacencyEdges = new Map<string, Set<string>>();
	
	// Original state tracking
	private nodeOriginalAlpha = new Map<string, number>();
	private edgeOriginalAlpha = new Map<string, number>();
	private labelOriginalAlpha = new Map<string, number>();
	
	// Animation state
	private hoveredNode: string | null = null;
	private hoverHalo: Graphics | null = null;
	private activePulses: Array<{ edgeId: string; graphic: Graphics; start: number; duration: number; source: string; target: string }> = [];
	private animationPhase: number = 0;
	private tickerActive: boolean = false;
	private hoverProgress: number = 0;
	private hoverDir: 1 | -1 = 1;
	private hoverStart: number = 0;
	private readonly hoverDurationMs: number = 500;

	constructor(
		app: Application,
		pulsesContainer: Container,
		nodeGraphics: Map<string, Graphics>,
		edgeGraphics: Map<string, Graphics>,
		labelTexts: Map<string, Text>,
		styleManager: StyleManager
	) {
		this.app = app;
		this.pulsesContainer = pulsesContainer;
		this.nodeGraphics = nodeGraphics;
		this.edgeGraphics = edgeGraphics;
		this.labelTexts = labelTexts;
		this.styleManager = styleManager;
	}

	setGraph(graph: Graph) {
		this.currentGraph = graph;
		this.buildAdjacency(graph);
	}

	startHover(nodeId: string) {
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

	startUnhover() {
		if (!this.hoveredNode) return;
		this.hoverDir = -1;
		this.hoverStart = performance.now();
		this.startTicker();
	}

	clearHoverState() {
		this.hoveredNode = null;
		this.nodeOriginalAlpha.clear();
		this.edgeOriginalAlpha.clear();
		this.labelOriginalAlpha.clear();
		this.stopPulses();
		this.stopTicker();
		this.hoverProgress = 0;
	}

	private buildAdjacency(graph: Graph) {
		this.adjacencyNeighbors.clear();
		this.adjacencyEdges.clear();
		this.edgeOriginalAlpha.clear();
		graph.forEachNode((nid: string) => {
			this.adjacencyNeighbors.set(nid, new Set());
			this.adjacencyEdges.set(nid, new Set());
		});
		graph.forEachEdge((edge: string, _attr: any, s: string, t: string) => {
			this.adjacencyNeighbors.get(s)?.add(t);
			this.adjacencyNeighbors.get(t)?.add(s);
			this.adjacencyEdges.get(s)?.add(edge);
			this.adjacencyEdges.get(t)?.add(edge);
		});
	}

	private prepareHoverOverlays(nodeId: string) {}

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
		const accent = this.styleManager.getAccentColor();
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

	private startPulses(hoverNodeId: string, edgeIds: string[]) {
		if (!this.currentGraph) return;
		const accent = this.styleManager.getAccentColor();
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
}
