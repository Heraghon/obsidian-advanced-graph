import { TFile } from 'obsidian';
import { Graph } from 'graphology';
import { ObsidianAdapter } from '../data/ObsidianAdapter';
import { GraphStore } from '../model/GraphStore';
import { PixiStage } from '../render/PixiStage';
import { PhysicsEngine } from '../physics/PhysicsEngine';
import { AdvancedGraphSettings } from '../settings/types';

export class GraphController {
	private adapter: ObsidianAdapter;
	private graphStore: GraphStore;
	private pixiStage: PixiStage;
	private physicsEngine: PhysicsEngine;
	private settings: AdvancedGraphSettings;
	
	private isLocalMode: boolean = false;
	private focusFile: TFile | null = null;
	private currentGraph: Graph;

	constructor(
		adapter: ObsidianAdapter,
		graphStore: GraphStore,
		pixiStage: PixiStage,
		settings: AdvancedGraphSettings
	) {
		this.adapter = adapter;
		this.graphStore = graphStore;
		this.pixiStage = pixiStage;
		this.settings = settings;
		this.currentGraph = graphStore.getGraph();
		this.physicsEngine = new PhysicsEngine();
		
		this.setupInteractions();
		this.setupPhysics();

		// Clicking a node opens the file
		this.pixiStage.setNodeClickHandler((nodeId) => this.handleNodeClick(nodeId));

		// Dragging a node pins it in physics and streams its position
		this.pixiStage.setNodeDragHandlers(
			(nodeId: string) => {
				try { (this.physicsEngine as any).mainThreadPhysics?.pinNode(nodeId); } catch {}
			},
			(nodeId: string, x: number, y: number) => {
				try { (this.physicsEngine as any).mainThreadPhysics?.setPinnedNodePosition(nodeId, x, y); } catch {}
			},
			(nodeId: string) => {
				try { (this.physicsEngine as any).mainThreadPhysics?.unpinNode(nodeId); } catch {}
			},
		);
	}

	private setupInteractions() {
		const worldContainer = this.pixiStage.getWorldContainer();
		const stage = this.pixiStage.getStage() as any;
		
		// Pan and zoom
		let isDragging = false;
		let dragStart = { x: 0, y: 0 };

		// Pan and zoom should be captured on the stage so empty areas always respond
		stage.on('pointerdown', (event: any) => {
			const nodeId = this.pixiStage.getNodeAt(event.global.x, event.global.y);
			// If down on a node, let node handlers manage (drag/click)
			if (nodeId) return;
			// Start panning only if not dragging a node
			if (!this.pixiStage.isDraggingNode()) {
				isDragging = true;
				dragStart = { x: event.global.x, y: event.global.y };
			}
		});

		stage.on('pointermove', (event: any) => {
			if (isDragging && !this.pixiStage.isDraggingNode()) {
				const dx = event.global.x - dragStart.x;
				const dy = event.global.y - dragStart.y;
				this.pixiStage.pan(dx, dy);
				dragStart = { x: event.global.x, y: event.global.y };
			}
		});

		stage.on('pointerup', () => {
			isDragging = false;
		});

		stage.on('pointerupoutside', () => {
			isDragging = false;
		});

		// Zoom with wheel
		stage.on('wheel', (event: any) => {
			const anyEvent = event as any;
			const deltaY = anyEvent?.deltaY ?? (anyEvent?.wheelDeltaY ?? 0);
			// Gentle zoom factor; scale with wheel delta
			const base = deltaY > 0 ? 0.98 : 1.02;
			// Apply additional damping on large deltas
			const magnitude = Math.min(4, Math.max(1, Math.abs(deltaY) / 100));
			const factor = Math.pow(base, magnitude);
			const x = anyEvent?.global?.x ?? anyEvent?.clientX ?? 0;
			const y = anyEvent?.global?.y ?? anyEvent?.clientY ?? 0;
			this.pixiStage.zoom(factor, x, y);
		});
	}

	private setupPhysics() {
		// Set up physics engine position updates
		this.physicsEngine.setPositionUpdateCallback((positions) => {
			// Update node positions in the graph store
			for (const [nodeId, position] of positions) {
				this.graphStore.saveNodePosition(nodeId, position.x, position.y);
				this.pixiStage.updateNodePosition(nodeId, position.x, position.y);
			}
		});
	}

	private handleNodeClick(nodeId: string) {
		console.log('Node clicked:', nodeId);
		
		// Open the file in Obsidian
		const file = this.adapter['app'].vault.getAbstractFileByPath(nodeId);
		if (file instanceof TFile) {
			this.adapter['app'].workspace.getLeaf().openFile(file);
		}
	}

