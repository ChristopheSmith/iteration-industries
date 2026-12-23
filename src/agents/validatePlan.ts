import {
    transferModule,
    advanceFactory,
    type FactoryState,
    type ModuleKind
} from "../factory";

export function validatePlan(
    initial: FactoryState,
    route: unknown
) {
    const required = ["CPU", "RAM", "BUS"];

    if (
        !Array.isArray(route) ||
        route.length !== required.length ||
        !required.every(id => route.includes(id))
    ) {
        return {
            valid: false,
            reason: "Invalid module inventory."
        };
    }

    try {
        let simulated = structuredClone(initial);

        for (const moduleId of route as ModuleKind[]) {
            simulated = transferModule(
                simulated, moduleId
            );
        }

        simulated = advanceFactory(simulated);

        return {
            valid: simulated.index === initial.index + 1,
            reason: "Migration simulation completed."
        };

    } catch (error) {
        return {
            valid: false,
            reason: error instanceof Error
                ? error.message
                : "Unknown migration error"
        };
    }
}