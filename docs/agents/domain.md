# Domain docs

This repo is single-context. One glossary and one set of decision records (ADRs) cover the whole project, and both live at the repo root:

```
/
├── GLOSSARY.md
├── docs/adr/
└── clean-app/
```

## Before exploring, read these

- `GLOSSARY.md`
- The ADRs in `docs/adr/` that touch the area you are about to work in

If either does not exist, proceed silently. The `/domain-modeling` skill creates them when a term or decision is settled.

## Use the glossary's vocabulary

When your output names a domain concept, such as in an issue title, a proposal or a test name, use the term as `GLOSSARY.md` defines it. If the concept is missing, either the project uses another word, or there is a gap to note for `/domain-modeling`.

## Flag ADR conflicts

If your output contradicts an ADR, say so and name the ADR. Do not override it silently.
