import { Graph } from 'graphology';
import { GraphData, GraphNode, GraphEdge } from '../data/ObsidianAdapter';

export class GraphStore {
	private graph: Graph;
	private nodePositions: Map<string, { x: number; y: number; pinned: boolean }>;

	constructor() {
		this.graph = new Graph({ type: 'undirected' });
		this.nodePositions = new Map();
	}

	updateGraph(data: GraphData) {
		console.log('Updating graph store...');
		
		// Clear existing graph
		this.graph.clear();

		// Add nodes
        for (const node of data.nodes) {
			this.graph.addNode(node.id, {
				title: node.title,
				backlinks: node.backlinks,
				tags: node.tags,
				folder: node.folder,
                mass: node.mass,
                massRaw: (node as any).massRaw ?? node.mass,
				
				// Visual attributes (calculated from backlinks)
				radius: this.calculateRadius(node.backlinks),
				color: this.calculateColor(node.folder),
			});

			// Restore saved position or set random
			const savedPos = this.nodePositions.get(node.id);
			if (savedPos) {
				this.graph.setNodeAttribute(node.id, 'x', savedPos.x);
				this.graph.setNodeAttribute(node.id, 'y', savedPos.y);
				this.graph.setNodeAttribute(node.id, 'pinned', savedPos.pinned);
			} else {
				// Random initial position scaled by mass so heavier nodes start closer to center
				const mass = node.mass || 1;
				const radius = 800 / Math.sqrt(mass);
				this.graph.setNodeAttribute(node.id, 'x', (Math.random() - 0.5) * radius);
				this.graph.setNodeAttribute(node.id, 'y', (Math.random() - 0.5) * radius);
				this.graph.setNodeAttribute(node.id, 'pinned', false);
			}
		}

        // Add edges
    for (const edge of data.edges) {
			if (this.graph.hasNode(edge.source) && this.graph.hasNode(edge.target)) {
				this.graph.addEdge(edge.source, edge.target, {
					occurrences: edge.occurrences,
					weight: edge.weight,
					thickness: this.calculateThickness(edge.occurrences),
					opacity: this.calculateOpacity(edge.weight),
          dirAB: (edge as any).dirAB ?? 0,
          dirBA: (edge as any).dirBA ?? 0,
				});
			}
		}

        // Compute weakly connected components and assign componentId
        let currentComponent = 0;
        const assigned = new Set<string>();
        const nodesAll = this.graph.nodes() as string[];
        const bfsAssign = (start: string, id: number) => {
            const q: string[] = [start];
            assigned.add(start);
            this.graph.setNodeAttribute(start, 'componentId', id);
            while (q.length) {
                const u = q.pop()!;
                const neighbors = this.graph.neighbors(u) as string[];
                for (const v of neighbors) {
                    if (!assigned.has(v)) {
                        assigned.add(v);
                        this.graph.setNodeAttribute(v, 'componentId', id);
                        q.push(v);
                    }
                }
            }
        };
        for (const n of nodesAll) {
            if (!assigned.has(n)) bfsAssign(n, currentComponent++);
        }

		console.log(`Graph updated: ${this.graph.order} nodes, ${this.graph.size} edges`);
	}

	getGraph(): Graph {
		return this.graph;
	}

	// Calculate visual attributes based on data
	private calculateRadius(backlinks: number): number {
		// radius = r0 + rK * sqrt(backlinks)
		const r0 = 3.0;
		const rK = 2.0;
		return r0 + rK * Math.sqrt(backlinks);
	}

	private calculateColor(folder: string): number {
		// Simple color mapping based on folder
		if (!folder) return 0x6366f1; // Default blue
		
		// Hash folder name to color
		let hash = 0;
		for (let i = 0; i < folder.length; i++) {
			hash = ((hash << 5) - hash + folder.charCodeAt(i)) & 0xffffffff;
		}
		
		// Convert to a pleasant color palette
		const hue = Math.abs(hash) % 360;
		return this.hslToHex(hue, 60, 60);
	}

	private calculateThickness(occurrences: number): number {
		// thickness = t0 + tK * sqrt(occurrences - 1)
		const t0 = 0.5;
		const tK = 1.0;
		return t0 + tK * Math.sqrt(Math.max(0, occurrences - 1));
	}

	private calculateOpacity(weight: number): number {
		// Normalize weight to opacity range
		const minOpacity = 0.1;
		const maxOpacity = 0.8;
		const normalizedWeight = Math.min(weight / 10, 1); // Assuming max weight ~10
		return minOpacity + normalizedWeight * (maxOpacity - minOpacity);
	}

	private hslToHex(h: number, s: number, l: number): number {
		l /= 100;
		const a = s * Math.min(l, 1 - l) / 100;
		const f = (n: number) => {
			const k = (n + h / 30) % 12;
			const color = l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
			return Math.round(255 * color).toString(16).padStart(2, '0');
		};
		return parseInt(`${f(0)}${f(8)}${f(4)}`, 16);
	}

	// Position management
	saveNodePosition(nodeId: string, x: number, y: number, pinned: boolean = false) {
		this.nodePositions.set(nodeId, { x, y, pinned });
		
		if (this.graph.hasNode(nodeId)) {
			this.graph.setNodeAttribute(nodeId, 'x', x);
			this.graph.setNodeAttribute(nodeId, 'y', y);
			this.graph.setNodeAttribute(nodeId, 'pinned', pinned);
		}
	}

	getNodePosition(nodeId: string): { x: number; y: number; pinned: boolean } | null {
		return this.nodePositions.get(nodeId) || null;
	}

	getAllPositions(): Map<string, { x: number; y: number; pinned: boolean }> {
		return new Map(this.nodePositions);
	}

	// Get subgraph for local view
	getLocalGraph(centerNodeId: string, radius: number): Graph {
		const localGraph = new Graph({ type: 'undirected' });
		
		if (!this.graph.hasNode(centerNodeId)) {
			return localGraph;
		}

		// BFS to find nodes within radius
		const visited = new Set<string>();
		const queue: Array<{ nodeId: string; depth: number }> = [{ nodeId: centerNodeId, depth: 0 }];
		
		while (queue.length > 0) {
			const { nodeId, depth } = queue.shift()!;
			
			if (visited.has(nodeId) || depth > radius) continue;
			visited.add(nodeId);

			// Add node to local graph
			const attrs = this.graph.getNodeAttributes(nodeId);
			localGraph.addNode(nodeId, { ...attrs, depth });

			// Add neighbors for next level
			if (depth < radius) {
				this.graph.neighbors(nodeId).forEach(neighbor => {
					if (!visited.has(neighbor)) {
						queue.push({ nodeId: neighbor, depth: depth + 1 });
					}
				});
			}
		}

		// Add edges between nodes in the local graph
		localGraph.forEachNode((nodeId) => {
			this.graph.neighbors(nodeId).forEach(neighbor => {
				if (localGraph.hasNode(neighbor) && !localGraph.hasEdge(nodeId, neighbor)) {
					const edgeAttrs = this.graph.getEdgeAttributes(nodeId, neighbor);
					localGraph.addEdge(nodeId, neighbor, edgeAttrs);
				}
			});
		});

		console.log(`Local graph: ${localGraph.order} nodes, ${localGraph.size} edges within radius ${radius}`);
		return localGraph;
	}
}