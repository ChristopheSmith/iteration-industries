
// Permitted module types
export type ModuleKind = "CPU" | "RAM" | "BUS";

// Blueprint for a single module
export interface FactoryModule {
    id: ModuleKind;     // Must be one of the strings above from ModuleKind
    location: number;   // A double/number
}

// Blueprint for a single factory
export interface FactoryState {
    index: number;              // Scalar number
    modules: FactoryModule[];   // A 1D array of FactoryModules
}