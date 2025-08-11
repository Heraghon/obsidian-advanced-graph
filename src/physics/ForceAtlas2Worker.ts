import { Graph } from 'graphology';
import forceAtlas2 from 'graphology-layout-forceatlas2';

export interface PhysicsSettings {
	iterations: number;
	gravity: number;
	scalingRatio: number;
	strongGravityMode: boolean;
	barnesHutTheta: number;
	edgeWeightInfluence: number;
}

export interface WorkerMessage {
	type: 'init' | 'step' | 'pause' | 'resume' | 'stop' | 'updateSettings';
	data?: any;
}

export interface WorkerResponse {
	type: 'initialized' | 'positions' | 'stopped' | 'error';
	data?: any;
}

class ForceAtlas2Worker {
	private graph: Graph | null = null;
	private settings: PhysicsSettings;
	private isRunning = false;
	private animationId: number | null = null;
	private iterationCount = 0;

	constructor() {
		this.settings = {
			iterations: 1,
			gravity: 0.1,
			scalingRatio: 2.0,
			strongGravityMode: false,
			barnesHutTheta: 0.5,
			edgeWeightInfluence: 1.0,
		};

		// Listen for messages from the main thread
		self.addEventListener('message', this.handleMessage.bind(this));
	}

	private handleMessage(event: MessageEvent<WorkerMessage>) {
		const { type, data } = event.data;

		try {
			switch (type) {
				case 'init':
					this.initializeGraph(data);
					break;
				case 'step':
					this.step();
					break;
				case 'pause':
					this.pause();
					break;
				case 'resume':
					this.resume();
					break;
				case 'stop':
					this.stop();
					break;
				case 'updateSettings':
					this.updateSettings(data);
					break;
			}
		} catch (error) {
			this.postMessage({
				type: 'error',
				data: { message: error.message, stack: error.stack }
			});
		}
	}

	private initializeGraph(graphData: any) {
		// Recreate graph from serialized data
		this.graph = new Graph({ type: 'undirected' });
		
		// Add nodes
		for (const [nodeId, attributes] of graphData.nodes) {
			this.graph.addNode(nodeId, attributes);
		}

		// Add edges
		for (const [source, target, attributes] of graphData.edges) {
			if (this.graph.hasNode(source) && this.graph.hasNode(target)) {
				this.graph.addEdge(source, target, attributes);
			}
		}

		this.postMessage({ type: 'initialized' });
	}

	private step() {
		if (!this.graph || !this.isRunning) return;

		// Run ForceAtlas2 for specified iterations
		forceAtlas2.assign(this.graph, {
			iterations: this.settings.iterations,
			settings: {
				gravity: this.settings.gravity,
				scalingRatio: this.settings.scalingRatio,
				strongGravityMode: this.settings.strongGravityMode,
				barnesHutOptimize: true,
				barnesHutTheta: this.settings.barnesHutTheta,
				edgeWeightInfluence: this.settings.edgeWeightInfluence,
			}
		});

		this.iterationCount += this.settings.iterations;

		// Send updated positions back to main thread
		const positions = new Map<string, { x: number; y: number }>();
		this.graph.forEachNode((nodeId, attributes) => {
			positions.set(nodeId, {
				x: attributes.x || 0,
				y: attributes.y || 0
			});
		});

		this.postMessage({
			type: 'positions',
			data: {
				positions: Array.from(positions.entries()),
				iteration: this.iterationCount
			}
		});

		// Schedule next step
		if (this.isRunning) {
			this.animationId = requestAnimationFrame(() => this.step());
		}
	}

	private pause() {
		this.isRunning = false;
		if (this.animationId) {
			cancelAnimationFrame(this.animationId);
			this.animationId = null;
		}
	}

	private resume() {
		if (!this.isRunning) {
			this.isRunning = true;
			this.step();
		}
	}

	private stop() {
		this.pause();
		this.iterationCount = 0;
		this.postMessage({ type: 'stopped' });
	}

	private updateSettings(newSettings: Partial<PhysicsSettings>) {
		this.settings = { ...this.settings, ...newSettings };
	}

	private postMessage(message: WorkerResponse) {
		self.postMessage(message);
	}
}

// Initialize the worker
new ForceAtlas2Worker();