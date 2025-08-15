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
			.setName('Enable Physics')
			.setDesc('Enable physics simulation for node positioning')
			.addToggle(toggle => toggle
				.setValue(this.plugin.settings.physics.enabled)
				.onChange(async (value) => {
					this.plugin.settings.physics.enabled = value;
					await this.plugin.saveSettings();
					this.updateGraphViews();
				}));

        new Setting(containerEl)
            .setName('Center force')
            .setDesc('Uniform pull toward center (0.0 - 1.0)')
            .addSlider(slider => slider
                .setLimits(0, 1, 0.01)
                .setValue(this.plugin.settings.physics.centerForce)
                .setDynamicTooltip()
                .onChange(async (value) => {
                    this.plugin.settings.physics.centerForce = value;
                    await this.plugin.saveSettings();
                    this.updateGraphViews();
                }));

		new Setting(containerEl)
			.setName('Node Mass Function')
			.setDesc('How to calculate node mass from backlinks')
			.addDropdown(dropdown => dropdown
				.addOption('linear', 'Linear')
				.addOption('log', 'Logarithmic')
				.addOption('sqrt', 'Square Root')
				.setValue(this.plugin.settings.physics.nodeMassFunction)
				.onChange(async (value: 'linear' | 'log' | 'sqrt') => {
					this.plugin.settings.physics.nodeMassFunction = value;
					await this.plugin.saveSettings();
				}));

		// Visual section
		containerEl.createEl('h2', { text: 'Visual' });

		new Setting(containerEl)
			.setName('Color mode')
			.setDesc('How to color nodes based on folders')
			.addDropdown(drop => drop
				.addOptions({ 'folder-blend': 'Folder blending', 'concentric': 'Concentric rings', 'radial-gradient': 'Radial gradient', 'none': 'No colors' })
				.setValue(this.plugin.settings.visual.colorMode ?? 'folder-blend')
				.onChange(async (value: 'folder-blend' | 'concentric' | 'radial-gradient' | 'none') => {
					this.plugin.settings.visual.colorMode = value;
					await this.plugin.saveSettings();
					this.updateGraphViews();
				}));

		new Setting(containerEl)
			.setName('Minimum Node Radius')
			.setDesc('Smallest node size')
			.addSlider(slider => slider
				.setLimits(1, 10, 0.5)
				.setValue(this.plugin.settings.visual.nodeRadiusMin)
				.setDynamicTooltip()
				.onChange(async (value) => {
					this.plugin.settings.visual.nodeRadiusMin = value;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName('Maximum Node Radius')
			.setDesc('Largest node size')
			.addSlider(slider => slider
				.setLimits(5, 30, 1)
				.setValue(this.plugin.settings.visual.nodeRadiusMax)
				.setDynamicTooltip()
				.onChange(async (value) => {
					this.plugin.settings.visual.nodeRadiusMax = value;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName('Show Labels')
			.setDesc('Show node labels')
			.addToggle(toggle => toggle
				.setValue(this.plugin.settings.visual.showLabels)
				.onChange(async (value) => {
					this.plugin.settings.visual.showLabels = value;
					await this.plugin.saveSettings();
				}));

		new Setting(containerEl)
			.setName('Scale labels with node size')
			.setDesc('Reduce label size for small nodes and increase for large nodes')
			.addToggle(toggle => toggle
				.setValue(this.plugin.settings.visual.scaleLabelsWithNodeSize ?? true)
				.onChange(async (value) => {
					this.plugin.settings.visual.scaleLabelsWithNodeSize = value;
					await this.plugin.saveSettings();
					this.updateGraphViews();
				}));

		new Setting(containerEl)
			.setName('Size growth (γ)')
			.setDesc('Exponent for size growth vs backlinks; higher = faster growth')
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
			.setName('Edge Thickness Min')
			.setDesc('Minimum edge thickness')
			.addSlider(slider => slider
				.setLimits(0.1, 2, 0.1)
				.setValue(this.plugin.settings.visual.edgeThicknessMin)
				.setDynamicTooltip()
				.onChange(async (value) => {
					this.plugin.settings.visual.edgeThicknessMin = value;
					await this.plugin.saveSettings();
				}));

		// Repulsion (renamed from scalingRatio)
		new Setting(containerEl)
            .setName('Repulsion strength')
            .setDesc('Controls how strongly nodes push each other apart')
            .addSlider(slider => slider
                .setLimits(0.5, 5, 0.1)
                .setValue(this.plugin.settings.physics.repulsionStrength)
                .setDynamicTooltip()
                .onChange(async (value) => {
                    this.plugin.settings.physics.repulsionStrength = value;
                    await this.plugin.saveSettings();
                    this.updateGraphViews();
                }));

		new Setting(containerEl)
			.setName('Adaptive link strength')
			.setDesc('Scale link force by link thickness and node pulling power (mass/degree)')
			.addToggle(toggle => toggle
				.setValue(this.plugin.settings.physics.adaptiveLinkStrengthEnabled ?? true)
				.onChange(async (value) => {
					this.plugin.settings.physics.adaptiveLinkStrengthEnabled = value;
					await this.plugin.saveSettings();
					this.updateGraphViews();
				}));

		new Setting(containerEl)
			.setName('Edge Thickness Max')
			.setDesc('Maximum edge thickness')
			.addSlider(slider => slider
				.setLimits(1, 10, 0.5)
				.setValue(this.plugin.settings.visual.edgeThicknessMax)
				.setDynamicTooltip()
				.onChange(async (value) => {
					this.plugin.settings.visual.edgeThicknessMax = value;
					await this.plugin.saveSettings();
				}));

		// Local Graph section
		// Advanced section
		containerEl.createEl('h2', { text: 'Advanced' });

		new Setting(containerEl)
			.setName('Unique backlinks for mass/size')
			.setDesc('Count at most one link per source note when computing node mass and size')
			.addToggle(toggle => toggle
				.setValue(this.plugin.settings.physics.uniqueBacklinkCountingEnabled ?? true)
				.onChange(async (value) => {
					this.plugin.settings.physics.uniqueBacklinkCountingEnabled = value;
					await this.plugin.saveSettings();
					this.updateGraphViews();
				}));

		new Setting(containerEl)
			.setName('Mass attraction')
			.setDesc('Enable per-ring mass gravity within connected components')
			.addToggle(toggle => toggle
				.setValue(this.plugin.settings.physics.massAttractionEnabled ?? false)
				.onChange(async (value) => {
					this.plugin.settings.physics.massAttractionEnabled = value;
					await this.plugin.saveSettings();
					this.updateGraphViews();
				}));

		new Setting(containerEl)
			.setName('Mass attraction strength')
			.setDesc('G: overall intensity of mass gravity')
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
			.setName('Mass topology decay (lambda)')
			.setDesc('w(h) = exp(-lambda*(h-1))')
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
			.setName('Mass distance exponent p')
			.setDesc('Geometric falloff: 1/softDist^p')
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
			.setName('Mass soft distance min (px)')
			.setDesc('Lower bound for distance in mass gravity')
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
			.setName('Mass growth (γ)')
			.setDesc('Exponent for mass growth vs backlinks; higher = faster growth')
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
			.setName('Hub Attraction Strength')
			.setDesc('Increase edge attraction near high-mass nodes (0 = off)')
			.addSlider(slider => slider
				.setLimits(0.0, 1.0, 0.05)
				.setValue(this.plugin.settings.physics.hubAttractionStrength ?? 0)
				.setDynamicTooltip()
				.onChange(async (value) => {
					this.plugin.settings.physics.hubAttractionStrength = value;
					await this.plugin.saveSettings();
					this.updateGraphViews();
				}));

		new Setting(containerEl)
			.setName('Link length slider bounds')
			.setDesc('Minimum and maximum allowed values for the in-graph “Max link length” slider')
			.addText(text => text
				.setPlaceholder('Min (e.g., 50)')
				.setValue(String(this.plugin.settings.physics.linkLengthMinLimit ?? 50))
				.onChange(async (value) => {
					const n = Number(value);
					if (!Number.isNaN(n)) this.plugin.settings.physics.linkLengthMinLimit = n;
					await this.plugin.saveSettings();
				}))
			.addText(text => text
				.setPlaceholder('Max (e.g., 400)')
				.setValue(String(this.plugin.settings.physics.linkLengthMaxLimit ?? 400))
				.onChange(async (value) => {
					const n = Number(value);
					if (!Number.isNaN(n)) this.plugin.settings.physics.linkLengthMaxLimit = n;
					await this.plugin.saveSettings();
				}));
		containerEl.createEl('h2', { text: 'Local Graph' });

		new Setting(containerEl)
			.setName('Radius')
			.setDesc('How many hops to include in local graph')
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