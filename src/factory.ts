export type ModuleKind = "CPU" | "RAM" | "BUS";

export interface FactoryModule {
    id: ModuleKind;
    location: number;
}

export interface FactoryState {
    index: number;
    modules: FactoryModule[];
}

export function initializeFactory(): FactoryState {
    return {
        index: 0,
        modules: [
            { id: "CPU", location: 0 },
            { id: "RAM", location: 0 },
            { id: "BUS", location: 0 }
        ]
    };
}

export function transferModule(
    state: FactoryState,
    moduleId: ModuleKind
): FactoryState {

    const module = state.modules.find(
        m => m.id === moduleId
    );

    if (!module) {
        throw new Error("Module not found");
    }

    if (module.location !== state.index) {
        throw new Error("Module already transferred");
    }

    return {
        ...state,
        modules: state.modules.map(m =>
            m.id === moduleId
                ? { ...m, location: state.index + 1 }
                : m
        )
    };
}

export function advanceFactory(
    state: FactoryState
): FactoryState {

    const destination = state.index + 1;

    const complete = state.modules.every(
        m => m.location === destination
    );

    if (!complete) {
        throw new Error("Migration incomplete");
    }

    return {
        ...state,
        index: destination
    };
}
