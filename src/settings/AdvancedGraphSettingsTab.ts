import { App, PluginSettingTab, Setting } from 'obsidian';
import AdvancedGraphPlugin from '../main';
import { AdvancedGraphView, VIEW_TYPE_ADVANCED_GRAPH } from '../view/AdvancedGraphView';

export class AdvancedGraphSettingsTab extends PluginSettingTab {
	plugin: AdvancedGraphPlugin;

	constructor(app: App, plugin: AdvancedGraphPlugin) {
		super(app, plugin);
		this.plugin = plugin;
	}

	private updateGraphViews() {
		// Update all open graph views with new settings
		const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE_ADVANCED_GRAPH);
		leaves.forEach(leaf => {
			if (leaf.view instanceof AdvancedGraphView) {
				leaf.view.updateSettings();
			}
		});
	}

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		containerEl.createEl('h1', { text: 'Advanced Graph Settings' });

		// Physics section
		containerEl.createEl('h2', { text: 'Physics' });

		new Setting(containerEl)
			.setName('Mass growth')
			.setDesc('How quickly node mass grows with backlinks. Higher values make hubs heavier.')
			.addSlider(slider => slider
				.setLimits(0.1, 2.0, 0.05)
				.setValue(this.plugin.settings.physics.massGrowthGamma ?? 0.8)
				.setDynamicTooltip()
				.onChange(async (value) => {
					this.plugin.settings.physics.massGrowthGamma = value;
					await this.plugin.saveSettings();
					this.updateGraphViews();
				}));

		new Setting(containerEl)
			.setName('Mass attraction')
			.setDesc('Enable gravity-like attraction within each connected group')
			.addToggle(toggle => toggle
				.setValue(this.plugin.settings.physics.massAttractionEnabled ?? false)
				.onChange(async (value) => {
					this.plugin.settings.physics.massAttractionEnabled = value;
					await this.plugin.saveSettings();
					this.updateGraphViews();
				}));

		// Visual section
		containerEl.createEl('h2', { text: 'Visual' });

		new Setting(containerEl)
			.setName('Color mode')
			.setDesc('Choose how nodes are colored by folder')
			.addDropdown(drop => drop
				.addOptions({ 'folder-blend': 'Folder blending', 'concentric': 'Concentric rings', 'radial-gradient': 'Radial gradient', 'none': 'No colors' })
				.setValue((this.plugin.settings.visual.colorMode as any) ?? 'folder-blend')
				.onChange(async (value: any) => {
					this.plugin.settings.visual.colorMode = value;
					await this.plugin.saveSettings();
					this.updateGraphViews();
				}));

		new Setting(containerEl)
			.setName('Minimum node size')
			.setDesc('Smallest node radius')
			.addSlider(slider => slider
				.setLimits(1, 10, 0.5)
				.setValue(this.plugin.settings.visual.nodeRadiusMin)
				.setDynamicTooltip()
				.onChange(async (value) => {
					this.plugin.settings.visual.nodeRadiusMin = value;
					await this.plugin.saveSettings();
				}));

		// Removed legacy maximum node radius control (no clamping; size scale governs bounds)

		new Setting(containerEl)
			.setName('Show labels')
			.setDesc('Display note titles on the graph')
			.addToggle(toggle => toggle
				.setValue(this.plugin.settings.visual.showLabels)
				.onChange(async (value) => {
					this.plugin.settings.visual.showLabels = value;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName('Scale labels with node size')
			.setDesc('Smaller nodes get smaller labels, larger nodes get larger labels')
			.addToggle(toggle => toggle
				.setValue(this.plugin.settings.visual.scaleLabelsWithNodeSize ?? true)
				.onChange(async (value) => {
					this.plugin.settings.visual.scaleLabelsWithNodeSize = value;
					await this.plugin.saveSettings();
					this.updateGraphViews();
				}));

		new Setting(containerEl)
			.setName('Size growth')
			.setDesc('How quickly node size grows with backlinks. Higher values grow faster.')
			.addSlider(slider => slider
				.setLimits(0.1, 2.0, 0.05)
				.setValue(this.plugin.settings.visual.sizeGrowthGamma ?? 0.5)
				.setDynamicTooltip()
				.onChange(async (value) => {
					this.plugin.settings.visual.sizeGrowthGamma = value;
					await this.plugin.saveSettings();
					this.updateGraphViews();
				}));

		new Setting(containerEl)
			.setName('Anonymize labels (dev)')
			.setDesc('Replace labels with random lorem ipsum in the view only (does not change your files)')
			.addToggle(toggle => toggle
				.setValue(this.plugin.settings.visual.anonymizeLabels ?? false)
				.onChange(async (value) => {
					this.plugin.settings.visual.anonymizeLabels = value;
					await this.plugin.saveSettings();
					this.updateGraphViews();
				}));

		// Advanced section
		containerEl.createEl('h2', { text: 'Advanced' });

		new Setting(containerEl)
			.setName('Unique backlinks for mass/size')
			.setDesc('Count at most one link per source note when computing mass and size')
			.addToggle(toggle => toggle
				.setValue(this.plugin.settings.physics.uniqueBacklinkCountingEnabled ?? true)
				.onChange(async (value) => {
					this.plugin.settings.physics.uniqueBacklinkCountingEnabled = value;
					await this.plugin.saveSettings();
					this.updateGraphViews();
				}));

		new Setting(containerEl)
			.setName('Mass attraction strength')
			.setDesc('Overall intensity of the gravity effect')
			.addText(text => text
				.setPlaceholder('e.g., 0.06')
				.setValue(String(this.plugin.settings.physics.massAttractionStrength ?? 0.06))
				.onChange(async (value) => {
					const n = Number(value);
					if (!Number.isNaN(n)) this.plugin.settings.physics.massAttractionStrength = n;
					await this.plugin.saveSettings();
					this.updateGraphViews();
				}));

		new Setting(containerEl)
			.setName('Mass hop decay')
			.setDesc('How quickly the gravity effect fades with each hop in the link network')
			.addText(text => text
				.setPlaceholder('e.g., 0.9')
				.setValue(String(this.plugin.settings.physics.massTopologyDecayLambda ?? 0.9))
				.onChange(async (value) => {
					const n = Number(value);
					if (!Number.isNaN(n)) this.plugin.settings.physics.massTopologyDecayLambda = n;
					await this.plugin.saveSettings();
					this.updateGraphViews();
				}));

		new Setting(containerEl)
			.setName('Mass distance falloff')
			.setDesc('How quickly gravity drops with distance (1 = softer, 2 = stronger drop-off)')
			.addText(text => text
				.setPlaceholder('1 or 2')
				.setValue(String(this.plugin.settings.physics.massDistanceExponent ?? 1))
				.onChange(async (value) => {
					const n = Number(value);
					if (!Number.isNaN(n)) this.plugin.settings.physics.massDistanceExponent = n;
					await this.plugin.saveSettings();
					this.updateGraphViews();
				}));

		new Setting(containerEl)
			.setName('Mass minimum distance (px)')
			.setDesc('Minimum distance used to avoid extremely strong forces up close')
			.addText(text => text
				.setPlaceholder('e.g., 12')
				.setValue(String(this.plugin.settings.physics.massSoftDistanceMin ?? 12))
				.onChange(async (value) => {
					const n = Number(value);
					if (!Number.isNaN(n)) this.plugin.settings.physics.massSoftDistanceMin = n;
					await this.plugin.saveSettings();
					this.updateGraphViews();
				}));

		new Setting(containerEl)
			.setName('Repulsion/link tuning (advanced)')
			.setDesc('Fine-tune link behavior in the in-graph controls')
			.addText(text => text
				.setPlaceholder('Min link length (e.g., 50)')
				.setValue(String(this.plugin.settings.physics.linkLengthMinLimit ?? 50))
				.onChange(async (value) => {
					const n = Number(value);
					if (!Number.isNaN(n)) this.plugin.settings.physics.linkLengthMinLimit = n;
					await this.plugin.saveSettings();
				}))
			.addText(text => text
				.setPlaceholder('Max link length (e.g., 400)')
				.setValue(String(this.plugin.settings.physics.linkLengthMaxLimit ?? 400))
				.onChange(async (value) => {
					const n = Number(value);
					if (!Number.isNaN(n)) this.plugin.settings.physics.linkLengthMaxLimit = n;
					await this.plugin.saveSettings();
				}));

		containerEl.createEl('h2', { text: 'Local Graph' });

		new Setting(containerEl)
			.setName('Radius')
			.setDesc('How many hops to include in the local graph')
			.addSlider(slider => slider
				.setLimits(1, 5, 1)
				.setValue(this.plugin.settings.localGraph.radius)
				.setDynamicTooltip()
				.onChange(async (value) => {
					this.plugin.settings.localGraph.radius = value;
					await this.plugin.saveSettings();
				}));

		// Actions section
		containerEl.createEl('h2', { text: 'Actions' });

		new Setting(containerEl)
			.setName('Open Advanced Graph')
			.setDesc('Open the advanced graph view')
			.addButton(button => button
				.setButtonText('Open Graph')
				.onClick(() => {
					this.plugin.activateView();
				}));

		new Setting(containerEl)
			.setName('Open Local Graph')
			.setDesc('Open the local graph view for the current file')
			.addButton(button => button
				.setButtonText('Open Local Graph')
				.onClick(() => {
					this.plugin.activateView(true);
				}));
	}
}