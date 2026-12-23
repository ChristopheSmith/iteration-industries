
import { describe, expect, it } from "vitest";

import {
    initializeFactory,
    transferModule
} from "../../src/factory";

import {
    findModule,
    getModule,
    hasModule
} from "../../src/modules/access";

describe("Module access", () => {

    it("finds existing modules", () => {
        const state = initializeFactory();

        expect(findModule(state, "CPU")?.id)
            .toBe("CPU");
    });

    it("returns undefined for missing modules", () => {
        const initial = initializeFactory();

        const state = {
            ...initial,
            modules: initial.modules.filter(
                m => m.id !== "CPU"
            )
        };

        expect(findModule(state, "CPU"))
            .toBeUndefined();
    });

    it("retrieves required modules", () => {
        const state = initializeFactory();

        expect(getModule(state, "CPU", 0).id)
            .toBe("CPU");
    });

    it("rejects retrieval from an incorrect location", () => {
        const state = initializeFactory();

        expect(() => getModule(state, "CPU", 1))
            .toThrow(/unavailable/i);
    });

    it("rejects retrieval of missing modules", () => {
        const initial = initializeFactory();

        const state = {
            ...initial,
            modules: initial.modules.filter(
                m => m.id !== "CPU"
            )
        };

        expect(() => getModule(state, "CPU"))
            .toThrow(/not found/i);
    });

    it("checks module existence without a location", () => {
        const state = initializeFactory();

        expect(hasModule(state, "CPU"))
            .toBe(true);
    });

    it("checks module availability at a specific location", () => {
        const state = initializeFactory();

        expect(hasModule(state, "CPU", 0)).toBe(true);
        expect(hasModule(state, "CPU", 1)).toBe(false);
    });

    it("reflects changes in module location", () => {
        const state = transferModule(
            initializeFactory(), "CPU"
        );

        expect(hasModule(state, "CPU", 0)).toBe(false);
        expect(hasModule(state, "CPU", 1)).toBe(true);
        expect(hasModule(state, "CPU")).toBe(true);
    });

});
