# Test architecture

Inspect production access added for tests, large mock graphs, broad fixtures, and unrelated test changes. Trace each signal to production structure.

## TST-01 — Test through natural seams

| **Rule** | Production internals must not become public only to support tests. |
| -- | -- |
| **Purpose** | Preserve encapsulation while keeping behavior testable. |
| **Inspect** | Find exported internals, public setters, visibility changes, and test-only hooks. Check production consumers. |
| **Finding condition** | Tests require public access to a design decision that the production module should hide. |
| **Acceptable condition** | The symbol is a stable capability used by production consumers or a dedicated boundary test seam. |
| **Evidence** | Cite the public symbol, its test use, and the absence of a production capability need. |
| **Pattern intents** | Dependency Injection can expose a capability seam without exposing state. Adapter can isolate external behavior. |

## TST-02 — Trace test friction to production coupling

| **Rule** | Large mock graphs, broad fixtures, or unrelated test changes must trigger inspection of the production boundary. |
| -- | -- |
| **Purpose** | Use test friction as evidence of hidden production coupling. |
| **Inspect** | Identify the production dependencies behind mocks and fixtures. Find responsibilities that force unrelated setup or test edits. |
| **Finding condition** | Production evidence shows that one behavior depends on unrelated modules, state, or setup. |
| **Acceptable condition** | Test complexity comes from a valid end-to-end boundary and focused unit seams also exist where needed. |
| **Evidence** | Cite the test signal and the production coupling. Test complexity alone is not evidence. |
| **Pattern intents** | Dependency Injection, Facade, Adapter, or Ports and Adapters can create a natural production seam. |
