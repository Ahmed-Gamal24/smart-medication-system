# Public doctor and clinic directory

Implemented in 0.8.0 / Flyway V19. The [publication record](releases/0.8.0.md)
documents the November 2026 live import: 550 reviewed public practices in 26
governorates, 148 with a supported structured specialty. Those are dated source
counts, not a complete physician register or a fresh measurement of today's data.

## Scope and separation

The public directory helps patients find a practice, its location and available contact
information. It does not book appointments, verify professional credentials, create an
account or grant access to a medical record. Source labels are not added to result cards.
Missing specialties, phones and hours remain unknown. A clinic's name is not treated as
a verified physician identity. Mobile shows a generic contact-before-visiting message.

`PracticeService` and `ClinicRepository` own registered doctors' clinic commands and
publication choices. `DirectoryService` and `DirectoryRepository` read a common projection
for search, filtering, nearest-branch ranking and pagination. V19 adds independent
`directory_providers`, `directory_locations` and `directory_imports` tables. A provider
can have multiple locations. Public views include only active, published entries.
Credentials and clinical relationships are absent from the directory read model.

An operator-verified `linked_doctor_user_id`, with a required `claimed_at` timestamp, suppresses the external provider in favor of
the actual account, including when that account opts out. Account deletion clears the foreign key while preserving the claim timestamp, so it
does not block erasure or resurface an identity on reimport. No automatic name/phone-based
account claiming exists. Account ownership and branch merging require explicit verification;
never link an entry simply because two names match. Suppression survives reimport.

## Compatibility and updates

Existing APKs send no directory version and continue receiving the registered-account
projection. They contain an old approval notice which would misrepresent imported data.
The new mobile explicitly sends `catalogVersion=2` for search and public details. Response
fields retain their previous shapes. External unknown fields use empty strings/empty hours;
new mobile displays useful fallbacks and omits unavailable phone actions.

Data refreshes are operator imports, not mobile code changes. They require no APK after
the user has installed a client supporting version 2. There are no remote directory
requests, scraping or reverse geocoding during a patient's search. Coordinates received
for nearest search are not sent to a data provider by this feature.

## Sources and measured limitations

Initial source: [Geofabrik Egypt OSM extract](https://download.geofabrik.de/africa/egypt.html),
[OSM healthcare tags](https://wiki.openstreetmap.org/wiki/Tag:amenity%3Ddoctors),
under [ODbL](https://www.openstreetmap.org/copyright). Governorates are assigned by
point-in-polygon against [geoBoundaries EGY ADM1](https://www.geoboundaries.org/api/current/gbOpen/EGY/ADM1/),
source OpenStreetMap/Wambacher, also ODbL. The pinned boundary represents 2017, not a claim
of freshly surveyed administrative borders. Its checksum and source are recorded.

See `directory_data_quality.json` for the actual extraction report. This is a limited
public directory, not a complete register of Egyptian physicians. Most source records
lack structured specialties and contact information; filtered specialty coverage is
therefore much smaller than the total. Never infer specialties from a name or invent
hours. Raw source hours are retained for review but not presented as parsed opening times.
Veterinary records, private/inactive places, unnamed objects and missing coordinates are
excluded. Probable point/building duplicates are held for manual review; remote branches
with identical names remain separate until identity is verified.

Overture Places is a possible additional adapter after a separate coverage/license audit.
No Overture, Google Maps or commercial-directory data is imported in this change.

## Reproduce and review an import

Use Python 3.10+ and a virtual environment with `ops/directory/requirements.txt`. Keep
source extracts and generated snapshots outside Git (for example `.local-build/directory-data`).

```bash
curl --fail --location https://download.geofabrik.de/africa/egypt-latest.osm.pbf -o egypt.osm.pbf
python ops/directory/extract_osm.py egypt.osm.pbf --output egypt-candidates.json
curl --fail --location https://media.githubusercontent.com/media/wmgeolab/geoBoundaries/9469f09/releaseData/gbOpen/EGY/ADM1/geoBoundaries-EGY-ADM1.geojson -o governorates.geojson
python ops/directory/enrich_governorates.py egypt-candidates.json governorates.geojson --output egypt-reviewed.json
python ops/directory/import_catalog.py egypt-reviewed.json
```

Extraction and validation are read-only. Review counts, rejected/duplicate candidates,
specialty mappings, coordinates and publication subset before applying. Hold records
outside or ambiguous on the boundary rather than assigning a guessed governorate. Keep
the original extract hash and exact reviewed snapshot. Updating boundary geometry or
specialty mappings is a reviewed code change, not silent behavior.

Supply operator/migration credentials through libpq's `PGSERVICE` or `PGHOST`, `PGPORT`,
`PGDATABASE`, `PGUSER`, `PGPASSFILE`. Never commit credentials or pass passwords on the
command line. Apply only after migrations and disposable-database verification:

```bash
python ops/directory/import_catalog.py egypt-reviewed.json --apply --publish-new
```

One transaction covers the entire snapshot. Source IDs produce stable UUIDs; repeated
imports update existing rows. Imports serialize, reject stale source revisions and keep
moderation, verified account links, location activation and manual branch groupings.
They never delete clinical records or retire unseen records from a partial snapshot.
The runtime API role can read these tables but cannot import or moderate them.

## Corrections and removal

A named place is not guaranteed to be open or accurately located. Correct source errors
in OSM, and use operator moderation to hide a bad listing immediately:

```bash
python ops/directory/moderate.py PROVIDER_UUID suppress --reason 'Clinic reports this listing is incorrect'
python ops/directory/moderate.py PROVIDER_UUID suppress --reason 'Clinic reports this listing is incorrect' --apply
```

`publish`, `hide`, `suppress`, and `restore` use the same dry-run-first command. Suppression
is independent of publication and is not undone by imports. Review missing source IDs
against the full extract before retiring locations; never infer deletion from a partial
file. Schedule a human-reviewed monthly refresh for the beta; automated scheduled import
is intentionally not installed yet. Track last import age and public correction requests.

## Attribution and export

The mobile directory footer credits OpenStreetMap and links its license, without adding
source badges to each card. `/api/doctor-directory/open-data?limit=100` provides the public
OSM-derived reference extract, its attribution and ODbL license. Follow `next` with
`after=UUID` until null (maximum 1000 entries/page). The endpoint is public and bounded;
it never exports platform accounts, patient records or hidden entries. Database separation
and this export keep the public reference dataset independently reproducible.

## Verification and rollout

Run backend integration tests on disposable PostgreSQL 14 and 18, mobile typechecking and
tests, and Python normalization tests. `ops/directory/verify_import.py` exercises repeated
imports, preservation of suppression and atomic rejection of stale revisions against only
the local disposable database on port 15436. Verify search and details visually with both
known and missing fields. Keep the old APK working during deployment.

Deploy the additive migration/backend first, then import the reviewed publication subset.
Publish the signed APK using the existing preview package and signing certificate; increase
versionCode. Users install over the old APK. Promote release metadata only after the APK
is available. The new optional in-app update notice opens the official download page;
version 0.7.0 has no checker and requires the first update via the website.

The release endpoint `/api/mobile-releases/android/preview` has a source fallback of
0.7.0/code 7; the recorded live 0.8.0 publication overrides it to 0.8.0/code 8.
Set `MOBILE_PREVIEW_VERSION` and `MOBILE_PREVIEW_VERSION_CODE` only when promoting a
published release. The app validates the package, version code and
exact download URL. Update-check failures never block offline care or alarms.
