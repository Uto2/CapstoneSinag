import React from 'react';
import TeacherHeatmapScreen from '../../../../sinag_shared/TeacherHeatmapScreen';
import api, { readGet } from '../../lib/api';
import { studentReads } from '../../lib/serverReads';
export default function Heatmap() { return <TeacherHeatmapScreen api={api} host="combined" readGet={readGet} readsCache={studentReads} />; }

