# HobbyHub

Instructions for AI coding agents (Claude Code, Cursor, Copilot, Codex…) and the team's working rules. Claude Code reads this file through `CLAUDE.md` (`@AGENTS.md`); write rules here, not there.

Full-stack teaching template: pnpm monorepo with two apps.

- `apps/backend` — NestJS + Prisma + Postgres. Auth: BetterAuth (mounted at `/api/auth/*`, treat as a black box). API docs: Swagger at `/api/docs`.
- `apps/frontend` — React + Vite + TanStack Router/Query, Tailwind + shadcn/ui, `ky` + `zod` API client. Feature folders under `src/features/`.

The worked example is the event list (#38): `Event` model → seed → repository (Prisma `where` built by a pure, tested function) → service → `GET /api/events` (DTO-validated query) → zod schema → TanStack Query → the `/akce` page with filters in the URL. Copy its pattern for new features.

**Before writing or changing any UI, read [`DESIGN.md`](DESIGN.md).** It is a contract, not a suggestion — it exists to stop generated screens drifting into generic nested cards.

## Commands

- `pnpm dev` — everything: env files, Postgres (Docker), migrate, seed, both dev servers
- `pnpm check-all` — lint + type-check + tests + build; CI also runs `pnpm backend check:main-flow` (main flow on a real database, #467), locally only with `DATABASE_URL` of a throwaway database, and `pnpm frontend test:e2e` (the same flow in a browser, [how to run it](apps/frontend/README.md))
- `pnpm backend test` / `pnpm frontend test:ci` — unit tests
- `pnpm backend prisma:migrations:run` — create/apply migrations after schema changes

## Conventions

Deliberately sparse — this file grows as the team learns what it expects from generated code. Add rules here when you find yourself repeating the same review feedback.

### UI controls come from the kit

Need a control that isn't in `src/components/ui/`? Add it with `pnpm dlx shadcn@latest add <name>` — don't hand-roll one in a feature folder, even where a native input would do the job. One accessibility implementation to reason about beats a per-control judgement call.

The CLI puts `shadow-xs`/`shadow-sm` on inputs, textareas and cards. [`DESIGN.md`](DESIGN.md) keeps shadows for things that genuinely float — dialogs, dropdowns, toasts. Strip them.

It also adds its own `dark:` shades (`dark:bg-input/30`, `dark:aria-invalid:ring-destructive/40`…). Strip those too: `dark:` does not belong in `components/ui`, because the app has a light mode only ([`DESIGN.md`](DESIGN.md)), and `tokens.test.ts` fails on any `dark:` there.

Its focus rings are translucent (`ring-ring/50`, `ring-destructive/20`, `outline-ring/50`): 2.45 : 1 and less, under the 3 : 1 a focus indicator needs. Make them full colour (`ring-ring`, `ring-destructive`, `outline-ring`); `tokens.test.ts` fails on the translucent ones anywhere in `src`.

### Figma: components, not copies

Applies to everyone who draws in the [HobbyHub file](https://www.figma.com/design/dGYGqD8BjC1rYlbfjCpxWD/HobbyHub-design), person or agent. An _instance_ is a component dragged in from the Assets panel: it follows every later change of the component. _Detach_ cuts that link, so don't.

- **Look before you draw.** The page „Design system“ holds the components; what repeats across whole screens (band motif, breadcrumbs, date tile, „Uložit akci“, small rating stars, FAQ item, danger zone, ratings, statistics, a setting with a switch, the profile's cards) is in its section „Prvky stránek“. Windows are in „Okna“ (one component Okno, put the content into its slot) and „Okna: hotové skladby“, the parts of HobbyHub Plus (membership card, promoted event row, plan cards, buttons on the dark green, the crown) in „HobbyHub Plus a placené funkce“, the friendship request card, notification row and group request in „Skupiny, upozornění a lidé“. Place an instance; don't copy layers from another screen.
- **Missing something?** Add a variant or a property to the component that is closest. Make a new component once a second screen needs the element, and write in its description when to use it and what it is called in the code.
- **Colour, spacing, radius and text come from variables and text styles**, never typed in as a number.
- **A design that isn't approved yet belongs on the page „Návrhy“**, in a section named after its issue and its state; a redesign goes next to a copy of the current screen. Once approved, it replaces the screen on that screen's page, even before the code has it, and the green label of its „Popis obrazovky“ says so („#793 · čeká na kód“); take the label away with the code. What it replaced goes to the newest „Archiv“ page, never stays beside it. The signpost „Kde co najdeš“ at the top of „Návrhy“ lists both.
- **Building a screen:** find the component in [`DESIGN.md`](DESIGN.md) › HobbyHub components and in `src/components/` first and reuse the one it names; don't build a second one.

### Frontend code

ESLint warns on two things the code review of 30. 11. counted (#569, #593):

- A function or component over 100 lines (`max-lines-per-function`; tests are exempt). Split it by what it shows or what it decides, into a named component or a pure function in `lib/`, and test the pure part. New code adds no such warning; an old one is split when you change that file anyway, not as a drive-by in files you don't touch, which only makes merge conflicts for open PRs.
- More than one component in a file (`react/no-multi-comp`). One component per file; a second one gets its own file as soon as it grows or something else uses it.

The number of warnings may only go down: `--max-warnings` in the frontend's `lint:check` is today's count of all of them, so CI fails on one more. After splitting something, lower the number to what ESLint prints; don't raise it to get a PR through.

A screen belongs to its route. The route file in `src/routes/` holds the page and builds it from a feature's components, hooks and `lib/`, as `routes/skupiny.index.tsx` does; no `*Page.tsx` goes into `src/features/`. A page with its own test, or a frame several routes share, lives next to its route in a folder whose name starts with `-` (`routes/_ProtectedPages/-profil/ProfilePage.tsx`, `-sprava/AdminPage.tsx`): the router skips such folders, and a route file exports only `Route`, so a test would have nothing to import. The route imports from its own folder as `./-profil/ProfilePage`, not through `@/routes/`.

A feature's `components/` is split into folders by screen, as in `events` (`card`, `list`, `detail`, `management`, `form`, `rating`, `home`, `my`), `groups`, `auth`, `admin` and `premium`. A new component goes into the folder of the screen that shows it; one that several screens use goes where its closest relatives are (a card into `card`). Split a flat folder the same way once it gets hard to find things in, in a PR of its own, because moves conflict with every open PR. Only siblings import each other as `./X`; everything else goes through `@/`.

A comment says **why**, never what the spec says. Don't copy a Figma frame, an issue or a review number into a comment to explain the code: the PR and `git blame` already hold them, and the comment is wrong the day the spec changes. Keep a comment when the code can't show its reason: a constraint from outside (a browser quirk, an API limit), a bug the obvious version has, a rule whose source is [`DESIGN.md`](DESIGN.md) or an architecture decision record. An existing comment that only points to a frame or an issue goes when you change the line next to it. This holds for the backend too. The numbers already in comments may only go down: `pnpm comments:check` fails in CI on one more. After removing some, lower the limit in `scripts/check-comment-references.mjs`; don't raise it to get a PR through.

### The app is already running

Assume the dev servers are up. If something is listening on the app's ports, that is this application: use it. Don't start a second instance, don't restart it, don't run `pnpm dev`.

Don't reach for the browser to check your own work. Tests and type-checks are the evidence; open the running app when asked to, not on your own initiative.

### Screenshots in a PR

Screenshots go to the `screenshots` release, never into a branch or a commit: every `git clone` downloads all branches, release assets it does not. The command needs the PR's number, so open the PR first (a draft is fine), then run `pnpm screenshots <PR number> <files>` and paste what it prints into the description. It converts the pictures to WebP and uploads them as `pr-<number>--<name>.webp`. A name already in the release is refused: a new version of a picture (after a fix, before and after) gets a new name, so older comments keep showing what they showed; `--replace` changes the picture everywhere it is linked.

### One change, one PR

Before changing something for a PR or issue, check whether another open PR already changes the same thing: the same files, the same behaviour, the same DESIGN.md rule (`gh pr list --state open`, then `gh pr view <n> --json files`, or `git merge-tree` against its branch). If one does, build on it or leave the change to it, and say which PR covers it. Changing the same thing in two PRs means doing it twice and resolving it again in the merge conflict.

Before deciding something doesn't exist yet (a route, a component, another issue's work), `git fetch` and look at `origin/main` and the open PRs: the team merges fast.

### Parallel agents

Several agents may work at once. If a branch or the main checkout is in use by another agent, work in your own git worktree (`git worktree add ../team-3-<task> <branch>`). Never check out, stash, rebase or edit files in a tree someone else is using, not even for a review: read through `git show` and `git diff` against fetched refs instead.

### Architecture decisions

Why the code is done the way it is, in the whole application, is in [`docs/adr/`](docs/adr/README.md): the row locks of an event and a group, how notifications are delivered, what deleting an account does. Read the one that fits before you change that area, and add a record there when you decide between two approaches the next person would expect the other way, or when a fix to a race, to security or to personal data changes the rule for every later change.

### Issues: check against the sources

Implement and review an issue against all its sources, not only its text: the acceptance criteria, `BACKLOG.md` (B-xxx), `docs/` (user stories, `design-rozhodnuti.md`, sprint planning notes) and the Figma design with its „Popis obrazovky“ frames. Where they disagree, ask before choosing.

When a change meets an acceptance criterion, tick it in the issue and in the PR. Tick only what is really met; leave a criterion that needs another PR or a check in the running app unticked and say why. On Windows, write PR and issue bodies to a file as UTF-8 (`--body-file`); text piped through the console arrives as cp1250 and GitHub shows `�`.

A question for the PO is never posted by an agent on its own: draft it, a person approves the wording, then it goes to GitHub.

### Reviews

Before reviewing a PR, read the other reviewers' reviews and comments and leave out what they already raised.

A design PR may change DESIGN.md and Figma before the code: the code follows in its own issue once the PO approves the design. In such a PR a mismatch between DESIGN.md and the code is expected, not a finding.

A review finding is a claim, not an order:

- **Reviewer:** a finding that something is out of scope, wrong or missing names its source (acceptance criterion, BACKLOG.md, a PO decision, DESIGN.md, Figma) and says what goes wrong for the user. Check it in the context of the app as it is now, not only against the issue text: the issue may have been written by someone else, the behaviour may have changed since, and the text is not always current in every detail. "Not in the issue" alone is not a finding.
- **Assignee:** before applying a finding, check it against the same sources and the app. If it would remove or change something the issue, the PO, DESIGN.md or the current app relies on, don't apply it: answer in the PR with the source and let the reviewer reply. Applying a wrong finding blindly is a bug too.
- After applying a finding, re-check the acceptance criteria it touches, not only the tests.

Answer a review with a PR comment, not only by editing the PR description: a comment notifies the reviewer and stays in the timeline. Keep it short, one line per point with the commit that fixes it, and re-request the review.
