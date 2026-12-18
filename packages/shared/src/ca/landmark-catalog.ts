import type { LandmarkExpansionCatalog } from './landmark-types.ts';
import { LANDMARK_COMPONENTS } from './landmark-components.ts';
import { LANDMARK_CARDS } from './landmark-cards.ts';
export const LANDMARK_EXPANSION_CATALOG:LandmarkExpansionCatalog={...LANDMARK_COMPONENTS,cards:LANDMARK_CARDS};
