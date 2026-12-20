# Change locality

Trace important Initiative behavior to every location that encodes its policy. Inspect equivalent schemas, mappings, conditions, algorithms, and extension mechanisms.

## CHG-01 — Give volatile policy one home

| **Rule** | One module or extension boundary must own each policy that is likely to change. |
| -- | -- |
| **Purpose** | Keep one policy change local. |
| **Inspect** | Search for the same decision in handlers, views, services, adapters, and tests. Separate policy from repeated syntax. |
| **Finding condition** | Several modules encode one volatile policy and must change together. |
| **Acceptable condition** | One owner defines the policy and other modules consume its result or contract. |
| **Evidence** | Cite representative policy locations and state the shared decision. |
| **Pattern intents** | Strategy, Decorator, State, or Mediator can give the policy one home. |

## CHG-02 — Keep the blast radius proportional

| **Rule** | One behavior change must not require edits in unrelated modules. |
| -- | -- |
| **Purpose** | Align change scope with responsibility scope. |
| **Inspect** | Select a current behavior. Identify every location that must change when that behavior changes. Classify the responsibilities of those locations. |
| **Finding condition** | A single behavior change requires coordinated edits across unrelated responsibilities or layers. |
| **Acceptable condition** | A contract change requires updates to direct producers and consumers that have distinct valid responsibilities. |
| **Evidence** | Cite representative change locations. Include a count when the full set is large. |
| **Pattern intents** | Adapter, Strategy, Decorator, Observer, or Facade can isolate the change axis. |

## CHG-03 — Use one variation mechanism

| **Rule** | One behavior family must not use competing variation mechanisms. |
| -- | -- |
| **Purpose** | Give extension and dispatch one predictable structure. |
| **Inspect** | Find flags, repeated conditionals, registries, callbacks, type dispatch, and polymorphic operations for the same behavior family. |
| **Finding condition** | The same variation uses more than one mechanism and requires synchronized edits. |
| **Acceptable condition** | Different mechanisms serve different variation axes or boundary needs. |
| **Evidence** | Cite each competing mechanism and the shared variation. |
| **Pattern intents** | Strategy, State, Command, or Factory can provide one mechanism. |

## CHG-04 — Keep one source of truth

| **Rule** | The project must not maintain equivalent schemas, mappings, rules, or algorithms independently. |
| -- | -- |
| **Purpose** | Prevent drift and conflicting behavior. |
| **Inspect** | Search project code for equivalent constants, schemas, mappings, validation, conversion, and decision logic. |
| **Finding condition** | More than one editable implementation represents the same fact or policy. |
| **Acceptable condition** | Generated or derived forms have one owned source and a reproducible derivation. |
| **Evidence** | Cite the independent forms and the fact or policy that they repeat. |
| **Pattern intents** | Adapter can derive boundary forms. Facade or a shared module can own the source. |
