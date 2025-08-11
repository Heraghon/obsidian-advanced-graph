import { Graph } from 'graphology';
import { WorkerMessage, WorkerResponse, PhysicsSettings } from './ForceAtlas2Worker';
import { MainThreadPhysics } from './MainThreadPhysics';

export class PhysicsEngine {
	private worker: Worker | null = null;
	private mainThreadPhysics: MainThreadPhysics;
	private isInitialized = false;
	private positionUpdateCallback: ((positions: Map<string, { x: number; y: number }>) => void) | null = null;
	
	constructor() {
		this.mainThreadPhysics = new MainThreadPhysics();
		this.initializeWorker();
	}

	private initializeWorker() {
		// For now, disable web worker due to Obsidian's security restrictions
		// Fall back to main thread physics simulation
		console.log('Using main thread physics simulation');
		this.worker = null;
	}

	private handleWorkerMessage(event: MessageEvent<WorkerResponse>) {
		const { type, data } = event.data;

		switch (type) {
			case 'initialized':
				this.isInitialized = true;
				console.log('Physics engine initialized');
				break;
				
			case 'positions':
				if (this.positionUpdateCallback && data?.positions) {
					const positions = new Map(data.positions);
					this.positionUpdateCallback(positions);
				}
				break;
				
			case 'stopped':
				console.log('Physics simulation stopped');
				break;
				
			case 'error':
				console.error('Physics worker error:', data);
				break;
		}
	}

	async initializeGraph(graph: Graph): Promise<void> {
		// Use main thread physics since worker is not available
		this.mainThreadPhysics.setGraph(graph);
		this.mainThreadPhysics.setPositionCallback(this.positionUpdateCallback || (() => {}));
		this.isInitialized = true;
		
		console.log('Physics engine initialized (main thread)');
		return Promise.resolve();
	}

	start() {
		if (this.isInitialized) {
			this.mainThreadPhysics.start();
		}
	}

	pause() {
		this.mainThreadPhysics.pause();
	}

	stop() {
		this.mainThreadPhysics.stop();
		this.isInitialized = false;
	}

	updateSettings(settings: Partial<PhysicsSettings>) {
		this.mainThreadPhysics.updateSettings(settings);
	}

	setPositionUpdateCallback(callback: (positions: Map<string, { x: number; y: number }>) => void) {
		this.positionUpdateCallback = callback;
		this.mainThreadPhysics.setPositionCallback(callback);
	}

	private postMessage(message: WorkerMessage) {
		if (this.worker) {
			this.worker.postMessage(message);
		}
	}

	destroy() {
		this.mainThreadPhysics.destroy();
		if (this.worker) {
			this.stop();
			this.worker.terminate();
			this.worker = null;
		}
	}
}