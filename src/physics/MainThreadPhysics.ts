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
  // Pinning support
  private pinnedNodes = new Set<string>();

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

	pinNode(nodeId: string) { this.pinnedNodes.add(nodeId); }
	unpinNode(nodeId: string) { this.pinnedNodes.delete(nodeId); }
	setPinnedNodePosition(nodeId: string, x: number, y: number) {
		if (!this.graph) return;
		if (!this.pinnedNodes.has(nodeId)) return;
		try {
			this.graph.setNodeAttribute(nodeId, 'x', x);
			this.graph.setNodeAttribute(nodeId, 'y', y);
		} catch {}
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

    // Attractive forces (one-way spring model) with adaptive link strength
    const adaptiveLinks = !!(this.settings as any).adaptiveLinkStrengthEnabled;
    this.graph.forEachEdge((edge: any, attributes: any, source: string, target: string) => {
      const posA = this.graph!.getNodeAttributes(source);
      const posB = this.graph!.getNodeAttributes(target);
      const dx = (posB.x || 0) - (posA.x || 0);
      const dy = (posB.y || 0) - (posA.y || 0);
      const distance = Math.sqrt(dx * dx + dy * dy) || 0.01;
      const d0Base = (this.settings as any).linkLength ?? 150;
      const kBase = (this.settings as any).linkForce ?? 1.0;

      let kEff = kBase;
      let d0Eff = d0Base;
      if (adaptiveLinks) {
        // Linear scaling with reference count (occurrences). Ensure 1-ref links are weaker than baseline.
        const occurrences = Math.max(1, Number(attributes?.occurrences ?? 1));
        const perRefScale = 0.5; // 1 reference -> 0.5x baseline; 2 -> 1x; linear after
        kEff = kBase * perRefScale * occurrences;
        d0Eff = d0Base;
      }

      const stretch = Math.max(0, distance - d0Eff);
      let attraction = kEff * stretch * speedMul;
      // Optional per-edge cap to avoid dominance
      const Fmax = 1e4; // conservative cap
      if (attraction > Fmax) attraction = Fmax;

      const fx = (dx / distance) * attraction;
      const fy = (dy / distance) * attraction;
      const forceA = forces.get(source)!;
      const forceB = forces.get(target)!;
      forceA.x += fx;
      forceA.y += fy;
      forceB.x -= fx;
      forceB.y -= fy;
    });

    // Mass attraction within weakly-connected components using per-ring (hop) decay
    if ((this.settings as any).massAttractionEnabled) {
      // Precompute component ids via BFS labeling once per frame
      const compId = new Map<string, number>();
      let comp = 0;
      const assign = (start: string, id: number) => {
        const q: string[] = [start];
        compId.set(start, id);
        while (q.length) {
          const u = q.pop()!;
          const neigh = this.graph!.neighbors(u) as string[];
          for (const v of neigh) if (!compId.has(v)) { compId.set(v, id); q.push(v); }
        }
      };
      for (const n of nodes) if (!compId.has(n)) assign(n, comp++);

      // Component sizes for optional normalization
      const compSize = new Map<number, number>();
      for (const n of nodes) {
        const id = compId.get(n)!;
        compSize.set(id, (compSize.get(id) || 0) + 1);
      }

      const G = (this.settings as any).massAttractionStrength ?? 0.06;
      const lambda = (this.settings as any).massTopologyDecayLambda ?? 0.9;
      const pexp = (this.settings as any).massDistanceExponent ?? 1;
      const dmin = (this.settings as any).massSoftDistanceMin ?? 12;
      const cutoff = (this.settings as any).massRingWeightCutoff ?? 0.02;
      const normalizeBySize = !!(this.settings as any).massNormalizeByComponentSize;

      // For each node, BFS outward with ring weights until cutoff.
      // Apply forces symmetrically (equal and opposite) once per unordered pair to avoid torque/drift.
      for (const start of nodes) {
        const startComp = compId.get(start)!;
        const posI = this.graph!.getNodeAttributes(start);
        const visited = new Set<string>([start]);
        let frontier: string[] = [start];
        let hop = 0;
        const size = compSize.get(startComp) || 1;
        const scaleG = normalizeBySize ? (G / Math.max(1, size)) : G;
        while (frontier.length) {
          const next: string[] = [];
          const weight = Math.exp(-lambda * Math.max(0, hop - 1)); // w(1)=1
          if (weight < cutoff) break;
          if (hop > 0) {
            for (const v of frontier) {
              if (compId.get(v) !== startComp) continue;
              // Process each unordered pair once to keep action-reaction symmetry
              if (start < v) {
                const posJ = this.graph!.getNodeAttributes(v);
                const dx = (posJ.x || 0) - (posI.x || 0);
                const dy = (posJ.y || 0) - (posI.y || 0);
                const dist = Math.hypot(dx, dy) || 1e-6;
                const softD = Math.max(dmin, dist);
                const massI = this.graph!.getNodeAttribute(start, 'massRaw') ?? this.graph!.getNodeAttribute(start, 'mass') ?? 1;
                const massJ = this.graph!.getNodeAttribute(v, 'massRaw') ?? this.graph!.getNodeAttribute(v, 'mass') ?? 1;
                // Symmetric magnitude emphasizing heavier nodes
                const massScale = 0.5 * (massI + massJ);
                const mag = scaleG * weight * massScale / Math.pow(softD, pexp);
                const fx = (dx / dist) * mag * speedMul;
                const fy = (dy / dist) * mag * speedMul;
                const fI = forces.get(start)!;
                const fJ = forces.get(v)!;
                fI.x += fx; fI.y += fy;
                fJ.x -= fx; fJ.y -= fy;
              }
            }
          }
          // expand frontier
          for (const u of frontier) {
            const neigh = this.graph!.neighbors(u) as string[];
            for (const v of neigh) if (!visited.has(v)) { visited.add(v); next.push(v); }
          }
          frontier = next;
          hop++;
        }
      }
    }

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
      // Slightly higher damping when adaptive links are enabled to reduce jitter
      const damping = (this.settings as any).adaptiveLinkStrengthEnabled ? 0.92 : 0.9;
      const timeStep = dt;
      const oldX = pos.x || 0;
      const oldY = pos.y || 0;
      let dx = (force.x) * timeStep * damping;
      let dy = (force.y) * timeStep * damping;
      if (this.pinnedNodes.has(nodeId)) { dx = 0; dy = 0; }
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