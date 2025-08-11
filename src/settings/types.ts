export interface AdvancedGraphSettings {
	// Physics settings
	physics: {
		enabled: boolean;
		gravity: number;
		scalingRatio: number;
		strongGravityMode: boolean;
		barnesHutTheta: number;
		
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
		gravity: 0.1,
		scalingRatio: 2.0,
		strongGravityMode: false,
		barnesHutTheta: 0.5,
		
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