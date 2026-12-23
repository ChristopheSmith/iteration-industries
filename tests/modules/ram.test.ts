
import { describe, expect, it } from "vitest";

import {
    initializeFactory,
    transferModule
} from "../../src/factory";

import {
    readMemory,
    writeMemory,
    deleteMemory
} from "../../src/modules/ram";

describe("RAM module", () => {

    it("initializes with empty memory", () => {
        const state = initializeFactory();

        expect(readMemory(state, 0, "procedure"))
            .toBeUndefined();
    });

    it("writes and retrieves information", () => {
        const state = writeMemory(
            initializeFactory(),
            0,
            "procedure",
            "Move BUS last"
        );

        expect(readMemory(state, 0, "procedure"))
            .toBe("Move BUS last");
    });

    it("updates existing information", () => {
        let state = initializeFactory();

        state = writeMemory(state, 0, "key", "old");
        state = writeMemory(state, 0, "key", "new");

        expect(readMemory(state, 0, "key"))
            .toBe("new");
    });

    it("deletes stored information", () => {
        let state = initializeFactory();

        state = writeMemory(state, 0, "key", "value");
        state = deleteMemory(state, 0, "key");

        expect(readMemory(state, 0, "key"))
            .toBeUndefined();
    });

    it("does not mutate the original state during writes", () => {
        const initial = initializeFactory();

        const updated = writeMemory(
            initial, 0, "key", "value"
        );

        expect(readMemory(initial, 0, "key"))
            .toBeUndefined();

        expect(readMemory(updated, 0, "key"))
            .toBe("value");
    });

    it("does not mutate the original state during deletion", () => {
        const initial = writeMemory(
            initializeFactory(), 0, "key", "value"
        );

        const updated = deleteMemory(initial, 0, "key");

        expect(readMemory(initial, 0, "key"))
            .toBe("value");

        expect(readMemory(updated, 0, "key"))
            .toBeUndefined();
    });

    it("preserves information during transfer", () => {
        let state = initializeFactory();

        state = writeMemory(
            state, 0, "procedure", "Move BUS last"
        );

        state = transferModule(state, "RAM");

        expect(readMemory(state, 1, "procedure"))
            .toBe("Move BUS last");
    });

    it("rejects reads at an unavailable location", () => {
        const state = transferModule(
            initializeFactory(), "RAM"
        );

        expect(() => readMemory(state, 0, "key"))
            .toThrow(/RAM unavailable/);
    });

    it("rejects writes at an unavailable location", () => {
        const state = transferModule(
            initializeFactory(), "RAM"
        );

        expect(() =>
            writeMemory(state, 0, "key", "value")
        ).toThrow(/RAM unavailable/);
    });

    it("rejects deletion at an unavailable location", () => {
        const state = transferModule(
            initializeFactory(), "RAM"
        );

        expect(() => deleteMemory(state, 0, "key"))
            .toThrow(/RAM unavailable/);
    });

});
