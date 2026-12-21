
// Permitted module types
export type ModuleKind = "CPU" | "RAM" | "BUS";

// Blueprint for a module
export interface BaseModule {
    location: number; // A double/number
}

// Blueprint for a CPU module
export interface CPUModule extends BaseModule {
    id: "CPU";
}

// Blueprint for a RAM module
export interface RAMModule extends BaseModule {
    id: "RAM";
    data: Record<string, string>;
}

// Blueprint for a BUS module
export interface BUSModule extends BaseModule {
    id: "BUS";
}

// Blueprint for a single factory module using discriminatory union
export type FactoryModule =
    | CPUModule
    | RAMModule
    | BUSModule;

// Blueprint for a single factory
export interface FactoryState {
    index: number;              // Scalar number
    modules: FactoryModule[];   // A 1D array of FactoryModules
}