# Factory engine contracts

The factory is a serializable simulation, not a physical machine. CPU,
RAM and BUS are module identities. A module changes its location, not its
identity; the index changes only after all transfers complete.

## State

Defined in [types.ts](../src/factory/types.ts):

```ts
type ModuleKind = "CPU" | "RAM" | "BUS";
interface FactoryState {
    index: number;
    modules: FactoryModule[];
}
```

The discriminated RAM type additionally contains a string dictionary.
A normal initialized state contains exactly one of each module.

## Public operations

| Function | Preconditions | Result | Source |
|---|---|---|---|
| initializeFactory | None | Index 0; all three modules present at 0 | [init.ts](../src/factory/init.ts) |
| findModule | Module identifier | Matching module or undefined | [access.ts](../src/modules/access.ts) |
| hasModule | Module identifier; optional site | Boolean; no exception for absence | [access.ts](../src/modules/access.ts) |
| getModule | Module must exist; if site given, it must match | Matching module or informative error | [access.ts](../src/modules/access.ts) |
| compute | CPU available at requested location | Callback result | [cpu.ts](../src/modules/cpu.ts) |
| readMemory | RAM available at location | Own key's value or undefined | [ram.ts](../src/modules/ram.ts) |
| writeMemory | RAM available at location | New state with updated RAM data | [ram.ts](../src/modules/ram.ts) |
| deleteMemory | RAM available at location | New state without key | [ram.ts](../src/modules/ram.ts) |
| assertCanTransfer | Module and BUS available at source; BUS must leave last | Returns normally or throws | [bus.ts](../src/modules/bus.ts) |
| transferModule | assertCanTransfer passes | New state, one module moved from index to index + 1 | [modules.ts](../src/factory/modules.ts) |
| advanceFactory | All present modules are at index + 1 | New index; module locations unchanged | [operations.ts](../src/factory/operations.ts) |

## Invariants under valid initialized state

- CPU, RAM and BUS identities are conserved.
- Only module location changes during transfer; RAM values are preserved.
- Moving BUS before the other modules is illegal.
- A transferred module cannot transfer again from the old site.
- CPU and RAM operations are location-dependent.
- Transfers do not automatically advance the index.
- Prior state is not mutated by the engine operations. Callers must also avoid
  mutating nested objects shared by shallow immutable updates.

The current two valid orders are CPU/RAM/BUS and RAM/CPU/BUS. The four
remaining permutations fail. The mock director deliberately selects a bad
order first and the RAM-first valid order second.

## Known gaps before accepting untrusted engine state

The current engine assumes a valid state from initializeFactory and trusted
transitions. advanceFactory checks all **present** modules; with a malformed
empty or incomplete inventory, the check may not prove the full factory exists.
Before accepting external state or generations from another system, add a
central runtime inventory validator: exactly one CPU, RAM, BUS, valid integer
locations and index, appropriate RAM schema. Add invalid inventory tests.
Do not expose arbitrary state or executable callbacks in browser APIs.

## Verification

- [Module access tests](../tests/modules/access.test.ts)
- [CPU tests](../tests/modules/cpu.test.ts), [RAM tests](../tests/modules/ram.test.ts),
  [BUS tests](../tests/modules/bus.test.ts)
- [Successive migrations](../tests/integration/migration.test.ts)
- [Plan validation](../tests/agents/validatePlan.test.ts)

The engine already supports successive migrations. The missing piece is
continuous **workflow orchestration**, not a new engine.
