/**
 * @module factory
 * 
 * Manages the sequential transfer of hardware modules ("CPU", "RAM", "BUS") 
 * across indexed factory stages.
 * 
 * Workflow Rules (Invariants):
 * 1. Initialize the factory at index 0 with all modules at location 0.
 * 2. Transfer each module individually to `index + 1`.
 * 3. Advance the factory index only after all modules match `index + 1`.
 */

export * from './types';
export * from './init';
export * from './modules';
export * from './operations';
