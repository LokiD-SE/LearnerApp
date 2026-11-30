import { describe, expect, it } from 'vitest';
import { ACCESS_BASELINE } from '../../src/content/access';
import { DEFAULT_PROFILES, OWNER_ID, profileId } from '../../src/store/profiles';
import { realIndex } from './helpers';

describe('content/access.yaml', () => {
  const subjects = new Set(realIndex().subjects.keys());
  it('names only real profiles and real courses (or "*")', () => {
    const profiles = new Set(DEFAULT_PROFILES.map(profileId));
    for (const [id, list] of Object.entries(ACCESS_BASELINE)) {
      expect(profiles.has(id), `unknown profile ${id}`).toBe(true);
      expect(id).not.toBe(OWNER_ID);
      for (const course of list) expect(course === '*' || subjects.has(course), course).toBe(true);
    }
  });
  it('gives every default non-owner profile courses, so a fresh browser is never empty', () => {
    for (const name of DEFAULT_PROFILES) {
      if (profileId(name) === OWNER_ID) continue;
      expect(ACCESS_BASELINE[profileId(name)]?.length, name).toBeGreaterThan(0);
    }
  });
});
