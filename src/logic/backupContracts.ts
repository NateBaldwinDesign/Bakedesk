/** The weekly Sheet backup and the Back up now button (P6-T02, plan Section 7). */
import { z } from 'zod';

export const backupRunDataSchema = z.object({
  /** The new backup Sheet in the Backups folder. */
  fileId: z.string().min(1),
  name: z.string(),
  /** The shop's date when it was made, YYYY-MM-DD. */
  backedUpOn: z.string(),
  /** How many older backups went to the Drive trash. */
  removed: z.number().int().min(0),
});
export type BackupRunData = z.infer<typeof backupRunDataSchema>;
