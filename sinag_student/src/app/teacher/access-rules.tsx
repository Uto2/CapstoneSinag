import React from 'react';
import TeacherAccessRulesScreen from '../../../../sinag_shared/TeacherAccessRulesScreen';
import api from '../../lib/api';

export default function AccessRulesRoute() {
  return <TeacherAccessRulesScreen api={api} />;
}
