# Boundaries

Inspect data and failures that cross module, process, transport, framework, persistence, and external-system boundaries.

## BND-01 — Expose capabilities, not internals

| **Rule** | A boundary must not expose internal details that consumers do not need. |
| -- | -- |
| **Purpose** | Let the boundary owner change its implementation independently. |
| **Inspect** | Find storage models, transport objects, framework types, internal paths, state flags, and utilities in consumer contracts. |
| **Finding condition** | A consumer depends on an internal representation or mechanism instead of a required capability. |
| **Acceptable condition** | The representation is the project-owned contract at that boundary. |
| **Evidence** | Cite the leaked concept and the consumers that depend on it. |
| **Pattern intents** | Facade, Adapter, and Ports and Adapters can expose a capability contract. |

## BND-02 — Translate at the boundary

| **Rule** | A boundary must convert external data and failures into the project's owned contract. |
| -- | -- |
| **Purpose** | Contain external semantics and change. |
| **Inspect** | Trace external data types, error types, status values, and serialization forms into project code. Find repeated conversion in consumers. |
| **Finding condition** | External representations or failures pass through the boundary and spread into unrelated modules. |
| **Acceptable condition** | Code inside the boundary owner uses the external representation directly. |
| **Evidence** | Cite the external representation and representative consumers or repeated conversions. |
| **Pattern intents** | Adapter and Ports and Adapters own translation. Facade can define project-level failures. |

## BND-03 — Keep contracts stable and small

| **Rule** | A cross-module or cross-process contract must contain only data and operations that consumers require. |
| -- | -- |
| **Purpose** | Limit coupling across expensive boundaries. |
| **Inspect** | Map each contract field and operation to consumers. Find consumer-specific additions, pass-through data, and duplicated operations. |
| **Finding condition** | The contract exposes unused internal data or grows for isolated consumer mechanics. |
| **Acceptable condition** | A field supports a stable consumer capability or compatibility requirement. |
| **Evidence** | Cite contract concepts and their consumer use or absence. |
| **Pattern intents** | Facade and Command can reduce operations. Adapter can keep external compatibility outside the owned contract. |
