
import { describe, expect, it, vi } from "vitest";

import {
    initializeFactory,
    transferModule
} from "../../src/factory";

import { compute } from "../../src/modules/cpu";

describe("CPU module", () => {

    it("performs computation at its current location", () => {
        const state = initializeFactory();

        expect(compute(state, 0, () => 5 + 10))
            .toBe(15);
    });

    it("rejects computation at an unavailable location", () => {
        const state = initializeFactory();

        expect(() => compute(state, 1, () => 5 + 10))
            .toThrow(/CPU unavailable/);
    });

    it("preserves computational capability after transfer", () => {
        const state = transferModule(
            initializeFactory(), "CPU"
        );

        expect(compute(state, 1, () => 5 + 10))
            .toBe(15);
    });

    it("removes computational access from the previous site", () => {
        const state = transferModule(
            initializeFactory(), "CPU"
        );

        expect(() => compute(state, 0, () => 5 + 10))
            .toThrow(/CPU unavailable/);
    });

    it("does not execute rejected operations", () => {
        const state = initializeFactory();
        const operation = vi.fn(() => 15);

        expect(() => compute(state, 1, operation))
            .toThrow();

        expect(operation).not.toHaveBeenCalled();
    });

});
