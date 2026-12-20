# Pattern intents

Consider these pattern intents during diagnosis and resolution. A pattern name does not replace a responsibility split.

Before you name a pattern, state:

1. the variation, dependency, or coordination problem;
2. the responsibility that needs an owner;
3. the required dependency direction;
4. why the pattern is smaller than the alternatives.

You can name another established pattern when its intent fits better.

## Dependency Injection and Composition Root

| **Intent** | Give dependency assembly and lifecycle one owner. |
| -- | -- |
| **Use when** | A dependency is volatile, shared, externally connected, or substitutable. |
| **Reject when** | The value is simple and local. |
| **Language-neutral forms** | Parameters, closures, records, constructors, provider functions, or module assembly. |
| **Related rules** | `DEP-01`, `DEP-02`, `TST-01`, `TST-02`. |

## Factory

| **Intent** | Hide variable or complex creation. |
| -- | -- |
| **Use when** | Creation selects an implementation or enforces setup rules. |
| **Reject when** | Construction is direct and stable. |
| **Language-neutral forms** | Functions, modules, constructors, builders, or provider maps. |
| **Related rules** | `DEP-02`, `CHG-03`, `ABS-01`, `ABS-03`. |

## Strategy

| **Intent** | Isolate one variable policy. |
| -- | -- |
| **Use when** | The same operation has multiple policies. |
| **Reject when** | No real variation exists. |
| **Language-neutral forms** | Functions, closures, traits, interfaces, modules, or lookup tables. |
| **Related rules** | `MOD-02`, `MOD-05`, `CHG-01`, `CHG-03`, `ABS-01`. |

## Adapter

| **Intent** | Convert an external contract into a project-owned contract. |
| -- | -- |
| **Use when** | External data or behavior does not match the project boundary. |
| **Reject when** | Both sides use the same owned contract. |
| **Language-neutral forms** | Functions, modules, classes, codecs, or mappers. |
| **Related rules** | `MOD-03`, `MOD-06`, `DEP-03`, `BND-01`, `BND-02`, `ABS-02`. |

## Facade

| **Intent** | Give consumers a small interface to a complex subsystem. |
| -- | -- |
| **Use when** | Consumers repeat subsystem coordination. |
| **Reject when** | The wrapper only renames one simple operation. |
| **Language-neutral forms** | Modules, service functions, classes, or package entry points. |
| **Related rules** | `MOD-01`, `MOD-02`, `MOD-04`, `BND-01`, `BND-03`, `ABS-02`. |

## Decorator and Middleware

| **Intent** | Add an independent concern around an operation. |
| -- | -- |
| **Use when** | Logging, authorization, retries, metrics, or similar behavior applies consistently. |
| **Reject when** | The concern is part of the core invariant. |
| **Language-neutral forms** | Higher-order functions, wrappers, middleware chains, traits, or class decorators. |
| **Related rules** | `CHG-01`, `CHG-02`, `ABS-03`. |

## Command

| **Intent** | Separate an operation from its invoker. |
| -- | -- |
| **Use when** | Operations require dispatch, queuing, history, retries, or multiple invocation sources. |
| **Reject when** | A direct call has one caller and sufficient ownership. |
| **Language-neutral forms** | Functions with data, tagged unions, message values, objects, or closures. |
| **Related rules** | `MOD-04`, `MOD-05`, `DEP-04`, `BND-03`, `ABS-03`. |

## Observer and Publish-Subscribe

| **Intent** | Separate an event producer from independent consumers. |
| -- | -- |
| **Use when** | Several consumers react independently to one event. |
| **Reject when** | The interaction requires an immediate result or strict coordination. |
| **Language-neutral forms** | Callbacks, channels, streams, event buses, signals, or subscriptions. |
| **Related rules** | `DEP-04`, `CHG-02`, `ABS-03`. |

## State

| **Intent** | Place state-specific behavior with explicit transitions. |
| -- | -- |
| **Use when** | Conditions repeat across several operations for the same state model. |
| **Reject when** | One local condition is sufficient. |
| **Language-neutral forms** | Tagged unions, transition tables, functions, modules, traits, or classes. |
| **Related rules** | `MOD-04`, `CHG-01`, `CHG-03`, `ABS-03`. |

## Mediator

| **Intent** | Give coordination between peers one owner. |
| -- | -- |
| **Use when** | Several peers know how to coordinate each other. |
| **Reject when** | The Mediator would become a larger unstructured controller. |
| **Language-neutral forms** | Coordinator functions, modules, actors, services, or classes. |
| **Related rules** | `MOD-01`, `MOD-04`, `DEP-04`, `CHG-01`. |

## Ports and Adapters

| **Intent** | Protect application policy from external systems. |
| -- | -- |
| **Use when** | Policy depends on transport, persistence, framework, or platform behavior. |
| **Reject when** | The boundary is internal and stable. |
| **Language-neutral forms** | Functions, traits, protocols, interfaces, modules, or effect capabilities. |
| **Related rules** | `MOD-03`, `MOD-06`, `DEP-01`, `DEP-03`, `BND-01`, `BND-02`, `ABS-01`. |
