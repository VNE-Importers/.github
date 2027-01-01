# VNE Engineering | Getting started

Welcome to the technology workspace for Vin Noir Explorers and Importers. [Meet VNE and read our mission](https://github.com/VNE-Importers).

We build practical tools for wine sales, sourcing, inventory, reporting and marketing. Our contributors learn through small, reviewable changes that solve real problems. You do not need experience selling wine or managing cloud infrastructure to begin.

## Start here

1. Read the [ecosystem map](#ecosystem-map) and [product priorities](#product-priorities).
2. Follow [machine setup](#machine-setup) for your operating system.
3. Try the [first local exercise](#first-local-exercise). No business credentials, cloud subscription or deployment is needed.
4. Read [how we work](#how-we-work) before opening an issue or pull request (PR).
5. Pick a [learning pathway](#learning-pathways) with a maintainer.

## Ecosystem map

This is a conceptual view of the intended ecosystem, not a claim that all integrations have been deployed. Solid lines describe responsibilities or existing services. Dotted lines describe planned or governed integration paths.

```mermaid
flowchart LR
    subgraph source[Source systems]
        direction TB
        W[Wix: storefront, catalog and editorial]
        Q[Accounting platform]
        G[Google Workspace: communication and documents]
        F[Order integration services]
    end
    subgraph applications[VNE applications and shared design]
        direction TB
        P[Pricing Studio]
        O[Ordering]
        I[Warehouse management]
        R[Reporting]
        M[Marketing tools]
        C[(Governed operational data)]
    end
    subgraph people[People]
        direction TB
        B[Trade buyers]
        E[Sales and operations]
        T[Marketing and finance]
    end
    W -.-> C
    Q -.-> C
    G -.-> C
    F -.-> O
    C -.-> P
    C -.-> I
    C -.-> R
    C -.-> O
    G --> M
    P --> E
    P -.-> B
    O -.-> B
    I -.-> E
    R -.-> T
    M --> T
    classDef source fill:#e8f0fe,stroke:#345c9d,color:#172b4d
    classDef app fill:#f3e7f1,stroke:#87456c,color:#381b30
    classDef actor fill:#e3f2e6,stroke:#427658,color:#183624
    class W,Q,G,F source
    class P,O,I,R,M,C app
    class B,E,T actor
```

Wix continues to handle website editorial and media. Accounting and commerce systems retain their own authoritative responsibilities; new operational data and integrations are introduced incrementally. An approved interface, rather than direct database edits, is the intended integration pattern. Private designs, credentials and operational records stay in authorized workspaces.

## Product priorities

| Priority | Product area | Goal |
| --- | --- | --- |
| 1 | Pricing Studio | Approved trade pricing and a convenient buyer catalog. Private pilot under development. |
| 2 | Ordering | Simpler buyer and employee ordering without duplicate entry. Planned. |
| 3 | Warehouse management (WMX) | Account for stock, incoming goods and reliable availability. Planned expansion; existing inventory reporting is separate. |
| 4 | Reporting | Separate reporting for sales, taxes and compliance. Planned. |
| 5 | Marketing | Outreach, content and discoverability. Existing automation; broader work planned. |

The website and quality assurance (QA) support these experiences. Discovery comes from real buyer and employee feedback. Priorities may change after review with business owners, and detailed issues in private repositories require explicit access.

## Where to work

| Repository | Role | Access |
| --- | --- | --- |
| [Organization documentation](https://github.com/VNE-Importers/.github) | Mission, architecture overview and contribution guide | Public |
| [Inventory reporting](https://github.com/VNE-Importers/vneInventoryManagement) | Isolated inventory report calculations and tests | Public; recommended local exercise |
| [Outreach automation](https://github.com/VNE-Importers/vne-outreach-apps-script) | Google Apps Script outreach tools | Public code; never connect or run live mail/trigger integrations without approval |
| Pricing Studio | Pricing and controlled buyer experience | Private; access by need |
| Website and QA | Wix integration and site quality | Private; access by need |

## Machine setup

Use your own GitHub account with [two-factor authentication](https://docs.github.com/en/authentication/securing-your-account-with-two-factor-authentication-2fa). Prefer a passkey or authenticator app. Keep recovery codes somewhere secure. Use a personal development machine, not a school or employer-managed device without permission. Enable OS security updates, screen lock and disk encryption where supported.

| Tool | macOS | Windows |
| --- | --- | --- |
| Git | [Install Git](https://git-scm.com/download/mac) or Apple's command line tools | [Git for Windows](https://git-scm.com/download/win) |
| Node.js 24 | [Official Node.js download](https://nodejs.org/en/download) | Same; choose Windows installer |
| Editor | [VS Code](https://code.visualstudio.com/) (optional) | Same |
| Terminal | Terminal (zsh) | PowerShell or Git Bash |

Node 24 matches the inventory repository's GitHub Actions checks. Other repositories may specify different supported versions. Install Python only if your next repository needs it; use its documented version. No Docker, WSL, paid IDE, cloud account or global CLI is required for this first exercise.

Run these read-only checks in Terminal or PowerShell (do not paste credentials or environment variables):

```sh
git --version
node --version
npm --version
```

On Windows, if PowerShell blocks the npm script, use 'npm.cmd --version' and 'npm.cmd test' or Git Bash. Do not disable execution policy or OS protections. Restart your terminal after installations. If a tool is missing, install it using its official link above and repeat the checks. Share only OS, tool versions and redacted errors with a maintainer.

## First local exercise

The public inventory reporting repository has no runtime dependencies and provides automated tests. Work only with the existing test fixtures.

```sh
git clone https://github.com/VNE-Importers/vneInventoryManagement.git
cd vneInventoryManagement
git status --short --branch
npm test
```

Read its [README](https://github.com/VNE-Importers/vneInventoryManagement#readme), then the [test file](https://github.com/VNE-Importers/vneInventoryManagement/blob/master/tests/inventoryReport.test.js). Compare the tests to the [inventory checks workflow](https://github.com/VNE-Importers/vneInventoryManagement/blob/master/.github/workflows/inventory-checks.yml). Report whether the checks passed and one question or test improvement you noticed. Do not enable scheduling, configure recipients, connect Wix, or send emails. A local test run does not require the production setup described in that repository.

## How we work

- Start with an issue and agree on scope and acceptance criteria. Read the repository README and AGENTS.md if present. Ask questions when requirements are unclear.
- Use a fork or approved feature branch, never a direct push to the default branch. Keep each PR focused on one change, normally around 200 changed lines or fewer when practical.
- Write readable code and tests. For each PR, explain the business problem, implementation decision, file review order, what to challenge, test evidence, risks and anything untested. Include rollback notes when relevant.
- Continuous integration (CI) means automated build and test checks in GitHub Actions. Continuous delivery (CD) is the controlled path from validated changes to deployment. Passing checks does not mean a change is approved for release.
- Development uses fictional data; QA validates a candidate; production is the live business. Maintainers approve merges and separate promotions. Never auto-merge, deploy, publish, run remote migrations or change live integrations without explicit approval.
- Prefer simple established tooling, pinned dependencies and small tests. Report failures honestly. Never weaken security or quality checks to make a build pass.
- Our target is zero additional recurring technology cost. Use local tests, free learning materials and existing services. Discuss any paid resources, new subscriptions, extra usage or cloud provisioning before committing costs.

## Security and intellectual property

- Start with the minimum repository access needed. No shared credentials, organization admin rights, production access, finance records, mailboxes or business storage are needed for onboarding.
- Use only synthetic data in examples, tests, screenshots and issues. Never commit or publish customer or supplier information, invoices, real pricing, tokens, keys, passwords or private logs. Do not paste them into AI tools.
- Public visibility is not a blanket permission to redistribute VNE work or use third-party materials. Check the repository license and obtain permission when reuse is unclear. Keep private code and internal materials inside approved systems.
- If you find a possible exposure, stop and report it privately to a maintainer through [info@vneimporters.com](mailto:info@vneimporters.com). Do not include secrets in the message or post vulnerabilities in public issues. Access is reviewed and removed when no longer needed.

## Learning pathways

Choose one rather than trying to learn everything at once. These are suggestions, not assignments or certification requirements.

| Interest | Start with | Apply it here |
| --- | --- | --- |
| Git and collaborative engineering | [GitHub Skills](https://skills.github.com/) | Read a PR and explain the test results; submit a small documentation fix. |
| Security and DevSecOps | [OWASP Top 10](https://owasp.org/www-project-top-ten/), [GitHub security documentation](https://docs.github.com/en/code-security) | Review how fixture-only tests avoid exposing secrets and suggest a negative test. |
| Cloud infrastructure | [Cloudflare Workers documentation](https://developers.cloudflare.com/workers/) and [D1 documentation](https://developers.cloudflare.com/d1/) | Explain the roles of application, database and deployment environments; use local simulations only. |
| Data engineering | [SQLBolt](https://sqlbolt.com/) and [Data Engineering Zoomcamp](https://github.com/DataTalksClub/data-engineering-zoomcamp) | Practice SQL and data validation with fictional products; skip any paid cloud exercises. |

## Questions and next steps

Open a non-sensitive issue in the appropriate public repository or contact a maintainer privately for anything internal. Share what you tried, what you expected, what happened and what you learned. The initial goal is to understand the ecosystem and complete a safe local test, then agree on a small contribution together.


## Shared work and review

Use the [private VNE Product & Engineering board](https://github.com/orgs/VNE-Importers/projects/3) to find work across products and repositories. Access is assigned by role and need. The stages are Backlog, Ready, In progress, Blocked, Review and Done. Keep the issue current; link its PR rather than duplicating status in email. Pick a Ready issue that fits your interests and available time, or propose a new one. Marketing, architecture, data engineering, tests, documentation and features are all welcome. Coordinate with the relevant business owner.

Every two weeks we use a short asynchronous check-in: completed, next, blocked or no change. There are no required meetings or deadlines solely because work is old. Respect full-time jobs, teaching schedules, holidays and voluntarily shared time away.

A PR can be returned for revision if it lacks a linked issue, explanation, test evidence or follows unsafe practices. Reviewers should explain the reason and a specific next step. No automated merge.

## AI-assisted development

Use your preferred AI tool for learning, explaining code, writing tests, suggesting improvements and drafting issues or PRs. You are responsible for understanding and validating the changes. Treat generated code as untrusted until reviewed and tested. Share public code and fictional data only; keep non-public code and business information out of external tools unless explicitly approved for that purpose. Never share credentials, customer or supplier records, financial data, internal pricing, private screenshots or unreleased materials. Review tool permissions before connecting any repository or integration. Never grant an AI tool production access.
