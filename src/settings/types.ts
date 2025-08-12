export interface AdvancedGraphSettings {
    // Physics settings
    physics: {
        enabled: boolean;
        // Centering force toward origin (was gravity)
        centerForce: number;
        // Repulsive force coefficient (was scalingRatio)
        repulsionStrength: number;
        strongGravityMode: boolean;
        barnesHutTheta: number;
        // Hub attraction scaling (user-advanced)
        hubAttractionStrength?: number;
        // Simulation speed and iterations
        simulationSpeedMultiplier?: number;
        iterationsPerFrame?: number;
        // Stabilization behavior
        stabilizeOnOpen?: boolean;
        stabilizeDurationSec?: number;
        stabilizeSpeedMultiplier?: number;
        stabilizeIterationsPerFrame?: number;
        // Edge spring controls
        linkLength?: number;
        linkForce?: number;
        linkLengthMinLimit?: number;
        linkLengthMaxLimit?: number;
        
        // Node mass mapping
        nodeMassFunction: 'linear' | 'log' | 'sqrt';
        nodeMassMultiplier: number;
        nodeMassMin: number;
        nodeMassMax: number;
        
        // Edge weight mapping
        edgeWeightFunction: 'linear' | 'log' | 'sqrt';
        edgeWeightMultiplier: number;
        edgeWeightMin: number;
        edgeWeightMax: number;
    };
	
	// Visual settings
	visual: {
		// Node appearance
		nodeRadiusMin: number;
		nodeRadiusMax: number;
		nodeRadiusFunction: 'linear' | 'log' | 'sqrt';
		nodeColorMode: 'folder' | 'tag' | 'backlinks';
		nodeHaloIntensity: number;
		// Size scale factor (user-facing)
		sizeScaleFactor?: number;
		
		// Edge appearance
		edgeThicknessMin: number;
		edgeThicknessMax: number;
		edgeCurvature: number;
		edgeOpacityMin: number;
		edgeOpacityMax: number;
		
		// Labels
		showLabels: boolean;
		labelFontSize: number;
		labelShowMode: 'always' | 'hover' | 'zoom';
		labelZoomThreshold: number;
	};
	
	// Filter settings
	filters: {
		minBacklinks: number;
		includeFolders: string[];
		excludeFolders: string[];
		includeTags: string[];
		excludeTags: string[];
	};
	
	// Local graph settings
	localGraph: {
		radius: number;
		includeExternal: boolean;
		sameFolderOnly: boolean;
	};
	
	// Performance settings
	performance: {
		maxNodes: number;
		maxEdges: number;
		cullingEnabled: boolean;
		lodEnabled: boolean;
		workerThreads: boolean;
	};
}

export const DEFAULT_SETTINGS: AdvancedGraphSettings = {
    physics: {
        enabled: true,
        centerForce: 0.08,
        repulsionStrength: 3.0,
        strongGravityMode: false,
        barnesHutTheta: 0.5,
    hubAttractionStrength: 0.0,
        simulationSpeedMultiplier: 1.0,
        iterationsPerFrame: 1,
        stabilizeOnOpen: true,
        stabilizeDurationSec: 2.5,
        stabilizeSpeedMultiplier: 3.0,
        stabilizeIterationsPerFrame: 5,
        linkLength: 150,
        linkForce: 1.0,
        linkLengthMinLimit: 50,
        linkLengthMaxLimit: 400,
        
        nodeMassFunction: 'log',
        nodeMassMultiplier: 3.0,
        nodeMassMin: 1.0,
        nodeMassMax: 15.0,
        
        edgeWeightFunction: 'sqrt',
        edgeWeightMultiplier: 1.5,
        edgeWeightMin: 1.0,
        edgeWeightMax: 10.0,
    },
	
	visual: {
		nodeRadiusMin: 3.0,
		nodeRadiusMax: 12.0,
		nodeRadiusFunction: 'sqrt',
		nodeColorMode: 'folder',
		nodeHaloIntensity: 0.3,
    sizeScaleFactor: 1.0,
		
		edgeThicknessMin: 0.5,
		edgeThicknessMax: 3.0,
		edgeCurvature: 0.2,
		edgeOpacityMin: 0.1,
		edgeOpacityMax: 0.8,
		
		showLabels: true,
		labelFontSize: 12,
		labelShowMode: 'zoom',
		labelZoomThreshold: 1.5,
	},
	
	filters: {
		minBacklinks: 0,
		includeFolders: [],
		excludeFolders: [],
		includeTags: [],
		excludeTags: [],
	},
	
	localGraph: {
		radius: 2,
		includeExternal: true,
		sameFolderOnly: false,
	},
	
	performance: {
		maxNodes: 5000,
		maxEdges: 20000,
		cullingEnabled: true,
		lodEnabled: true,
		workerThreads: true,
	},
};