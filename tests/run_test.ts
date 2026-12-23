import {
    initializeFactory,
    transferModule,
    advanceFactory
} from "../src/factory";

import { compute } from "../src/modules/cpu";

import {
    readMemory,
    writeMemory
} from "../src/modules/ram";


let state = initializeFactory();

// Perform computation.
const result = compute(state, 0, () => 5 + 10);

// Store the result.
state = writeMemory(
    state, 0, "result", String(result)
);

// Transfer the RAM.
state = transferModule(state, "RAM");

// Verify memory survived.
console.log(readMemory(state, 1, "result"));

// Transfer remaining components.
state = transferModule(state, "CPU");
state = transferModule(state, "BUS");

// Complete migration.
state = advanceFactory(state);

console.log(`Factory index: ${state.index}`);

// Verify the reconstructed factory works.
console.log(
    compute(state, state.index, () => 20 + 5)
);