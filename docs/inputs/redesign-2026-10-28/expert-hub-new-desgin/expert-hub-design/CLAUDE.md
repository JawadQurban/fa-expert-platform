# Expert Hub — build rules

## Source of truth
- Designs: `design/screens/<NN-module>/<Screen>.dc.html`, one file per screen. Read the markup for layout, Arabic copy, spacing and states.
- Styles: each screen links a CSS file in `design/styles/`. Use it to read exact sizes and colors, then map them to tokens.
- Tokens: `design/tokens/fads.json` and `design/tokens/platforms-code.json`. Never hard-code colors, fonts or spacing.
- Inventory: `design/screen-inventory.md` lists every screen and which ones are States of a main Screen.
- Ignore `<x-dc>`, `<helmet>`, `{{…}}` and the `data-dc-script` block. They come from the design tool and are not app code.
- Images referenced as `/_blob/...` (logo, icons) are not included. Use the FADS logo and icon set.

## Stack
- React + TypeScript, FADS components.
- Arabic-first, `dir="rtl"`. Font: IBM Plex Sans Arabic.
- Desktop designs are 1440 px wide. Every page must also work at phone width.

## Conventions
- One component per main screen, named from the file (`TRN-Profile-v2` → `TrainerProfile`). Drop `-v2`.
- Build each State (Error, Empty, NoResults, Filtered, NotFound…) as a variant of its main screen, not as a separate page.
- Use mock data until the API exists. Every state must be reachable from mock data.

## Workflow
- Work on one module per session, in plan mode first: list routes, components, states and API calls, then wait for approval.
- Done means: a Playwright screenshot at 1440 px matches the design, and all states render.
