import React from 'react';
import TeacherHeatmapScreen from '../../../sinag_shared/TeacherHeatmapScreen';
import api, { readGet } from '../lib/api';
import { teacherReads } from '../lib/serverReads';
export default function Heatmap() { return <TeacherHeatmapScreen api={api} host="standalone" readGet={readGet} readsCache={teacherReads} />; }

