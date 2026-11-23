import React from 'react';
import TeacherProfileScreen from '../../../sinag_shared/TeacherProfileScreen';
import { useAuth } from '../context/AuthContext';
import api, { readGet } from '../lib/api';
import { teacherReads } from '../lib/serverReads';

export default function ProfileScreen() {
  const { teacher, logout, updateTeacher } = useAuth();
  return (
    <TeacherProfileScreen
      host="standalone"
      api={api}
      readGet={readGet}
      readsCache={teacherReads}
      teacher={teacher}
      logout={logout}
      updateTeacher={updateTeacher}
      changePasswordRoute="/change-password"
      loginRedirectRoute="/"
    />
  );
}
