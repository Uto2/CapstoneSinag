# BKT mastery and teacher-approved follow-up quizzes

## Behavior

- Generation instructions require math questions and exclude trivia about module
  origins, authors, filenames, publishers or curriculum codes. RAG sources remain
  available as metadata for teacher review. Instructions guide generation; they
  do not replace review of mathematical accuracy and relevance.
- A finalized assessment below backend mastery queues a `mastery_followup` job.
  A perfect quiz score does not bypass this check. Assisted assessments can request
  fresh independent evidence; practice and repeats containing only previously seen
  evidence do not trigger another job.
- The existing AI worker generates outside submission transactions. Fixed quizzes
  request four independent multiple-choice problems; adaptive quizzes request
  three problems per difficulty tier. Repeated normalized problem text is rejected;
  adaptive pools also check problem families. Teachers still review semantic novelty.
- Drafts appear in the owning teacher's AI Review Queue. Approval publishes and
  assigns the next assessment only to the source student. Rejection, generation
  and approval never update mastery. Eligible answers on the next quiz continue
  from the student's saved BKT probability.
- Existing struggle support already produces reviewed practice and a follow-up;
  it takes precedence to avoid duplicate generation for the same run.
- Submission replays cannot create duplicate jobs. Worker leases, bounded retries
  and sanitized errors follow the existing job infrastructure. Provider failure
  does not roll back completed answers. Failed/rejected requests need teacher
  attention through the existing authoring tools.
- Completion responses, attempt summaries and reports include `mastery_followup`.
  Status moves from `queued`/`running` to `awaiting_teacher`, then `ready` on
  approval. Ready responses contain the targeted quest and assignment IDs.
  Draft questions/answer keys are not included in these student status responses.
- The student result screen shows follow-up status and a Next quiz action after
  approval. Its mastery badge requires both the probability threshold and the
  backend's `mastered` decision.

## What the mastery percentage means

The percentage is the updated BKT probability, not quiz accuracy or XP. Completing
a module is participation completion, not an automatic mastery award.

Fixed text-answer defaults are P(L0)=0.30, P(T)=0.10, P(S)=0.10 and P(G)=0.20.
One correct answer moves the estimate from 30% to approximately 69.3%. A perfect
one-question quiz is therefore still below the 95% threshold. Multiple-choice
formats adjust guessing to account for the number of choices.

Adaptive parameters by tier:

| Tier | Learning P(T) | Slip P(S) | Baseline guess P(G) |
| --- | --- | --- | --- |
| Easy | 0.10 | 0.05 | 0.30 |
| Medium | 0.10 | 0.10 | 0.20 |
| Hard | 0.10 | 0.15 | 0.10 |

Adaptive mastery also requires at least four eligible independent observations,
a correct independent hard answer, two distinct problem families, a correct
latest response and at least four direct questions. A perfect easy-only run can
remain Learning even above 95%. The default run limit is twelve direct questions.

Mastery remains per student, per skill. Lessons teaching the same skill share
that state. This change does not add separately calibrated lesson parameters or
change the BKT algorithm, threshold, XP rules or completion rules.

## RAG

The existing pipeline splits curriculum into chunks, stores embeddings, retrieves
matching passages by grade/domain and similarity, and includes them in generation
prompts. Source metadata is saved for review. An index containing matching
embeddings and configured provider credentials/model are required. Mocked tests
verify integration; they do not verify a deployed index or live provider account.

## Activation

Apply migration `0050_mastery_followup_jobs` to the intended database before
running the updated backend. With that environment configured, from `sinag_backend`:

```powershell
.\venv\Scripts\python.exe manage.py migrate
.\venv\Scripts\python.exe manage.py process_ai_jobs --kind mastery_followup --limit 10
```

The worker processes a bounded batch and exits. Schedule it regularly, or run the
existing `process_ai_jobs` schedule without a kind filter to handle every draft
category. This implementation does not start a persistent scheduler or migrate
the deployed database. Tests use an isolated temporary database.
