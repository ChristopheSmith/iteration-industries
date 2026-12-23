
import { describe, expect, it } from "vitest";

import {
    initializeFactory,
    transferModule,
    type FactoryState
} from "../../src/factory";

import { assertCanTransfer } from "../../src/modules/bus";

describe("BUS module", () => {

    it("permits transportation with a local BUS", () => {
        const state = initializeFactory();

        expect(() =>
            assertCanTransfer(state, "RAM", 0)
        ).not.toThrow();
    });

    it("rejects transportation without a BUS", () => {
        const initial = initializeFactory();

        const state: FactoryState = {
            ...initial,
            modules: initial.modules.filter(
                m => m.id !== "BUS"
            )
        };

        expect(() =>
            assertCanTransfer(state, "RAM", 0)
        ).toThrow(/BUS/i);
    });

    it("rejects transportation with a non-local BUS", () => {
        const initial = initializeFactory();

        const state: FactoryState = {
            ...initial,
            modules: initial.modules.map(m =>
                m.id === "BUS"
                    ? { ...m, location: 1 }
                    : m
            )
        };

        expect(() =>
            assertCanTransfer(state, "RAM", 0)
        ).toThrow(/BUS unavailable/);
    });

    it("rejects transportation of a non-local component", () => {
        const state = transferModule(
            initializeFactory(), "RAM"
        );

        expect(() =>
            assertCanTransfer(state, "RAM", 0)
        ).toThrow(/RAM unavailable/);
    });

    it("prevents the BUS from stranding other components", () => {
        const state = initializeFactory();

        expect(() =>
            assertCanTransfer(state, "BUS", 0)
        ).toThrow(/remaining modules/i);
    });

    it("permits the BUS to transfer itself last", () => {
        let state = initializeFactory();

        state = transferModule(state, "RAM");
        state = transferModule(state, "CPU");

        expect(() =>
            assertCanTransfer(state, "BUS", 0)
        ).not.toThrow();
    });

});
