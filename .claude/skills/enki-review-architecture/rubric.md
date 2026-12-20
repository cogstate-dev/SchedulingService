# Structural architecture rubric

Apply every rule in this rubric. Read every file listed below:

- [`rubrics/deep-modules.md`](rubrics/deep-modules.md)
- [`rubrics/dependencies.md`](rubrics/dependencies.md)
- [`rubrics/change-locality.md`](rubrics/change-locality.md)
- [`rubrics/boundaries.md`](rubrics/boundaries.md)
- [`rubrics/abstraction-restraint.md`](rubrics/abstraction-restraint.md)
- [`rubrics/test-architecture.md`](rubrics/test-architecture.md)
- [`rubrics/pattern-intents.md`](rubrics/pattern-intents.md)

## Terms

- **Module:** A unit that owns behavior or state. It can be a package, namespace, file, type, object, function group, process, or service.
- **Interface:** The concepts that a module exposes to a caller. Concepts include operations, parameters, data types, configuration, errors, and required call order.
- **Caller:** Code that uses an interface.
- **Consumer:** A caller on the other side of a boundary.
- **Design decision:** A choice about representation, policy, algorithm, dependency, lifecycle, or coordination.
- **Policy:** A rule that selects behavior or an outcome.
- **Invariant:** A condition that valid state must satisfy.
- **Boundary:** A point where ownership changes between modules, processes, frameworks, transports, persistence systems, or external systems.
- **Dependency:** A module, value, resource, or capability that code needs to operate.
- **Volatile:** Likely to change for a reason that is separate from its consumer.
- **Stable:** Expected to change less often than its consumer or for the same reason as its consumer.
- **Capability:** A coherent outcome that an interface provides.
- **Variation:** An observed or committed difference in behavior.
- **Source of truth:** The one owned representation of a rule, schema, mapping, or fact.
- **Composition boundary:** The place that constructs dependencies and connects them to consumers.

## Shared finding test

Create a confirmed finding only when all conditions are true:

1. The current structure meets a rule's finding condition.
2. The structure increases caller complexity, coupling, change spread, duplication, or information leakage.
3. The evidence identifies the responsible paths or symbols.

An observable signal starts inspection. A signal is not an automatic finding.
An acceptable condition can explain why a signal is intentional.

Use observable counts and relationships. Do not use a number alone to decide that a rule fails.
