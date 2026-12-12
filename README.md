# Open Agent Toolkit (OAT)

Open Agent Toolkit is an open-source toolkit for portable, provider-agnostic agent tooling and workflows.

It helps you:

- define canonical agent assets once
- sync those assets across providers
- keep nested project `AGENTS.md` and `CLAUDE.md` files aligned with pointer, symlink, or hard-copy strategies
- use provider-agnostic CLI utilities and skills
- optionally run tracked, human-in-the-loop project workflows on top

## Capability Layers

```mermaid
flowchart TD
  BASE["Provider Sync\ncanonical assets, drift, provider views"] --> TOOLS["CLI Utilities and Skills\nbootstrap, packs, docs tooling, diagnostics"]
  TOOLS --> FLOW["Optional Workflows\ntracked projects, reviews, PR flow"]
```

You can adopt any layer independently.

## Quick Start

```bash
pnpm install
pnpm run cli -- help
pnpm run cli -- init --scope project
pnpm run cli -- status --scope all
```

Useful next commands:

- `pnpm run cli -- sync --scope all`
- `pnpm run cli -- instructions validate --strategy symlink`
- `pnpm run cli -- tools install`
- `pnpm run cli -- docs init --app-name my-docs`
- `pnpm run cli -- config describe`
- `pnpm run cli -- config dump --json`
- `pnpm run cli -- project status --json`
- `pnpm run cli -- project list --json`
- `pnpm run cli -- project validate-plan --project-path <path>`

For local repo development:

- `pnpm build`
- `pnpm build:docs`
- `pnpm lint`
- `pnpm type-check`
- `pnpm test`

`pnpm worktree:validate` runs package builds, lint, type checks, formatting and
all workspace tests, and requires a clean tree before and after. It does not
build the docs site. Run `pnpm build:docs` separately for docs verification; CI
also runs release and skill-version checks beyond the local worktree gate.
The docs test task depends on upstream package builds without scheduling its
own production build, whose prebuild regenerates assets used by CLI tests.

CI and the path-scoped Release Dry Run validate ready PRs targeting `main`,
including the `ready_for_review` transition. Draft PRs skip those jobs. Main
pushes still run CI, and Release Dry Run can still be started manually. Run the
full local checks before handoff. New CI verification cancels earlier CI runs for
the same ready PR. Draft events and main pushes use isolated groups; existing
release workflow concurrency is unchanged.

## Docs

Full documentation lives on the docs site:

- [Docs Home](https://voxmedia.github.io/open-agent-toolkit/)
- [Start Here](https://voxmedia.github.io/open-agent-toolkit/quickstart)
- [Provider Sync](https://voxmedia.github.io/open-agent-toolkit/provider-sync)
- [Instruction Sync](https://voxmedia.github.io/open-agent-toolkit/provider-sync/instruction-sync)
- [Agentic Workflows](https://voxmedia.github.io/open-agent-toolkit/workflows)
- [Docs Tooling](https://voxmedia.github.io/open-agent-toolkit/docs-tooling)
- [CLI Utilities](https://voxmedia.github.io/open-agent-toolkit/cli-utilities)
- [Reference](https://voxmedia.github.io/open-agent-toolkit/reference)
- [Contributing](https://voxmedia.github.io/open-agent-toolkit/contributing)

## Repo Layout

- `packages/cli` - OAT CLI for provider sync, docs tooling, project utilities, and diagnostics
- `packages/control-plane` - read-only project-state library used by the CLI for structured OAT project status, listing, and recommendation data
- `packages/docs-config` - config helpers for OAT-powered Fumadocs apps
- `packages/docs-theme` - shared React components for OAT-powered Fumadocs apps
- `packages/docs-transforms` - remark plugins and transform bundle for OAT-powered Fumadocs apps
- `apps/oat-docs` - the OAT docs site
- `.agents/skills` - bundled OAT skills
- `.oat` - OAT templates, project artifacts, repo reference, and sync state

## Packages

- [`@open-agent-toolkit/cli`](./packages/cli/README.md)
- [`@open-agent-toolkit/control-plane`](./packages/control-plane/README.md)
- [`@open-agent-toolkit/docs-config`](./packages/docs-config/README.md)
- [`@open-agent-toolkit/docs-theme`](./packages/docs-theme/README.md)
- [`@open-agent-toolkit/docs-transforms`](./packages/docs-transforms/README.md)

### Release candidate verification

Run manual releases from `main` with an existing tag such as `v0.1.21`.
Deploy Docs also requires `main`, including for manual runs. Pushes to `main`
retain automatic tagging for lockstep version changes.

Release checks out the workflow's own revision beside the tagged source, so
older tags can use the current release helpers. Before installing dependencies,
it verifies that the tag points to the checked-out commit, the commit is on
`origin/main`, and all five package versions match. Checks, type checks, tests
and the docs build run on the candidate's `.nvmrc` baseline with forced Turbo
execution. The Node 24 publish job checks out the validated SHA, rebuilds and
validates the archives, then repacks each package in dependency order. Retries
skip versions already on npm. Only an explicit npm `E404` permits a new publish
attempt. Other registry errors stop the run.

Run `pnpm type-check` for the dedicated [release helper configuration](tools/release/workflow/tsconfig.json).
On Node 24, run `pnpm release:test-workflow` for the offline Git and package
manager tests. Release Dry Run runs them before dependency installation. PR
checks do not exercise OIDC or replace validation of the tagged commit.

### CLI test worker budget

`pnpm test` runs every workspace suite. Its private root command defaults
`VITEST_MAX_WORKERS` to `2`, and the qualified CLI test task alone declares that
environment input. Other packages retain their existing worker selection. This
bounds concurrent subprocess and filesystem work on many-core developer hosts;
it preserves every test, assertion and timeout. Set the variable explicitly when
measuring another CLI budget. Turbo hashes the selected value for CLI test reuse.

The budget reduces competing subprocess and filesystem work on many-core hosts.
It does not promise a hosted speedup; measure the complete workload when changing
it, and preserve the suite's existing timeout and failure protections.
