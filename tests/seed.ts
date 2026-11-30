import { seedSchema } from '../src/logic/model';
import raw from './fixtures/seed.json';

/** The Section 9.5 test shop, checked against the model so a typo in the fixture fails loudly. */
export const seed = seedSchema.parse(raw);
