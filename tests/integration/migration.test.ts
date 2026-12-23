
import { describe, expect, it } from "vitest";

import {
    initializeFactory,
    transferModule,
    advanceFactory,
    type ModuleKind
} from "../../src/factory";

import { compute } from "../../src/modules/cpu";

import {
    readMemory,
    writeMemory
} from "../../src/modules/ram";

describe("Functional factory migration", () => {

    it("preserves factory functionality during migration", () => {
        let state = initializeFactory();

        const result = compute(state, 0, () => 5 + 10);

        expect(result).toBe(15);

        state = writeMemory(
            state, 0, "result", String(result)
        );

        state = transferModule(state, "RAM");

        expect(readMemory(state, 1, "result"))
            .toBe("15");

        state = transferModule(state, "CPU");
        state = transferModule(state, "BUS");

        state = advanceFactory(state);

        expect(state.index).toBe(1);

        expect(compute(state, 1, () => 20 + 5))
            .toBe(25);

        expect(readMemory(state, 1, "result"))
            .toBe("15");
    });

    it("preserves capabilities across successive generations", () => {
        let state = initializeFactory();

        const route: ModuleKind[] = [
            "RAM",
            "CPU",
            "BUS"
        ];

        state = writeMemory(
            state, 0, "identity", "Original factory"
        );

        for (let generation = 0; generation < 5; generation++) {

            for (const moduleId of route) {
                state = transferModule(state, moduleId);
            }

            state = advanceFactory(state);

            expect(state.index).toBe(generation + 1);

            expect(compute(state, state.index, () => 15))
                .toBe(15);

            expect(readMemory(state, state.index, "identity"))
                .toBe("Original factory");

            expect(state.modules).toHaveLength(3);

            expect(
                state.modules.every(
                    m => m.location === state.index
                )
            ).toBe(true);
        }
    });

});
