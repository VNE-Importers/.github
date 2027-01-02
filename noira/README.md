# Noira: VNE engineering bot (pilot)

Noira is intended to act as an organization-owned private GitHub App, not a human login or a shared PAT. This first increment is intentionally narrow: collect **explicitly marked technical-debt follow-ups**, not bugs inferred from source or a model. No GitHub Action, webhook endpoint, scheduled job, production deployment, or project-board automation is enabled by this PR.

## Pilot behavior

A maintainer applies `noira:track-debt` to a PR in the Pricing Studio repository after documenting a non-sensitive follow-up. The app proposes one review issue per PR, using a stable marker and a link to the original PR. Both open and closed issues count for deduplication; no automatic reopening. Security-sensitive labels are skipped. Do not mark confidential or security-sensitive PRs for public issue creation. No titles, bodies, code, credentials, vulnerability details or private business data are copied. The action requires an explicit human signal, defaults to dry run, limits writes to three per invocation, bounds pagination, and fails closed rather than retrying an ambiguous write. Run only one invocation at a time.

The app requires repository Issues (read/write for apply, read for dry run), Pull requests (read), and mandatory Metadata (read) in **only** the selected pilot repository. No Contents, Workflows, Actions, administration, secrets, deployments, membership or organization/project permissions. The private app can only install on VNE. OAuth and webhooks remain disabled. The runtime verifies its organization and exact token repository scope and downscopes each token. Never put private keys or tokens in a repo, terminal history, a PR, an issue, or logs. Use an approved secret store and an isolated runner.

## Validation

Node 22+; zero dependencies:
```sh
node --test --experimental-test-coverage noira/collector.test.mjs
```

These tests use synthetic HTTP fixtures, generated temporary RSA keys, and no live GitHub transactions. Installation setup is separate: generate and store the private key only once a secure runtime has been approved, install on Pricing Studio only, and set process environment variables `NOIRA_APP_ID`, `NOIRA_INSTALLATION_ID`, and `NOIRA_APP_PRIVATE_KEY` via the approved secret mechanism. Never echo them. The private key signs a short-lived JWT; the token request limits itself to the pilot repo. Run `node noira/collector.mjs` for a read-only dry run (only proposed PR numbers printed). Following CP review, the separately approved apply invocation requires `NOIRA_ALLOW_WRITE=1` and `--apply`. Verify created issue identity, deduplication, removal/rotation procedure, and no code/deployment effects before any automatic scheduling. If a POST fails or response is uncertain, inspect GitHub before retrying.

## Roadmap and gates

- Pilot dry run and review, then one controlled issue from an intentionally labeled non-sensitive PR. No auto-merge or auto-close.
- Evaluate project-board integration separately. Organization Projects write is not granted for this pilot.
- Verified security triage later: private evidence and risk scoring, alternatives, scoped corrective PR, full functional/regression/security/performance checks and new regression coverage. Never expose findings in public issues or automatically deploy, merge, dismiss security alerts, or bypass approvals. If a verified mission-critical fix fails testing, notify CP for manual review.
- Outside-GitHub smoke tests run independently from this app; prefer existing monitors, avoid duplicating CI or consuming unnecessary Actions minutes.

## Keyless manual pilot (proposed)

GitHub's [workload federation](https://docs.github.com/en/apps/creating-github-apps/registering-a-github-app/creating-a-workload-federation-policy-for-a-github-app) is in public preview. The separate manual dry-run workflow requests a short-lived, read-only installation token and revokes it explicitly after validation. It does not use a persistent key or publish private PR numbers/counts in public logs. The workflow is disabled unless the repository variable `NOIRA_PILOT_ENABLED=true` is set. No writes, automated scheduling or security remediation are introduced here.

Before enabling: verify enforced main-branch protections on the public organization profile repository; require review for trusted workflow and code changes. Configure one app federation policy for this exact repository, `.github/workflows/noira-federated-dry-run.yml`, branch `main`, event `workflow_dispatch` only; restrict to an approved actor and protected environment where supported. Do not allow wildcard events, unreviewed code, arbitrary inputs, or other repository scopes. A trusted workflow can request any app permission despite the code's read-only token request; policy activation is a separate security decision. Set `NOIRA_APP_CLIENT_ID` to the app's non-secret client ID, verify the previous temporary key has been securely retired, and only then enable the pilot. Run once manually and verify generic success, no writes and token revocation. A separate approval is required for a write-capable runtime.
