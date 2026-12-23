import { FactoryState } from './types';

/**
 * Creates the initial factory state at index 0 with all modules staged at location 0.
 * 
 * @returns A new FactoryState object ready for the first transfer round.
 */
export function initializeFactory(): FactoryState {

    return {
        index: 0,
        modules: [
            { id: "CPU", location: 0 },
            { id: "RAM", location: 0, data: {} },
            { id: "BUS", location: 0 }
        ]
    };
}