// Test migration pattern using fixed route

import { inngest } from "./client";

import {
    initializeFactory,
    transferModule,
    advanceFactory
} from "../factory";

import { compute } from "../modules/cpu";

import {
    readMemory,
    writeMemory
} from "../modules/ram";


export const migrateFactory = inngest.createFunction(
    {
        id: "migrate-factory",
        triggers: {
            event: "factory/start"
        }
    },

    async ({ step }) => {

        // Initialize the factory.
        let state = await step.run(
            "initialize-factory",
            () => initializeFactory()
        );


        // Perform a computation.
        const result = await step.run(
            "perform-computation",
            () => compute(
                state,
                state.index,
                () => 5 + 10
            )
        );


        // Store the computation.
        state = await step.run(
            "store-result",
            () => writeMemory(
                state,
                state.index,
                "result",
                String(result)
            )
        );


        // Transport the RAM.
        state = await step.run(
            "transfer-ram",
            () => transferModule(state, "RAM")
        );


        // Transport the CPU.
        state = await step.run(
            "transfer-cpu",
            () => transferModule(state, "CPU")
        );


        // Transport the BUS.
        state = await step.run(
            "transfer-bus",
            () => transferModule(state, "BUS")
        );


        // Advance the factory.
        state = await step.run(
            "advance-factory",
            () => advanceFactory(state)
        );


        // Verify that the factory still works.
        const verification = await step.run(
            "verify-factory",
            () => ({
                computation: compute(
                    state,
                    state.index,
                    () => 20 + 5
                ),

                memory: readMemory(
                    state,
                    state.index,
                    "result"
                )
            })
        );


        return {
            state,
            verification
        };
    }
);
