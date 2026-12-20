import {
    initializeFactory,
    transferModule,
    advanceFactory,
    type ModuleKind
} from "./factory";

let state = initializeFactory();

const route: ModuleKind[] = [
    "RAM",
    "CPU",
    "BUS"
];

for (let generation = 0; generation < 3; generation++) {

    console.log(`\nFactory at site ${state.index}`);

    for (const module of route) {
        state = transferModule(state, module);

        console.log(
            `${module} transferred to site ${state.index + 1}`
        );
    }

    state = advanceFactory(state);

    console.log(`Migration complete: i = ${state.index}`);
}
