# Dependencies

Inspect imports, collaborators, construction sites, lifecycle ownership, ambient state, dependency direction, and cycles.

## DEP-01 — Make dependencies explicit

| **Rule** | A module must receive or import each dependency through a visible contract. |
| -- | -- |
| **Purpose** | Make coupling and required capabilities inspectable. |
| **Inspect** | Find global state, service location, environment access, singleton lookup, and hidden framework access. |
| **Finding condition** | A dependency affects behavior but is not visible in the module contract or import graph. |
| **Acceptable condition** | Process-wide immutable configuration has one documented owner and no local substitution need. |
| **Evidence** | Cite the hidden lookup and the behavior that depends on it. |
| **Pattern intents** | Dependency Injection makes dependencies visible. Ports and Adapters can define the required capability. |

## DEP-02 — Assign construction ownership

| **Rule** | A composition boundary must construct volatile, shared, or substitutable dependencies. |
| -- | -- |
| **Purpose** | Separate dependency use from dependency assembly and lifecycle. |
| **Inspect** | Find constructors and provider calls inside consumers. Check configuration repetition and resource cleanup. |
| **Finding condition** | Business or application policy constructs a volatile, shared, lifecycle-managed, expensive, externally connected, or substitutable dependency. |
| **Acceptable condition** | A consumer constructs a simple value or a private helper with no separate policy or lifecycle. |
| **Evidence** | Cite construction sites, repeated setup, and lifecycle effects. |
| **Pattern intents** | Dependency Injection and Composition Root assign assembly. Factory hides variable or complex creation. |

## DEP-03 — Point toward stable policy

| **Rule** | A stable policy module must not depend on a volatile implementation detail. |
| -- | -- |
| **Purpose** | Protect policy from infrastructure and framework change. |
| **Inspect** | Trace imports from domain and application policy to transport, persistence, UI, platform, and framework code. |
| **Finding condition** | Stable policy imports or uses a volatile implementation contract directly. |
| **Acceptable condition** | The implementation is part of the same policy and changes for the same reason. |
| **Evidence** | Cite the dependency edge and explain the separate reasons for change. |
| **Pattern intents** | Ports and Adapters, Adapter, and Strategy can reverse or isolate the dependency. |

## DEP-04 — Keep the dependency graph acyclic

| **Rule** | A dependency cycle must be removed through clear ownership or a stable contract. |
| -- | -- |
| **Purpose** | Preserve independent reasoning, testing, and change. |
| **Inspect** | Trace imports and runtime callbacks between relevant modules. Identify the decision that causes each reverse edge. |
| **Finding condition** | Relevant modules form a static or runtime dependency cycle with shared ownership. |
| **Acceptable condition** | An event callback crosses a stable boundary and does not create shared lifecycle or policy ownership. |
| **Evidence** | Cite every edge in the cycle and the shared decision. |
| **Pattern intents** | Observer, Mediator, Command, or Dependency Inversion can give the reverse interaction a stable owner. |
