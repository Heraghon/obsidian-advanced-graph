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
			.setName('Gravity')
			.setDesc('Global gravity force (0.0 - 1.0)')
			.addSlider(slider => slider
				.setLimits(0, 1, 0.01)
				.setValue(this.plugin.settings.physics.gravity)
				.setDynamicTooltip()
				.onChange(async (value) => {
					this.plugin.settings.physics.gravity = value;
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