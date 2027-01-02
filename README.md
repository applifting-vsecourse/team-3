# HobbyHub

HobbyHub helps people find others for their hobbies: organizers post an event (a match, a hike, a board-game night) with how many people are still missing, and anyone nearby can find it on a list or map and sign up.

**Live (staging):** https://team-3.vsepractical.applifting.dev — deployed automatically from `main`; demo accounts are under [Seeded users](#seeded-users).

**Project docs** (user stories, planning notes, design decisions): [docs/](docs/README.md)

**Stack:** React + Vite + TanStack Router/Query + Tailwind/shadcn (frontend) · NestJS + Prisma + PostgreSQL + BetterAuth (backend) · pnpm workspaces. Built on the [4IT580](https://4it580.vse.cz) full-stack starter template.

## Team

| Name                 | GitHub                                           |
| -------------------- | ------------------------------------------------ |
| Veronika Seyfriedová | [@seyvv](https://github.com/seyvv)               |
| Martin Bartoň        | [@BarrySagBrig](https://github.com/BarrySagBrig) |
| Eliška Hřebíčková    | [@hree01](https://github.com/hree01)             |
| Adéla Mitrová        | [@adela111](https://github.com/adela111)         |

## How we work

- **Every change goes through a branch and a pull request** — nobody pushes to `main`. Branch from `main` and name the branch `<type>/<issue>-<slug>`, where the type is `feat`, `fix`, `polish` or `docs` and the issue number is there when the change has an issue (`feat/39-detail-akce`, `fix/address-czech-only`). `main` is protected by a ruleset: no direct pushes or force pushes.
- **Every PR needs an approval from a teammate** before it is merged, and CI (`pnpm check-all` and the main-flow test, #467) has to pass. The author doesn't approve their own PR.
- Before merging, run the agent review in Claude Code: `/review-branch` (or `/review-branch <PR number>`). It checks the branch against `main`, [AGENTS.md](AGENTS.md) and the story, and doesn't change code. The prompt is in [.claude/commands/review-branch.md](.claude/commands/review-branch.md).
- The PR description follows the [template](.github/pull_request_template.md) and links the story or issue with `Refs #<number>`, not `Closes` — the PO closes the issue after accepting it on staging. A PR without an issue says in one sentence why it is needed. (Applies to every PR after #171.)
- Merged to `main` = deployed to staging.
- What "ready" and "done" mean: [Definition of Ready & Done](docs/definition-of-ready-a-done.md).

## Prerequisites

- Node.js 24.22.1 or newer on the 24 line — [`.nvmrc`](.nvmrc) pins 24.22.2. Older versions have the Brotli decoder hole CVE-2026-111497, so check `node -v` and update if needed. With nvm or fnm, `nvm install` picks the version up from anywhere in the repo (they search parent directories), and every `package.json` declares the range too, so pnpm warns if you are outside it.
- pnpm — `corepack enable` picks the version from `package.json`
- Docker (for the database)

## Quick start

```shell
pnpm install
pnpm dev
```

`pnpm dev` does everything: creates `.env` files from examples, starts Postgres in Docker, applies migrations, seeds demo data, and runs both dev servers.

| What               | Where                                                |
| ------------------ | ---------------------------------------------------- |
| Frontend           | http://localhost:3050                                |
| API                | http://localhost:4050/api                            |
| API docs (Swagger) | http://localhost:4050/api/docs                       |
| Auth API docs      | http://localhost:4050/api/auth/reference             |
| DB browser         | `pnpm backend prisma:studio` → http://localhost:5555 |

The ports are deliberately odd — 3050, 4050, and Postgres on 5433 rather than the usual 3000, 4000 and 5432 — so the stack doesn't fight whatever else you have running. They're pinned rather than auto-incremented: the API only accepts requests from the frontend's exact origin, so a port that silently moved would surface as an unexplained CORS error.

### Seeded users

The seed loads the HobbyHub test data from issue #47 ([`demo-data.ts`](apps/backend/src/scripts/seed/data/demo-data.ts)): the activity and locality catalog, 41 users, 10 groups and 59 upcoming events in Prague, plus 4 past events with ratings ([`rating-data.ts`](apps/backend/src/scripts/seed/data/rating-data.ts), #180), so profiles have averages to show: Petra as an organizer, Jakub as a participant. On top of that, a community of 133 users with events and groups all over Czechia ([`community-data.ts`](apps/backend/src/scripts/seed/data/community-data.ts), #150), and since #181: at least two events of every common activity (running, hiking, volleyball, badminton, football, floorball, yoga, board games, table tennis, swimming) in Prague and each of the 12 regional cities ([`regional-data.ts`](apps/backend/src/scripts/seed/data/regional-data.ts)), upcoming public and members-only events of every active group ([`group-events-data.ts`](apps/backend/src/scripts/seed/data/group-events-data.ts)) and 104 more past events with ratings ([`past-data.ts`](apps/backend/src/scripts/seed/data/past-data.ts)). For Sprint Review 5 (#460, [`showcase-data.ts`](apps/backend/src/scripts/seed/data/showcase-data.ts)): 15 more people in Brno, Ostrava, Plzeň, Olomouc and Liberec who share interests with their neighbours (so Najdi parťáka has a deck there too), 4 groups and 13 upcoming events there and in Prague, 6 past events there with ratings both ways, 16 friendships and 17 in-app notifications of the demo accounts. In all about 540 events, 420 of them upcoming. Event dates are relative to the moment of seeding. The same data is seeded on staging.

#### Test data versions (#181)

The test data have a version: `SEED_DATA_VERSION` in [`seed-content.ts`](apps/backend/src/scripts/seed/seed/seed-content.ts), and the version a database holds is in the `seed_state` table. When the two differ, the seed replaces the data; when they match, it leaves them alone, so restarts never move the dates.

**To release new test data:** change the files in `apps/backend/src/scripts/seed/data/`, raise `SEED_DATA_VERSION` by one in the same PR, merge. Staging replaces its data on the next container start, with nobody touching the database. Locally, the next `pnpm dev` or `pnpm backend seed` does the same.

**The data age.** Dates are relative to the moment of seeding and stay put until the next version, so within a few days the first events are in the past: a city and activity that had exactly two events may soon have one, and it may be full. The tests check the guarantees (#181: at least two events of every common activity in every regional city, never only full ones) at the moment of seeding, not a week later. **To refresh staging, e.g. the day before a Sprint Review, raise `SEED_DATA_VERSION` alone in a PR** — a new version with the same data gives fresh dates.

What a new version replaces: only the events, groups, friendships and notifications the previous seed inserted (their ids are stored in `seed_state`), with their participations, memberships and ratings; a friendship a tester made between two seed accounts stays, and the seed then leaves that pair out. The seed accounts' profiles (name, bio, home locality, interests, verified e-mail, shown in Najdi parťáka) go back to what the data say, and so do their passwords: an account whose password a tester changed gets the demo password back and its sessions end (#229). What stays: everything testers created, also under demo accounts (QA on staging signs in as Petra or Tomáš), the catalog and the superadmin. Testers' requests to join seed events and their memberships in seed groups go with those events and groups; an event a tester created in a seed group stays, detached from the group. The seed log says how many events and groups it removed and how many events of seed accounts it kept. Data seeded before #181 have no stored ids, so for that one change the seed recognises them by their content (organizer and title, group name and locality). **If a tester changed a demo account's password on staging**, "Forgot password" doesn't help there: in production the backend log gets only a static event without the e-mail's data, so no reset link either (N-6, #51), and the simulated inbox keeps verification e-mails only. Instead, raise `SEED_DATA_VERSION` alone in a PR, as for fresh dates: on the next start every seed account is back on the demo password. Until then, sign in as another demo account. Locally the reset link is still in the backend log.

Demo accounts for walking through the app (all demo accounts share one password). Locally the password is `hobbyhub-demo-2026` (`DEMO_PASSWORD` in `demo-data.ts`). On staging it is different: it comes from the GitHub secret `SEED_DEMO_PASSWORD` and the team shares it privately, never in the repo, an issue or a PR (N-3 in the security audit, #172). Staging accounts still on the repo password get the new one on the next start, and their sessions end.

| Role                        | Name           | Email                        | Password                                                                       |
| --------------------------- | -------------- | ---------------------------- | ------------------------------------------------------------------------------ |
| Seeker (looking for events) | Jakub Král     | `jakub.kral@example.com`     | demo password                                                                  |
| Organizer                   | Petra Nováková | `petra.novakova@example.com` | demo password                                                                  |
| Group admin                 | Tomáš Dvořák   | `tomas.dvorak@example.com`   | demo password                                                                  |
| Unverified email            | Eva Malá       | `eva.mala@example.com`       | demo password                                                                  |
| Outside Prague (Brno)       | Marek Holub    | `marek.holub@example.com`    | demo password                                                                  |
| Superadmin (`role = admin`) | –              | `SUPERADMIN_EMAIL` from env  | locally `SUPERADMIN_PASSWORD` from env; on staging set with „Zapomenuté heslo“ |

What the demo accounts have for Sprint Review 5 (#460):

- **Jakub:** friends with Petra, Tomáš and two more; a friend request waiting for him (David Pospíšil, first in Najdi parťáka with „Posílá ti žádost“) and one he sent (Petr Holub). Notifications: unread „žádost schválena“ for Petra's board games and the friend request; read ones about a changed date, a group announcement and an accepted request.
- **Petra:** besides her events from #47, two more in 12 and 15 days: „Deskovkový večer v Liberálu“ (approval, Simona Urbanová's request waiting) and „Běh Stromovkou pro začátečníky“ (missing people to the minimum). Notifications: unread request, new participant and friend request (Lucie Svobodová); read ones about a participant who left and friendships.
- **Tomáš:** friends with Petra and Jakub; unread request to join „Florbal Praha 9 – pokročilí“ from Jakub, a read one for badminton.
- **Marek (Brno) and the others outside Prague:** groups, upcoming and past rated events in their cities, friends there; sign in as one to see Najdi parťáka and events outside Prague.

What the demo accounts have for the final presentation ([`presentation-data.ts`](apps/backend/src/scripts/seed/data/presentation-data.ts)):

- **Petra (Plus):** paid 10 days before the seed, lasts a month. „Deskovkový večer v Liberálu“ is topped and „Pohodové deskovky v Holešovicích“ promoted (Jakub sees it on his home page), both for 3 days from the seed; „Běh Stromovkou pro začátečníky“ misses 3 people; „Večerní běh Letnou s čelovkou“ (tomorrow, missing one person) had a topping that is over. She still has toppings and one promotion left to use live. „Volejbal na Letné – smíšené týmy“ (8 days before the seed) has 7 people to rate; „Deskovkový večer v Liberálu“ has a message from her and „Volejbal Praha 7 – po práci“ an announcement. Nine past events of her own or her group, all but one of which reached the minimum, and three cancelled ones with different reasons. Over 50 notifications.
- **Tomáš (Free):** „Futsal na Podvinném mlýně“ in 3 days is missing 2 people, to show promoting it. Seven past events and two cancelled ones.
- **Jakub:** first of three waiting for a place at Petra's full „Badminton v Holešovicích – čtyřhra“ in 8 days; to free one, remove a participant as Petra. Saved events: upcoming, past and cancelled.
- **Superadmin:** 4 things with waiting reports (an event, a person, a group, a rating), and 2 closed: a dismissed one and a deleted rating.

A new version also puts Petra's Plus and Tomáš's Free back, whatever testers bought for them meanwhile.

Locally the superadmin is `admin@example.com` / `adminpassword26` (from `apps/backend/.env.example`; passwords need 10 characters with a letter and a digit, B-010). A database seeded before that keeps `adminpassword`. On staging (`NODE_ENV=production`) only the GitHub variable `SUPERADMIN_EMAIL` goes into the image (`deploy.yml`, #308); no password nor its hash (review #380). The seed creates the account with a verified e-mail and a random password that it keeps nowhere and never logs; the superadmin then sets a password with „Zapomenuté heslo“ on `/login`. That needs real e-mail (SMTP or Resend): with the simulated inbox the seed doesn't create the superadmin and logs why. An existing account with that e-mail, a regular one too, is never promoted and keeps its password, and an existing superadmin keeps its password on every later start. The prepared demo cases (an approval event with one free spot, events missing one person, pending group requests) are described in the header of `demo-data.ts`.

Only a verified e-mail signs in (#236). Eva therefore can't sign in: e-mail and password show „Ověř si e-mail“ with „Poslat odkaz znovu“ instead, the screen a new user sees after signing up (sign-up doesn't sign in). Once she opens the link she is verified and can sign in; a new version of the test data sets her back to unverified and ends her sessions. Google sign-in isn't affected: Google has verified the address.

Verification/reset emails are printed to the backend terminal (console mailer) unless you configure Resend or SMTP in `apps/backend/.env`. With the simulated inbox on (staging), „Ověř si e-mail“ also offers „Otevřít e-mail (simulace)“: on a click it asks `POST /api/simulated-inbox` with the e-mail and password just typed, as there is no session yet. It answers only for an unverified account with the right password (anything else looks like an empty inbox), at most 20 times per address and 100 times per IP in 10 minutes, and is 404 wherever e-mails really go out. Jest can't load BetterAuth (ESM-only), so after a BetterAuth upgrade or an auth config change run `pnpm backend auth:check-email-verification`: it runs our config on BetterAuth's memory adapter and checks that sign-up makes no session, an unverified sign-in is 403 `EMAIL_NOT_VERIFIED` and a verified one signs in.

## Everyday commands

```shell
pnpm check-all                     # lint + type-check + tests + builds (CI runs this, check:main-flow and test:e2e)
pnpm backend check:main-flow       # main flow through the API on a real database (#467); only with DATABASE_URL of a throwaway DB, after pnpm backend migrate
pnpm backend test                  # backend unit tests (jest)
pnpm frontend test:ci              # frontend component tests (vitest)
pnpm frontend test:e2e             # main flow in a browser; only with E2E_DATABASE_URL of a throwaway DB (apps/frontend/README.md)
pnpm backend prisma:migrations:run # create + apply a migration after schema changes
pnpm backend prisma:studio         # browse/edit the database
pnpm backend seed                  # add missing accounts, replace test data of an older version
pnpm dev:down                      # stop the database container
```

## Deployment

The whole app ships as one Docker Compose stack — Postgres, the backend, and the frontend (built to static files, served by nginx). See [`docker-compose.yml`](docker-compose.yml).

```shell
cp .env.example .env     # then edit: secrets, and the public URLs
docker compose up --build
```

On **Coolify** (Hetzner): create a Docker Compose resource pointing at this repo, set the variables from `.env.example` in the resource's environment, and assign domains to the `frontend` and `backend` services. Coolify's proxy handles TLS, so the published host ports only matter for local runs.

Worth knowing:

- **You set exactly two URLs**, `BACKEND_URL` and `FRONTEND_URL`. The backend uses them for CORS, BetterAuth trusted origins and password-reset links; the frontend's API URL is derived from `BACKEND_URL`, and its `VITE_PUBLIC_URL` (the absolute `og:image` of link previews, #475) from `FRONTEND_URL`. Point them at the real domains or the backend rejects the browser.
- **The frontend bakes its API URL in at build time** (`VITE_*` are build args, not runtime env), so changing `BACKEND_URL` needs a rebuild, not just a restart.
- **Link previews** (#475): `index.html` carries static Open Graph tags with `public/og-hobbyhub.png` (redraw it with `apps/frontend/scripts/og-image/render.sh`). On an invite link `/pozvanka/{code}`, nginx sends link-preview crawlers (WhatsApp, Messenger, iMessage, X…, recognised by User-Agent) with a 302 to `GET /api/invites/{code}/preview`, which only works where the backend is under `/api` on the frontend's origin, as on staging. Check with `curl -I -A "WhatsApp/2.23.20.0 A" https://…/pozvanka/{code}` (302) and `curl -A "facebookexternalhit/1.1" https://…/api/invites/{code}/preview` (the tags), then Meta's Sharing Debugger.
- **The container migrates and seeds on every start** — it runs `prisma migrate deploy`, then the seed, then the app. The seed is repeatable: it syncs the activity/locality catalog, creates the superadmin and demo accounts only if they are missing (and finishes one an earlier seed left half-created, recognised by having no username and the seed's password), and replaces the test data only when their version changes (see [Test data versions](#test-data-versions-181)), so a redeploy never duplicates or moves them. With `NODE_ENV=production` the demo data needs `SEED_DEMO_DATA=true`, which `apps/backend/Dockerfile.deploy` sets for staging, and a `SEED_DEMO_PASSWORD` other than the one in the repo (the GitHub secret, passed in by `deploy.yml`); without it the seed logs why and skips the demo data. `SEED_DEMO_DATA=false` skips the demo data anywhere (the catalog is always seeded). **Before real production, delete `SEED_DEMO_DATA=true`, `SIMULATED_INBOX=true` and `API_DOCS=true` from that file:** the simulated inbox lets anyone verify any address, and the API docs describe every endpoint and its parameters to anyone who opens them. If the superadmin can't be created (locally check `SUPERADMIN_EMAIL` and a `SUPERADMIN_PASSWORD` of at least 10 characters with a letter and a digit; on staging `SUPERADMIN_EMAIL` and real e-mail), the seed logs why and carries on with the demo data. Any other failed seed is logged and the app starts anyway.
- **API docs are off in production unless switched on.** With `NODE_ENV=production`, Swagger (`/api/docs`) and BetterAuth's reference page (`/api/auth/reference`) return 404 unless `API_DOCS=true`. The team decided to keep them on for staging (#229), so `apps/backend/Dockerfile.deploy` sets it. Real production should not: the docs map every endpoint and its parameters for anyone probing the API, and BetterAuth's reference page loads an unpinned script from a CDN (N-9).
- **Without an e-mail service, production logs no e-mail data.** `ConsoleMailerAdapter` writes whole e-mails, links included, to the log in development only; with `NODE_ENV=production` it writes only the static event `email_console_transport`, without the recipient, subject or links (#229, #51). On staging the verification link is in the simulated inbox (on „Ověř si e-mail“ after sign-up or a refused sign-in); a password-reset link is nowhere, so test password reset locally, and get a demo account's password back as described in [Test data versions](#test-data-versions-181).

## Database backup and restore

Run [the backup script](scripts/database-backup.sh) on a Linux host that can reach
PostgreSQL and has the matching PostgreSQL client tools (currently version 17).
Set `PGHOST`, `PGPORT`, `PGUSER` and `PGDATABASE` for the connection and use a
protected password file (see `PGPASSFILE`). Run the backup with a role that can
read the whole database.

```shell
PGDATABASE=hobbyhub bash scripts/database-backup.sh backup "/protected/backups/hobbyhub-$(date -u +%Y%m%dT%H%M%SZ).dump"
```

Schedule this command on the database host and store the resulting archive in
protected storage outside the database host. The dump contains user data. A
failed backup leaves no final archive, and a previous backup with the same name
cannot be replaced.

For a restore drill, create an empty database owned by the application role.
Set the connection variables for that database and run:

```shell
PGDATABASE=hobbyhub_restore bash scripts/database-backup.sh restore /protected/backups/hobbyhub-YYYYMMDDTHHMMSSZ.dump
```

The restore imports into the selected database as one transaction and uses the
connecting role as the owner. Check that the restored database contains the
expected schema and records before directing an application instance to it.
Keep the original database until the restored instance has been verified.

## When something goes wrong

| Symptom                                                  | Cause / fix                                                                                                                                                                                                                       |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm dev` fails immediately, Docker errors              | Docker Desktop isn't running. Start it and retry.                                                                                                                                                                                 |
| `Port 3050 is already in use`                            | Another app has it. Stop it — the port is pinned on purpose, because the API only accepts requests from `http://localhost:3050`.                                                                                                  |
| Page loads but login fails, console shows a CORS error   | The frontend is on a different port than the API expects. See above.                                                                                                                                                              |
| `EADDRINUSE :::4050`                                     | An old backend is still running: `lsof -i :4050` then kill the process.                                                                                                                                                           |
| Prisma: "column does not exist" after editing the schema | You changed `schema.prisma` without migrating: `pnpm backend prisma:migrations:run`.                                                                                                                                              |
| Want the demo data back / a clean database               | `pnpm backend db:reset` — it replays the migrations and re-runs the seed with fresh dates. (Plain `pnpm backend seed` only replaces the test data when their version changed, see [Test data versions](#test-data-versions-181).) |
| A commit is blocked by lint or formatting                | The pre-commit hook auto-fixes what it can; fix the rest, or `git commit --no-verify` to bypass it once.                                                                                                                          |
| Browser shows a red error overlay while typing           | That's the type/lint checker, not a crash. Read the message — the app is still running.                                                                                                                                           |

## Layout

```
apps/backend/   NestJS — src/modules (features), src/core, src/shared; prisma/ (schema, migrations)
apps/frontend/  React — src/routes (pages), src/features (feature folders), src/components (UI kit)
```

Working conventions for AI-assisted development: [`AGENTS.md`](AGENTS.md) (Claude Code reads it through `CLAUDE.md`). UI rules every screen must follow: [`DESIGN.md`](DESIGN.md).
