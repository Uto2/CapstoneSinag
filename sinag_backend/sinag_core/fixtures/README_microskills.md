# Active micro-skill catalogue for local adaptive testing

`matatag_microskills.json` contains 276 active SINAG-authored micro-skills across
69 topic groups (four per topic). Local April 17, 2026 BOW PDF pages and SHA-256
fingerprints are included. See `output/phase1_schema/Curriculum_Local_Audit.md`.
Official competency codes remain null: the diagnostic decompositions and codes
are SINAG-authored, not official DepEd micro-skills. Teacher review remains pending;
active does not mean published or teacher-approved. Class adaptive flags stay off.

This is an import catalogue, not a Django loaddata fixture. To use it in an
isolated database, provide a JSON object mapping every `topic_key` to an existing
Skill UUID, with matching grade/term and a manually verified topic meaning:

    python manage.py seed_microskills --mapping path/to/local-topic-map.json
    python manage.py seed_microskills --mapping path/to/local-topic-map.json --apply

The first command validates without writing; the second atomically upserts.
Missing/duplicate parent mappings, grade/term mismatch and code reparenting fail.
No parent topics are silently created, renamed or moved. Repeat import preserves IDs.
The test suite creates synthetic parent topics and exercises this importer in
isolated databases. No shared DB mapping or import has been performed.
Migration 0042 remains a separate conservative historical backfill (inactive);
this new catalogue is explicitly active per owner instruction.
