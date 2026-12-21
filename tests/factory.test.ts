
import { describe, expect, it } from "vitest";

import {
    initializeFactory,
    transferModule,
    advanceFactory,
    type ModuleKind,
    type FactoryState
} from "../src/factory";


describe("Factory initialization", () => {

    it("initializes the factory at index zero", () => {
        const state = initializeFactory();

        expect(state.index).toBe(0);
    });

    it("initializes all required components", () => {
        const state = initializeFactory();

        expect(state.modules.map(m => m.id))
            .toEqual(expect.arrayContaining([
                "CPU",
                "RAM",
                "BUS"
            ]));

        expect(state.modules).toHaveLength(3);
    });

    it("initializes all components at the current site", () => {
        const state = initializeFactory();

        expect(
            state.modules.every(
                m => m.location === state.index
            )
        ).toBe(true);
    });

});


describe("Module transfer", () => {

    it("conserves components during transfer", () => {
        const initial = initializeFactory();
        const state = transferModule(initial, "RAM");

        expect(state.modules).toHaveLength(
            initial.modules.length
        );

        expect(state.modules.map(m => m.id).sort())
            .toEqual(initial.modules.map(m => m.id).sort());
    });

    it("moves the requested component", () => {
        const state = transferModule(
            initializeFactory(), "RAM"
        );

        expect(
            state.modules.find(m => m.id === "RAM")?.location
        ).toBe(1);
    });

    it("does not move unrelated components", () => {
        const state = transferModule(
            initializeFactory(), "RAM"
        );

        expect(
            state.modules
                .filter(m => m.id !== "RAM")
                .every(m => m.location === 0)
        ).toBe(true);
    });

    it("does not mutate the original factory state", () => {
        const initial = initializeFactory();

        const snapshot = structuredClone(initial);

        transferModule(initial, "RAM");

        expect(initial).toEqual(snapshot);
    });

    it("rejects duplicate transfers", () => {
        const state = transferModule(
            initializeFactory(), "RAM"
        );

        expect(() => transferModule(state, "RAM"))
            .toThrow(/unavailable|already transferred/i);
    });

    it("rejects unknown modules", () => {
        const state = initializeFactory();

        expect(() =>
            transferModule(state, "Test" as ModuleKind)
        ).toThrow(/not found/i);
    });

    it("rejects missing modules", () => {
        const initial = initializeFactory();

        const partialState: FactoryState = {
            ...initial,
            modules: initial.modules.filter(
                m => m.id !== "RAM"
            )
        };

        expect(() =>
            transferModule(partialState, "RAM")
        ).toThrow(/not found/i);
    });

});


describe("Transportation constraints", () => {

    it("requires a BUS to transfer a component", () => {
        const initial = initializeFactory();

        const partialState: FactoryState = {
            ...initial,
            modules: initial.modules.filter(
                m => m.id !== "BUS"
            )
        };

        expect(() =>
            transferModule(partialState, "RAM")
        ).toThrow(/BUS|transportation/i);
    });

    it("rejects premature BUS transfer", () => {
        const state = initializeFactory();

        expect(() => transferModule(state, "BUS"))
            .toThrow();
    });

    it("allows BUS transfer after other modules", () => {
        let state = initializeFactory();

        state = transferModule(state, "RAM");
        state = transferModule(state, "CPU");
        state = transferModule(state, "BUS");

        expect(
            state.modules.find(m => m.id === "BUS")?.location
        ).toBe(1);
    });

});


describe("Factory advancement", () => {

    it("rejects incomplete migration", () => {
        expect(() =>
            advanceFactory(initializeFactory())
        ).toThrow();
    });

    it("rejects partially completed migration", () => {
        const state = transferModule(
            initializeFactory(), "RAM"
        );

        expect(() => advanceFactory(state))
            .toThrow();
    });

    it("increments the index after reconstruction", () => {
        let state = initializeFactory();

        state = transferModule(state, "RAM");
        state = transferModule(state, "CPU");
        state = transferModule(state, "BUS");

        state = advanceFactory(state);

        expect(state.index).toBe(1);

        expect(
            state.modules.every(m => m.location === 1)
        ).toBe(true);
    });

    it("supports repeated factory migrations", () => {
        let state = initializeFactory();

        const route: ModuleKind[] = [
            "RAM",
            "CPU",
            "BUS"
        ];

        for (let generation = 0; generation < 5; generation++) {

            for (const moduleId of route) {
                state = transferModule(state, moduleId);
            }

            state = advanceFactory(state);

            expect(state.index).toBe(generation + 1);

            expect(
                state.modules.every(
                    m => m.location === state.index
                )
            ).toBe(true);

            expect(state.modules).toHaveLength(3);
        }
    });

});