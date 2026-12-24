import type { ModuleKind } from "../factory";

import type {
    DepartmentReport,
    MigrationPlan
} from "./types";

export function mockDepartmentAgent(
    role: ModuleKind
): DepartmentReport {

    const messages = {
        CPU: "Computational systems ready.",
        RAM: "Memory systems ready.",
        BUS: "Transportation available. BUS must depart last."
    };

    return {
        role,
        ready: true,
        message: messages[role]
    };
}

export function mockDirectorAgent(
    attempt: number,
    index = 0
): MigrationPlan {
    if (index === 0 && attempt === 1) {
        return {
            route: ["BUS", "CPU", "RAM"],
            reasoning: "Prioritize transportation infrastructure."
        };
    }
    // Both valid orders obey the physical constraint that BUS must leave
    // last. Alternate advocates, candidate winners, and infeasible routes.
    const cpuFirst = index % 2 === 1;
    if (attempt < 3 && (cpuFirst ? attempt === 2 : attempt === 1)) {
        return index % 3 === 1
            ? { route: ["CPU", "BUS", "RAM"], reasoning: "Engineering demands immediate delivery. Records can catch up later." }
            : index % 3 === 2
                ? { route: ["RAM", "BUS", "CPU"], reasoning: "Archive the inventory and release logistics early." }
                : { route: ["BUS", "RAM", "CPU"], reasoning: "The director revisits the previously rejected transport-first policy." };
    }
    if (cpuFirst) {
        return {
            route: ["CPU", "RAM", "BUS"],
            reasoning: "Engineering wins the argument. Keep transportation available until the inventory is transferred."
        };
    }
    return {
        route: ["RAM", "CPU", "BUS"],
        reasoning: index === 0 ? "Alternative plan. Transportation must remain available."
            : "Records wins the argument. Secure the archive first; transport remains available until the end."
    };
}
