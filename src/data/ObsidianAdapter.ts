import { App, TFile, CachedMetadata, MetadataCache } from 'obsidian';
import { AdvancedGraphSettings } from '../settings/types';

export interface GraphNode {
	id: string;
	title: string;
	backlinks: number;
	tags: string[];
	folder: string;
	mass: number;
    massRaw?: number;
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
  // Directional link counts (source->target and target->source)
  dirAB?: number;
  dirBA?: number;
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
    // Pair map: sorted pair key -> { a, b, ab, ba }
    const pairMap = new Map<string, { a: string; b: string; ab: number; ba: number }>();
		const backlinkCount = new Map<string, number>(); // file path -> backlink count
		const uniqueSources = new Map<string, Set<string>>(); // target -> set of unique sources

		console.log(`Building graph from ${files.length} files...`);

		// First pass: count backlinks
		for (const file of files) {
			backlinkCount.set(file.path, 0);
			if ((this.settings.physics as any).uniqueBacklinkCountingEnabled) uniqueSources.set(file.path, new Set());
		}

    // Process links and count occurrences (directional)
		for (const file of files) {
			const cache = this.cache.getFileCache(file);
			if (!cache?.links) continue;

      const sourcePath = file.path;

			for (const link of cache.links) {
				const targetFile = this.cache.getFirstLinkpathDest(link.link, file.path);
				if (!targetFile) continue;

				// Count backlinks (unique per source if enabled)
				if ((this.settings.physics as any).uniqueBacklinkCountingEnabled) {
					const set = uniqueSources.get(targetFile.path)!;
					if (!set.has(sourcePath)) {
						set.add(sourcePath);
						backlinkCount.set(targetFile.path, (backlinkCount.get(targetFile.path) || 0) + 1);
					}
				} else {
					const currentBacklinks = backlinkCount.get(targetFile.path) || 0;
					backlinkCount.set(targetFile.path, currentBacklinks + 1);
				}

        // Count directional occurrence between this pair
        const a = sourcePath < targetFile.path ? sourcePath : targetFile.path;
        const b = sourcePath < targetFile.path ? targetFile.path : sourcePath;
        const key = `${a}::${b}`;
        if (!pairMap.has(key)) pairMap.set(key, { a, b, ab: 0, ba: 0 });
        const rec = pairMap.get(key)!;
        if (sourcePath === a && targetFile.path === b) rec.ab += 1; else rec.ba += 1;
			}
		}

		// Create nodes
		for (const file of files) {
			const cache = this.cache.getFileCache(file);
			const backlinks = backlinkCount.get(file.path) || 0;
			const tags = this.extractTags(cache);
			const folder = this.getFolder(file.path);

            const massRaw = this.calculateMassRaw(backlinks);
            const mass = massRaw;
            nodes.push({
				id: file.path,
				title: file.basename,
				backlinks,
				tags,
				folder,
                mass,
                massRaw,
			});
		}

    // Create edges (one per pair, store directional counts)
		const edges: GraphEdge[] = [];
    pairMap.forEach(({ a, b, ab, ba }, key) => {
      const occurrences = ab + ba;
      edges.push({
        id: key,
        source: a,
        target: b,
        occurrences,
        weight: this.calculateWeight(occurrences),
        dirAB: ab,
        dirBA: ba,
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

    private calculateMassRaw(backlinks: number): number {
        // Combined model: massScale * (B + 1)^gamma
        const gamma = this.settings.physics.massGrowthGamma;
        const massScale = (this.settings.physics as any).massScale ?? 1.0;
        if (typeof gamma === 'number') {
            const B = Math.max(0, backlinks);
            return massScale * Math.pow(B + 1, gamma);
        }
        // Fallback to legacy mapping if gamma not set
        const s = this.settings.physics.nodeMassMultiplier || 1.0;
        const fn = this.settings.physics.nodeMassFunction || 'log';
        const x = Math.max(0, backlinks * s);
        let shaped = 0;
        if (fn === 'linear') shaped = x;
        else if (fn === 'sqrt') shaped = Math.sqrt(x);
        else shaped = Math.log(1 + x);
        const k = 3.0;
        return massScale * (1 + k * shaped);
    }

    // No clamping; visual sizing is handled elsewhere and physics uses massRaw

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