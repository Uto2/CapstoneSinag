import React from 'react';
import TeacherDashboardScreen, { Classroom } from '../../../../sinag_shared/TeacherDashboardScreen';
import { useAuth } from '../../context/AuthContext';
import api, { readGet } from '../../lib/api';
import { studentReads } from '../../lib/serverReads';

export type { Classroom };

export default function DashboardScreen() {
  const { teacher } = useAuth();
  return (
    <TeacherDashboardScreen
      host="combined"
      api={api}
      readGet={readGet}
      readsCache={studentReads}
      teacher={teacher}
      classRoutePrefix="/teacher/class"
    />
  );
}
