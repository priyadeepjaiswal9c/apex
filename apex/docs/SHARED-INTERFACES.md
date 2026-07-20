# SHARED-INTERFACES — cross-project contract

There is exactly one cross-project contract. Everything else is standalone.

## APEX → ODYSSEY — content feed

APEX publishes profile/résumé data; ODYSSEY renders it into the portfolio world.

- **Format:** JSON Resume schema plus extensions — `projects[]` (name, summary, tags, media,
  links, repo, dates, location), `work[]`, `skills[]`, `awards[]` / `hackathons[]`, `links{}`,
  and `basics{}`.
- **Delivery:** static `feed.json` at build time and/or `GET /feed.json`.
- **Rule:** ODYSSEY is read-only; APEX owns writes. Versioned `v1`.

BEAM↔ARK and SENTINEL orchestration were considered and deliberately left out. Those projects
stand alone; no other contract is locked.
