import { ItemView, WorkspaceLeaf, TFile } from 'obsidian';
import { Application } from 'pixi.js';
import AdvancedGraphPlugin from '../main';
import { ObsidianAdapter } from '../data/ObsidianAdapter';
import { GraphStore } from '../model/GraphStore';
import { PixiStage } from '../render/PixiStage';
import { GraphController } from '../controller/GraphController';

export const VIEW_TYPE_ADVANCED_GRAPH = 'advanced-graph-view';

export class AdvancedGraphView extends ItemView {
	private plugin: AdvancedGraphPlugin;
	private adapter: ObsidianAdapter;
	private graphStore: GraphStore;
	private pixiApp: Application;
	private pixiStage: PixiStage;
	private controller: GraphController;
	private isLocalMode: boolean = false;
	private focusFile: TFile | null = null;

	constructor(leaf: WorkspaceLeaf, plugin: AdvancedGraphPlugin) {
		super(leaf);
		this.plugin = plugin;
	}

	getViewType(): string {
		return VIEW_TYPE_ADVANCED_GRAPH;
	}

	getDisplayText(): string {
		return this.isLocalMode ? 'Advanced Local Graph' : 'Advanced Graph';
	}

	getIcon(): string {
		return 'git-fork';
	}

	async onOpen() {
		console.log('Opening Advanced Graph View');

		// Initialize the graph data adapter
		this.adapter = new ObsidianAdapter(this.app);
		
		// Initialize the graph store
		this.graphStore = new GraphStore();
		
		// Create Pixi application (hi-DPI aware)
		this.pixiApp = new Application();
		await this.pixiApp.init({
			width: this.containerEl.clientWidth,
			height: this.containerEl.clientHeight,
			backgroundColor: 0x1e1e1e,
			antialias: true,
			resolution: Math.max(1, window.devicePixelRatio || 1),
			autoDensity: true as unknown as boolean, // ensure backing store scales with resolution (ignored if unsupported)
		});

		// Add Pixi canvas to the view (fill the content element fully)
		const host = this.contentEl || this.containerEl;
		host.style.position = 'relative';
		host.style.width = '100%';
		host.style.height = '100%';
		host.style.overflow = 'hidden';
		(host.style as any).overscrollBehavior = 'contain';
		host.style.userSelect = 'none';
		this.pixiApp.canvas.style.width = '100%';
		this.pixiApp.canvas.style.height = '100%';
		host.appendChild(this.pixiApp.canvas);

		// Prevent wheel from scrolling the Obsidian page; route it to Pixi for zoom
		const wheelBlocker = (e: WheelEvent) => {
			e.preventDefault();
		};
		host.addEventListener('wheel', wheelBlocker, { passive: false });
		this.register(() => host.removeEventListener('wheel', wheelBlocker));

		// No DOM fallbacks: Pixi interaction handles pan/zoom; we only block page scrolling

		// Add simple navigation/option controls
		this.createControls();

		// Initialize the Pixi stage
		this.pixiStage = new PixiStage(this.pixiApp, this.plugin.settings);
		
		// Initialize the controller
		this.controller = new GraphController(
			this.adapter,
			this.graphStore,
			this.pixiStage,
			this.plugin.settings
		);

		// Handle resize
		this.registerDomEvent(window, 'resize', () => this.onResize());

		// Load initial data
		await this.loadGraphData();
		// After first render, ensure interactions use full hit area and fit view
		this.pixiStage.updateHitArea();
		this.pixiStage.fitToScreen();

		console.log('Advanced Graph View opened');
	}

	async onClose() {
		console.log('Closing Advanced Graph View');
		
		if (this.controller) {
			this.controller.destroy();
		}
		
		if (this.pixiApp) {
			this.pixiApp.destroy(true);
		}
	}

	private onResize() {
		if (this.pixiApp) {
			this.pixiApp.renderer.resize(
				this.containerEl.clientWidth,
				this.containerEl.clientHeight
			);
			if (this.pixiStage) {
				this.pixiStage.updateHitArea();
			}
		}
	}

