import React from 'react';
import api, { readGet } from '../lib/api';
import { teacherReads } from '../lib/serverReads';
import TeacherReviewQueue from '../../../sinag_shared/TeacherReviewQueue';

export default function ReviewQueueScreen() {
  return (
    <TeacherReviewQueue
      host="standalone"
      api={api}
      readGet={readGet}
      readsCache={teacherReads}
      classRoute="/class/[classId]"
      remediationRoute="/remediation"
    />
  );
}
