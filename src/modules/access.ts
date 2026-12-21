
import { FactoryState, ModuleKind, FactoryModule } from "../factory";

/**
 * @module access
 * 
 * Manages functions to access modules within a factory.
 * 
 * Functions cover a broad area of checking if a module exists 
 * and accessing it.
 */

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