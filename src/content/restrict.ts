/**
 * Content control: the index a restricted profile gets. Everything outside the allowed
 * subjects (courses) is removed from the index, so no page can list, search, open, practise
 * or interview on it - the guard does not depend on each page remembering to check.
 */
import type { ContentIndex } from './validate';

export function restrictIndex(index: ContentIndex, allowed: ReadonlySet<string>): ContentIndex {
  const refs = new Map([...index.refs].filter(([, ref]) => allowed.has(ref.subjectId)));
  const lessons = new Map(
    [...index.lessons]
      .filter(([id]) => refs.has(id))
      .map(([id, lesson]) => [
        id,
        {
          ...lesson,
          prerequisites: lesson.prerequisites.filter((p) => refs.has(p)),
          next: lesson.next.filter((n) => refs.has(n)),
        },
      ]),
  );
  const subjects = new Map([...index.subjects].filter(([id]) => allowed.has(id)));
  const modules = new Map([...index.modules].filter(([, mod]) => allowed.has(mod.subjectId)));
  const conceptLesson = new Map([...index.conceptLesson].filter(([, lessonId]) => lessons.has(lessonId)));
  // A path is available only when every lesson in it is.
  const paths = index.curriculum.paths.filter((path) => path.lessons.every((id) => refs.has(id)));
  // A stage with none of the allowed lessons is hidden too, so the home page lists only what they can open.
  const stageIds = new Set([...refs.values()].map((ref) => ref.stageId));
  const curriculum = {
    ...index.curriculum,
    stages: index.curriculum.stages.filter((s) => stageIds.has(s.id)),
    subjects: index.curriculum.subjects.filter((s) => allowed.has(s.id)),
    paths,
  };
  const interviews = index.interviews && {
    ...index.interviews,
    questions: new Map(
      [...index.interviews.questions].filter(
        ([, q]) => !q.subjects || q.subjects.some((s) => allowed.has(s)),
      ),
    ),
  };
  return { ...index, curriculum, lessons, refs, subjects, modules, conceptLesson, interviews };
}

/** True when the id names a lesson, subject or path that the full index has but this one hides. */
export const isHidden = (full: ContentIndex, visible: ContentIndex, lessonId: string) =>
  full.refs.has(lessonId) && !visible.refs.has(lessonId);
