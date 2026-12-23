import type {
    FactoryState,
    ModuleKind
} from "../factory";

import { getModule } from "./access";

export function assertCanTransfer(
    state: FactoryState,
    moduleId: ModuleKind,
    source: number
): void {

    getModule(state, moduleId, source);
    getModule(state, "BUS", source);

    // Prevent the BUS from stranding other modules.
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
}