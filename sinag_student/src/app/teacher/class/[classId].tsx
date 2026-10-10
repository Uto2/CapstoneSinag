import React from 'react';
import api from '../../../lib/api';
import { useAuth } from '../../../context/AuthContext';
import TeacherClassWorkspace from '../../../../../sinag_shared/TeacherClassWorkspace';

export default function ClassWorkspaceScreen() {
  const { teacher } = useAuth();
  return <TeacherClassWorkspace api={api} viewerId={teacher?.user_id || ''}
    remediationRoute="/teacher/remediation" accessRulesRoute="/teacher/access-rules" reviewQueueRoute="/teacher/review-queue" />;
}
