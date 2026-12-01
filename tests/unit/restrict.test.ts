import { describe, expect, it } from 'vitest';
import { restrictIndex } from '../../src/content/restrict';
import { realIndex } from './helpers';

describe('restrictIndex', () => {
  const full = realIndex();
  const index = restrictIndex(full, new Set(['api-testing']));

  it('keeps only the allowed subject and nothing of any other', () => {
    expect([...index.subjects.keys()]).toEqual(['api-testing']);
    expect(index.refs.size).toBeGreaterThan(0);
    for (const ref of index.refs.values()) expect(ref.subjectId).toBe('api-testing');
    for (const lesson of index.lessons.values()) expect(lesson.subject).toBe('api-testing');
    for (const mod of index.modules.values()) expect(mod.subjectId).toBe('api-testing');
    expect(index.lessons.has('test-design-techniques')).toBe(false);
  });
  it('lists only the stages that still have an allowed lesson', () => {
    const used = new Set([...index.refs.values()].map((ref) => ref.stageId));
    expect(index.curriculum.stages.length).toBeGreaterThan(0);
    expect(index.curriculum.stages.length).toBeLessThan(full.curriculum.stages.length);
    for (const stage of index.curriculum.stages) expect(used.has(stage.id)).toBe(true);
    expect(restrictIndex(full, new Set()).curriculum.stages).toEqual([]);
  });
  it('leaves no dangling prerequisite, next, path or concept reference', () => {
    for (const lesson of index.lessons.values()) {
      for (const id of [...lesson.prerequisites, ...lesson.next]) expect(index.refs.has(id)).toBe(true);
    }
    for (const path of index.curriculum.paths) {
      for (const id of path.lessons) expect(index.refs.has(id)).toBe(true);
    }
    for (const lessonId of index.conceptLesson.values()) expect(index.lessons.has(lessonId)).toBe(true);
  });
  it('an empty allow-list hides everything, and the full index is untouched', () => {
    const none = restrictIndex(full, new Set());
    expect(none.refs.size).toBe(0);
    expect(none.curriculum.paths).toEqual([]);
    expect(full.subjects.size).toBeGreaterThan(1);
  });
  it('interview questions tied to other subjects are removed', () => {
    for (const q of index.interviews!.questions.values()) {
      expect(!q.subjects || q.subjects.includes('api-testing')).toBe(true);
    }
  });
});
