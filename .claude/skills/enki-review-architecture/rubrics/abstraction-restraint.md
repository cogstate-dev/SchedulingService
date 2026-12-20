# Abstraction restraint

Inspect the variation behind extension points, the responsibility of wrappers, and the machinery added by each resolution.

## ABS-01 — Require demonstrated variation

| **Rule** | An extension point must serve an observed variation or a committed requirement. |
| -- | -- |
| **Purpose** | Prevent speculative interface and configuration growth. |
| **Inspect** | Identify implementations, callers, configuration branches, and accepted requirements for each relevant extension point. |
| **Finding condition** | An abstraction adds concepts for hypothetical variation and hides no current boundary or complexity. |
| **Acceptable condition** | One implementation protects a real external boundary or a committed second variation. |
| **Evidence** | Cite the extension concepts and the absence of current variation or boundary value. |
| **Pattern intents** | Use Strategy, Factory, or Ports and Adapters only when their fitting condition exists. |

## ABS-02 — Remove empty layers

| **Rule** | A wrapper must own policy, translation, lifecycle, coordination, or reduced complexity. |
| -- | -- |
| **Purpose** | Prevent shallow layers that increase navigation and interface cost. |
| **Inspect** | Trace wrapper operations to their delegates. Identify decisions and mechanics that the wrapper owns. |
| **Finding condition** | A wrapper only renames or forwards operations and does not protect a boundary. |
| **Acceptable condition** | A thin Adapter converts an external contract. A Facade can forward calls when it removes subsystem knowledge from consumers. |
| **Evidence** | Cite forwarding operations and the absence of owned responsibility. |
| **Pattern intents** | Adapter and Facade explain valid thin-looking structures. Remove the layer when no intent fits. |

## ABS-03 — Prefer the smallest sufficient mechanism

| **Rule** | A design must not add more structural machinery than the problem requires. |
| -- | -- |
| **Purpose** | Balance abstraction and pattern use with direct design. |
| **Inspect** | Compare interfaces, registries, factories, wrappers, and configuration with a direct module or function boundary. |
| **Finding condition** | The structure adds several concepts but handles one stable local operation. |
| **Acceptable condition** | The mechanism isolates demonstrated variation, lifecycle, coordination, or an external boundary. |
| **Evidence** | Cite added concepts and the smaller mechanism that can preserve the required boundary. |
| **Pattern intents** | Apply a named pattern only after its use condition is true. Reject the pattern when a direct module or function is sufficient. |