	async updateVisualization() {
		console.log('Updating visualization...');
		
		// Get the appropriate graph
		let graphToRender: Graph;
		
		if (this.isLocalMode && this.focusFile) {
			// Create local graph around focus file
			graphToRender = this.graphStore.getLocalGraph(
				this.focusFile.path, 
				this.settings.localGraph.radius
			);
		} else {
			// Use full graph
			graphToRender = this.graphStore.getGraph();
		}

		this.currentGraph = graphToRender;

		// Apply simple layout if no positions exist
		this.applySimpleLayout(graphToRender);

		// Render with PixiJS
		this.pixiStage.renderGraph(graphToRender);

		// Start physics simulation if enabled
		if (this.settings.physics.enabled) {
			try {
                this.physicsEngine.initializeGraph(graphToRender).then(() => {
                    this.physicsEngine.updateSettings({
                        // renamed parameters
                        centerForce: this.settings.physics.centerForce,
                        repulsionStrength: this.settings.physics.repulsionStrength,
                        strongGravityMode: this.settings.physics.strongGravityMode,
                        barnesHutTheta: this.settings.physics.barnesHutTheta,
                        // pass spring params
                        linkLength: this.settings.physics.linkLength,
                        linkForce: this.settings.physics.linkForce,
                        adaptiveLinkStrengthEnabled: this.settings.physics.adaptiveLinkStrengthEnabled,
                        // stabilization and speed knobs
                        stabilizeOnOpen: this.settings.physics.stabilizeOnOpen,
                        stabilizeDurationSec: this.settings.physics.stabilizeDurationSec,
                        stabilizeSpeedMultiplier: this.settings.physics.stabilizeSpeedMultiplier,
                        stabilizeIterationsPerFrame: this.settings.physics.stabilizeIterationsPerFrame,
                        simulationSpeedMultiplier: this.settings.physics.simulationSpeedMultiplier,
                        iterationsPerFrame: this.settings.physics.iterationsPerFrame,
                // mass attraction
                massAttractionEnabled: this.settings.physics.massAttractionEnabled,
                massAttractionStrength: this.settings.physics.massAttractionStrength,
                massTopologyDecayLambda: this.settings.physics.massTopologyDecayLambda,
                massDistanceExponent: this.settings.physics.massDistanceExponent,
                massSoftDistanceMin: this.settings.physics.massSoftDistanceMin,
                massRingWeightCutoff: this.settings.physics.massRingWeightCutoff,
                massNormalizeByComponentSize: this.settings.physics.massNormalizeByComponentSize,
                    } as any);
					this.physicsEngine.start();
				}).catch((error) => {
					console.warn('Physics engine failed to start:', error);
				});
			} catch (error) {
				console.warn('Physics engine not available:', error);
			}
		}
	}

	private applySimpleLayout(graph: Graph) {
		// Simple circular layout for nodes without positions
		const nodes = graph.nodes();
		const centerX = 0;
		const centerY = 0;
		const radius = Math.max(200, nodes.length * 10);

		nodes.forEach((nodeId, index) => {
			const x = graph.getNodeAttribute(nodeId, 'x');
			const y = graph.getNodeAttribute(nodeId, 'y');

			// Only set position if not already set
			if (x === undefined || y === undefined) {
				const angle = (index / nodes.length) * Math.PI * 2;
				const nodeX = centerX + Math.cos(angle) * radius;
				const nodeY = centerY + Math.sin(angle) * radius;
				
				graph.setNodeAttribute(nodeId, 'x', nodeX);
				graph.setNodeAttribute(nodeId, 'y', nodeY);
			}
		});
	}

	setLocalMode(enabled: boolean, focusFile?: TFile | null) {
		this.isLocalMode = enabled;
		this.focusFile = focusFile || null;
		
		console.log(`Local mode ${enabled ? 'enabled' : 'disabled'}`, 
			this.focusFile ? `focusing on: ${this.focusFile.basename}` : ''
		);
		
		// Re-render with new mode
		this.updateVisualization();
	}

	updateSettings(settings: AdvancedGraphSettings) {
		this.settings = settings;
		
		// Update physics engine settings
		if (this.physicsEngine) {
            this.physicsEngine.updateSettings({
                centerForce: settings.physics.centerForce,
                repulsionStrength: settings.physics.repulsionStrength,
                strongGravityMode: settings.physics.strongGravityMode,
                barnesHutTheta: settings.physics.barnesHutTheta,
                linkLength: settings.physics.linkLength,
                linkForce: settings.physics.linkForce,
                adaptiveLinkStrengthEnabled: settings.physics.adaptiveLinkStrengthEnabled,
                stabilizeOnOpen: settings.physics.stabilizeOnOpen,
                stabilizeDurationSec: settings.physics.stabilizeDurationSec,
                stabilizeSpeedMultiplier: settings.physics.stabilizeSpeedMultiplier,
                stabilizeIterationsPerFrame: settings.physics.stabilizeIterationsPerFrame,
                simulationSpeedMultiplier: settings.physics.simulationSpeedMultiplier,
                iterationsPerFrame: settings.physics.iterationsPerFrame,
					// mass attraction params
					massAttractionEnabled: settings.physics.massAttractionEnabled,
					massAttractionStrength: settings.physics.massAttractionStrength,
					massTopologyDecayLambda: settings.physics.massTopologyDecayLambda,
					massDistanceExponent: settings.physics.massDistanceExponent,
					massSoftDistanceMin: settings.physics.massSoftDistanceMin,
					massRingWeightCutoff: settings.physics.massRingWeightCutoff,
					massNormalizeByComponentSize: settings.physics.massNormalizeByComponentSize,
            } as any);
			// Start/stop physics based on toggle
			if (settings.physics.enabled) {
				this.physicsEngine.start();
			} else {
				this.physicsEngine.pause();
			}
		}
	}

	destroy() {
		if (this.physicsEngine) {
			this.physicsEngine.destroy();
		}
		if (this.pixiStage) {
			this.pixiStage.destroy();
		}
	}
}