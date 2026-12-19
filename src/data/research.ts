import type { ResearchDef } from './types.ts';

export const RESEARCH: readonly ResearchDef[] = [
  { id: 'crop_rotation', name: 'Crop Rotation', description: 'Farms and docks produce 25% more food.', cost: 4, stage: 1, requires: [], effects: { food: 1.25 }, icon: 'food' },
  { id: 'site_planning', name: 'Site Planning', description: 'Construction finishes 25% faster.', cost: 6, stage: 1, requires: [], effects: { buildSpeed: 1.25 }, icon: 'build' },
  { id: 'water_filtration', name: 'Water Filtration', description: 'Wells and plants supply 25% more water.', cost: 8, stage: 1, requires: [], effects: { water: 1.25 }, icon: 'water' },
  { id: 'retail_logistics', name: 'Retail Logistics', description: 'Shops earn 15% more.', cost: 14, stage: 2, requires: ['site_planning'], effects: { commerce: 1.15 }, icon: 'shop' },
  { id: 'modular_building', name: 'Modular Building', description: 'Construction costs 8% less. Unlocks the Premium Apartment.', cost: 22, stage: 2, requires: ['site_planning'], effects: { buildCost: 0.92 }, unlocks: ['premium_apartment'], icon: 'home' },
  { id: 'lean_manufacturing', name: 'Lean Manufacturing', description: 'Industry earns 15% more. Unlocks the Textile Factory.', cost: 26, stage: 2, requires: ['retail_logistics'], effects: { industry: 1.15 }, unlocks: ['textile_factory'], icon: 'factory' },
  { id: 'preventive_care', name: 'Preventive Care', description: 'Clinics and hospitals cover 30% more citizens.', cost: 28, stage: 2, requires: ['water_filtration'], effects: { health: 1.3 }, icon: 'health' },
  { id: 'urban_greenery', name: 'Urban Greenery', description: 'Parks serve 30% more citizens and everyone is a little happier.', cost: 30, stage: 2, requires: ['crop_rotation'], effects: { recreation: 1.3, happiness: 3 }, icon: 'park' },
  { id: 'smart_grid', name: 'Smart Grid', description: 'The city uses 20% less electricity.', cost: 70, stage: 3, requires: ['modular_building'], effects: { powerUse: 0.8 }, icon: 'power' },
  { id: 'waste_recycling', name: 'Waste Recycling', description: 'Sanitation covers 40% more citizens.', cost: 75, stage: 3, requires: ['preventive_care'], effects: { sanitation: 1.4 }, icon: 'clean' },
  { id: 'renewable_energy', name: 'Renewable Energy', description: 'Power output rises 10%. Unlocks the Solar Farm.', cost: 95, stage: 3, requires: ['smart_grid'], effects: { power: 1.1 }, unlocks: ['solar_farm'], icon: 'power' },
  { id: 'automation', name: 'Automation', description: 'Workplaces need 12% fewer workers. Unlocks the Electronics Plant and, later, the Robotics Campus.', cost: 120, stage: 3, requires: ['lean_manufacturing'], effects: { jobs: 0.88 }, unlocks: ['electronics_plant', 'robotics_campus'], icon: 'factory' },
  { id: 'digital_economy', name: 'Digital Economy', description: 'Citizens earn more, so tax income rises 12%.', cost: 160, stage: 3, requires: ['automation'], effects: { tax: 1.12 }, icon: 'coin' },
  { id: 'highrise_engineering', name: 'High-rise Engineering', description: 'Construction finishes 15% faster. Unlocks the Skyscraper.', cost: 190, stage: 3, requires: ['smart_grid'], effects: { buildSpeed: 1.15 }, unlocks: ['skyscraper'], icon: 'home' },
  { id: 'vertical_farming', name: 'Vertical Farming', description: 'Farms and docks produce 40% more food.', cost: 240, stage: 4, requires: ['automation', 'urban_greenery'], effects: { food: 1.4 }, icon: 'food' },
  { id: 'civic_excellence', name: 'Civic Excellence', description: 'Maintenance costs 8% less and happiness rises.', cost: 320, stage: 4, requires: ['digital_economy', 'waste_recycling'], effects: { maintenance: 0.92, happiness: 4 }, icon: 'star' },
];

const byId = new Map(RESEARCH.map((r) => [r.id, r]));
export function researchDef(id: string): ResearchDef {
  const r = byId.get(id);
  if (!r) throw new Error(`Unknown research "${id}"`);
  return r;
}
export const hasResearchDef = (id: string): boolean => byId.has(id);
