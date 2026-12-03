# Learner app audit and recommendations

Audit date: 2026-12-02. Scope: curriculum, learning model, UX and engagement, architecture, measured against
common practice on leading learning platforms.

**How this was done.** Read `README.md`, `docs/ARCHITECTURE.md`, `docs/MASTERY_MODEL.md`, `docs/PLAN.md`, the
content schema, `src/domain/*`, `src/store/*`, the exercise, review, home and progress UI, and the build output.
Content statistics were computed by parsing every published lesson under `content/lessons/` (196 lessons).
**Not done:** the live app was not run in a browser, load time was not measured on a device, lesson prose was
not reviewed for accuracy. Platform comparisons come from general knowledge, not fresh research; treat them as
direction, not citations.

## Status (2026-12-03)

Done since the audit (details in [PLAN.md](PLAN.md), Increment 11): option shuffle and the rebalance of the
multiple-choice bank (the correct option is now the unique longest in 18% of questions, was 79%, and the unique
shortest in 5%; enforced by `tests/unit/mcq-balance.test.ts`); the proficiency rule; the daily review limit;
attempt compaction; optional free sync through an encrypted GitHub gist; six new Playwright lessons.
Still open: verified test-result import, confidence capture, FSRS-lite, in-browser Python, spoken interview
practice, expanding mobile testing and API-testing practice.

## 1. Executive summary

1. **Multiple-choice answers are guessable, which weakens mastery and placement.** `McqBody` renders options in
   source order (`src/ui/components/ExerciseCard.tsx`, no shuffle). In the content, the correct answer is the
   first option in **97%** of single-answer MCQs (1,201 items) and **98%** of placement questions (575 of 588).
   It is also the longest option in 79-84% of items. Placement marks a lesson "tested out" when every question
   is correct, so always choosing the first option skips almost every lesson. MCQs also count as
   application/analysis evidence toward "Proficient".
2. **The course mix has drifted.** Tracks I-L hold 129 of 196 lessons and about 253 of 312 hours. The original
   testing core (payments, API, mobile, Foundations, Playwright, UI automation) is 4-14 lessons per track:
   Mobile is 4.8 h and Playwright 3.7 h. API testing, payments, mobile and Foundations have **no coding
   exercises**. The home hero still describes only payments, API and mobile testing, Java and automation.
3. **Practice is not verified in the app.** 911 of 2,500 exercises (36%) are self-graded against a rubric. All
   366 coding exercises run on the learner's machine, and "the tests pass" is a self-claim.
4. **Spaced repetition is fixed and unbounded.** Leitner boxes are fixed (1, 3, 7, 16, 35, 90 days); `lapses`
   is stored but unused; `dueReviews` returns everything due with no cap. With 1,338 recall cards plus 2,500
   exercises entering the queue, a learner who finished everything and answered well would face roughly 150
   reviews a day over the first five months (estimate: about 3,800 items x 6 reviews / 150 days). There is no
   daily goal, streak or confidence rating.
5. **Delivery and data limits.** All content ships in one bundle (13 MB raw, 4.2 MB gzipped; `dist/` is 18 MB,
   all precached) and is validated with zod at startup. Progress is device-local (export/import only).
   Attempts are capped at 2,000 (`MAX_ATTEMPTS_KEPT`); whether mastery depends on trimmed attempts is unchecked.

## 2. Measured facts

| Measure                      | Value                                                                    |
| ---------------------------- | ------------------------------------------------------------------------ |
| Published lessons / hours    | 196 / about 312                                                          |
| Exercises                    | 2,500 (1,589 auto-graded, 911 self-graded, 366 coding)                   |
| Exercise types               | mcq 1,201 in lessons; debug, order, short, testdesign, interview, coding |
| Recall cards / placement Qs  | 1,338 / 628 (588 MCQ, 26 debug, 14 order)                                |
| Interview bank               | 180 questions across 14 files                                            |
| Single-answer MCQ, correct   | option 1 in 97%; the longest option in 84%                               |
| Placement MCQ, correct       | option 1 in 98%; the longest option in 79%                               |
| Exercises with no follow-up  | 1,888 of 2,500                                                           |
| Concepts with at most 1 item | 23 of 627 (average 4.0 exercises per concept)                            |
| Main JS bundle               | 13.07 MB raw, 4.23 MB gzip                                               |

