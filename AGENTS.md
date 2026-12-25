# Repository guide

Maintain a reinforcement learning research catalog rather than an implementation framework. Follow the five sections in the root contents table. Put detailed resource entries in `docs/`, not in the root README.

- Prioritize primary literature, proceedings, official repositories, and official documentation. Do not guess dates, authors, or venues.
- Give each resource one primary location. Explain connections between topics with cross-links rather than repeating entries.
- Use stable English headings and short topic descriptions. Use `Year | Resource | Why it matters` tables under each topic, newest first when publication years are known. Use `—` for evergreen tooling.
- Keep `News` for releases or large structural changes.
- Run `node scripts/check-docs.cjs` from the root after editing Markdown.
- When a topic heading changes, update the [knowledge network](knowledge-network/README.md) in the same commit. Model technologies and concepts, not individual papers.
- Use Conventional Commits and annotate milestone tags.
