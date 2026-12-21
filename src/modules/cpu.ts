import { type FactoryState } from "../factory";
import { getModule } from './access'

/**
 * Allow CPU to run computations, this will be fleshed out into controlling the factory.
 * 
 * @param state - The current immutable factory state.
 * @param location - The ID to specify the factory site.
 * @param operation - An operation for the cpu to execute.
 * @returns The result of the operation command, <T> allows any type to return.
 * @throws {Error} `CPU unavailable at site ${location}` if CPU is not found in the specifed site.
 */
export function compute<T>(
    state: FactoryState,
    location: number,
    operation: () => T
): T {

    getModule(state, "CPU", location);

    return operation();
}