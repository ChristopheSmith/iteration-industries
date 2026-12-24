import { initializeFactory, transferModule, advanceFactory } from "../../src/factory";
import type { FactoryProgress } from "../../src/inngest/factory-progress";
import type { FactoryViewMessage } from "../../src/app/factory-view-state";

export const sessionId = "12345678-1234-4abc-8abc-123456789abc";
export const initial = initializeFactory();
export const ramMoved = transferModule(initial, "RAM");
export const cpuMoved = transferModule(ramMoved, "CPU");
export const allMoved = transferModule(cpuMoved, "BUS");
export const reconstructed = advanceFactory(allMoved);

export function progress(phase: FactoryProgress["phase"], overrides: Partial<FactoryProgress> = {}): FactoryProgress {
    return { phase, state: initial, message: phase, ...overrides };
}

export function status(data: FactoryProgress): FactoryViewMessage {
    return { kind: "data", topic: "status", data };
}
