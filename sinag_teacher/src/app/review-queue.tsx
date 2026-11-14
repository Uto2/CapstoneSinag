import React from 'react';
import api from '../lib/api';
import TeacherReviewQueue from '../../../sinag_shared/TeacherReviewQueue';

export default function ReviewQueueScreen() {
  return <TeacherReviewQueue host="standalone" api={api} classRoute="/class/[classId]" remediationRoute="/remediation" />;
}
