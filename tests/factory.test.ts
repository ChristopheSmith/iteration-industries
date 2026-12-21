
import { describe, expect, it } from "vitest";

import {
    initializeFactory,
    transferModule,
    advanceFactory,
    type ModuleKind,
    type FactoryState
} from "../src/factory";

describe("Factory migration", () => {

    it("initializes three components", () => {
        const state = initializeFactory();

        expect(state.index).toBe(0);
        expect(state.modules).toHaveLength(3);
    });

    it("conserves components during transfer", () => {
        const initial = initializeFactory();
        const state = transferModule(initial, "RAM");

        expect(state.modules).toHaveLength(3);

        expect(
            state.modules.find(m => m.id === "RAM")?.location
        ).toBe(1);

        expect(initial.modules.every(m => m.location === 0))
            .toBe(true);
    });

    it("rejects duplicate transfers", () => {
        const state = transferModule(
            initializeFactory(), "RAM"
        );

        expect(() => transferModule(state, "RAM"))
            .toThrow();
    });

    it("rejects unknown modules", () => {
        const initial = initializeFactory();

        expect(() => transferModule(initial, "Test" as ModuleKind))
            .toThrow("Module not found");
    });

    it("rejects missing modules", () => {
        const partialState: FactoryState = {
            index: 0,
            modules: [
                { id: "CPU", location: 0 },
                { id: "RAM", location: 0 }
                // "BUS" is intentionally missing
            ]
        };

        expect(() => transferModule(partialState, "BUS"))
            .toThrow("Module not found");
    });

    it("rejects incomplete migration", () => {
        expect(() => advanceFactory(initializeFactory()))
            .toThrow();
    });

    it("increments the index after reconstruction", () => {
        let state = initializeFactory();

        state = transferModule(state, "RAM");
        state = transferModule(state, "CPU");
        state = transferModule(state, "BUS");

        state = advanceFactory(state);

        expect(state.index).toBe(1);
        expect(state.modules.every(m => m.location === 1))
            .toBe(true);
    });
});