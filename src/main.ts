// Import modules
import {
    initializeFactory,
    transferModule,
    advanceFactory,
    type ModuleKind
} from "./factory";

// Intialize factory starting state
let state = initializeFactory();

// Predetermined transfer path
const route: ModuleKind[] = [
    "RAM",
    "CPU",
    "BUS"
];

// Main loop
for (let generation = 0; generation < 3; generation++) {

    console.log(`\nFactory at site ${state.index}`);

    // Step through predetermined route
    for (const module of route) {
        state = transferModule(state, module);

        console.log(
            `${module} transferred to site ${state.index + 1}`
        );
    }

    // Check state and advance if valid
    state = advanceFactory(state);

    console.log(`Migration complete: i = ${state.index}`);
}
