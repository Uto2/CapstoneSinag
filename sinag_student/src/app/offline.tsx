import Constants from 'expo-constants';
import { coreOfflineReadiness } from '../lib/content/coreOffline';
import { refreshCoreContent } from '../lib/content/coreStatus';
import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { MaterialIcons } from '@expo/vector-icons';
import StudentScreen from '../components/StudentScreen';
import { useAuth } from '../context/AuthContext';
import api from '../lib/api';
import { learningDownloads, LearningDownload, removeDownload } from '../lib/offlineLearning';
import { savedSubmissions, syncQueue, retrySavedSubmission, discardSavedSubmission } from '../lib/offlineSync';
import { subscribeOfflineChanges } from '../lib/offlineSignals';
import { sessionScope, matchesSession } from '../lib/sessionScope';

type Queue = Awaited<ReturnType<typeof savedSubmissions>>;
export default function OfflineLearningScreen() {
  const router = useRouter(),
    { user } = useAuth();
  const [downloads, setDownloads] = useState<LearningDownload[]>([]),
    [queue, setQueue] = useState<Queue>({ syncing: false, entries: [] });
  const [error, setError] = useState(''),
    [loading, setLoading] = useState(true),
    [confirmDiscard, setConfirmDiscard] = useState<string | null>(null);
  const [loadedOwner, setLoadedOwner] = useState('');
  const [coreReady, setCoreReady] = useState<Awaited<ReturnType<typeof coreOfflineReadiness>>>([]),
    [checkingCore, setCheckingCore] = useState(false);
  const loadRevision = useRef(0);

  const load = useCallback(async () => {
    const revision = ++loadRevision.current;
    const scope = sessionScope();
    if (!scope.owner) return;
    try {
      const [saved, outbox] = await Promise.all([learningDownloads(), savedSubmissions()]);
      if (!matchesSession(scope.owner, scope.epoch) || revision !== loadRevision.current) return;
      setDownloads(saved);
      setQueue(outbox);
      setLoadedOwner(scope.owner);
      setError('');
    } catch {
      if (matchesSession(scope.owner, scope.epoch) && revision === loadRevision.current)
        setError('Saved work could not be read. Its status is unknown; retry without clearing storage.');
    } finally {
      if (matchesSession(scope.owner, scope.epoch) && revision === loadRevision.current) setLoading(false);
    }
  }, [user?.user_id]);

  useFocusEffect(
    useCallback(() => {
      void load();
      const unsubscribe = subscribeOfflineChanges(change => {
        if (change.owner === user?.user_id) void load();
      });
      return () => {
        unsubscribe();
        loadRevision.current++;
      };
    }, [load, user?.user_id])
  );

  const action = async (work: () => Promise<unknown>) => {
    try {
      await work();
      await load();
    } catch (e: any) {
      setError(e.message || 'Could not update saved work.');
    }
  };

  const open = (row: LearningDownload) => {
    if (row.kind === 'lesson') router.push({ pathname: '/quest/lesson', params: { itemId: row.lesson.id } } as any);
    else router.push({ pathname: '/quest/splash', params: row.context } as any);
  };

  const prepareCore = async () => {
    const scope = sessionScope(),
      revision = loadRevision.current;
    const current = () =>
      !!scope.owner && matchesSession(scope.owner, scope.epoch) && revision === loadRevision.current;
    setCheckingCore(true);
    setCoreReady([]);
    try {
      await refreshCoreContent(api);
      const rows = await coreOfflineReadiness();
      if (current()) {
        setCoreReady(rows);
        setLoadedOwner(scope.owner!);
        if (!rows.length)
          setError(
            'No unlocked bundled topics are available for this account. Ask your teacher to publish adaptive practice, then reconnect.'
          );
      }
    } catch {
      if (current()) setError('Could not verify bundled content. Reconnect and retry.');
    } finally {
      if (current()) setCheckingCore(false);
    }
  };

  const visibleDownloads = downloads.filter(row => row.owner === user?.user_id);
  const visibleQueue = loadedOwner === user?.user_id ? queue : { syncing: false, entries: [] };

  return (
    <StudentScreen className="flex-1 bg-light-card/95">
      {/* Top Header */}
      <View className="flex-row items-center justify-between px-5 pt-4 pb-3 border-b border-light-border bg-light-card">
        <View className="flex-row items-center gap-3">
          <TouchableOpacity
            accessibilityLabel="Go back"
            onPress={() => router.back()}
            className="w-10 h-10 rounded-xl bg-light-soft border border-light-border items-center justify-center"
          >
            <MaterialIcons name="arrow-back" size={22} color="#7A304A" />
          </TouchableOpacity>
          <View>
            <Text className="text-xl font-extrabold text-light-heading">Offline learning</Text>
            <Text className="text-xs font-medium text-light-muted">
              Prepare quests, verify Core Pool topics, and sync saved runs
            </Text>
          </View>
        </View>
        <View className="bg-amber-50 border border-amber-300 px-3 py-1 rounded-full flex-row items-center">
          <MaterialIcons name="cloud-done" size={14} color="#b45309" />
          <Text className="text-xs font-extrabold text-amber-900 ml-1">
            {visibleDownloads.length}/3 SLOTS
          </Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ padding: 18, paddingBottom: 60, gap: 16 }}>
        {/* Account & Sync Banner Card */}
        <View className="bg-light-card rounded-2xl border border-light-border p-4 shadow-sm">
          <View className="flex-row items-start gap-3 mb-3">
            <View className="w-10 h-10 rounded-xl bg-light-soft border border-light-border items-center justify-center">
              <MaterialIcons name="sync-lock" size={22} color="#7A304A" />
            </View>
            <View className="flex-1">
              <Text className="text-sm font-extrabold text-light-heading">
                Account-bound Offline Storage
              </Text>
              <Text className="text-xs text-light-muted mt-1 leading-5">
                Your downloads and saved answers belong to this account. Logout retains them for your next sign-in. Answers earn grades, mastery and XP only after server validation.
              </Text>
            </View>
          </View>

          {!!error && (
            <View className="bg-rose-50 border border-rose-200 rounded-xl p-3 mb-3 flex-row items-center">
              <MaterialIcons name="error-outline" size={18} color="#9f1239" />
              <Text accessibilityRole="alert" className="text-xs font-bold text-rose-900 ml-2 flex-1">
                {error}
              </Text>
            </View>
          )}

          <TouchableOpacity
            accessibilityRole="button"
            disabled={queue.syncing || !user}
            className={`py-3.5 px-5 rounded-xl flex-row items-center justify-center shadow-sm ${
              queue.syncing || !user ? 'bg-light-muted/40' : 'bg-light-primary'
            }`}
            onPress={() => action(() => syncQueue(api, user!.user_id))}
          >
            <MaterialIcons name="sync" size={18} color="#ffffff" />
            <Text className="text-white text-center font-extrabold text-sm ml-2">
              {queue.syncing ? 'Syncing saved work...' : 'Sync now'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Bundled Adaptive Practice Section */}
        <View className="bg-light-card rounded-2xl border border-light-border p-4 shadow-sm">
          <View className="flex-row items-center justify-between mb-2">
            <View className="flex-row items-center gap-2">
              <MaterialIcons name="auto-awesome" size={20} color="#7A304A" />
              <Text className="text-lg font-extrabold text-light-heading">
                Bundled adaptive practice
              </Text>
            </View>
            <View className="bg-light-soft px-2.5 py-1 rounded-full border border-light-border">
              <Text className="text-xs font-bold text-light-heading">CORE POOL</Text>
            </View>
          </View>

          <Text className="text-xs text-light-muted leading-5 mb-3">
            Connect once with this account, then check readiness before disconnecting. Ordinary teacher activities still need a download.
          </Text>

          {Constants.executionEnvironment === 'storeClient' && (
            <View className="bg-amber-50 border border-amber-300 rounded-xl p-3 mb-3 flex-row items-start">
              <MaterialIcons name="info-outline" size={18} color="#b45309" />
              <Text className="text-xs font-semibold text-amber-900 ml-2 flex-1 leading-4">
                You are using Expo Go. It may still need Metro to launch or fetch assets. Use the standalone SINAG APK for a full offline test and the bundled visual tools.
              </Text>
            </View>
          )}

          <TouchableOpacity
            accessibilityRole="button"
            disabled={checkingCore}
            className="py-3.5 px-4 rounded-xl bg-light-soft border border-light-primary/40 flex-row items-center justify-center"
            onPress={prepareCore}
          >
            {checkingCore ? (
              <ActivityIndicator size="small" color="#7A304A" />
            ) : (
              <MaterialIcons name="verified" size={18} color="#7A304A" />
            )}
            <Text className="text-light-primary font-extrabold text-sm ml-2">
              {checkingCore ? 'Verifying files and class access…' : 'Prepare and check bundled practice'}
            </Text>
          </TouchableOpacity>

          {loadedOwner === user?.user_id && coreReady.length > 0 && (
            <View className="mt-3 gap-2.5">
              {coreReady.map(row => (
                <View
                  key={row.itemId}
                  className="p-3.5 bg-light-soft/60 rounded-xl border border-light-border"
                >
                  <View className="flex-row items-center justify-between mb-1">
                    <Text className="font-extrabold text-sm text-light-heading flex-1 mr-2">
                      {row.title}
                    </Text>
                    <View
                      className={`px-2.5 py-0.5 rounded-full border ${
                        row.ready
                          ? 'bg-emerald-50 border-emerald-300'
                          : 'bg-amber-50 border-amber-300'
                      }`}
                    >
                      <Text
                        className={`text-xs font-extrabold ${
                          row.ready ? 'text-emerald-800' : 'text-amber-800'
                        }`}
                      >
                        {row.ready ? 'READY' : 'CHECK'}
                      </Text>
                    </View>
                  </View>
                  <Text className="text-xs text-light-muted mb-2.5">{row.message}</Text>
                  {row.ready && (
                    <TouchableOpacity
                      accessibilityRole="button"
                      onPress={() =>
                        router.push({
                          pathname: '/quest/adaptive',
                          params: { questId: row.questId, completionItemId: row.itemId },
                        } as any)
                      }
                      className="py-2.5 px-4 rounded-xl bg-light-primary flex-row items-center justify-center"
                    >
                      <MaterialIcons name="play-arrow" size={18} color="#ffffff" />
                      <Text className="text-white font-extrabold text-xs ml-1">Open practice</Text>
                    </TouchableOpacity>
                  )}
                </View>
              ))}
            </View>
          )}
        </View>

        {loading && <ActivityIndicator color="#7A304A" />}

        {/* Downloads Section */}
        <View className="bg-light-card rounded-2xl border border-light-border p-4 shadow-sm">
          <View className="flex-row items-center justify-between mb-2">
            <View className="flex-row items-center gap-2">
              <MaterialIcons name="download-for-offline" size={20} color="#7A304A" />
              <Text className="text-lg font-extrabold text-light-heading">
                Downloads ({visibleDownloads.length}/3)
              </Text>
            </View>
          </View>

          <Text className="text-xs text-light-muted leading-5 mb-3">
            Prepare lessons or quests while connected. Downloads need an online refresh after seven days. External resource links and polls stay online.
          </Text>

          {!visibleDownloads.length && !loading && (
            <View className="bg-light-soft/50 rounded-xl border border-light-border p-4 items-center">
              <MaterialIcons name="cloud-queue" size={28} color="#9c7a86" />
              <Text className="text-xs font-bold text-light-muted mt-1.5">
                No activities downloaded yet.
              </Text>
            </View>
          )}

          {visibleDownloads.map(row => {
            const expired = !!row.invalidReason || row.validUntil <= Date.now();
            return (
              <View
                key={row.key}
                className="bg-light-soft/50 rounded-2xl border border-light-border p-4 mb-3"
              >
                <View className="flex-row items-center justify-between mb-1.5">
                  <Text className="text-base font-extrabold text-light-heading flex-1 mr-2">
                    {row.title}
                  </Text>
                  <View
                    className={`px-2.5 py-0.5 rounded-full border ${
                      expired
                        ? 'bg-amber-50 border-amber-300'
                        : 'bg-emerald-50 border-emerald-300'
                    }`}
                  >
                    <Text
                      className={`text-xs font-extrabold ${
                        expired ? 'text-amber-800' : 'text-emerald-800'
                      }`}
                    >
                      {expired ? 'REFRESH' : 'READY'}
                    </Text>
                  </View>
                </View>

                <Text className="text-xs text-light-muted">
                  {row.invalidReason ||
                    (row.validUntil <= Date.now()
                      ? 'Online refresh needed'
                      : `Ready on this device · saved ${new Date(row.savedAt).toLocaleString()}`)}
                </Text>

                {row.run?.expires_at && (
                  <Text className="text-xs font-semibold text-amber-900 mt-1.5">
                    Assessment deadline: {new Date(row.run.expires_at).toLocaleString()}. Late replay can be rejected.
                  </Text>
                )}

                <View className="flex-row items-center gap-2 mt-3">
                  <TouchableOpacity
                    accessibilityRole="button"
                    className="flex-1 py-2.5 px-4 rounded-xl bg-light-primary flex-row items-center justify-center"
                    onPress={() => open(row)}
                  >
                    <MaterialIcons name="open-in-new" size={16} color="#ffffff" />
                    <Text className="text-white font-extrabold text-xs ml-1.5">
                      Open {row.kind === 'quest' ? 'activity' : 'lesson'}
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    accessibilityRole="button"
                    className="py-2.5 px-3 rounded-xl bg-light-card border border-light-border"
                    onPress={() => action(() => removeDownload(row.key))}
                  >
                    <Text className="text-light-muted font-bold text-xs">
                      Remove download · keep saved answers
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>
            );
          })}
        </View>

        {/* Saved Submissions Outbox Section */}
        <View className="bg-light-card rounded-2xl border border-light-border p-4 shadow-sm">
          <View className="flex-row items-center gap-2 mb-2">
            <MaterialIcons name="outbox" size={20} color="#7A304A" />
            <Text className="text-lg font-extrabold text-light-heading">Saved submissions</Text>
          </View>

          {!visibleQueue.entries.length && !loading && (
            <View className="bg-light-soft/50 rounded-xl border border-light-border p-4">
              <Text className="text-xs font-semibold text-light-muted leading-5">
                No pending submissions on this device. Confirmed results are available in each run's report.
              </Text>
            </View>
          )}

          {visibleQueue.entries.map(entry => (
            <View
              key={entry.id}
              className="bg-light-soft/50 rounded-2xl border border-light-border p-4 mb-3"
            >
              <View className="flex-row items-center justify-between">
                <Text className="text-sm font-extrabold text-light-heading">
                  {entry.status === 'needs_attention'
                    ? 'Needs attention'
                    : queue.syncing
                    ? 'Syncing'
                    : 'Saved · pending validation'}
                </Text>
                <Text className="text-xs font-bold text-light-muted">
                  Run {entry.attemptId?.slice(0, 8) || 'unavailable'}
                </Text>
              </View>
              <Text className="text-xs text-light-muted mt-1">
                {new Date(entry.savedAt).toLocaleString()}
              </Text>
              <Text className="text-xs font-semibold text-light-heading mt-1.5">
                {entry.message}
              </Text>

              {entry.status === 'needs_attention' && (
                <TouchableOpacity
                  accessibilityRole="button"
                  disabled={queue.syncing}
                  className="mt-3 py-2.5 px-4 rounded-xl bg-light-primary items-center"
                  onPress={() =>
                    action(async () => {
                      await retrySavedSubmission(entry.id);
                      await syncQueue(api, user!.user_id);
                    })
                  }
                >
                  <Text className="text-white font-extrabold text-xs">Retry server validation</Text>
                </TouchableOpacity>
              )}

              {confirmDiscard === entry.id ? (
                <View className="bg-rose-50 border border-rose-200 rounded-xl p-3 mt-3 gap-2">
                  <Text className="text-xs font-bold text-rose-900 leading-4">
                    Discard this unsynced submission? This cannot undo any answer already received by the server.
                  </Text>
                  <View className="flex-row items-center gap-2">
                    <TouchableOpacity
                      accessibilityRole="button"
                      disabled={queue.syncing}
                      onPress={() =>
                        action(async () => {
                          await discardSavedSubmission(entry.id);
                          setConfirmDiscard(null);
                        })
                      }
                      className="py-2 px-3 rounded-lg bg-rose-700"
                    >
                      <Text className="text-white font-bold text-xs">Discard saved submission</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      accessibilityRole="button"
                      onPress={() => setConfirmDiscard(null)}
                      className="py-2 px-3 rounded-lg bg-white border border-rose-200"
                    >
                      <Text className="text-rose-900 font-bold text-xs">Keep saved work</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ) : (
                <TouchableOpacity
                  accessibilityRole="button"
                  disabled={queue.syncing}
                  className="mt-2 self-start py-1.5 px-3 rounded-lg bg-light-card border border-light-border"
                  onPress={() => setConfirmDiscard(entry.id)}
                >
                  <Text className="text-light-muted font-bold text-xs">Discard...</Text>
                </TouchableOpacity>
              )}
            </View>
          ))}
        </View>
      </ScrollView>
    </StudentScreen>
  );
}
