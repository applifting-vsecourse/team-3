# 4IT580: Frontend

This app was created using [Vite](https://vitejs.dev/).

It's part of an Applifting educational template that is **free for public use** (see the [LICENSE](../../LICENSE.txt)). Patterns here — data fetching with [ky](https://github.com/sindresorhus/ky), [TanStack Query](https://tanstack.com/query) `queryOptions` + query-key factories, [zod](https://zod.dev/) schemas at the network boundary — follow the [Applifting Frontend Playbook](https://applifting.github.io/frontend-playbook/), kept deliberately small (no codegen, no generated API client) so the moving parts are easy to read.

## Local Installation

Run `pnpm install` in root folder of the monorepo:

```bash
cd ..
pnpm install
cd frontend
```

## Available Scripts

In the project directory, you can run:

### `pnpm dev`

Runs the app in the development mode.\ Open [http://localhost:3050](http://localhost:3050) to view it in the browser.

The page will reload if you make edits.\ You will also see any lint errors in the console.

### `pnpm test`

Launches the test runner in the interactive watch mode.

### `pnpm test:e2e`

The main flow in a real browser ([Playwright](https://playwright.dev/)), on a desktop and a phone: sign-up → the verification e-mail → a new event → someone else signs up from its detail and joins → the organizer sees them. CI runs it on every PR.

It builds both apps and runs them on ports 3150 and 4150, so it doesn't touch running dev servers. It needs a throwaway database and refuses to start without one:

```bash
pnpm frontend exec playwright install chromium-headless-shell   # once, and again after a Playwright update
docker run -d --rm --name hobbyhub-e2e -p 55432:5432 -e POSTGRES_PASSWORD=e2e postgres:17-alpine
E2E_DATABASE_URL=postgresql://postgres:e2e@localhost:55432/postgres pnpm frontend test:e2e
docker stop hobbyhub-e2e
```

In PowerShell set the variable first: `$env:E2E_DATABASE_URL = "postgresql://postgres:e2e@localhost:55432/postgres"`, then `pnpm frontend test:e2e`.

When it fails, `playwright show-trace` on the `trace.zip` from `test-results/` replays it step by step; in CI it is the run's artifact `playwright-trace`.

### `pnpm build`

Builds the app for production to the `build` folder.\ It correctly bundles React in production mode and optimizes the build for the best performance.

The build is minified and the filenames include the hashes.\ Your app is ready to be deployed!

## Edit ENV Variables

Copy [`./.env.example`](./.env.example) to `./.env` (or let `pnpm dev` do it for you).

Any variable defined in `.env.local` has priority over `.env`.

`VITE_PUBLIC_URL` is the app's own origin: Vite puts it into `index.html` for the absolute `og:image` of link previews (#475). Without it, the build uses `http://localhost:3050`; `deploy.yml` sets it to the staging URL.

Any custom ENV variable that should be accessible in frontend needs an `VITE_` prefix (this is for security).

More about [ENV variables in Vite documentation](https://vitejs.dev/guide/env-and-mode)
