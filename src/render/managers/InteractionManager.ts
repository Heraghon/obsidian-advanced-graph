import { Container, Graphics } from 'pixi.js';

export interface InteractionCallbacks {
	onNodeClick?: (nodeId: string) => void;
	onNodeDragStart?: (nodeId: string) => void;
	onNodeDragMove?: (nodeId: string, x: number, y: number) => void;
	onNodeDragEnd?: (nodeId: string) => void;
	onNodeHover?: (nodeId: string) => void;
	onNodeUnhover?: () => void;
}

export class InteractionManager {
	private worldContainer: Container;
	private callbacks: InteractionCallbacks = {};
	private suppressClickUntil: number = 0;
	private draggedNode: string | null = null;
	private isDragging = false;

	constructor(worldContainer: Container) {
		this.worldContainer = worldContainer;
	}

	setCallbacks(callbacks: InteractionCallbacks) {
		this.callbacks = { ...this.callbacks, ...callbacks };
	}

	setupNodeInteractions(graphics: Graphics, nodeId: string) {
		let isDraggingNode = false;
		let dragOffset = { x: 0, y: 0 };
		let dragStartWorld = { x: 0, y: 0 };
		let hadDragMovement = false;

		graphics.on('pointerover', () => {
			if (this.isDragging) return;
			this.callbacks.onNodeHover?.(nodeId);
		});

		graphics.on('pointerout', () => {
			this.callbacks.onNodeUnhover?.();
		});

		graphics.on('pointerdown', (event) => {
			event.stopPropagation();
			isDraggingNode = true;
			this.draggedNode = nodeId;
			// Compute offset between node position and world-space pointer point
			const worldPt = this.worldContainer.toLocal({ x: (event as any).global.x, y: (event as any).global.y });
			dragOffset = { x: graphics.x - worldPt.x, y: graphics.y - worldPt.y };
			dragStartWorld = { x: worldPt.x, y: worldPt.y };
			hadDragMovement = false;
			graphics.alpha = 0.8;
			// suppress hover while dragging
			this.callbacks.onNodeUnhover?.();
			this.callbacks.onNodeDragStart?.(nodeId);
		});

		graphics.on('pointermove', (event) => {
			if (isDraggingNode && this.draggedNode === nodeId) {
				// Convert current pointer to world coordinates and apply offset
				const worldPt = this.worldContainer.toLocal({ x: (event as any).global.x, y: (event as any).global.y });
				const newX = worldPt.x + dragOffset.x;
				const newY = worldPt.y + dragOffset.y;
				this.isDragging = true;
				const dx0 = worldPt.x - dragStartWorld.x;
				const dy0 = worldPt.y - dragStartWorld.y;
				if (!hadDragMovement && (dx0*dx0 + dy0*dy0) > 9) hadDragMovement = true; // >3px
				this.callbacks.onNodeDragMove?.(nodeId, newX, newY);
			}
		});

		graphics.on('pointerup', () => {
			if (isDraggingNode) {
				isDraggingNode = false;
				this.draggedNode = null;
				graphics.alpha = 1.0;
				this.isDragging = false;
				if (hadDragMovement) this.suppressClickUntil = performance.now() + 250;
				this.callbacks.onNodeDragEnd?.(nodeId);
			}
		});

		graphics.on('pointerupoutside', () => {
			if (isDraggingNode) {
				isDraggingNode = false;
				this.draggedNode = null;
				graphics.alpha = 1.0;
				this.isDragging = false;
				if (hadDragMovement) this.suppressClickUntil = performance.now() + 250;
				this.callbacks.onNodeDragEnd?.(nodeId);
			}
		});

		// Click/tap to open file
		graphics.on('pointertap', () => {
			// Suppress click if a drag occurred recently
			if (performance.now() < this.suppressClickUntil) return;
			if (this.isDragging) return;
			if (this.draggedNode !== null) return;
			this.callbacks.onNodeClick?.(nodeId);
		});
	}

	isDraggingNode(): boolean {
		return this.isDragging;
	}

	getDraggedNode(): string | null {
		return this.draggedNode;
	}
}
