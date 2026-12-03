# Design mocks

The annotated screens of every phase, rendered from one source so they share the app's design tokens.

| Phase | Annotated screens | One file |
|---|---|---|
| **Phase 1** · login, AI streaming, real-time updates, export | [Phase 1 design mocks](../phase-1/design-mocks.md) (screens 01 … 10 and the user flow) | [Phase1-design-mocks.pdf](./Phase1-design-mocks.pdf) |
| **Phase 2** · multi-provider AI, model choice, model evaluation | [Phase 2 design mocks](../phase-2/design-mocks.md) (P2-00 … P2-09, diagrams and timelines) | [Phase2-design-mocks.pdf](./Phase2-design-mocks.pdf) |
| **Phase 3** *(planned)* · documents: listing, Word-like editor, images, charts, PDF export | [Phase 3 design mocks](../phase-3/design-mocks.md) (P3-00 … P3-07, architecture, milestones and timeline) | [Phase3-design-mocks.pdf](./Phase3-design-mocks.pdf) |

## What is in this folder

| Path | Contents |
|---|---|
| `png/` | Every screen as an image (`01-…` … `10-…` Phase 1, `p2-…` Phase 2, `p3-…` Phase 3) |
| `html/` | The same screens as HTML pages |
| `flow/` | Diagrams: user flow and delivery timeline (Phase 1), milestones and timelines (Phases 2 and 3), with their Mermaid sources |
| `src/` | The source: `build.py` renders every screen, `screens_*.py` hold the screens, `mock.css` the styles; `build_phase2_pdf.py` and `build_phase3_pdf.py` make the phase PDFs |

## Rebuild

```bash
python3 docs/mocks/src/build.py            # every screen (needs Playwright Chromium)
python3 docs/mocks/src/build.py p2         # only the Phase 2 screens (ids or prefixes)
python3 docs/mocks/src/build_phase2_pdf.py # the Phase 2 PDF, after rendering
python3 docs/mocks/src/build.py p3         # only the Phase 3 screens
python3 docs/mocks/src/build_phase3_pdf.py # the Phase 3 PDF (render the p3 Mermaid diagrams first, see phase-3/design-mocks.md)
```

**Orange numbered circles are design notes, not UI.** Each one is explained under its screen in the phase documents.
**Every score in the Phase 2 mocks is an illustrative placeholder**; real results are on the app's Model evaluation page.
**The example document's numbers in the Phase 3 mocks are illustrative content.** Items tagged BACKLOG, LATER or STRETCH
reserve a place; they aren't in the Phase 3 scope.
