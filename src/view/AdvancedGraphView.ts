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
		this.adapter = new ObsidianAdapter(this.app, this.plugin.settings);
		
		// Initialize the graph store
		this.graphStore = new GraphStore(this.plugin.settings);
		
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

		// Simple options popover panel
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

		// Gear button toggles panel visibility
		const gear = makeButton('⚙', 'Options', () => {
			panel.style.display = panel.style.display === 'none' ? 'flex' : 'none';
		});
		gear.style.marginLeft = '4px';

        // Sections
        const displayHeader = panel.createEl('button', { text: 'Display' });
        Object.assign(displayHeader.style, { fontWeight: 'bold', marginTop: '4px', textAlign: 'left' });
        const displaySection = panel.createEl('div');
        Object.assign(displaySection.style, { display: 'none', flexDirection: 'column', gap: '6px' });
        displayHeader.onclick = () => {
            displaySection.style.display = displaySection.style.display === 'none' ? 'flex' : 'none';
        };

        // Labels toggle
        const labelsRow = displaySection.createEl('label');
		labelsRow.textContent = 'Show labels ';
		const labelsToggle = labelsRow.createEl('input', { attr: { type: 'checkbox' } }) as HTMLInputElement;
		labelsToggle.checked = this.plugin.settings.visual.showLabels;
		labelsToggle.addEventListener('change', async () => {
			this.plugin.settings.visual.showLabels = labelsToggle.checked;
			await this.plugin.saveSettings();
			this.updateSettings();
		});

        // Colors toggle (graph-level quick off)
        const colorsRow = displaySection.createEl('label');
        colorsRow.textContent = 'Show colors ';
        const colorsToggle = colorsRow.createEl('input', { attr: { type: 'checkbox' } }) as HTMLInputElement;
        colorsToggle.checked = (this.plugin.settings.visual.colorMode ?? 'folder-blend') !== 'none';
        colorsToggle.addEventListener('change', async () => {
            this.plugin.settings.visual.colorMode = colorsToggle.checked ? (this.plugin.settings.visual.colorMode === 'none' ? 'folder-blend' : this.plugin.settings.visual.colorMode) : 'none';
            await this.plugin.saveSettings();
            this.updateSettings();
        });

        const forcesHeader = panel.createEl('button', { text: 'Forces' });
        Object.assign(forcesHeader.style, { fontWeight: 'bold', marginTop: '8px', textAlign: 'left' });
        const forcesSection = panel.createEl('div');
        Object.assign(forcesSection.style, { display: 'none', flexDirection: 'column', gap: '6px' });
        forcesHeader.onclick = () => {
            forcesSection.style.display = forcesSection.style.display === 'none' ? 'flex' : 'none';
        };

        // (Removed) Adaptive link strength toggle from graph menu (available in plugin settings)

		// Mass attraction toggle (graph-level)
		const massAttrRow = forcesSection.createEl('label');
		massAttrRow.textContent = 'Mass attraction ';
		const massAttrToggle = massAttrRow.createEl('input', { attr: { type: 'checkbox' } }) as HTMLInputElement;
		massAttrToggle.checked = !!this.plugin.settings.physics.massAttractionEnabled;
		massAttrToggle.addEventListener('change', async () => {
			this.plugin.settings.physics.massAttractionEnabled = massAttrToggle.checked;
			await this.plugin.saveSettings();
			this.updateSettings();
		});

		// Mass attraction strength (G)
		const massGRow = forcesSection.createEl('label');
		massGRow.createSpan({ text: 'Mass gravity G ' });
		const massGInput = massGRow.createEl('input', { attr: { type: 'number', step: '0.01' } }) as HTMLInputElement;
		massGInput.value = String(this.plugin.settings.physics.massAttractionStrength ?? 0.06);
		const commitMassG = async () => {
			const val = parseFloat(massGInput.value);
			if (!Number.isNaN(val)) {
				this.plugin.settings.physics.massAttractionStrength = val;
				await this.plugin.saveSettings();
				this.updateSettings();
			}
		};
		massGInput.addEventListener('change', commitMassG);
		massGInput.addEventListener('blur', commitMassG);

        // Physics toggle
        const physicsRow = forcesSection.createEl('label');
		physicsRow.textContent = 'Enable physics ';
		const physicsToggle = physicsRow.createEl('input', { attr: { type: 'checkbox' } }) as HTMLInputElement;
		physicsToggle.checked = this.plugin.settings.physics.enabled;
		physicsToggle.addEventListener('change', async () => {
			this.plugin.settings.physics.enabled = physicsToggle.checked;
			await this.plugin.saveSettings();
			this.updateSettings();
		});

		// Stabilize toggle (graph-level)
        const stabilizeRow = forcesSection.createEl('label');
		stabilizeRow.textContent = 'Stabilize on open ';
		const stabilizeToggle = stabilizeRow.createEl('input', { attr: { type: 'checkbox' } }) as HTMLInputElement;
		stabilizeToggle.checked = !!this.plugin.settings.physics.stabilizeOnOpen;
		stabilizeToggle.addEventListener('change', async () => {
			this.plugin.settings.physics.stabilizeOnOpen = stabilizeToggle.checked;
			await this.plugin.saveSettings();
		});

        // (Removed) Max link length: replaced by link length + link force

        // Mass scale factor (user-facing, post-growth multiplier)
        const massRow = forcesSection.createEl('label');
        massRow.createSpan({ text: 'Mass scale ' });
        const massInput = massRow.createEl('input', { attr: { type: 'number', step: '0.1' } }) as HTMLInputElement;
        massInput.value = String((this.plugin.settings.physics as any).massScale ?? 1.0);
        const commitMass = async () => {
            const val = parseFloat(massInput.value);
            if (!Number.isNaN(val)) {
                (this.plugin.settings.physics as any).massScale = val;
                await this.plugin.saveSettings();
                await this.refresh();
            }
        };
        massInput.addEventListener('change', commitMass);
        massInput.addEventListener('blur', commitMass);

        // Size scale factor (user-facing, post-growth multiplier)
        const sizeRow = displaySection.createEl('label');
        sizeRow.createSpan({ text: 'Size scale ' });
        const sizeInput = sizeRow.createEl('input', { attr: { type: 'number', step: '0.1' } }) as HTMLInputElement;
        sizeInput.value = String((this.plugin.settings.visual as any).sizeScale ?? 1.0);
        const commitSize = async () => {
            const val = parseFloat(sizeInput.value);
            if (!Number.isNaN(val)) {
                (this.plugin.settings.visual as any).sizeScale = val;
                await this.plugin.saveSettings();
                this.updateSettings();
            }
        };
        sizeInput.addEventListener('change', commitSize);
        sizeInput.addEventListener('blur', commitSize);

        // Repulsive force coefficient - number input
        const repulseRow = forcesSection.createEl('label');
        repulseRow.createSpan({ text: 'Repulsion ' });
        const repulseInput = repulseRow.createEl('input', { attr: { type: 'number', step: '0.1' } }) as HTMLInputElement;
        repulseInput.value = String(this.plugin.settings.physics.repulsionStrength ?? 2.0);
        const commitRepulse = async () => {
            const val = parseFloat(repulseInput.value);
            if (!Number.isNaN(val)) {
                this.plugin.settings.physics.repulsionStrength = val;
                await this.plugin.saveSettings();
                this.updateSettings();
            }
        };
        repulseInput.addEventListener('change', commitRepulse);
        repulseInput.addEventListener('blur', commitRepulse);

        // Link length (rest length) - number input
        const linkLenRow = forcesSection.createEl('label');
        linkLenRow.createSpan({ text: 'Link length ' });
        const linkLenInput = linkLenRow.createEl('input', { attr: { type: 'number', step: '1' } }) as HTMLInputElement;
        linkLenInput.value = String(this.plugin.settings.physics.linkLength ?? 150);
        const commitLinkLen = async () => {
            const val = parseFloat(linkLenInput.value);
            if (!Number.isNaN(val)) {
                this.plugin.settings.physics.linkLength = val;
                await this.plugin.saveSettings();
                this.updateSettings();
            }
        };
        linkLenInput.addEventListener('change', commitLinkLen);
        linkLenInput.addEventListener('blur', commitLinkLen);

        // Link force (spring coefficient) - number input
        const linkKRow = forcesSection.createEl('label');
        linkKRow.createSpan({ text: 'Link force ' });
        const linkKInput = linkKRow.createEl('input', { attr: { type: 'number', step: '0.1' } }) as HTMLInputElement;
        linkKInput.value = String(this.plugin.settings.physics.linkForce ?? 1.0);
        const commitLinkK = async () => {
            const val = parseFloat(linkKInput.value);
            if (!Number.isNaN(val)) {
                this.plugin.settings.physics.linkForce = val;
                await this.plugin.saveSettings();
                this.updateSettings();
            }
        };
        linkKInput.addEventListener('change', commitLinkK);
        linkKInput.addEventListener('blur', commitLinkK);

        // Center force - number input
        const centerRow = forcesSection.createEl('label');
        centerRow.createSpan({ text: 'Center force ' });
        const centerInput = centerRow.createEl('input', { attr: { type: 'number', step: '0.01' } }) as HTMLInputElement;
        centerInput.value = String(this.plugin.settings.physics.centerForce ?? 0.08);
        const commitCenter = async () => {
            const val = parseFloat(centerInput.value);
            if (!Number.isNaN(val)) {
                this.plugin.settings.physics.centerForce = val;
                await this.plugin.saveSettings();
                this.updateSettings();
            }
        };
        centerInput.addEventListener('change', commitCenter);
        centerInput.addEventListener('blur', commitCenter);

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
		// Update graph store dependent settings (like color mode)
		if (this.graphStore) {
			(this.graphStore as any).setSettings?.(this.plugin.settings);
		}
		
		// Update visual settings require a re-render
		this.refresh();
	}
}