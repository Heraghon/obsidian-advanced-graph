import Graph from 'graphology';

export interface PhysicsSettings {
    iterations: number;
    centerForce: number;
    repulsionStrength: number;
    strongGravityMode: boolean;
    barnesHutTheta: number;
    edgeWeightInfluence: number;
    // New: hub attraction scaling strength (0..1 typical)
    hubAttractionStrength?: number;
}

export class MainThreadPhysics {
	private graph: Graph | null = null;
	private settings: PhysicsSettings;
	private isRunning = false;
	private animationId: number | null = null;
	private positionCallback: ((positions: Map<string, { x: number; y: number }>) => void) | null = null;
  private stabilizeUntil: number | null = null;
  private stableFrameCount: number = 0;
  private readonly STABLE_EPS_PX: number = 0.5;
  private readonly STABLE_CONSEC_FRAMES: number = 10;
  // Adaptive timestep state (smoothed across iterations)
  private prevAdaptiveDt: number = 0.01;

	constructor() {
        this.settings = {
            iterations: 1,
            centerForce: 0.05,
            repulsionStrength: 2.0,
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
    this.stabilizeUntil = null;
    if ((this.settings as any).stabilizeOnOpen) {
      const sec = (this.settings as any).stabilizeDurationSec ?? 2.5;
      this.stabilizeUntil = performance.now() + sec * 1000;
    }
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
    // Determine effective speed/iterations (boost during stabilization)
    let speedMul = (this.settings as any).simulationSpeedMultiplier ?? 1.0;
    let iters = (this.settings as any).iterationsPerFrame ?? 1;
    if (this.stabilizeUntil && performance.now() < this.stabilizeUntil) {
      speedMul *= (this.settings as any).stabilizeSpeedMultiplier ?? 3.0;
      iters = Math.max(iters, (this.settings as any).stabilizeIterationsPerFrame ?? 5);
    }

    // Run multiple mini-iterations per frame
    let accumulatedAvgDisp = 0;
    for (let iter = 0; iter < iters; iter++) {
      accumulatedAvgDisp += this.singleIteration(speedMul);
    }

    const avgDispThisFrame = accumulatedAvgDisp / Math.max(1, iters);

    if (this.stabilizeUntil) {
      if (avgDispThisFrame < this.STABLE_EPS_PX) {
        this.stableFrameCount += 1;
        if (this.stableFrameCount >= this.STABLE_CONSEC_FRAMES) {
          this.stabilizeUntil = null;
          this.stableFrameCount = 0;
        }
      } else {
        this.stableFrameCount = 0;
      }
    }

    // Send positions to callback
    const positions = new Map<string, { x: number; y: number }>();
    const nodes = this.graph.nodes();
    nodes.forEach((nodeId: string) => {
      const pos = this.graph!.getNodeAttributes(nodeId);
      positions.set(nodeId, { x: pos.x || 0, y: pos.y || 0 });
    });
    if (this.positionCallback) {
      this.positionCallback(positions);
    }

    // Schedule next step
    if (this.isRunning) {
      this.animationId = requestAnimationFrame(() => this.step());
    }
	}

  private singleIteration(speedMul: number): number {
    if (!this.graph) return 0;

    // Simple force-directed layout algorithm
    const nodes = this.graph.nodes();
    const forces = new Map<string, { x: number; y: number }>();

    nodes.forEach((nodeId: string) => {
      forces.set(nodeId, { x: 0, y: 0 });
    });

    // Repulsive forces
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const nodeA = nodes[i];
        const nodeB = nodes[j];
        const posA = this.graph!.getNodeAttributes(nodeA);
        const posB = this.graph!.getNodeAttributes(nodeB);
        const dx = (posA.x || 0) - (posB.x || 0);
        const dy = (posA.y || 0) - (posB.y || 0);
        const distance = Math.sqrt(dx * dx + dy * dy) || 0.01;
        const softD = Math.max(1, distance);
        const strength = Math.max(0.1, (this.settings as any).repulsionStrength);
        // Use inverse-cube for a sharper falloff
        const repulsion = strength * 2000000 / (softD * softD * softD) * speedMul;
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

    // Attractive forces (one-way spring model)
    this.graph.forEachEdge((edge: any, attributes: any, source: string, target: string) => {
      const posA = this.graph!.getNodeAttributes(source);
      const posB = this.graph!.getNodeAttributes(target);
      const dx = (posB.x || 0) - (posA.x || 0);
      const dy = (posB.y || 0) - (posA.y || 0);
      const distance = Math.sqrt(dx * dx + dy * dy) || 0.01;
    const d0 = (this.settings as any).linkLength ?? 150;
    const k = (this.settings as any).linkForce ?? 1.0;
    const stretch = Math.max(0, distance - d0);
    const attraction = k * stretch * speedMul;
      const fx = (dx / distance) * attraction;
      const fy = (dy / distance) * attraction;
      const forceA = forces.get(source)!;
      const forceB = forces.get(target)!;
      forceA.x += fx;
      forceA.y += fy;
      forceB.x -= fx;
      forceB.y -= fy;
    });

    // Center force (uniform magnitude with near-origin dead zone ramp)
    if ((this.settings as any).centerForce > 0) {
      nodes.forEach((nodeId: string) => {
        const pos = this.graph!.getNodeAttributes(nodeId);
        const x = (pos.x || 0);
        const y = (pos.y || 0);
        const distance = Math.hypot(x, y);
        const c = (this.settings as any).centerForce * speedMul;
        const r0 = (this.settings as any).centerDeadZone ?? 8; // pixels
        let fx = 0, fy = 0;
        if (distance > 1e-6) {
          // Ramp center force from 0 at origin to full magnitude by r0
          const factor = Math.min(1, distance / Math.max(1e-6, r0));
          const mag = c * factor;
          fx = -(x / distance) * mag;
          fy = -(y / distance) * mag;
        }
        const force = forces.get(nodeId)!;
        force.x += fx;
        force.y += fy;
      });
    }

    // --- Adaptive timestep calculation ---
    // Base dt scales with speed multiplier, but we adapt it to keep motion stable
    const baseDt = 0.01 * speedMul;
    const targetDisp = (this.settings as any).adaptiveTargetDisplacement ?? 2.5; // px per mini-iteration
    const dtMin = (this.settings as any).adaptiveDtMin ?? 0.002;
    const dtMax = (this.settings as any).adaptiveDtMax ?? 0.02;
    const smoothing = (this.settings as any).adaptiveDtSmoothing ?? 0.8; // EMA factor for stability
    // Measure max predicted displacement at baseDt
    let maxPredictedDisp = 0;
    nodes.forEach((nodeId: string) => {
      const force = forces.get(nodeId)!;
      const pred = Math.hypot(force.x, force.y) * baseDt * 0.9; // 0.9 ~ damping used below
      if (pred > maxPredictedDisp) maxPredictedDisp = pred;
    });
    const eps = 1e-6;
    let desiredDt = baseDt;
    if (maxPredictedDisp > eps) {
      desiredDt = baseDt * (targetDisp / (maxPredictedDisp + eps));
    }
    // Clamp desired dt and smooth sudden changes
    desiredDt = Math.max(dtMin, Math.min(dtMax, desiredDt));
    const dt = this.prevAdaptiveDt * smoothing + desiredDt * (1 - smoothing);
    this.prevAdaptiveDt = dt;

    // Optional hard per-iteration displacement clamp
    const maxDisp = (this.settings as any).maxDisplacementPerIter ?? 4.0;

    // Integrate positions and measure displacement
    let totalDisp = 0;
    nodes.forEach((nodeId: string) => {
      const pos = this.graph!.getNodeAttributes(nodeId);
      const force = forces.get(nodeId)!;
      const damping = 0.9;
      const timeStep = dt;
      const oldX = pos.x || 0;
      const oldY = pos.y || 0;
      let dx = (force.x) * timeStep * damping;
      let dy = (force.y) * timeStep * damping;
      const moveLen = Math.hypot(dx, dy);
      if (moveLen > maxDisp) {
        const scale = maxDisp / (moveLen + 1e-6);
        dx *= scale;
        dy *= scale;
      }
      const newX = oldX + dx;
      const newY = oldY + dy;
      totalDisp += Math.hypot(newX - oldX, newY - oldY);
      this.graph!.setNodeAttribute(nodeId, 'x', newX);
      this.graph!.setNodeAttribute(nodeId, 'y', newY);
    });
    return totalDisp / Math.max(1, nodes.length);
  }

	destroy() {
		this.stop();
	}
}