import { Graph } from 'graphology';

export interface PhysicsSettings {
	iterations: number;
	gravity: number;
	scalingRatio: number;
	strongGravityMode: boolean;
	barnesHutTheta: number;
	edgeWeightInfluence: number;
}

export class MainThreadPhysics {
	private graph: Graph | null = null;
	private settings: PhysicsSettings;
	private isRunning = false;
	private animationId: number | null = null;
	private positionCallback: ((positions: Map<string, { x: number; y: number }>) => void) | null = null;

	constructor() {
		this.settings = {
			iterations: 1,
			gravity: 0.1,
			scalingRatio: 2.0,
			strongGravityMode: false,
			barnesHutTheta: 0.5,
			edgeWeightInfluence: 1.0,
		};
	}

	setGraph(graph: Graph) {
		this.graph = graph;
	}

	updateSettings(settings: Partial<PhysicsSettings>) {
		this.settings = { ...this.settings, ...settings };
	}

	setPositionCallback(callback: (positions: Map<string, { x: number; y: number }>) => void) {
		this.positionCallback = callback;
	}

	start() {
		if (!this.graph || this.isRunning) return;
		
		this.isRunning = true;
		this.step();
	}

	pause() {
		this.isRunning = false;
		if (this.animationId) {
			cancelAnimationFrame(this.animationId);
			this.animationId = null;
		}
	}

	stop() {
		this.pause();
	}

	private step() {
		if (!this.graph || !this.isRunning) return;

		// Simple force-directed layout algorithm
		const nodes = this.graph.nodes();
		const forces = new Map<string, { x: number; y: number }>();

		// Initialize forces
		nodes.forEach(nodeId => {
			forces.set(nodeId, { x: 0, y: 0 });
		});

		// Calculate repulsive forces between all nodes
		for (let i = 0; i < nodes.length; i++) {
			for (let j = i + 1; j < nodes.length; j++) {
				const nodeA = nodes[i];
				const nodeB = nodes[j];
				
				const posA = this.graph!.getNodeAttributes(nodeA);
				const posB = this.graph!.getNodeAttributes(nodeB);
				
				const dx = (posA.x || 0) - (posB.x || 0);
				const dy = (posA.y || 0) - (posB.y || 0);
				const distance = Math.sqrt(dx * dx + dy * dy) || 0.01;
				
				// Repulsive force (inverse square law)
				const repulsion = this.settings.scalingRatio * 1000 / (distance * distance);
				const fx = (dx / distance) * repulsion;
				const fy = (dy / distance) * repulsion;
				
				const forceA = forces.get(nodeA)!;
				const forceB = forces.get(nodeB)!;
				
				forceA.x += fx;
				forceA.y += fy;
				forceB.x -= fx;
				forceB.y -= fy;
			}
		}

		// Calculate attractive forces along edges
		this.graph.forEachEdge((edge, attributes, source, target) => {
			const posA = this.graph!.getNodeAttributes(source);
			const posB = this.graph!.getNodeAttributes(target);
			
			const dx = (posB.x || 0) - (posA.x || 0);
			const dy = (posB.y || 0) - (posA.y || 0);
			const distance = Math.sqrt(dx * dx + dy * dy) || 0.01;
			
			// Attractive force (spring-like)
			const weight = attributes.weight || 1;
			const attraction = weight * this.settings.edgeWeightInfluence * distance / 100;
			const fx = (dx / distance) * attraction;
			const fy = (dy / distance) * attraction;
			
			const forceA = forces.get(source)!;
			const forceB = forces.get(target)!;
			
			forceA.x += fx;
			forceA.y += fy;
			forceB.x -= fx;
			forceB.y -= fy;
		});

		// Apply gravity
		if (this.settings.gravity > 0) {
			nodes.forEach(nodeId => {
				const pos = this.graph!.getNodeAttributes(nodeId);
				const mass = pos.mass || 1;
				const distance = Math.sqrt((pos.x || 0) * (pos.x || 0) + (pos.y || 0) * (pos.y || 0)) || 0.01;
				
				const gravityForce = this.settings.gravity * mass;
				const fx = -(pos.x || 0) * gravityForce / distance;
				const fy = -(pos.y || 0) * gravityForce / distance;
				
				const force = forces.get(nodeId)!;
				force.x += fx;
				force.y += fy;
			});
		}

		// Apply forces and update positions
		const positions = new Map<string, { x: number; y: number }>();
		nodes.forEach(nodeId => {
			const pos = this.graph!.getNodeAttributes(nodeId);
			const force = forces.get(nodeId)!;
			const mass = pos.mass || 1;
			
			// Simple velocity integration with damping
			const damping = 0.9;
			const timeStep = 0.01;
			
			const newX = (pos.x || 0) + (force.x / mass) * timeStep * damping;
			const newY = (pos.y || 0) + (force.y / mass) * timeStep * damping;
			
			// Update graph
			this.graph!.setNodeAttribute(nodeId, 'x', newX);
			this.graph!.setNodeAttribute(nodeId, 'y', newY);
			
			positions.set(nodeId, { x: newX, y: newY });
		});

		// Send positions to callback
		if (this.positionCallback) {
			this.positionCallback(positions);
		}

		// Schedule next step
		if (this.isRunning) {
			this.animationId = requestAnimationFrame(() => this.step());
		}
	}

	destroy() {
		this.stop();
	}
}