import React from 'react';
import TeacherProfileScreen from '../../../sinag_shared/TeacherProfileScreen';
import { useAuth } from '../context/AuthContext';
import api from '../lib/api';

export default function ProfileScreen() {
  const { teacher, logout, updateTeacher } = useAuth();
  return (
    <TeacherProfileScreen
      host="standalone"
      api={api}
      teacher={teacher}
      logout={logout}
      updateTeacher={updateTeacher}
      changePasswordRoute="/change-password"
      loginRedirectRoute="/"
    />
  );
}
