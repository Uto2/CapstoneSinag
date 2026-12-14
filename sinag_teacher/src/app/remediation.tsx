import React from 'react';
import TeacherRemediationScreen from '../../../sinag_shared/TeacherRemediationScreen';
import api, { readGet } from '../lib/api';
import { teacherReads } from '../lib/serverReads';
import { useAuth } from '../context/AuthContext';

export default function RemediationRoute() {
  const { teacher } = useAuth();
  return (
    <TeacherRemediationScreen
      api={api}
      readGet={readGet}
      readsCache={teacherReads}
      viewerId={teacher?.user_id}
    />
  );
}
