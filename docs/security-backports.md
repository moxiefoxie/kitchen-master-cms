# Strapi upstream dependency findings — 3 December 2026

Strapi 5.65.0 and React Router 6.30.6 remain the latest compatible lines checked for this project. The raw full `npm audit` still reports 20 affected dependency nodes (13 high, 7 moderate, zero critical), arising from five advisories in two library families. **This is not a clean audit and these advisories are not suppressed.** A version-based scanner cannot recognize our local source patches.

## Implemented protections

| Finding | Treatment and scope | Remaining limitation |
| --- | --- | --- |
| React Router route-matching CPU exhaustion, GHSA-x8j4-g9rr-8j87 | Backported the upstream linear trailing-slash scan to the installed `@remix-run/router` CJS, ESM and unminified UMD entry points. Also replaced equivalent trailing-slash scans in pathname normalization. Regression tests exercise 100,000-slash paths in isolated processes with a two-second timeout, plus normal parameters, root paths and splats. | Not an official Router 6 release. The unused standalone minified UMD distribution is not patched and must not be served. Strapi bundles the patched ESM entry. |
| React Router mixed-slash/backslash and tab redirect bypasses, GHSA-wrjc-x8rr-h8h6 and GHSA-7m2v-44vx-v55w | Hardened Strapi's actual login `redirectTo` input in both CJS and ESM: require a local path, reject control characters/backslashes and confirm the browser-parsed origin. Tests cover tabs, newlines, carriage returns, nulls, mixed slashes, schemes, and legitimate content-manager/settings/query destinations. | Application-level protection for the identified untrusted login destination; the general React Router navigation APIs are not fully backported. New plugins or new untrusted navigation destinations require review. |
| React Router SSR constructor injection, GHSA-337j-9hxr-rhxg | Reviewed Strapi's client-side `createBrowserRouter` setup and project code. This CMS does not supply attacker-controlled SSR hydration errors; the restaurant website uses Next.js rather than React Router. | Assessed as not exposed in the current architecture, not patched. Reassess if manual React Router SSR/hydration is introduced. |
| Zod oversized bounded collections, GHSA-mrhx-c7xc-m3w5 | AI SDK packages now resolve Zod 4.6.7 within their declared supported peer ranges. The two legacy Zod 3 copies under `koa-body` and `koa-session` retain their required APIs, with early rejection backported for oversized `.max()` / `.length()` arrays and `.max()` / `.size()` sets. Both CommonJS and ESM are tested. | Zod 3 has no bounded-map API to backport. This does not impose a new global cap on unconstrained collections. Those two Koa consumers validate server configuration rather than request bodies with Zod. Their bundled unused Zod 4 subpath is not a supported application import. |

## Installation and release checks

- `npm ci` applies the committed files in `patches/` through `patch-package --error-on-fail`. An incompatible patch stops installation.
- `npm run build` first runs `npm run test:security`. Missing or ineffective protections stop the build.
- `npm run audit:security` retains the complete raw npm audit output and nonzero exit status while upstream findings remain.
- The security regressions reproduced failures before the patches and pass afterward. A clean isolated install, patch application, CMS admin build, and boot against an isolated database copy are checked before publication. No production data or mail account is needed for those tests.
- Keep `patch-package` as a production dependency so install hooks can run even when development dependencies are omitted.

## Exposure review and maintenance

The relevant Strapi login helper is `@strapi/admin/dist/admin/admin/src/pages/Auth/utils.{js,mjs}`. The existing helper already rejected ordinary off-site paths but accepted a tab between leading slashes. Both distributed module formats are patched. MagicMail's inspected tab/navigation destinations are fixed internal routes or prefixed internal paths, not arbitrary URL query destinations.

`koa-body/lib/index.js` parses middleware options with Zod when constructing the middleware; `koa-session/dist/commonjs/index.js` parses default/session options during initialization. The AI SDK had imported `zod/v4` from an older Zod package; the scoped peer overrides move that usage to the official fixed version without replacing the Koa APIs.

On a Strapi/router/Koa upgrade: check official advisories, perform a clean install, inspect any patch mismatch, run regression tests and the CMS build/boot checks, then remove only patches covered by the vendor release. Do not change version strings, hide audit output, or force incompatible major dependency APIs merely to make the audit green. The current mitigations reduce specific exposure but do not establish that every upstream advisory is resolved.

## Primary references

- [Router matching fix](https://github.com/remix-run/react-router/commit/308d206e9afe75f8ac20f1028fe93491302bbf8c)
- [Mixed-separator navigation advisory](https://github.com/advisories/GHSA-wrjc-x8rr-h8h6)
- [Tab-character navigation advisory and upstream validation approach](https://github.com/advisories/GHSA-7m2v-44vx-v55w)
- [SSR-specific applicability](https://github.com/advisories/GHSA-337j-9hxr-rhxg)
- [Zod bounded-collection fix](https://github.com/colinhacks/zod/commit/a0ebf970f2d752e5f58527cd2942ff48be4f46bd)

The backports retain the upstream API and existing package versions; upstream code remains under its package's MIT license. Our Strapi login input validation is a local hardening change, not represented as an upstream Strapi patch.


## Cloud dependency consistency (December 3, 2026)

The new build-time audit caught Cloud-injected Lodash versions absent from the
repository's clean install. Root overrides pin `lodash` and `lodash-es` to 4.18.1,
the patched versions already used locally, so Cloud-added providers also resolve
them safely. The two Cloud-only advisories (GHSA-r5fr-rjxr-66jc and
GHSA-xxjr-mmjv-4gpg) are **not** added to the accepted baseline. The gate prints
affected package names/paths for future environment-specific findings.

SQLite integration tests run in `npm run test:smoke` on GitHub CI. Cloud removes
the SQLite driver for its PostgreSQL environment, so its `prebuild` runs the
24 database-independent tests plus the same dependency gate.

## December 4, 2026 release check

Pinned DOMPurify to 3.5.1 after the release gate caught GHSA-qm7q-q8h9-jg8q and GHSA-hrxw-jjj6-2g2j in Strapi content-manager. The patched release removes both new findings; the existing five upstream advisories remain tracked by the unchanged baseline. This is not a clean raw audit.

Sources: https://github.com/advisories/GHSA-qm7q-q8h9-jg8q and https://github.com/advisories/GHSA-hrxw-jjj6-2g2j.

## December 6, 2026 release check

The deployment gate found GHSA-3924-r96c-gp9w in minimatch 11.0.8 and
GHSA-c6wh-w8c3-cv3g in the legacy glob 7 dependency of BroadcastChannel 3.
Pin minimatch 11.0.10 and BroadcastChannel 5.5.1, with its Babel runtime
pinned to the existing patched 7.29.7 to avoid reintroducing GHSA-968p-4wvh-cqc8. The latter removes the
rimraf 3/glob 7 dependency chain while retaining the constructor, postMessage,
and onmessage API used by React Query 3's experimental broadcast adapter.
Its leader-election API change is not used by that adapter. The compatibility
regression exercises bidirectional cache updates and removal through the real
React Query adapter. The minimatch regression verifies that a prototype option
cannot poison later case-sensitive matches. The audit baseline is unchanged.

Sources: [minimatch advisory](https://github.com/advisories/GHSA-3924-r96c-gp9w),
[glob advisory](https://github.com/advisories/GHSA-c6wh-w8c3-cv3g), and
[BroadcastChannel changelog](https://github.com/pubkey/broadcast-channel/blob/master/CHANGELOG.md).
