# Security Policy

## Supported Versions

Blendify is a continuously deployed application. Security fixes are applied to the latest version of the `main` branch and released to the production environment.

Previous commits and deployments are not actively maintained.

## Reporting a Vulnerability

Report vulnerabilities privately through [GitHub Private Vulnerability Reporting](https://github.com/camilasabino/blendify/security/advisories/new).

If you cannot use GitHub, send the report to `security@blendifymusic.com`.

Please do not disclose security vulnerabilities through public issues, pull requests, or discussions.

When submitting a report, include:

- A description of the vulnerability.
- The affected component or endpoint.
- Steps to reproduce the issue.
- The potential security impact.
- Supporting evidence, if available.

Do not include credentials, access tokens, session cookies, Spotify content, or personal data of any user, including your own. Describe the issue with redacted or synthetic values instead.

## Scope

This policy applies to:

- The Blendify web application (`blendifymusic.com`).
- The Blendify API (`api.blendifymusic.com`).
- Application code, dependencies, and infrastructure configuration maintained in this repository.

The internal AI service, PostgreSQL, and Redis run on a private network and are not exposed publicly. Do not attempt to reach them.

## Third-Party Providers

Blendify integrates with Spotify, Last.fm, Soundiiz, OpenAI, Cloudflare, and Railway. Vulnerabilities in those services belong to their respective vendors and should be reported to them directly. Reports about how Blendify uses a provider, such as token handling, authorization flows, or data exposure, are in scope.

## Responsible Disclosure

Please:

- Test only with accounts and data that you own.
- Do not access, modify, or delete data that is not yours.
- Do not disrupt service availability or run denial-of-service, load, or automated high-volume testing. Provider request budgets are limited and shared by every user.
- Do not conduct destructive testing against production systems.
- Report access-control or authorization bypasses without exploiting them to reach other users' data or restricted features.

Reports will be reviewed as soon as reasonably possible. The timeline for remediation depends on the severity, impact, and complexity of the vulnerability. Please allow reasonable time for investigation and remediation before publicly disclosing a vulnerability.

Thank you for helping keep Blendify secure.
