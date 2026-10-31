import React from 'react';
import TeacherDashboardScreen, { Classroom } from '../../../sinag_shared/TeacherDashboardScreen';
import { useAuth } from '../context/AuthContext';
import api, { readGet } from '../lib/api';
import { teacherReads } from '../lib/serverReads';

export type { Classroom };

export default function DashboardScreen() {
  const { teacher, logout } = useAuth();
  return (
    <TeacherDashboardScreen
      api={api}
      readGet={readGet}
      readsCache={teacherReads}
      teacher={teacher}
      logout={logout}
      classRoutePrefix="/class"
      profileRoute="/profile"
      reviewQueueRoute="/review-queue"
      loginRedirectRoute="/"
    />
  );
}
