## What

<!-- What changes for the user, in one or two sentences -->

## Why

<!-- Refs #<story or issue> — not "Closes": the PO closes it after accepting it on staging.
     No issue? One sentence on why the change is needed. -->

Refs #

## How to test

1.

## Screenshots

<!-- If the UI changed: desktop and mobile. `pnpm screenshots <PR number> <files>` uploads them
     to the `screenshots` release and prints the Markdown; never commit them to a branch. -->

## Checklist

- [ ] I read my own Files changed, top to bottom
- [ ] I ran an agent review (`/review-branch`) and answered its comments
- [ ] I can explain every change
- [ ] I checked every acceptance criterion of the issue in the running app
- [ ] `pnpm check-all` passes locally
- [ ] UI: I went through the main scenario on desktop and mobile and it matches Figma and DESIGN.md (skip if no UI)
- [ ] Nothing beyond the issue's scope
- [ ] I moved the issue to **Ready for Code Review** on the board
