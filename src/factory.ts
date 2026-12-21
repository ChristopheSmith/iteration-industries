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

// #region Types
// Permitted module types
export type ModuleKind = "CPU" | "RAM" | "BUS";

// Blueprint for a single module
export interface FactoryModule {
    id: ModuleKind;     // Must be one of the strings above from ModuleKind
    location: number;   // A double/number
}

// Blueprint for a single factory
export interface FactoryState {
    index: number;              // Scalar number
    modules: FactoryModule[];   // A 1D array of FactoryModules
}
// #endregion

// #region Initialization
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
            { id: "RAM", location: 0 },
            { id: "BUS", location: 0 }
        ]
    };
}
// #endregion

// #region Module Access
/**
 * Find a module without requiring it to exist.
 *
 * @param state - The current immutable factory state.
 * @param moduleId - The identifier of the module to transfer (`"CPU"`, `"RAM"`, or `"BUS"`).
 * @returns The module if found or an undefined variable if not found
 */
export function findModule(
    state: FactoryState,
    moduleId: ModuleKind
): FactoryModule | undefined {

    return state.modules.find(
        module => module.id === moduleId
    );
}

/**
 * Retrieve a required module from any factory or a specific site.
 * 
 * @param state - The current immutable factory state.
 * @param moduleId - The identifier of the module to transfer (`"CPU"`, `"RAM"`, or `"BUS"`).
 * @param location - An optional ID to specify the factory site to check.
 * @return - The module requested.
 * @throws {Error} `"Module not found"` if `moduleId` does not exist in `state.modules`.
 * @throws {Error} `"Module unavailable at site"` if the `location` does not match with `module.location`.
 */
export function getModule(
    state: FactoryState,
    moduleId: ModuleKind,
    location?: number
): FactoryModule {

    const module = findModule(state, moduleId);

    if (!module) {
        throw new Error(
            `Module ${moduleId} not found`
        );
    }

    if (location !== undefined &&
        module.location !== location) {

        throw new Error(
            `Module ${moduleId} unavailable at site ${location}`
        );
    }

    return module;
}

/**
 * Checks if a module exitst in any factory or a specific site.
 *
 * @param state - The current immutable factory state.
 * @param moduleId - The identifier of the module to transfer (`"CPU"`, `"RAM"`, or `"BUS"`).
 * @param location - An optional ID to specify the factory site to check.
 * @returns A boolean value that is true when a module exists within a factory.
 */
export function hasModule(
    state: FactoryState,
    moduleId: ModuleKind,
    location?: number
): boolean {

    const module = findModule(state, moduleId);

    return module !== undefined &&
        (location === undefined ||
         module.location === location);
}
// #endregion

// #region Factory Operation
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
    const module = state.modules.find(
        m => m.id === moduleId
    );

    if (!module) {
        throw new Error("Module not found");
    }

    // Prevent transferring a module that has already moved to the next stage
    if (module.location !== state.index) {
        throw new Error("Module already transferred");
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