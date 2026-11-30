/**
 * The access list published with the app (content/access.yaml): which courses each non-owner profile may
 * open on a fresh browser. The owner's changes in Manage are saved per browser and win over this list
 * there; to publish them for every device, copy the generated file into content/access.yaml.
 */
import { z } from 'zod';
import rawAccess from '../../content/access.yaml';

export const ALL_COURSES = '*';

export const AccessFileSchema = z.record(z.string(), z.array(z.string()));
export type AccessBaseline = z.infer<typeof AccessFileSchema>;

const parsed = AccessFileSchema.safeParse(rawAccess ?? {});
export const ACCESS_BASELINE: AccessBaseline = parsed.success ? parsed.data : {};
