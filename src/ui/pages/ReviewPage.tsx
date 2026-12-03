import { useState } from 'preact/hooks';
import type { ContentIndex } from '../../content/validate';
import { useProgress } from '../../store/ProgressContext';
import { dueForecast, nextDueDate, reviewPlan, type ReviewItem } from '../../store/selectors';
import { REVIEW_LIMIT_CHOICES, setDailyReviewLimit } from '../../store/state';
import { formatDate, percent } from '../components/Badges';
import { ExerciseCard } from '../components/ExerciseCard';
import { RecallCardView } from '../components/RecallCard';
import { href } from '../router';

/** How many more to review when the learner chooses to carry on past today's limit. */
const MORE_STEP = 30;

const limitLabel = (limit: number) => (limit === 0 ? 'No limit' : `${limit} a day`);

function LimitPicker() {
  const { state, update } = useProgress();
  return (
    <p class="review-limit">
      <label>
        Daily review limit{' '}
        <select
          value={state.settings.dailyReviewLimit}
          onChange={(event) =>
            update((s) => setDailyReviewLimit(s, Number((event.currentTarget as HTMLSelectElement).value)))
          }
        >
          {REVIEW_LIMIT_CHOICES.map((choice) => (
            <option key={choice} value={choice}>
              {limitLabel(choice)}
            </option>
          ))}
        </select>
      </label>
      <span class="muted small">
        {' '}
        Items that wait come back the next day, forgotten ones first, so a missed day never becomes a wall of
        reviews.
      </span>
    </p>
  );
}

function Forecast({ index }: { index: ContentIndex }) {
  const { state, now } = useProgress();
  const today = now();
  const counts = dueForecast(index, state, today, 7);
  if (counts.every((count) => count === 0)) return null;
  return (
    <section aria-labelledby="forecast-title" class="review-forecast">
      <h2 id="forecast-title">Coming up</h2>
      <ul class="forecast">
        {counts.map((count, offset) => {
          const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);
          return (
            <li key={offset}>
              <span class="forecast-day">
                {offset === 0 ? 'Today' : day.toLocaleDateString(undefined, { weekday: 'short' })}
              </span>
              <span class="forecast-count">{count}</span>
            </li>
          );
        })}
      </ul>
      <p class="muted small">Items becoming due each day (today also counts anything overdue).</p>
    </section>
  );
}

export function ReviewPage({ index }: { index: ContentIndex }) {
  const { state, now } = useProgress();
  // The session works on the items chosen when it started, so answering one (which
  // reschedules it) doesn't reshuffle the queue under the learner.
  const [session, setSession] = useState<ReviewItem[]>(() => reviewPlan(index, state, now()).session);
  const [position, setPosition] = useState(0);
  const [results, setResults] = useState<number[]>([]);
  const [answered, setAnswered] = useState(false);

  const plan = reviewPlan(index, state, now());
  const startMore = () => {
    const step = plan.limit === 0 ? MORE_STEP : Math.min(plan.limit, MORE_STEP);
    setSession(reviewPlan(index, state, now(), step).session);
    setPosition(0);
    setResults([]);
    setAnswered(false);
  };
  const moreButton = plan.held > 0 && (
    <button type="button" class="button secondary" onClick={startMore}>
      Review {Math.min(plan.held, plan.limit === 0 ? MORE_STEP : Math.min(plan.limit, MORE_STEP))} more now
    </button>
  );

  if (session.length === 0) {
    const next = nextDueDate(index, state, now());
    const limitReached = plan.held > 0;
    return (
      <section class="page narrow">
        <h1 tabIndex={-1}>Review</h1>
        <div class="empty-state">
          {limitReached ? (
            <>
              <p>
                You have reached today's limit ({plan.limit} reviews). {plan.held}{' '}
                {plan.held === 1 ? 'item is' : 'items are'} still due and will be waiting tomorrow.
              </p>
              <p class="muted">
                Stopping here is fine - a steady daily habit beats a long catch-up. You can also carry on.
              </p>
              <div class="row">
                {moreButton}
                <a class="button primary" href={href.learn()}>
                  Continue learning
                </a>
              </div>
            </>
          ) : (
            <>
              <p>Nothing is due right now.</p>
              <p class="muted">
                {next
                  ? `The next item is due on ${formatDate(next.toISOString())}.`
                  : 'Mark a lesson as read or answer its exercises, and they will come back here on a spaced schedule.'}
              </p>
              <a class="button primary" href={href.learn()}>
                Continue learning
              </a>
            </>
          )}
        </div>
        <Forecast index={index} />
        <LimitPicker />
      </section>
    );
  }

  if (position >= session.length) {
    const average = results.reduce((sum, r) => sum + r, 0) / Math.max(results.length, 1);
    return (
      <section class="page narrow">
        <h1 tabIndex={-1}>Review complete</h1>
        <p>
          You reviewed {results.length} {results.length === 1 ? 'item' : 'items'} with an average of{' '}
          {percent(average)}. Items you found hard come back sooner; easy ones wait longer.
        </p>
        {plan.held > 0 && (
          <p class="muted">
            {plan.held} more {plan.held === 1 ? 'item is' : 'items are'} due; they will be here tomorrow, or
            you can carry on now.
          </p>
        )}
        <div class="row">
          {moreButton}
          <a class="button primary" href={href.home()}>
            Back to home
          </a>
        </div>
        <Forecast index={index} />
        <LimitPicker />
      </section>
    );
  }

  const item = session[position]!;
  const onRecorded = (credit: number) => {
    setResults((r) => [...r, credit]);
    setAnswered(true);
  };

  return (
    <section class="page narrow">
      <h1 tabIndex={-1}>Review</h1>
      <p class="muted">
        Item {position + 1} of {session.length} · from{' '}
        <a href={href.lesson(item.lesson.id)}>{item.lesson.title}</a>
        {plan.held > 0 && ` · ${plan.held} more waiting for tomorrow`}
      </p>
      <progress max={session.length} value={position} aria-label="Review progress" />
      <div key={item.key} class="review-item">
        {item.kind === 'exercise' ? (
          <ExerciseCard
            lesson={item.lesson}
            exercise={item.exercise}
            mode="review"
            practice={index.curriculum.practice}
            onRecorded={onRecorded}
          />
        ) : (
          <RecallCardView lesson={item.lesson} card={item.card} mode="review" onRecorded={onRecorded} />
        )}
      </div>
      <div class="row">
        <button
          type="button"
          class="button primary"
          disabled={!answered}
          onClick={() => {
            setAnswered(false);
            setPosition((p) => p + 1);
          }}
        >
          {position + 1 === session.length ? 'Finish' : 'Next item'}
        </button>
        {!answered && <span class="hint-text">Answer to continue.</span>}
      </div>
    </section>
  );
}
