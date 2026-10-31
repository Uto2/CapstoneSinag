# Official DepEd MATATAG & Three-Term Budget of Work (BOW) Curriculum Pack

All curriculum files in this directory are extracted **verbatim** from official Department of Education (DepEd) documents published on the DepEd LR Portal (`https://sites.google.com/deped.gov.ph/deped-lrportal`):

## Primary Official DepEd PDF Sources
1. `FINAL_MATATAG_Mathematics_CG_2023_Grades_1_10.pdf` — *MATATAG K to 10 Curriculum of the K to 12 Program: Mathematics Grades 1–10* (August 2023, Pages 52–69 for Grades 7–10)
2. `G7_Three_Term_BOW_Math.pdf` — *Grade 7 Three-Term Budget of Work for Learning Competencies* (Updated April 17, 2026)
3. `G8_Three_Term_BOW_Math.pdf` — *Grade 8 Three-Term Budget of Work for Learning Competencies* (Updated April 17, 2026)
4. `G9_Three_Term_BOW_Math.pdf` — *Grade 9 Three-Term Budget of Work for Learning Competencies* (Updated April 17, 2026)
5. `G10_Three_Term_BOW_Math.pdf` — *Grade 10 Three-Term Budget of Work for Learning Competencies* (Updated April 17, 2026)
6. Official DepEd Self-Learning Modules (SLMs) from `/subjects/grade-7-10/mathematics` mapped to First, Second, and Third Term per the Three-Term BOW.

## Indexed Grade x Domain Files (12 Total)
- `DepEd_MATATAG_G7_number_and_algebra_3Term_BOW_CG.txt` (`grade_level=7`, `domain="Number and Algebra"`)
- `DepEd_MATATAG_G7_measurement_and_geometry_3Term_BOW_CG.txt` (`grade_level=7`, `domain="Measurement and Geometry"`)
- `DepEd_MATATAG_G7_data_and_probability_3Term_BOW_CG.txt` (`grade_level=7`, `domain="Data and Probability"`)
- `DepEd_MATATAG_G8_number_and_algebra_3Term_BOW_CG.txt` (`grade_level=8`, `domain="Number and Algebra"`)
- `DepEd_MATATAG_G8_measurement_and_geometry_3Term_BOW_CG.txt` (`grade_level=8`, `domain="Measurement and Geometry"`)
- `DepEd_MATATAG_G8_data_and_probability_3Term_BOW_CG.txt` (`grade_level=8`, `domain="Data and Probability"`)
- `DepEd_MATATAG_G9_number_and_algebra_3Term_BOW_CG.txt` (`grade_level=9`, `domain="Number and Algebra"`)
- `DepEd_MATATAG_G9_measurement_and_geometry_3Term_BOW_CG.txt` (`grade_level=9`, `domain="Measurement and Geometry"`)
- `DepEd_MATATAG_G9_data_and_probability_3Term_BOW_CG.txt` (`grade_level=9`, `domain="Data and Probability"`)
- `DepEd_MATATAG_G10_number_and_algebra_3Term_BOW_CG.txt` (`grade_level=10`, `domain="Number and Algebra"`)
- `DepEd_MATATAG_G10_measurement_and_geometry_3Term_BOW_CG.txt` (`grade_level=10`, `domain="Measurement and Geometry"`)
- `DepEd_MATATAG_G10_data_and_probability_3Term_BOW_CG.txt` (`grade_level=10`, `domain="Data and Probability"`)

## Management Commands
```bash
# 1. Index all 12 official DepEd Grade x Domain files into CurriculumDocument & DocumentEmbedding:
python manage.py ingest_curriculum --official-deped-pack --clean-legacy

# 2. Align Skill catalog across Grades 7-10 (Terms 1-3) to the official DepEd Three-Term BOW:
python manage.py prepare_curriculum_showcase --seed-official-bow --apply
```
