import { Plugin } from 'obsidian';
import { AdvancedGraphView, VIEW_TYPE_ADVANCED_GRAPH } from './view/AdvancedGraphView';
import { AdvancedGraphSettingsTab } from './settings/AdvancedGraphSettingsTab';
import { AdvancedGraphSettings, DEFAULT_SETTINGS } from './settings/types';

export default class AdvancedGraphPlugin extends Plugin {
	settings: AdvancedGraphSettings;

	async onload() {
		console.log('Loading Advanced Graph Plugin');

		await this.loadSettings();

		// Register the custom view
		this.registerView(
			VIEW_TYPE_ADVANCED_GRAPH,
			(leaf) => new AdvancedGraphView(leaf, this)
		);

		// Add settings tab
		this.addSettingTab(new AdvancedGraphSettingsTab(this.app, this));

		// Add command to open the graph
		this.addCommand({
			id: 'open-advanced-graph',
			name: 'Open Advanced Graph',
			callback: () => this.activateView()
		});

		// Add command for local graph
		this.addCommand({
			id: 'open-local-advanced-graph',
			name: 'Open Local Advanced Graph',
			callback: () => this.activateView(true)
		});

		// Add ribbon action for advanced graph
		this.addRibbonIcon('git-fork', 'Open Advanced Graph', () => {
			this.activateView();
		});
	}

	async onunload() {
		console.log('Unloading Advanced Graph Plugin');
		// Detach any remaining leaves of our view type so they don't persist
		this.app.workspace.detachLeavesOfType(VIEW_TYPE_ADVANCED_GRAPH);
	}

	async loadSettings() {
		this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
	}

	async saveSettings() {
		await this.saveData(this.settings);
	}

	async activateView(localMode = false) {
		const { workspace } = this.app;

		// Check for existing leaf of our type
		const existingLeaves = workspace.getLeavesOfType(VIEW_TYPE_ADVANCED_GRAPH);
		let leaf = existingLeaves[0];

		if (!leaf) {
			// Create a new tab in the main/root split (not sidebars)
			leaf = workspace.getLeaf(true);
			await leaf.setViewState({ type: VIEW_TYPE_ADVANCED_GRAPH, active: true });
		}

		// Reveal the leaf to bring it to the foreground
		await workspace.revealLeaf(leaf);

		// Optionally enable local mode
		if (localMode && leaf.view instanceof AdvancedGraphView) {
			leaf.view.setLocalMode(true);
		}
	}
}