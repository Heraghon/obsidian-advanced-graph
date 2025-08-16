export interface AdvancedGraphSettings {
    // Physics settings
    physics: {
        enabled: boolean;
        // Centering force toward origin (was gravity)
        centerForce: number;
        // Repulsive force coefficient (was scalingRatio)
        repulsionStrength: number;
        // Global multiplicative scale applied to computed mass (post-growth)
        massScale?: number;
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
        adaptiveLinkStrengthEnabled?: boolean;
        // Backlink counting mode
        uniqueBacklinkCountingEnabled?: boolean;
        
        // Node mass mapping
        nodeMassFunction: 'linear' | 'log' | 'sqrt'; // legacy; ignored if massGrowthGamma is set
        nodeMassMultiplier: number; // legacy; ignored if massGrowthGamma is set
        nodeMassMin: number; // legacy visual clamp only
        nodeMassMax: number; // legacy visual clamp only
        massGrowthGamma?: number; // exponent controlling mass growth rate
        
        // Edge weight mapping
        edgeWeightFunction: 'linear' | 'log' | 'sqrt';
        edgeWeightMultiplier: number;
        edgeWeightMin: number;
        edgeWeightMax: number;

        // Mass attraction (component- and ring-based)
        massAttractionEnabled?: boolean;
        massAttractionStrength?: number; // G
        massTopologyDecayLambda?: number; // lambda for w(h) = exp(-lambda*(h-1))
        massDistanceExponent?: number; // p
        massSoftDistanceMin?: number; // d_min in pixels
        massRingWeightCutoff?: number; // cutoff for negligible ring weight
        massNormalizeByComponentSize?: boolean; // scale by 1/(1+|C|)
    };
	
	// Visual settings
	visual: {
		// Node appearance
		nodeRadiusMin: number;
		nodeRadiusMax: number;
		nodeRadiusFunction: 'linear' | 'log' | 'sqrt';
		colorMode?: 'none' | 'folder-blend' | 'hierarchical-hsl';
		nodeHaloIntensity: number;
        // Size growth exponent gamma (not a post-multiplier)
        sizeGrowthGamma?: number;
        // Global multiplicative scale applied to size growth (post-growth)
        sizeScale?: number;
		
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
		scaleLabelsWithNodeSize?: boolean;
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
        massScale: 1.0,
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
        adaptiveLinkStrengthEnabled: true,
        uniqueBacklinkCountingEnabled: true,

        // Mass attraction defaults
        massAttractionEnabled: false,
        massAttractionStrength: 0.06,
        massTopologyDecayLambda: 0.9,
        massDistanceExponent: 1,
        massSoftDistanceMin: 12,
        massRingWeightCutoff: 0.02,
        massNormalizeByComponentSize: false,
        
        nodeMassFunction: 'log',
        nodeMassMultiplier: 3.0,
        nodeMassMin: 1.0,
        nodeMassMax: 15.0,
        massGrowthGamma: 0.8,
        
        edgeWeightFunction: 'sqrt',
        edgeWeightMultiplier: 1.5,
        edgeWeightMin: 1.0,
        edgeWeightMax: 10.0,
    },
	
	visual: {
		nodeRadiusMin: 3.0,
		nodeRadiusMax: 12.0,
		nodeRadiusFunction: 'sqrt',
		colorMode: 'folder-blend',
		nodeHaloIntensity: 0.3,
    sizeGrowthGamma: 0.5,
    sizeScale: 1.0,
		
		edgeThicknessMin: 0.5,
		edgeThicknessMax: 3.0,
		edgeCurvature: 0.2,
		edgeOpacityMin: 0.1,
		edgeOpacityMax: 0.8,
		
		showLabels: true,
		labelFontSize: 12,
		labelShowMode: 'zoom',
		labelZoomThreshold: 1.5,
		scaleLabelsWithNodeSize: true,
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