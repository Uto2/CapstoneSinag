import { QueryClient } from '@tanstack/react-query';
import { SessionReads } from '../../../sinag_shared/serverReads';

let owner: string | null = null;
let epoch = 0;
export const teacherReads = new SessionReads(new QueryClient(), () => owner ? `${owner}:${epoch}` : null,
  process.env.EXPO_PUBLIC_PERFORMANCE_LOGS === 'true', process.env.EXPO_PUBLIC_DISABLE_READ_CACHE !== 'true');

export function setTeacherReadOwner(identity: string | null) {
  epoch += 1;
  owner = identity;
  teacherReads.clear();
}
