# Deep modules

Inspect public concepts, hidden complexity, caller decisions, call sequence, pass-through data, and abstraction level.

The module rules apply the deep-module philosophy described by John Ousterhout.
A deep module gives a substantial capability through a small interface. It hides design decisions.
It moves complexity from callers into the module.

Do not use implementation size as the measure of depth.
Compare interface concepts with hidden decisions, invariants, and mechanics.
Identify the coordination that remains in callers.

## MOD-01 — Reduce caller complexity

| **Rule** | A module must hide more complexity than it adds to its interface. |
| -- | -- |
| **Purpose** | Move design complexity into the module that can own it. |
| **Inspect** | List interface concepts. List hidden decisions, invariants, and mechanics. Identify coordination that remains in callers. |
| **Finding condition** | The interface adds concepts, but callers still perform the important decisions or coordination. |
| **Acceptable condition** | A small interface hides substantial policy, translation, lifecycle, state, or subsystem coordination. |
| **Evidence** | Cite interface concepts and caller coordination. Use counts when useful. |
| **Pattern intents** | Facade, Adapter, State, or Mediator can move complexity into one owner. |

## MOD-02 — Keep the interface essential

| **Rule** | A public interface must contain only concepts that callers need. |
| -- | -- |
| **Purpose** | Limit the information that a caller must learn. |
| **Inspect** | Check public operations, parameters, configuration, types, errors, and accessors. Trace each concept to a stable caller need. |
| **Finding condition** | The interface exposes concepts that serve one implementation detail or one special case. |
| **Acceptable condition** | Each concept supports the coherent capability of the module. |
| **Evidence** | Cite unused concepts, pass-through parameters, special-case operations, or callers that require them. |
| **Pattern intents** | Strategy can isolate variable policy. Facade can remove subsystem concepts from callers. |

## MOD-03 — Hide design decisions

| **Rule** | One module must own each representation, policy decision, or implementation choice. |
| -- | -- |
| **Purpose** | Prevent information leakage between modules. |
| **Inspect** | Find callers that read internal state, duplicate internal rules, or depend on implementation-specific types and utilities. |
| **Finding condition** | Several modules know a design decision that one module can hide. |
| **Acceptable condition** | A shared contract intentionally owns the decision for all consumers. |
| **Evidence** | Cite the exposed decision and every representative consumer that depends on it. |
| **Pattern intents** | Adapter, Facade, and Ports and Adapters can hide external or subsystem decisions. |

## MOD-04 — Own invariants and sequence

| **Rule** | A module must enforce its state rules and required operation order. |
| -- | -- |
| **Purpose** | Keep valid use simple for callers. |
| **Inspect** | Trace state transitions. Find repeated call sequences. Find callers that check state before an operation. |
| **Finding condition** | Callers must coordinate operation order or preserve a module invariant. |
| **Acceptable condition** | A protocol boundary requires explicit sequence and one owner validates every transition. |
| **Evidence** | Cite the invariant or sequence and representative caller coordination. |
| **Pattern intents** | State can own transitions. Facade or Command can own a required sequence. |

## MOD-05 — Provide a coherent capability

| **Rule** | A module must support a related class of uses instead of adding a special entry point for each use. |
| -- | -- |
| **Purpose** | Create a deep and reusable capability without case-specific interface growth. |
| **Inspect** | Compare public operations and parameters. Group them by underlying capability. Find methods or flags added for individual workflows. |
| **Finding condition** | The interface grows once for each use case, although one general capability can serve the cases. |
| **Acceptable condition** | Separate operations represent separate policies, permissions, or invariants. |
| **Evidence** | Cite the case-specific interface concepts and their common mechanism. |
| **Pattern intents** | Strategy, Command, or a general module operation can represent coherent variation. |

## MOD-06 — Keep one abstraction level

| **Rule** | A module must not mix its primary policy with lower-level implementation mechanics. |
| -- | -- |
| **Purpose** | Let readers reason about one level at a time. |
| **Inspect** | Trace policy code into transport, serialization, filesystem, framework, and process mechanics. |
| **Finding condition** | One unit interleaves decisions from different abstraction levels and no boundary owns the lower-level mechanics. |
| **Acceptable condition** | A small orchestration module connects clear operations and owns no lower-level details. |
| **Evidence** | Cite the policy decisions and the lower-level mechanics in the same unit. |
| **Pattern intents** | Adapter and Ports and Adapters can separate mechanics. Facade can hide subsystem coordination. |
