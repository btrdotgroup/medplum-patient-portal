# 0028. Checks on every pull request

Status: Accepted
Date: 2026-12-14

## Context

- Nothing on GitHub checks a pull request ([#138](https://github.com/jalantechnologies/medplum-patient-portal/issues/138)). The pre-commit hook checks the formatting and lint of the staged files on the author's machine. The type check, the tests and the build run only when someone runs them by hand, so a pull request whose tests fail, or whose build breaks, can merge.
- Better's template checks its pull requests with `.github/workflows/ci.yml`. It checks every pull request that is not a draft, cancels a run when a new commit arrives, and pins each action to a full commit SHA, apart from `upload-artifact` and `download-artifact`. It also has jobs for its backend, documentation-only detection, an AI code review, SonarQube with coverage, and Trivy and Checkov scans. Its `.github/dependabot.yml` updates the GitHub Actions every week, in one group, with at most two pull requests open.
- A tag such as `v7` can be moved to other code; a full commit SHA cannot. Dependabot raises no security alert for an action pinned to a SHA: "For GitHub Actions, alerts are only generated for actions that use semantic versioning, not SHA versioning" ([Dependabot alerts](https://docs.github.com/en/code-security/concepts/supply-chain-security/dependabot-alerts)). Dependabot's version updates do move SHA pins, as the template's own updates show. They wait 3 days after a release by default, which zizmor, a linter for workflows, flags as shorter than the 7 it recommends; security updates never wait ([Dependabot options reference](https://docs.github.com/en/code-security/reference/supply-chain-security/dependabot-options-reference)).
- A workflow that a pull request from a fork starts through `pull_request` gets a read-only token and no secrets. Through `pull_request_target`, it runs with the base repository's token and secrets ([Events that trigger workflows](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#pull_request)).

## Decision

- **One workflow, `checks`.** `.github/workflows/checks.yml` runs on every pull request, drafts included, when it is opened, gets new commits or is reopened, and on every push to `main`. Three jobs run in parallel, each on the Node.js version in `.nvmrc` after `npm ci`:
  - `lint`: oxlint, Prettier's check and remark
  - `test`: the Vitest tests
  - `build`: the type check and the production build
- **Nothing to leak.** The token can only read the repository, the checkout keeps no credentials, the workflow reads no secret, and pull requests start it through `pull_request` only. So a pull request from a fork runs it safely. Each action is pinned to a full commit SHA.
- **One run per pull request.** A new commit on a pull request cancels its run still in progress. Each push to `main` gets a run of its own, which a later push never cancels, so every commit on `main` shows whether it passes.
- **`main` takes only checked changes.** A ruleset on `main` requires `lint`, `test` and `build`, each reported by GitHub Actions, before a pull request merges. It also requires the branch to be up to date with `main`, so the checks have run on what `main` becomes, and refuses force pushes and deleting `main`, as GitHub's rules do by default ([Available rules for rulesets](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets#require-status-checks-to-pass-before-merging)). No one can bypass it.
- **Dependabot.** Security updates are on in the repository's settings, so Dependabot opens a pull request for each alert it can fix. Pinned actions get no alerts, so `.github/dependabot.yml` keeps the template's weekly update of the actions, in one group, with at most two pull requests open, and Dependabot's default wait of 3 days after a release. npm packages get security updates only.

Where this departs from the template's workflow:

| Template                                                                                                     | This app                                                | Why                                                                                                                                                                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ci.yml`, workflow `ci`, Dependabot group `gha-all`                                                          | `checks.yml`, workflow `checks`, group `github-actions` | No abbreviations or shorthand (`AGENTS.md`)                                                                                                                                                                                                                                           |
| The Node.js version written in the workflow                                                                  | `node-version-file: .nvmrc`                             | `.nvmrc` sets the version for people and for the checks alike ([0006](0006-recommended-setup-with-default-settings.md))                                                                                                                                                               |
| The checkout keeps the token                                                                                 | `persist-credentials: false`                            | No step runs a git command after the checkout, so no token needs to stay on disk                                                                                                                                                                                                      |
| Runs on every pull request                                                                                   | Also runs on every push to `main`                       | `main` shows after each merge whether it still passes                                                                                                                                                                                                                                 |
| Skips drafts, and checks a pull request when it is marked ready for review                                   | Checks drafts too                                       | GitHub reports a skipped job as passed, even a required one ([Status checks](https://docs.github.com/en/pull-requests/reference/status-checks)), so a draft just marked ready for review would show three passes until its new run starts. Checks cost nothing on a public repository |
| `pull-requests: write` and `id-token: write`                                                                 | `contents: read` only                                   | No job comments on a pull request or signs in to a cloud                                                                                                                                                                                                                              |
| Jobs for the backend, an AI code review, SonarQube, and the Trivy and Checkov scans                          | None                                                    | The app has no backend or infrastructure code. The AI review needs an account and its secret, and SonarQube a project on Better's server; each can come in its own change                                                                                                             |
| Documentation-only detection, which skips the tests, SonarQube and the scans when only documentation changes | None                                                    | The three checks take a few minutes, so skipping them saves little, and every pull request gets the same checks                                                                                                                                                                       |

## Consequences

- A pull request shows the three checks, and one that fails a check cannot merge. Nobody, administrators included, merges past a failing check; a broken check is fixed in its own pull request.
- A pull request that falls behind `main` is brought up to date before it merges, which runs its checks again.
- A pull request runs the workflow as that pull request changes it, so a change to `.github/workflows/` is read closely in review.
- A pull request opened before the workflow reached `main` gets its checks on its next push.
- oxlint reports most problems as warnings and still exits with success, its default. A warning shows in the job's log without failing the check.
- The tests run on GitHub's Linux runners in UTC, so a test that passes only in its author's time zone fails there.
- Dependabot keeps at most two pull requests for the actions open at a time, usually one a week for the whole group, each with releases at least 3 days old, and opens one for each npm security fix at once. Each goes through the same checks and review.

## Alternatives considered

- **Pin actions to a tag such as `v7`, so that Dependabot alerts cover them.** Not chosen: a tag can be moved to other code, a commit SHA cannot, and the weekly updates keep the pins current.
- **Weekly npm version updates.** Not chosen for now: #138 asks for security updates, and each version update is one more pull request to review.
- **A 7-day wait after each release of an action, as zizmor recommends.** Not chosen: Dependabot's default of 3 days already gives time to find a hijacked release, and the setup keeps defaults unless an exception is needed ([0006](0006-recommended-setup-with-default-settings.md)).
- **One job for every check.** Not chosen: three jobs run in parallel, and each names the check that failed.
- **`pull_request_target`, which lets a workflow comment on a pull request from a fork.** Not chosen: it runs with the repository's token and secrets, and these checks need neither.
