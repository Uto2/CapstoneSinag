import React from 'react';
import TeacherChangePasswordScreen from '../../../../sinag_shared/TeacherChangePasswordScreen';
import { useAuth } from '../../context/AuthContext';
import api from '../../lib/api';

export default function ChangePasswordScreen() {
  const { teacher, logout } = useAuth();
  return (
    <TeacherChangePasswordScreen
      api={api}
      isFirstLogin={teacher?.is_first_login}
      logout={logout}
      loginRoute="/sign-in"
    />
  );
}
