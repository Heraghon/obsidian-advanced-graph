import { App, TFile, CachedMetadata, MetadataCache } from 'obsidian';
import { AdvancedGraphSettings } from '../settings/types';

export interface GraphNode {
	id: string;
	title: string;
	backlinks: number;
	tags: string[];
	folder: string;
	mass: number;
	x?: number;
	y?: number;
	pinned?: boolean;
}

export interface GraphEdge {
	id: string;
	source: string;
	target: string;
	occurrences: number;
	weight: number;
}

export interface GraphData {
	nodes: GraphNode[];
	edges: GraphEdge[];
}

export class ObsidianAdapter {
	private app: App;
	private cache: MetadataCache;
    private settings: AdvancedGraphSettings;

    constructor(app: App, settings: AdvancedGraphSettings) {
        this.app = app;
        this.cache = app.metadataCache;
        this.settings = settings;
    }

	async buildGraph(): Promise<GraphData> {
		const files = this.app.vault.getMarkdownFiles();
		const nodes: GraphNode[] = [];
		const edgeMap = new Map<string, number>(); // edge key -> occurrences
		const backlinkCount = new Map<string, number>(); // file path -> backlink count

		console.log(`Building graph from ${files.length} files...`);

		// First pass: count backlinks
		for (const file of files) {
			backlinkCount.set(file.path, 0);
		}

		// Process links and count occurrences
		for (const file of files) {
			const cache = this.cache.getFileCache(file);
			if (!cache?.links) continue;

			const sourceFileName = file.basename;
			const linkCounts = new Map<string, number>();

			for (const link of cache.links) {
				const targetFile = this.cache.getFirstLinkpathDest(link.link, file.path);
				if (!targetFile) continue;

				const targetFileName = targetFile.basename;
				
				// Count backlinks
				const currentBacklinks = backlinkCount.get(targetFile.path) || 0;
				backlinkCount.set(targetFile.path, currentBacklinks + 1);

				// Count link occurrences between this pair
				const connectionKey = this.getConnectionKey(file.path, targetFile.path);
				linkCounts.set(connectionKey, (linkCounts.get(connectionKey) || 0) + 1);
			}

			// Add to global edge map
			linkCounts.forEach((count, key) => {
				edgeMap.set(key, count);
			});
		}

		// Create nodes
		for (const file of files) {
			const cache = this.cache.getFileCache(file);
			const backlinks = backlinkCount.get(file.path) || 0;
			const tags = this.extractTags(cache);
			const folder = this.getFolder(file.path);

			nodes.push({
				id: file.path,
				title: file.basename,
				backlinks,
				tags,
				folder,
				mass: this.calculateMass(backlinks),
			});
		}

		// Create edges
		const edges: GraphEdge[] = [];
		edgeMap.forEach((occurrences, key) => {
			const [sourcePath, targetPath] = key.split('::');
			
			edges.push({
				id: key,
				source: sourcePath,
				target: targetPath,
				occurrences,
				weight: this.calculateWeight(occurrences),
			});
		});

		console.log(`Built graph: ${nodes.length} nodes, ${edges.length} edges`);
		console.log(`Top connected nodes:`, 
			nodes.sort((a, b) => b.backlinks - a.backlinks)
				.slice(0, 5)
				.map(n => `${n.title}: ${n.backlinks} backlinks`)
		);

		return { nodes, edges };
	}

	private getConnectionKey(sourcePath: string, targetPath: string): string {
		// Use consistent ordering to avoid duplicate edges
		return sourcePath < targetPath 
			? `${sourcePath}::${targetPath}` 
			: `${targetPath}::${sourcePath}`;
	}

	private extractTags(cache: CachedMetadata | null): string[] {
		if (!cache?.tags) return [];
		return cache.tags.map(tag => tag.tag);
	}

	private getFolder(filePath: string): string {
		const lastSlash = filePath.lastIndexOf('/');
		if (lastSlash === -1) return '';
		return filePath.substring(0, lastSlash);
	}

    private calculateMass(backlinks: number): number {
        // Base mapping: 1 + k * log(1 + backlinks)
        const baseK = 3.0;
        const base = 1 + baseK * Math.log(1 + backlinks);
        // User scale factor from settings
        const scale = this.settings.physics.nodeMassMultiplier || 1.0;
        const scaled = base * scale;
        return Math.max(1.0, Math.min(15.0, scaled));
    }

	private calculateWeight(occurrences: number): number {
		// weight = 1 + α * sqrt(occurrences)
		const alpha = 1.5;
		return 1 + alpha * Math.sqrt(occurrences);
	}

	// Method to get incremental updates (for future implementation)
	async getIncrementalUpdate(changedFiles: TFile[]): Promise<Partial<GraphData>> {
		// TODO: Implement incremental updates for better performance
		// For now, rebuild the entire graph
		return this.buildGraph();
	}
}