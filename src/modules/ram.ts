import type { FactoryState } from "../factory";
import { getModule } from "./access";

export function writeMemory(
    state: FactoryState,
    location: number,
    key: string,
    value: string
): FactoryState {

    getModule(state, "RAM", location);

    return {
        ...state,
        modules: state.modules.map(m =>
            m.id === "RAM"
                ? {
                    ...m,
                    data: {
                        ...m.data,
                        [key]: value
                    }
                }
                : m
        )
    };
}

export function readMemory(
    state: FactoryState,
    location: number,
    key: string
): string | undefined {

    const module = getModule(state, "RAM", location);

    if (module.id !== "RAM") {
        throw new Error("Invalid RAM module");
    }

    return Object.prototype.hasOwnProperty.call(
        module.data, key
    )
        ? module.data[key]
        : undefined;
}

export function deleteMemory(
    state: FactoryState,
    location: number,
    key: string
): FactoryState {

    getModule(state, "RAM", location);

    return {
        ...state,
        modules: state.modules.map(m => {

            if (m.id !== "RAM") {
                return m;
            }

            const data = { ...m.data };

            delete data[key];

            return { ...m, data };
        })
    };
}