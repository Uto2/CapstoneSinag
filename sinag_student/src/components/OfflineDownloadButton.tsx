import React, { useState } from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import api from '../lib/api';
import { prepareLessonDownload, prepareQuestDownload, QuestContext } from '../lib/offlineLearning';
import { apiErrorMessage } from '../lib/availability';

export default function OfflineDownloadButton({ quest, itemId }: { quest?: QuestContext; itemId?: string }) {
  const [busy, setBusy] = useState(false), [message, setMessage] = useState('');
  const prepare = async () => {
    if (busy) return;
    setBusy(true); setMessage('');
    try {
      if (quest) await prepareQuestDownload(api, quest);
      else if (itemId) await prepareLessonDownload(api, itemId);
      setMessage('Saved for offline use. Open Offline learning in your Library to find it.');
    } catch (error: any) { setMessage(apiErrorMessage(error, error.message || 'Download failed. Connect and retry.')); }
    finally { setBusy(false); }
  };
  return <View className="bg-student-card p-4 border border-student-border rounded-2xl my-3">
    <Text className="text-student-muted mb-3">{quest ? 'Prepare while connected. Timed assessments start or resume their original timer now. Practice is untimed. Grading, rewards and new hints require the server.' : 'Save this text lesson and its supported images. Record reading completion when connected.'}</Text>
    <TouchableOpacity accessibilityRole="button" disabled={busy} onPress={prepare} className="flex-row items-center justify-center bg-student-soft p-3 rounded-xl">
      {busy ? <ActivityIndicator color="#7A304A" /> : <MaterialIcons name="download-for-offline" size={22} color="#7A304A" />}
      <Text className="text-student-primary font-bold ml-2">{busy ? 'Preparing download...' : quest ? 'Prepare offline run' : 'Download lesson'}</Text>
    </TouchableOpacity>
    {!!message && <Text accessibilityRole="alert" className="text-student-heading mt-3">{message}</Text>}
  </View>;
}
