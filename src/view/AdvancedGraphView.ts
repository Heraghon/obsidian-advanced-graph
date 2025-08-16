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
			minWidth: '216px',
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

        // Mass attraction toggle moved to plugin settings
        // const massAttrRow = forcesSection.createEl('label');
        // massAttrRow.textContent = 'Mass attraction ';
        // const massAttrToggle = massAttrRow.createEl('input', { attr: { type: 'checkbox' } }) as HTMLInputElement;
        // massAttrToggle.checked = !!this.plugin.settings.physics.massAttractionEnabled;
        // massAttrToggle.addEventListener('change', async () => {
        //     this.plugin.settings.physics.massAttractionEnabled = massAttrToggle.checked;
        //     await this.plugin.saveSettings();
        //     this.updateSettings();
        // });

        // Mass gravity G moved to plugin settings (Advanced)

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

        // Stabilize on open moved to plugin settings
        // const stabilizeRow = forcesSection.createEl('label');
        // stabilizeRow.textContent = 'Stabilize on open ';
        // const stabilizeToggle = stabilizeRow.createEl('input', { attr: { type: 'checkbox' } }) as HTMLInputElement;
        // stabilizeToggle.checked = !!this.plugin.settings.physics.stabilizeOnOpen;
        // stabilizeToggle.addEventListener('change', async () => {
        //     this.plugin.settings.physics.stabilizeOnOpen = stabilizeToggle.checked;
        //     await this.plugin.saveSettings();
        // });

        // (Removed) Max link length: replaced by link length + link force

        // Mass scale factor (slider 0.5..2, default 1)
        const massRow = forcesSection.createEl('label');
        massRow.createSpan({ text: 'Mass scale ' });
        massRow.style.display = 'flex';
        massRow.style.flexDirection = 'column';
        massRow.style.fontSize = '12px';
        // Removed inline numeric value (tooltip covers display)
        const massWrap = massRow.createDiv();
        massWrap.style.position = 'relative';
        massWrap.style.width = '100%';
        const massSlider = massWrap.createEl('input', { attr: { type: 'range', min: '0.5', max: '2', step: '0.01' } }) as HTMLInputElement;
        massSlider.style.width = '100%';
        massSlider.style.boxSizing = 'border-box';
        const massTip = massWrap.createSpan({ text: '' });
        Object.assign(massTip.style, { position: 'absolute', top: '0', transform: 'translate(-50%, -140%)', background: 'var(--background-primary)', border: '1px solid var(--background-modifier-border)', color: 'var(--text-normal)', padding: '2px 6px', borderRadius: '6px', fontSize: '11px', pointerEvents: 'none', display: 'none', zIndex: '1000' });
        const massInitial = Math.max(0.5, Math.min(2, Number((this.plugin.settings.physics as any).massScale ?? 1.0)));
        massSlider.value = String(massInitial);
        // value shown via tooltip
        massSlider.title = massInitial.toFixed(2);
        const updateMassTip = () => {
            const min = parseFloat(massSlider.min); const max = parseFloat(massSlider.max); const val = parseFloat(massSlider.value);
            const pct = (val - min) / Math.max(0.0001, (max - min));
            massTip.textContent = val.toFixed(2);
            (massTip.style as any).left = `${pct * massSlider.clientWidth}px`;
        };
        const commitMass = async () => {
            const val = parseFloat(massSlider.value);
            if (!Number.isNaN(val)) {
                (this.plugin.settings.physics as any).massScale = val;
                const txt = val.toFixed(2);
                // value shown via tooltip
                massSlider.title = txt;
                updateMassTip();
                await this.plugin.saveSettings();
                await this.refresh();
            }
        };
        massSlider.addEventListener('input', commitMass);
        massSlider.addEventListener('change', commitMass);
        massSlider.addEventListener('mouseenter', () => { massTip.style.display = 'block'; updateMassTip(); });
        massSlider.addEventListener('mousemove', updateMassTip);
        massSlider.addEventListener('mouseleave', () => { massTip.style.display = 'none'; });

        // Size scale factor (slider 0.5..2, default 1)
        const sizeRow = displaySection.createEl('label');
        sizeRow.createSpan({ text: 'Size scale ' });
        sizeRow.style.display = 'flex';
        sizeRow.style.flexDirection = 'column';
        sizeRow.style.fontSize = '12px';
        // Removed inline numeric value (tooltip covers display)
        const sizeWrap = sizeRow.createDiv();
        sizeWrap.style.position = 'relative';
        sizeWrap.style.width = '100%';
        const sizeSlider = sizeWrap.createEl('input', { attr: { type: 'range', min: '0.5', max: '2', step: '0.01' } }) as HTMLInputElement;
        sizeSlider.style.width = '100%';
        sizeSlider.style.boxSizing = 'border-box';
        const sizeTip = sizeWrap.createSpan({ text: '' });
        Object.assign(sizeTip.style, { position: 'absolute', top: '0', transform: 'translate(-50%, -140%)', background: 'var(--background-primary)', border: '1px solid var(--background-modifier-border)', color: 'var(--text-normal)', padding: '2px 6px', borderRadius: '6px', fontSize: '11px', pointerEvents: 'none', display: 'none', zIndex: '1000' });
        const sizeInitial = Math.max(0.5, Math.min(2, Number((this.plugin.settings.visual as any).sizeScale ?? 1.0)));
        sizeSlider.value = String(sizeInitial);
        // value shown via tooltip
        sizeSlider.title = sizeInitial.toFixed(2);
        const updateSizeTip = () => {
            const min = parseFloat(sizeSlider.min); const max = parseFloat(sizeSlider.max); const val = parseFloat(sizeSlider.value);
            const pct = (val - min) / Math.max(0.0001, (max - min));
            sizeTip.textContent = val.toFixed(2);
            (sizeTip.style as any).left = `${pct * sizeSlider.clientWidth}px`;
        };
        const commitSize = async () => {
            const val = parseFloat(sizeSlider.value);
            if (!Number.isNaN(val)) {
                (this.plugin.settings.visual as any).sizeScale = val;
                const txt = val.toFixed(2);
                // value shown via tooltip
                sizeSlider.title = txt;
                updateSizeTip();
                await this.plugin.saveSettings();
                this.updateSettings();
            }
        };
        sizeSlider.addEventListener('input', commitSize);
        sizeSlider.addEventListener('change', commitSize);
        sizeSlider.addEventListener('mouseenter', () => { sizeTip.style.display = 'block'; updateSizeTip(); });
        sizeSlider.addEventListener('mousemove', updateSizeTip);
        sizeSlider.addEventListener('mouseleave', () => { sizeTip.style.display = 'none'; });

        // Repulsive force coefficient - number input
        const repulseRow = forcesSection.createEl('label');
        repulseRow.createSpan({ text: 'Repulsion ' });
        repulseRow.style.display = 'flex';
        repulseRow.style.flexDirection = 'column';
        repulseRow.style.fontSize = '12px';
        // Removed inline numeric value (tooltip covers display)
        const repulseWrap = repulseRow.createDiv();
        repulseWrap.style.position = 'relative';
        repulseWrap.style.width = '100%';
        const repulseSlider = repulseWrap.createEl('input', { attr: { type: 'range', min: '10', max: '500', step: '1' } }) as HTMLInputElement;
        repulseSlider.style.width = '100%';
        repulseSlider.style.boxSizing = 'border-box';
        const repulseTip = repulseWrap.createSpan({ text: '' });
        Object.assign(repulseTip.style, { position: 'absolute', top: '0', transform: 'translate(-50%, -140%)', background: 'var(--background-primary)', border: '1px solid var(--background-modifier-border)', color: 'var(--text-normal)', padding: '2px 6px', borderRadius: '6px', fontSize: '11px', pointerEvents: 'none', display: 'none', zIndex: '1000' });
        const repulseInitial = Math.max(10, Math.min(500, Number(this.plugin.settings.physics.repulsionStrength ?? 100)));
        repulseSlider.value = String(repulseInitial);
        // value shown via tooltip
        repulseSlider.title = String(repulseInitial);
        const updateRepulseTip = () => {
            const min = parseFloat(repulseSlider.min); const max = parseFloat(repulseSlider.max); const val = parseFloat(repulseSlider.value);
            const pct = (val - min) / Math.max(0.0001, (max - min));
            repulseTip.textContent = String(val);
            (repulseTip.style as any).left = `${pct * repulseSlider.clientWidth}px`;
        };
        const commitRepulse = async () => {
            const val = parseFloat(repulseSlider.value);
            if (!Number.isNaN(val)) {
                this.plugin.settings.physics.repulsionStrength = val;
                const txt = String(val);
                // value shown via tooltip
                repulseSlider.title = txt;
                updateRepulseTip();
                await this.plugin.saveSettings();
                this.updateSettings();
            }
        };
        repulseSlider.addEventListener('input', commitRepulse);
        repulseSlider.addEventListener('change', commitRepulse);
        repulseSlider.addEventListener('mouseenter', () => { repulseTip.style.display = 'block'; updateRepulseTip(); });
        repulseSlider.addEventListener('mousemove', updateRepulseTip);
        repulseSlider.addEventListener('mouseleave', () => { repulseTip.style.display = 'none'; });

        // Link length (rest length) - number input
        const linkLenRow = forcesSection.createEl('label');
        linkLenRow.createSpan({ text: 'Link length ' });
        linkLenRow.style.display = 'flex';
        linkLenRow.style.flexDirection = 'column';
        linkLenRow.style.fontSize = '12px';
        // Removed inline numeric value (tooltip covers display)
        const linkLenWrap = linkLenRow.createDiv();
        linkLenWrap.style.position = 'relative';
        linkLenWrap.style.width = '100%';
        const linkLenSlider = linkLenWrap.createEl('input', { attr: { type: 'range', min: '10', max: '500', step: '1' } }) as HTMLInputElement;
        linkLenSlider.style.width = '100%';
        linkLenSlider.style.boxSizing = 'border-box';
        const linkLenTip = linkLenWrap.createSpan({ text: '' });
        Object.assign(linkLenTip.style, { position: 'absolute', top: '0', transform: 'translate(-50%, -140%)', background: 'var(--background-primary)', border: '1px solid var(--background-modifier-border)', color: 'var(--text-normal)', padding: '2px 6px', borderRadius: '6px', fontSize: '11px', pointerEvents: 'none', display: 'none', zIndex: '1000' });
        const linkLenInitial = Math.max(10, Math.min(500, Number(this.plugin.settings.physics.linkLength ?? 100)));
        linkLenSlider.value = String(linkLenInitial);
        // value shown via tooltip
        linkLenSlider.title = String(linkLenInitial);
        const updateLinkLenTip = () => {
            const min = parseFloat(linkLenSlider.min); const max = parseFloat(linkLenSlider.max); const val = parseFloat(linkLenSlider.value);
            const pct = (val - min) / Math.max(0.0001, (max - min));
            linkLenTip.textContent = String(val);
            (linkLenTip.style as any).left = `${pct * linkLenSlider.clientWidth}px`;
        };
        const commitLinkLen = async () => {
            const val = parseFloat(linkLenSlider.value);
            if (!Number.isNaN(val)) {
                this.plugin.settings.physics.linkLength = val;
                const txt = String(val);
                // value shown via tooltip
                linkLenSlider.title = txt;
                updateLinkLenTip();
                await this.plugin.saveSettings();
                this.updateSettings();
            }
        };
        linkLenSlider.addEventListener('input', commitLinkLen);
        linkLenSlider.addEventListener('change', commitLinkLen);
        linkLenSlider.addEventListener('mouseenter', () => { linkLenTip.style.display = 'block'; updateLinkLenTip(); });
        linkLenSlider.addEventListener('mousemove', updateLinkLenTip);
        linkLenSlider.addEventListener('mouseleave', () => { linkLenTip.style.display = 'none'; });

        // Link force (spring coefficient) - number input
        const linkKRow = forcesSection.createEl('label');
        linkKRow.createSpan({ text: 'Link force ' });
        linkKRow.style.display = 'flex';
        linkKRow.style.flexDirection = 'column';
        linkKRow.style.fontSize = '12px';
        // Removed inline numeric value (tooltip covers display)
        const linkKWrap = linkKRow.createDiv();
        linkKWrap.style.position = 'relative';
        linkKWrap.style.width = '100%';
        const linkKSlider = linkKWrap.createEl('input', { attr: { type: 'range', min: '0', max: '10', step: '0.1' } }) as HTMLInputElement;
        linkKSlider.style.width = '100%';
        linkKSlider.style.boxSizing = 'border-box';
        const linkKTip = linkKWrap.createSpan({ text: '' });
        Object.assign(linkKTip.style, { position: 'absolute', top: '0', transform: 'translate(-50%, -140%)', background: 'var(--background-primary)', border: '1px solid var(--background-modifier-border)', color: 'var(--text-normal)', padding: '2px 6px', borderRadius: '6px', fontSize: '11px', pointerEvents: 'none', display: 'none', zIndex: '1000' });
        const linkKInitial = Math.max(0, Math.min(10, Number(this.plugin.settings.physics.linkForce ?? 1.0)));
        linkKSlider.value = String(linkKInitial);
        // value shown via tooltip
        linkKSlider.title = Number(linkKInitial).toFixed(1);
        const updateLinkKTip = () => {
            const min = parseFloat(linkKSlider.min); const max = parseFloat(linkKSlider.max); const val = parseFloat(linkKSlider.value);
            const pct = (val - min) / Math.max(0.0001, (max - min));
            linkKTip.textContent = Number(val).toFixed(1);
            (linkKTip.style as any).left = `${pct * linkKSlider.clientWidth}px`;
        };
        const commitLinkK = async () => {
            const val = parseFloat(linkKSlider.value);
            if (!Number.isNaN(val)) {
                this.plugin.settings.physics.linkForce = val;
                const txt = val.toFixed(1);
                // value shown via tooltip
                linkKSlider.title = txt;
                updateLinkKTip();
                await this.plugin.saveSettings();
                this.updateSettings();
            }
        };
        linkKSlider.addEventListener('input', commitLinkK);
        linkKSlider.addEventListener('change', commitLinkK);
        linkKSlider.addEventListener('mouseenter', () => { linkKTip.style.display = 'block'; updateLinkKTip(); });
        linkKSlider.addEventListener('mousemove', updateLinkKTip);
        linkKSlider.addEventListener('mouseleave', () => { linkKTip.style.display = 'none'; });

        // Center force - number input
        const centerRow = forcesSection.createEl('label');
        centerRow.createSpan({ text: 'Center force ' });
        centerRow.style.display = 'flex';
        centerRow.style.flexDirection = 'column';
        centerRow.style.fontSize = '12px';
        // Removed inline numeric value (tooltip covers display)
        const centerWrap = centerRow.createDiv();
        centerWrap.style.position = 'relative';
        centerWrap.style.width = '100%';
        const centerSlider = centerWrap.createEl('input', { attr: { type: 'range', min: '10', max: '500', step: '1' } }) as HTMLInputElement;
        centerSlider.style.width = '100%';
        centerSlider.style.boxSizing = 'border-box';
        const centerTip = centerWrap.createSpan({ text: '' });
        Object.assign(centerTip.style, { position: 'absolute', top: '0', transform: 'translate(-50%, -140%)', background: 'var(--background-primary)', border: '1px solid var(--background-modifier-border)', color: 'var(--text-normal)', padding: '2px 6px', borderRadius: '6px', fontSize: '11px', pointerEvents: 'none', display: 'none', zIndex: '1000' });
        const centerInitial = Math.max(10, Math.min(500, Number(this.plugin.settings.physics.centerForce ?? 100)));
        centerSlider.value = String(centerInitial);
        // value shown via tooltip
        centerSlider.title = String(centerInitial);
        const updateCenterTip = () => {
            const min = parseFloat(centerSlider.min); const max = parseFloat(centerSlider.max); const val = parseFloat(centerSlider.value);
            const pct = (val - min) / Math.max(0.0001, (max - min));
            centerTip.textContent = String(val);
            (centerTip.style as any).left = `${pct * centerSlider.clientWidth}px`;
        };
        const commitCenter = async () => {
            const val = parseFloat(centerSlider.value);
            if (!Number.isNaN(val)) {
                this.plugin.settings.physics.centerForce = val;
                const txt = String(val);
                // value shown via tooltip
                centerSlider.title = txt;
                updateCenterTip();
                await this.plugin.saveSettings();
                this.updateSettings();
            }
        };
        centerSlider.addEventListener('input', commitCenter);
        centerSlider.addEventListener('change', commitCenter);
        centerSlider.addEventListener('mouseenter', () => { centerTip.style.display = 'block'; updateCenterTip(); });
        centerSlider.addEventListener('mousemove', updateCenterTip);
        centerSlider.addEventListener('mouseleave', () => { centerTip.style.display = 'none'; });

		// Removed refresh button (not needed)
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