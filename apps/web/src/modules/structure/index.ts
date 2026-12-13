// School structure: filières → years → classes → groups, modules, elements, budgets, rooms,
// professors, teaching assignments. Owner: M3 (D1-M3-02, D1-M3-03, D2-M3-01).
// Write through the actions; every input is validated with the @timelab/contracts schemas.
export { createStructureAction, updateStructureAction, deleteStructureAction } from './actions';
export { getFiliereTree, readableFiliereIds, type FiliereTree } from './queries';
export type { StructureEntity, StructureError, StructureResult } from './structure-core';
