# Enki file layout

```
.agents/skills/
  enki-*/                   # Agent skills shipped together with Enki

.enki/
  docs/                     # Enki-specific documentation
    about.md                # Enki orientation
    domain.md               # Term definitions specific to the project Enki operates in. Initially empty
    layout.md               # This file
    terms.md                # Enki lexicon

  schemas/                  # YAML schemas and templates
    common.schema.yml       # Common schema definitions
    initiative.schema.yml   # Initiative schema + field descriptions
    initiative.template.yml # Blank Initiative file
    task.schema.yml         # Task schema + fiel descriptions, authoring and execution guidance
    task.template.yml       # Blank Task file

  initiatives/<slug>/       # one Initiative Record per Initiative
    initiative.yml          # Initiative state: brief, status, references, artifacts
    artifacts/              # durable Initiative artifacts (PRDs, architecture, …)
    tasks/                  # one file per Task, e.g. 001-architecture.yml
```