Per track:

| Track (lessons)          | Hours | Exercises | Coding | Auto-graded | Recall cards |
| ------------------------ | ----- | --------- | ------ | ----------- | ------------ |
| AI engineering (36)      | 70.5  | 533       | 96     | 64%         | 273          |
| Performance testing (31) | 72.6  | 573       | 93     | 67%         | 208          |
| Security testing (30)    | 72.6  | 550       | 90     | 67%         | 200          |
| Full stack (32)          | 38.1  | 347       | 54     | 58%         | 254          |
| Payments testing (14)    | 11.3  | 98        | 0      | 60%         | 82           |
| API testing (10)         | 8.1   | 72        | 0      | 61%         | 58           |
| Frameworks (8)           | 8.7   | 61        | 5      | 52%         | 50           |
| Java (8)                 | 7.0   | 64        | 16     | 55%         | 51           |
| Foundations (8)          | 6.4   | 60        | 0      | 63%         | 48           |
| Payment architecture (5) | 4.3   | 36        | 0      | 58%         | 30           |
| Mobile testing (6)       | 4.8   | 44        | 0      | 59%         | 36           |
| Playwright (4)           | 3.7   | 30        | 8      | 53%         | 24           |
| UI automation (4)        | 3.6   | 32        | 4      | 66%         | 24           |

## 3. Gap analysis

| Area / track         | Current state                                                                              | Leading platform benchmark                                         | Recommended improvement                                                                                                                 | Impact   |
| -------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| Assessment integrity | MCQ options unshuffled; correct is first in 97%, longest in about 80%                      | Randomised options and plausible distractors (Brilliant, Coursera) | Seeded per-attempt shuffle for lesson, review and placement MCQs; content lint for position and length balance; rebalance items         | **High** |
| Mastery validity     | An auto-graded MCQ can satisfy the "application/analysis >= 0.8" condition                 | Code or task judged by a runner (Exercism, Codecademy)             | Proficient needs a non-MCQ or verified-code item; down-weight MCQ-only evidence                                                         | **High** |
| Spaced repetition    | Fixed Leitner boxes, no cap, no ease                                                       | FSRS/Anki per-item stability; Duolingo short daily sessions        | Daily cap, prioritise lapsed and weak items, due forecast; later an FSRS-lite using stored `reviews` and `lapses`                       | **High** |
| Code practice        | 366 coding exercises run locally; "tests pass" self-ticked                                 | Test runner feedback in the platform (Exercism, Codecademy)        | `practice/verify.sh` writes a result JSON that the app imports to tick "tests pass"; Pyodide for numpy/pandas/sklearn-only ML exercises | **High** |
| Testing-track depth  | API, payments, mobile, Foundations have 0 coding exercises; Mobile 4.8 h; Playwright 3.7 h | Project-based testing courses                                      | API exercises against the SandPay target; mobile simulation labs; expand Playwright to 10+ lessons                                      | **High** |
| Engagement           | No streak, goal or reminder                                                                | Streaks and daily goals (Duolingo); daily nudge (Brilliant)        | Daily goal, streak with a freeze, weekly summary; opt-out                                                                               | Med      |
| Self-assessment      | Rubric ticks; no confidence capture                                                        | Self-rating (Anki); peer review (Coursera)                         | Confidence before reveal; calibration view (sure-and-wrong is the key signal)                                                           | Med      |
| Onboarding and copy  | Stale hero; home path is the payments core path; placement offered for the main path only  | Per-language placement (Duolingo)                                  | Role/goal chooser, refreshed copy, per-path placement                                                                                   | Med      |
| Interview practice   | Timed rounds, 180 questions, no spoken practice                                            | Mock-interview platforms                                           | Recording timer and a delivery self-check; keep everything local                                                                        | Med      |
| Delivery performance | One eager 13 MB bundle; full content validation at startup                                 | Per-course code splitting                                          | Validate at build time; per-course lazy chunks with a manifest; opt-in per-course offline                                               | Med      |
| Data retention       | 2,000-attempt cap                                                                          | Full history                                                       | Verify mastery does not depend on trimmed attempts; otherwise keep per-item summaries                                                   | Med      |
| Sync and community   | Single device, five local profiles                                                         | Cloud sync, mentors, community                                     | Sync through an encrypted export file; shareable interview reports a mentor can mark                                                    | Low-Med  |
| AI tutoring          | None; per-option misconception feedback is the substitute                                  | AI tutors (Khanmigo, Duolingo Max, Coursera)                       | Optional, off by default: bring-your-own-key "explain my answer" and rubric pre-grading (needs an owner decision)                       | Low now  |

