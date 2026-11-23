import React from 'react';
import api, { readGet } from '../../lib/api';
import { studentReads } from '../../lib/serverReads';
import TeacherReviewQueue from '../../../../sinag_shared/TeacherReviewQueue';

export default function ReviewQueueScreen() {
  return (
    <TeacherReviewQueue
      host="combined"
      api={api}
      readGet={readGet}
      readsCache={studentReads}
      classRoute="/teacher/class/[classId]"
      remediationRoute="/teacher/remediation"
    />
  );
}
