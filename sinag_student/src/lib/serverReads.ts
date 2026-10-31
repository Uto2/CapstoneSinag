import { QueryClient } from '@tanstack/react-query';
import { SessionReads } from '../../../sinag_shared/serverReads';
import { sessionScope } from './sessionScope';

export const studentReads = new SessionReads(new QueryClient(), () => {
  const { owner, epoch } = sessionScope();
  return owner ? `${owner}:${epoch}` : null;
}, process.env.EXPO_PUBLIC_PERFORMANCE_LOGS === 'true', process.env.EXPO_PUBLIC_DISABLE_READ_CACHE !== 'true');