## 4. Prioritised recommendations

Ranked by value for effort. Items 1-3 fix correctness problems and come before any new feature.

1. **Shuffle MCQ options and rebalance the answer key.** A seeded shuffle (per exercise id and attempt) in
   `McqBody` and the placement page, plus a unit test that simulates "always pick the first option" and expects
   about 25% on a four-option bank. Then add a content-test rule limiting any answer position to a share of the
   bank and flagging items whose correct option is the longest. The 1,201 existing items need a one-off rebalance
   (the distractors in about 80% of items need lengthening or the key needs shortening).
2. **Tighten what counts as proficiency.** Require at least one non-MCQ or verified-code item at 0.8 or more for
   "Proficient", or weight MCQ evidence below self-assessed evidence. Update `docs/MASTERY_MODEL.md` and the
   unit tests together, as `CLAUDE.md` requires.
3. **Cap and prioritise reviews.** A daily limit (20-30 items), lapsed and weak items first, a "due this week"
   forecast on the Review and Home pages, and a "catch up" mode that does not punish a backlog.
4. **Import verified test results.** Make `practice/verify.sh` (and per-exercise runs) write a small result JSON;
   Progress gets an Import results action that ticks "the tests pass" and marks the attempt as verified. This
   keeps the app static and offline and is the biggest honesty gain for the 366 coding exercises.
5. **Fill the testing core's practice gap.** Add runnable exercises to API testing (against
   `practice/perf/support/sandpay_target.py` or a new small target), payments (data-driven reconciliation),
   mobile (adb/logcat parsing, lifecycle state machine; device-free) and Foundations. Grow Playwright to at
   least 10 lessons (traces, auth state, component testing, sharding, CI).
6. **Add confidence capture and calibration.** A one-tap confidence rating before revealing the answer; a
   calibration chart on the Progress page.
7. **Engagement, minimal.** A daily goal (reviews plus one lesson step), a streak with a freeze, a weekly
   summary. Opt-out, local only.
8. **Refresh the entry experience.** New hero copy covering all 13 courses, a goal/role chooser, placement per
   path, and the per-profile course list on the home page.
9. **Split content per course.** Validate at build time, lazy-load per-course chunks behind a manifest, and make
   offline precaching per course (opt-in). Target under 1 MB gzipped on first load.
10. **FSRS-lite.** Per-item ease using the stored `reviews` and `lapses` fields. Needs real review history;
    start by logging, then switch the scheduler once there is enough data.
11. **Spoken interview practice.** A recording timer and a delivery rubric (structure, length, fillers), local
    only.
12. **Optional network features (owner decision).** Bring-your-own-key AI explanations and pre-grading, and
    encrypted sync. These conflict with the "no network calls at runtime" rule, so they must be opt-in and off
    by default.

Housekeeping found during the audit:

- `docs/PLAN.md` still has an unchecked item, "Interview question bank entries for both tracks" under
  Increment 10, although both banks exist (19 and 21 questions).
- Verify whether mastery reads from `attempts` before relying on the 2,000-attempt cap.
- 1,888 exercises have no `followUp`; the transfer-practice field is mostly unused.

## 5. Track-by-track recommendations

- **Foundations (8).** Add runnable exercises (a bug-report linter, an equivalence-class generator) and a
  cumulative checkpoint at the end of the course.
