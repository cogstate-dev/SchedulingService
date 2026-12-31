# Enki terms

Key vocabulary used across Enki skills and docs.

- **Initiative**: the top-level unit of work managed by Enki (a feature, enhancement, migration, or other bounded change).
- **Initiative Record**: the co-located set of Enki-managed files for one Initiative.
- **Initiative Branch**: the canonical Git branch holding an Initiative's state.
- **Execution Graph**: the approved work, represented canonically by the set of Task files present in the Initiative Record.
- **Task**: one node of the Execution Graph: a specific step toward completing the Initiative, captured by a Task file.
- **Artifact**: a durable work product of an Initiative (brief, PRD, architecture, etc.), stored in the Initiative Record.
- **Outputs**: a Task's curated pointers to the meaningful files it created or changed; a helper index for downstream Tasks.
- **Planning**: the Initiative-level control loop that assesses state and either authors the next wave of Tasks or concludes the Initiative is complete.
- **Planning Wave**: the set of Tasks authored by one Planning pass.
- **Harness**: the external runtime a human points at a Task file to have an agent execute it.
