# Mobile dependency review — 2026-10-18

> Dated security-review evidence, with a 6 November follow-up below. Advisory counts
> and patch availability apply to those dates. They have not been re-audited by the
> 9 December documentation update. Recheck the resolved lockfile before each release;
> see [current release gates](production_readiness.md).

The project uses the current official Expo TypeScript template (SDK 58). SDK-compatible
native module versions come from Expo's bundled module metadata. The resolved lockfile
is included with source. Runtime app code uses Expo Crypto for UUIDs and the operating
system's secure storage and TLS implementations; it does not use node-forge directly.

A UUID buffer bounds issue affecting versions below 11.1.1 was addressed using the
compatible CommonJS/ESM 11.1.1 override. Native app identifiers use Expo Crypto instead.

Two upstream advisories still have no published patched version at the review date:

- [node-forge RSA signature verification](https://github.com/advisories/GHSA-86w9-cpqp-85rv),
  affecting <=1.4.0; pulled into Expo code-signing/configuration tools.
- [braces nested-pattern stack exhaustion](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm),
  affecting <=3.0.3; pulled into build/configuration tooling.

The audit reports these through multiple dependent packages, rather than fifteen
independent vulnerabilities. The tool's proposed downgrade to Expo 44 is incompatible
with this app and was not applied. Do not suppress the findings or claim a clean audit.

Keep development/build tooling private, process trusted build configuration and
assets, and recheck upstream fixes before release. No over-the-air update mechanism
or custom certificate verification was enabled by this work. A security reviewer must
confirm the final shipped dependency paths and mitigations before public publication.

Rechecked on 2026-10-18: the fresh npm audit reports 15 high findings, zero critical/
moderate/low findings, still traced to these two advisories. Both official advisory
records continue to list no patched version. An installable internal preview does
not resolve or waive these findings. No incompatible forced downgrade was applied.

The Android Metro export was inspected using its generated source map: 716 source
entries were checked and neither node-forge nor braces appeared in the runtime graph.
`npm run verify:runtime` repeats this check after `npm run bundle`, and mobile CI runs
both. This is evidence of runtime reachability for the current app; it does not remove
the risks in development/build tooling or constitute acceptance of the advisories.

The signed local Android preview was verified on 2026-10-19 (Cairo). Its actual native
build source map also contains 716 source entries with neither advisory package present.
All 21 packaged native libraries passed the static 16 KB ELF checks. These packaging
results do not resolve the fifteen reported tooling findings or replace device testing.


## Patient sharing dependency check — 2026-11-06

Mobile 0.3.0 adds SDK-compatible Expo Print, Sharing, FileSystem and Asset modules,
plus react-native-qrcode-svg using the existing SVG renderer. The resolved lockfile
is committed with source; this change does not add a document conversion service.
The current npm audit reports 10 findings (1 low, 6 moderate, 3 high), principally
through Expo build/configuration tooling. No forced SDK downgrade was applied.
The new iOS source-map reachability check passes with node-forge and braces absent;
the final Android build uses the same runtime check. These checks do not establish
that all tooling or runtime dependencies are vulnerability-free. Reassess the full
lockfile before a public release.
