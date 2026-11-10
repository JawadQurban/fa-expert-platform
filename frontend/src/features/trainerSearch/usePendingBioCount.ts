import { useEffect, useState } from 'react';
import { getTrainerSearchService } from './trainerSearchService';

/**
 * `P-395` — the pending-bio count for the trainer area's «النبذ» tab badge, on
 * the trainer database and the speaker list (the bio review page counts its own
 * list). From `GET v1/internal/trainer-bios/count`, never derived here.
 *
 * `undefined` until it arrives, when the queue is empty, and when the viewer may
 * not review bios (`F-0401`, a 403) or the call fails: the tab then shows no
 * badge, as it did before, rather than a number nobody can trust.
 */
export function usePendingBioCount(): number | undefined {
  const [count, setCount] = useState<number | undefined>(undefined);
  useEffect(() => {
    let cancelled = false;
    void getTrainerSearchService()
      .getPendingBioCount()
      .then((result) => {
        if (!cancelled && result.ok && result.value.count > 0) {
          setCount(result.value.count);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);
  return count;
}
