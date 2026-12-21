import {
    initializeFactory,
    transferModule
} from "../../src/factory";

import { compute } from "../../src/modules/cpu";

let state = initializeFactory();

console.log(compute(state, 0, () => 5 + 10));
// 15

state = transferModule(state, "CPU");

console.log(compute(state, 1, () => 5 + 10));
// 15

console.log(compute(state, 0, () => 5 + 10));
// Error: CPU unavailable at site 0