import React from 'react';
import TeacherRemediationScreen from '../../../../sinag_shared/TeacherRemediationScreen';
import api from '../../lib/api';
import { useAuth } from '../../context/AuthContext';

export default function RemediationRoute() {
  const { teacher } = useAuth();
  return <TeacherRemediationScreen api={api} viewerId={teacher?.user_id} />;
}
