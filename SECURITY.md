# Security and threat model

What EShelf has to protect itself against, what it already does, and what is still open. Last reviewed: 2026-12-30.

## Reporting a vulnerability

Please do not open a public issue with the details. Contact the repository owner privately.

## What is protected

| Asset | Why it matters |
| --- | --- |
| Notes, pages, images, review schedule | Personal school work, possibly of minors. Must stay private and must not be lost. |
| Accounts (name, email, identity id) | Personal data. |
| Session tokens | Whoever holds one is that person. |
| `OIDC_CLIENT_SECRET`, deploy SSH key | Impersonating EShelf to Garmr; control of the server. |
| Backups | A full copy of everything above except the secrets. |

## Trust boundaries

```
browser ──HTTPS──▶ shared Caddy ──"edge" network──▶ EShelf Caddy ──▶ API ──▶ SQLite + images
                                                                      │
                                                                      └──▶ Garmr (OpenID Connect)
GitHub Actions ──SSH──▶ VPS (shared with other apps)
```

- Everything from the browser is untrusted, including from signed-in people.
- Garmr is trusted to authenticate people and to decide who may use EShelf.
- The other apps on the VPS and on the `edge` network are neighbors, not trusted parts of EShelf.

## Threats and defenses

| Threat | Defense today |
| --- | --- |
| Using the app without an account | Every `/api/*` route outside `/api/auth/` needs a session. |
| Reading or changing someone else's data | Every query filters by `owner_id`; `test/api.test.js` covers it. |
| Stealing or forging a session | Random 256-bit token, stored only as a SHA-256 hash, in an `HttpOnly`, `SameSite=Lax`, `Secure` cookie; 14-day expiry. |
| Forged sign-in | OpenID Connect code flow with PKCE; `state` bound to the browser by a cookie. |
| Writes triggered by another site (CSRF) | Non-GET requests must carry EShelf's own `Origin`. The one exception authenticates with client credentials. |
| Script injection through note content | Content is rendered as React elements, never as HTML strings; links are `http(s)` only. |
| SQL injection | Prepared statements with bound parameters. |
| Malicious upload | PNG, JPEG, WebP and GIF only (no SVG), 10 MB cap, server-chosen file name, `nosniff`. |
| Losing data | Daily snapshot of the database and images on the VPS, 14 database copies kept. |
| Leaking secrets | Secrets live in `/opt/eshelf/.env` on the VPS and in GitHub Actions secrets, never in git. The deploy pins the server's SSH host key. |

## Open risks

Ordered by priority. Remove a row when it is fixed.

| Priority | Risk | What would close it |
| --- | --- | --- |
| High | Backups stay on the same server as the data: losing the VPS loses both. The backup script is not in the repository. | Encrypted off-site copy; version the script; test a restore. |
| Medium | A signed-in person can fill the disk: no storage quota or rate limit, and images are never deleted. | Quota per person; delete unreferenced images. |
| Medium | Resource exhaustion: `PATCH /api/notes/:id` has no body size cap, and pending sign-ins grow in memory without a count limit, with no sign-in needed. | Cap the body like the other routes; cap the pending map; rate limit at the proxy. |
| Medium | No `Content-Security-Policy`, `Strict-Transport-Security` or frame protection headers. | Set them in Caddy. |
| Low | An image is readable by any signed-in person who knows its URL (a hash of its bytes), is served as publicly cacheable, and outlives the page it was on. | Check ownership; `Cache-Control: private`. |
| Low | Removing someone's access in Garmr may not end their EShelf session until it expires. | Confirm Garmr sends the back-channel notice on removal. |
| Low | `OWNER_EMAIL` claims ownerless rows by email, without checking `email_verified`. | Require a verified email, or drop the claim once it has run. |
| Low | GitHub Actions are pinned to major version tags, not commits. | Pin to commit SHAs. |

## Out of scope

- An attacker who already has root on the VPS.
- A compromised browser or device of a signed-in person.
- Large network-level denial of service.
- Encryption of notes against the server operator: whoever runs the server can read them.

## When to revisit

Review this file when a change adds a route, an upload, an outside service or a new way to see another person's content (sharing above all).
