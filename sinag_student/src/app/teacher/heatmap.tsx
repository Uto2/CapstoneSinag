import React from 'react';
import TeacherHeatmapScreen from '../../../../sinag_shared/TeacherHeatmapScreen';
import api from '../../lib/api';
export default function Heatmap() { return <TeacherHeatmapScreen api={api} host="combined" />; }

