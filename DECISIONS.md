# Decisions

Choices made without asking, newest last.

## Setup

- **Repo source.** No Devvit template existed on this PC, so the repo was made by cloning
  `github.com/reddit/devvit-template-react` (the official React template) into
  `C:\Users\amrog\source\oddjobsdaily`. The template's git history was dropped and a fresh
  `git init` was done so `origin` can be the private `oddjobsdaily` repo.
- **App name.** `devvit.json` and `package.json` use `oddjobsdaily`. If that name is taken on
  developers.reddit.com, change `name` in `devvit.json` to the name Reddit gives you.
- **AGENTS.md mentions tRPC, the template does not use it.** The template ships plain Hono
  routes and no `trpc.ts`. We keep plain Hono routes as instructed.
- **AGENTS.md command names are out of date.** The real scripts are `npm run test:types`,
  `npm run lint`, `npm run test:unit`, `npm run build`.
- **Lint script quoting.** `eslint 'src/**/*.{ts,tsx}'` became `eslint "src/**/*.{ts,tsx}"`
  because single quotes are not stripped by the Windows shell npm uses.
- **Explicit `.ts` import extensions inside `src/shared`.** Unit tests run with Node's type
  stripping, which needs real file extensions. `tools/tsconfig.base.json` therefore sets
  `allowImportingTsExtensions` and `emitDeclarationOnly` (tsc is only used for type checks;
  Vite does the real build).
- **Tests get their own tsconfig.** `tools/tsconfig.test.json` covers `src/shared/**/*.test.ts`
  with Node types, so non-test shared code stays free of Node globals.
- **`src/shared/api.ts` (template counter types) removed** in Step 1; `src/shared/types.ts`
  replaces it.