	private createControls() {
		const controls = this.containerEl.createEl('div', { cls: 'advanced-graph-controls' });
		Object.assign(controls.style, {
			position: 'absolute',
			top: '8px',
			right: '8px',
			display: 'flex',
			gap: '6px',
			zIndex: '10',
		});

		const makeButton = (label: string, title: string, onClick: () => void) => {
			const btn = controls.createEl('button', { text: label, attr: { title } });
			Object.assign(btn.style, {
				background: 'var(--background-modifier-border)',
				border: '1px solid var(--background-modifier-border-hover)',
				color: 'var(--text-normal)',
				padding: '4px 8px',
				borderRadius: '6px',
				cursor: 'pointer',
			});
			btn.addEventListener('click', onClick);
			return btn;
		};

		makeButton('−', 'Zoom out', () => {
			const cx = this.containerEl.clientWidth / 2;
			const cy = this.containerEl.clientHeight / 2;
			this.pixiStage.zoom(0.9, cx, cy);
		});

		makeButton('+', 'Zoom in', () => {
			const cx = this.containerEl.clientWidth / 2;
			const cy = this.containerEl.clientHeight / 2;
			this.pixiStage.zoom(1.1, cx, cy);
		});

		makeButton('Fit', 'Fit graph to view', () => {
			this.pixiStage.fitToScreen();
		});

		makeButton('Reset', 'Reset pan/zoom', () => {
			this.pixiStage.resetView();
		});

		// Simple options popover
		const gear = makeButton('⚙', 'Options', () => {
			panel.style.display = panel.style.display === 'none' ? 'flex' : 'none';
		});
		gear.style.marginLeft = '4px';

		const panel = this.containerEl.createEl('div', { cls: 'advanced-graph-options' });
		Object.assign(panel.style, {
			position: 'absolute',
			top: '40px',
			right: '8px',
			padding: '8px',
			borderRadius: '8px',
			background: 'var(--background-primary)',
			border: '1px solid var(--background-modifier-border)',
			color: 'var(--text-normal)',
			display: 'none',
			flexDirection: 'column',
			gap: '6px',
			zIndex: '11',
			minWidth: '180px',
		});

		// Labels toggle
		const labelsRow = panel.createEl('label');
		labelsRow.textContent = 'Show labels ';
		const labelsToggle = labelsRow.createEl('input', { attr: { type: 'checkbox' } }) as HTMLInputElement;
		labelsToggle.checked = this.plugin.settings.visual.showLabels;
		labelsToggle.addEventListener('change', async () => {
			this.plugin.settings.visual.showLabels = labelsToggle.checked;
			await this.plugin.saveSettings();
			this.updateSettings();
		});

		// Physics toggle
		const physicsRow = panel.createEl('label');
		physicsRow.textContent = 'Enable physics ';
		const physicsToggle = physicsRow.createEl('input', { attr: { type: 'checkbox' } }) as HTMLInputElement;
		physicsToggle.checked = this.plugin.settings.physics.enabled;
		physicsToggle.addEventListener('change', async () => {
			this.plugin.settings.physics.enabled = physicsToggle.checked;
			await this.plugin.saveSettings();
			this.updateSettings();
		});

		// Refresh button
		const refreshBtn = panel.createEl('button', { text: 'Refresh graph' });
		Object.assign(refreshBtn.style, {
			marginTop: '4px',
			padding: '4px 8px',
			borderRadius: '6px',
			border: '1px solid var(--background-modifier-border-hover)',
			background: 'var(--background-modifier-border)',
			color: 'var(--text-normal)'
		});
		refreshBtn.addEventListener('click', () => this.refresh());
	}

	async loadGraphData() {
		console.log('Loading graph data...');
		
		try {
			// Load graph data from the adapter
			const graphData = await this.adapter.buildGraph();
			
			// Update the graph store
			this.graphStore.updateGraph(graphData);
			
			// Update the visualization
			if (this.controller) {
				await this.controller.updateVisualization();
			}
			
			console.log(`Loaded ${graphData.nodes.length} nodes and ${graphData.edges.length} edges`);
		} catch (error) {
			console.error('Error loading graph data:', error);
		}
	}

	setLocalMode(enabled: boolean, focusFile?: TFile) {
		this.isLocalMode = enabled;
		this.focusFile = focusFile || this.app.workspace.getActiveFile();
		
		// Update the display text
		this.leaf.updateHeader();
		
		// Reload with local mode
		if (this.controller) {
			this.controller.setLocalMode(enabled, this.focusFile);
		}
	}

	async refresh() {
		await this.loadGraphData();
	}

	updateSettings() {
		// Update physics settings
		if (this.controller) {
			this.controller.updateSettings(this.plugin.settings);
		}
		
		// Update visual settings require a re-render
		this.refresh();
	}
}