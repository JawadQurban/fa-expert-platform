# Expert Hub design pack

## Setup (once)
1. Unzip into your repo as a folder named `design/`.
2. Move `design/CLAUDE.md` to the repo root.
3. Run `claude` in the repo.

## Build one module per session
Paste this prompt and change the folder name:

    Use plan mode. Read design/screen-inventory.md (module 01) and every file in
    design/screens/01-public/. List the routes, components, states and API calls
    you need. Wait for my approval, then build. Screenshot each screen at 1440 px
    and compare it to its design before marking it done.

Suggested order: foundation (app shell, auth, tokens) → 01 → 02 → 04 → 03 → 06 → 05 → 08.
Leave 07 until someone confirms it is still current.