- **Payments testing (14) and payment architecture (5).** Scenario labs against the SandPay shop and API;
  data-driven reconciliation exercises (CSV in, expected breaks out); one trace-reading lab with real logs.
  Payment architecture is 4.3 h, thin for a root-cause-analysis course.
- **API testing (10).** The largest gap: zero coding exercises. Add pytest/requests or Playwright API exercises
  for the negative matrix, JSON Schema validation, pagination and rate limits, with a verify script.
- **Mobile testing (6).** Expand to 12 or more lessons (accessibility, permissions, networking, battery and
  performance). Device-free simulations first, as the Appium contexts exercise already does.
- **Java (8), UI automation (4), frameworks (8).** Add a flaky-test triage exercise, CI log reading, and a
  "build the framework from a spec" checkpoint.
- **Playwright (4).** Expand to 10 or more lessons: trace viewer, authentication state, component testing,
  sharding and CI. It is the thinnest track relative to its market value.
- **Full stack (32).** The best-supported track (54 runnable exercises). Add a "review this pull request"
  exercise type and a build-then-grade capstone checklist.
- **AI engineering (36).** Only 3 recognition items out of 533, so there is little scaffolding for beginners.
  Add worked-example-then-fade sequences in ML foundations, run those exercises in the browser (Pyodide), and
  label scripted-LLM exercises so they are not mistaken for real API behaviour.
- **Performance (31) and security (30).** Heavy setup (JMeter, venvs, ZAP). Add a `verify.sh doctor` command and
  a setup checklist in the app, plus a timed mini-assessment per module.
- **Interview bank (180).** Tag questions by company loop and by weakness; add spoken mode (item 11).

## 6. Phased roadmap

### Phase 1: quick wins (1-2 weeks)

- **Deliverables:** MCQ and placement shuffle; content lint for answer position and length; rebalanced
  items; non-MCQ requirement for Proficient; daily review cap and due forecast; refreshed home copy; PLAN.md
  cleanup; attempts-cap check.
- **Dependencies:** none beyond the existing tests (`grading`, `mastery`, `placement`, `content`).
- **Success metrics:**
  - First-option-correct rate within 25% +/- 5 points; correct-is-longest rate under 40%.
  - An always-pick-first simulation scores about 25% on placement.
  - Median review session is 20-30 items.
  - `npm run check` green.

### Phase 2: core upgrades (1-2 months)

- **Deliverables:** verified test-result import; Pyodide ML-foundations exercises; confidence capture and
  calibration view; daily goal and streak; per-course lazy-loaded content; API-testing and Playwright
  expansion (about 10 lessons and 20 exercises); FSRS-lite logging.
- **Dependencies:** `STATE_VERSION` bump and migration in `src/store/storage.ts`; build-time validation
  before code splitting; `docs/MASTERY_MODEL.md` updated with each rule change.
- **Success metrics:**
  - Initial JS under 1 MB gzipped.
  - Verified (not self-ticked) passes above 60% of coding attempts.
  - 7-day return rate and review completion rate, measured locally.
  - Zero coding-exercise-free testing tracks.

### Phase 3: differentiators (2-4 months, after the network decision)

- **Deliverables:** optional bring-your-own-key AI explain and pre-grade; spoken interview practice;
  encrypted cross-device sync; mentor-markable shareable reports; mobile lab track; item-difficulty
  calibration from stored attempts for adaptive sequencing; FSRS-lite scheduler.
- **Dependencies:** owner decision on opt-in network features; privacy review; the Phase 2 result-import
  format, which can double as the sync schema.
- **Success metrics:**
  - Calibration gap (confidence minus correctness) shrinks over a learner's first month.
  - 30-day retention on mastered items is at least 80%.
  - Mock-interview band improves from a learner's first to third attempt.

## 7. Decisions needed from the owner

1. Allow opt-in network features (bring-your-own-key AI, sync), or keep the app fully offline?
2. Which testing-core track should be expanded first: API testing, Playwright or mobile?
3. Is a daily cap on reviews acceptable as a default (it changes the current "everything due" behaviour)?
