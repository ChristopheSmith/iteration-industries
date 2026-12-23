import { FactoryState, ModuleKind } from './types';
import { assertCanTransfer } from '../modules';

/**
 * Moves a single hardware module from the current factory index to `state.index + 1`.
 *
 * Does not mutate the input `state`; returns a shallow copy with the updated
 * module location.
 *
 * @param state - The current immutable factory state.
 * @param moduleId - The identifier of the module to transfer (`"CPU"`, `"RAM"`, or `"BUS"`).
 * @returns A new `FactoryState` with the specified module's `location` incremented by 1.
 * @throws {Error} `"Module not found"` if `moduleId` does not exist in `state.modules`.
 * @throws {Error} `"Module already transferred"` if the module's `location` does not match `state.index`.
 */
export function transferModule(
    state: FactoryState,
    moduleId: ModuleKind
): FactoryState {
    
    const source = state.index;
    const destination = source + 1;

    assertCanTransfer(state, moduleId, source);

    // Return a new state struct with only the matching module's location updated
    return {
        ...state,
        modules: state.modules.map(m =>
            m.id === moduleId
                ? { ...m, location: state.index + 1 }
                : m
        )
    };
}