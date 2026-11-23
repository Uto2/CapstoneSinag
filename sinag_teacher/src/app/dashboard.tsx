import React from 'react';
import TeacherDashboardScreen, { Classroom } from '../../../sinag_shared/TeacherDashboardScreen';
import { useAuth } from '../context/AuthContext';
import api, { readGet } from '../lib/api';
import { teacherReads } from '../lib/serverReads';

export type { Classroom };

const sinagEmblem = require('../../assets/images/sinag-icon-emblem.png');

export default function DashboardScreen() {
  const { teacher } = useAuth();
  return (
    <TeacherDashboardScreen
      host="standalone"
      api={api}
      readGet={readGet}
      readsCache={teacherReads}
      teacher={teacher}
      classRoutePrefix="/class"
      brandLogoSource={sinagEmblem}
    />
  );
}
