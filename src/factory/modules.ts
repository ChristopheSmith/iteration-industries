import { FactoryState, ModuleKind } from './types';
import { getModule } from '../modules';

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

    // Validate required modules and locations.
    getModule(state, moduleId, source);
    getModule(state, "BUS", source);

    // Enforce transportation rules.
    if (moduleId === "BUS") {

        const remaining = state.modules.some(
            m => m.id !== "BUS" &&
                 m.location === source
        );

        if (remaining) {
            throw new Error(
                "BUS cannot leave remaining modules behind"
            );
        }
    }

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