import React from 'react';
import api from '../../lib/api';
import TeacherReviewQueue from '../../../../sinag_shared/TeacherReviewQueue';

export default function ReviewQueueScreen() {
  return <TeacherReviewQueue host="combined" api={api} classRoute="/teacher/class/[classId]" remediationRoute="/teacher/remediation" />;
}
