import { describe, expect, it } from "vitest";
import { initializeFactory, type ModuleKind } from "../../src/factory";
import { writeMemory } from "../../src/modules/ram";
import { mockDirectorAgent } from "../../src/agents/mock";
import { validatePlan } from "../../src/agents/validatePlan";

describe("Migration plan validation", () => {
    const routes: { route: ModuleKind[]; valid: boolean }[] = [
        { route: ["CPU", "RAM", "BUS"], valid: true },
        { route: ["RAM", "CPU", "BUS"], valid: true },
        { route: ["BUS", "RAM", "CPU"], valid: false },
        { route: ["BUS", "CPU", "RAM"], valid: false },
        { route: ["CPU", "BUS", "RAM"], valid: false },
        { route: ["RAM", "BUS", "CPU"], valid: false }
    ];

    it.each(routes)("validates $route as $valid without modifying state", ({ route, valid }) => {
        const state = writeMemory(initializeFactory(), 0, "identity", "original");
        const before = structuredClone(state);
        expect(validatePlan(state, route).valid).toBe(valid);
        expect(state).toEqual(before);
    });

    it.each([
        { label: "missing", route: ["CPU", "RAM"] },
        { label: "duplicate", route: ["RAM", "RAM", "BUS"] },
        { label: "unknown", route: ["CPU", "RAM", "GPU"] },
        { label: "oversized", route: ["CPU", "RAM", "BUS", "CPU"] },
        { label: "null", route: null },
        { label: "string", route: "RAM,CPU,BUS" }
    ])("rejects $label inventory", ({ route }) => {
        expect(validatePlan(initializeFactory(), route)).toEqual({
            valid: false, reason: "Invalid module inventory."
        });
    });

    it("rejects the first mock proposal and accepts the second", () => {
        const state = initializeFactory();
        expect(validatePlan(state, mockDirectorAgent(1).route).valid).toBe(false);
        expect(validatePlan(state, mockDirectorAgent(2).route).valid).toBe(true);
    });
});
