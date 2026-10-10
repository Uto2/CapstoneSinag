import React from 'react';
import api from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import TeacherClassWorkspace from '../../../../sinag_shared/TeacherClassWorkspace';
export default function ContentWorkspaceScreen() {
  const { teacher } = useAuth();
  return <TeacherClassWorkspace api={api} viewerId={teacher?.user_id || ''} remediationRoute="/remediation" accessRulesRoute="/access-rules" reviewQueueRoute="/review-queue" defaultTab="curriculum" />;
}
