import { FactoryState } from './types';
// import { getModule } from './modules';

/**
 * Advances the factory's main index after verifying all modules have arrived.
 * 
 * @param state - The current immutable factory state.
 * @returns A new FactoryState with `index` incremented by 1.
 * @throws {Error} If any module's `location` does not equal `state.index + 1`.
 */
export function advanceFactory(
    state: FactoryState
): FactoryState {

    const destination = state.index + 1;

    const complete = state.modules.every(
        m => m.location === destination
    );

    // Prevent advanecment if any module has not advanced to the next position
    if (!complete) {
        throw new Error("Migration incomplete");
    }

    // Return a new state struct with a valid state and advanced destination index
    return {
        ...state,
        index: destination
    };
}
// #endregion