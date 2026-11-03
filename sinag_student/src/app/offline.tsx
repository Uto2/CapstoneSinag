import Constants from 'expo-constants';
import { coreOfflineReadiness } from '../lib/content/coreOffline';
import { refreshCoreContent } from '../lib/content/coreStatus';
import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Feather, MaterialIcons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import api from '../lib/api';
import { learningDownloads, LearningDownload, removeDownload } from '../lib/offlineLearning';
import { savedSubmissions, syncQueue, retrySavedSubmission, discardSavedSubmission } from '../lib/offlineSync';
import { subscribeOfflineChanges } from '../lib/offlineSignals';
import { sessionScope, matchesSession } from '../lib/sessionScope';
import {
  AppHeader,
  Card,
  ChunkyButton,
  Screen,
  StatusBanner,
  colors,
  radius,
  shadows,
  space,
  typography,
} from '../../../sinag_shared/ui';

type Queue = Awaited<ReturnType<typeof savedSubmissions>>;

export default function OfflineLearningScreen() {
  const router = useRouter();
  const { user } = useAuth();

  const [downloads, setDownloads] = useState<LearningDownload[]>([]);
  const [queue, setQueue] = useState<Queue>({ syncing: false, entries: [] });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [confirmDiscard, setConfirmDiscard] = useState<string | null>(null);
  const [loadedOwner, setLoadedOwner] = useState('');
  const [coreReady, setCoreReady] = useState<Awaited<ReturnType<typeof coreOfflineReadiness>>>([]);
  const [checkingCore, setCheckingCore] = useState(false);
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
        setError('Saved work could not be read. Please retry without clearing storage.');
    } finally {
      if (matchesSession(scope.owner, scope.epoch) && revision === loadRevision.current)
        setLoading(false);
    }
  }, [user?.user_id]);

  useFocusEffect(
    useCallback(() => {
      void load();
      const unsubscribe = subscribeOfflineChanges((change) => {
        if (change.owner === user?.user_id) void load();
      });
      return () => {
        unsubscribe();
        loadRevision.current++;
      };
    }, [load, user?.user_id]),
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
    if (row.kind === 'lesson') {
      router.push({ pathname: '/quest/lesson', params: { itemId: row.lesson.id } } as any);
    } else {
      router.push({ pathname: '/quest/splash', params: row.context } as any);
    }
  };

  const prepareCore = async () => {
    const scope = sessionScope();
    const revision = loadRevision.current;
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
        if (!rows.length) {
          setError(
            'No unlocked bundled topics are available for this account. Reconnect to download active topics.',
          );
        }
      }
    } catch {
      if (current()) setError('Could not verify bundled content. Reconnect and retry.');
    } finally {
      if (current()) setCheckingCore(false);
    }
  };

  const visibleDownloads = downloads.filter((row) => row.owner === user?.user_id);
  const visibleQueue = loadedOwner === user?.user_id ? queue : { syncing: false, entries: [] };

  return (
    <Screen>
      <AppHeader
        title="Offline Learning"
        subtitle="Manage downloaded lessons & sync outbox"
        onBack={() => router.back()}
        rightElement={
          <View style={styles.slotsPill}>
            <Feather name="download" size={13} color={colors.goldShade} />
            <Text style={styles.slotsPillText}>
              {visibleDownloads.length}/3 SLOTS
            </Text>
          </View>
        }
      />

      {/* Account Offline Storage Info */}
      <Card variant="elevated" style={styles.syncCard}>
        <View style={styles.cardHeaderRow}>
          <View style={styles.iconCircle}>
            <Feather name="hard-drive" size={20} color={colors.brand} />
          </View>
          <View style={styles.cardHeaderCopy}>
            <Text style={styles.cardTitle}>Device Storage</Text>
            <Text style={styles.cardSubtitle}>
              Offline downloads & answers are safely kept for your next session.
            </Text>
          </View>
        </View>

        {Boolean(error) && (
          <StatusBanner
            type="error"
            title={error}
            onDismiss={() => setError('')}
            style={{ marginTop: space.xs }}
          />
        )}

        <ChunkyButton
          title={queue.syncing ? 'Syncing saved answers...' : 'Sync Now'}
          variant="primary"
          size="md"
          icon="refresh-cw"
          disabled={queue.syncing || !user}
          loading={queue.syncing}
          onPress={() => action(() => syncQueue(api, user!.user_id))}
          style={{ marginTop: space.sm }}
        />
      </Card>

      {/* Bundled Practice (Core Pool) */}
      <View style={styles.sectionWrap}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>Bundled Adaptive Practice</Text>
          <View style={styles.corePoolBadge}>
            <Text style={styles.corePoolBadgeText}>CORE POOL</Text>
          </View>
        </View>

        <Card style={styles.coreCard}>
          <Text style={styles.coreDesc}>
            Verify bundled DepEd math topics to practice offline without using your 3 download slots.
          </Text>

          {Constants.executionEnvironment === 'storeClient' && (
            <View style={styles.expoWarning}>
              <Feather name="info" size={16} color={colors.warning} />
              <Text style={styles.expoWarningText}>
                Expo Go environment detected. Use the standalone SINAG APK for full offline operation.
              </Text>
            </View>
          )}

          <ChunkyButton
            title={checkingCore ? 'Verifying files...' : 'Check Bundled Practice'}
            variant="surface"
            size="md"
            icon="check-circle"
            disabled={checkingCore}
            loading={checkingCore}
            onPress={prepareCore}
            style={{ marginTop: space.xs }}
          />

          {loadedOwner === user?.user_id && coreReady.length > 0 && (
            <View style={styles.coreList}>
              {coreReady.map((row) => (
                <View key={row.itemId} style={styles.coreItem}>
                  <View style={styles.coreItemHeader}>
                    <Text numberOfLines={1} style={styles.coreItemTitle}>
                      {row.title}
                    </Text>
                    <View
                      style={[
                        styles.statusTag,
                        row.ready ? styles.statusTagReady : styles.statusTagCheck,
                      ]}
                    >
                      <Text
                        style={[
                          styles.statusTagText,
                          row.ready ? styles.statusTagTextReady : styles.statusTagTextCheck,
                        ]}
                      >
                        {row.ready ? 'READY' : 'CHECK'}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.coreItemMsg}>{row.message}</Text>
                  {row.ready && (
                    <ChunkyButton
                      title="Open Practice"
                      variant="primary"
                      size="sm"
                      icon="play"
                      onPress={() =>
                        router.push({
                          pathname: '/quest/adaptive',
                          params: { questId: row.questId, completionItemId: row.itemId },
                        } as any)
                      }
                      style={{ marginTop: space.xs }}
                    />
                  )}
                </View>
              ))}
            </View>
          )}
        </Card>
      </View>

      {/* Downloads List Section */}
      <View style={styles.sectionWrap}>
        <Text style={styles.sectionTitle}>
          Downloaded Lessons & Quests ({visibleDownloads.length}/3)
        </Text>

        {!visibleDownloads.length && !loading && (
          <Card style={styles.emptyCard}>
            <Feather name="cloud" size={32} color={colors.muted} />
            <Text style={styles.emptyCardText}>No activities downloaded yet.</Text>
            <Text style={styles.emptyCardSub}>
              Tap the download button on any lesson or quest while online to save it here.
            </Text>
          </Card>
        )}

        {visibleDownloads.map((row) => {
          const expired = Boolean(row.invalidReason || row.validUntil <= Date.now());
          return (
            <Card key={row.key} style={styles.downloadCard}>
              <View style={styles.downloadCardHeader}>
                <Text numberOfLines={1} style={styles.downloadTitle}>
                  {row.title}
                </Text>
                <View
                  style={[
                    styles.statusTag,
                    expired ? styles.statusTagCheck : styles.statusTagReady,
                  ]}
                >
                  <Text
                    style={[
                      styles.statusTagText,
                      expired ? styles.statusTagTextCheck : styles.statusTagTextReady,
                    ]}
                  >
                    {expired ? 'REFRESH' : 'READY'}
                  </Text>
                </View>
              </View>

              <Text style={styles.downloadMeta}>
                {row.invalidReason ||
                  (expired
                    ? 'Online refresh required'
                    : `Saved ${new Date(row.savedAt).toLocaleDateString()}`)}
              </Text>

              <View style={styles.downloadActionsRow}>
                <ChunkyButton
                  title={`Open ${row.kind === 'quest' ? 'Quest' : 'Lesson'}`}
                  variant="primary"
                  size="sm"
                  icon="play"
                  onPress={() => open(row)}
                  style={{ flex: 1 }}
                />
                <ChunkyButton
                  title="Remove"
                  variant="ghost"
                  size="sm"
                  icon="trash-2"
                  onPress={() => action(() => removeDownload(row.key))}
                />
              </View>
            </Card>
          );
        })}
      </View>

      {/* Saved Submissions Outbox */}
      <View style={styles.sectionWrap}>
        <Text style={styles.sectionTitle}>Saved Submissions Outbox</Text>

        {!visibleQueue.entries.length && !loading && (
          <Card style={styles.emptyCard}>
            <Feather name="check-circle" size={28} color={colors.success} />
            <Text style={styles.emptyCardText}>All submissions synced!</Text>
            <Text style={styles.emptyCardSub}>No unsaved answers pending on this device.</Text>
          </Card>
        )}

        {visibleQueue.entries.map((entry) => (
          <Card key={entry.id} style={styles.outboxCard}>
            <View style={styles.outboxHeader}>
              <Text style={styles.outboxStatusTitle}>
                {entry.status === 'needs_attention'
                  ? 'Needs Attention'
                  : queue.syncing
                  ? 'Syncing...'
                  : 'Saved · Pending Sync'}
              </Text>
              <Text style={styles.outboxRunId}>
                Run {entry.attemptId?.slice(0, 8) || 'local'}
              </Text>
            </View>
            <Text style={styles.outboxDate}>{new Date(entry.savedAt).toLocaleString()}</Text>
            <Text style={styles.outboxMessage}>{entry.message}</Text>

            {entry.status === 'needs_attention' && (
              <ChunkyButton
                title="Retry Server Validation"
                variant="primary"
                size="sm"
                icon="refresh-cw"
                disabled={queue.syncing}
                onPress={() =>
                  action(async () => {
                    await retrySavedSubmission(entry.id);
                    await syncQueue(api, user!.user_id);
                  })
                }
                style={{ marginTop: space.xs }}
              />
            )}

            {confirmDiscard === entry.id ? (
              <View style={styles.confirmDiscardBox}>
                <Text style={styles.confirmDiscardText}>
                  Discard this submission? Answers already on the server will not be deleted.
                </Text>
                <View style={styles.confirmDiscardRow}>
                  <ChunkyButton
                    title="Discard"
                    variant="ghost"
                    size="sm"
                    onPress={() =>
                      action(async () => {
                        await discardSavedSubmission(entry.id);
                        setConfirmDiscard(null);
                      })
                    }
                  />
                  <ChunkyButton
                    title="Keep"
                    variant="surface"
                    size="sm"
                    onPress={() => setConfirmDiscard(null)}
                  />
                </View>
              </View>
            ) : (
              <TouchableOpacity
                onPress={() => setConfirmDiscard(entry.id)}
                style={styles.discardLink}
              >
                <Text style={styles.discardLinkText}>Discard...</Text>
              </TouchableOpacity>
            )}
          </Card>
        ))}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  slotsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: colors.goldSoft,
    borderWidth: 1,
    borderColor: colors.goldLight,
  },
  slotsPillText: {
    ...typography.caption,
    fontSize: 11,
    fontWeight: '800',
    color: colors.goldShade,
    ...typography.tabular,
  },
  syncCard: {
    backgroundColor: colors.surface,
    padding: space.md,
    marginTop: space.xs,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
  },
  iconCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.brandSoft,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  cardHeaderCopy: {
    flex: 1,
    minWidth: 0,
  },
  cardTitle: {
    ...typography.title,
    fontSize: 17,
    color: colors.ink,
  },
  cardSubtitle: {
    ...typography.caption,
    color: colors.inkSecondary,
    marginTop: 2,
    lineHeight: 18,
  },
  sectionWrap: {
    marginTop: space.md,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: space.xs,
  },
  sectionTitle: {
    ...typography.heading,
    fontSize: 16,
    color: colors.ink,
    marginBottom: space.xs,
  },
  corePoolBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.sm,
    backgroundColor: colors.brandSoft,
  },
  corePoolBadgeText: {
    ...typography.caption,
    fontSize: 10,
    fontWeight: '800',
    color: colors.brand,
  },
  coreCard: {
    backgroundColor: colors.surface,
    padding: space.md,
  },
  coreDesc: {
    ...typography.caption,
    color: colors.inkSecondary,
    lineHeight: 18,
  },
  expoWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    backgroundColor: colors.warningSoft,
    padding: space.xs + 2,
    borderRadius: radius.md,
    marginVertical: space.xs,
  },
  expoWarningText: {
    ...typography.caption,
    color: colors.warning,
    flex: 1,
  },
  coreList: {
    marginTop: space.sm,
    gap: space.xs,
  },
  coreItem: {
    backgroundColor: colors.surfaceWhite,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    padding: space.sm,
  },
  coreItemHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  coreItemTitle: {
    ...typography.label,
    fontSize: 14,
    color: colors.ink,
    flex: 1,
  },
  coreItemMsg: {
    ...typography.caption,
    color: colors.muted,
    marginTop: 2,
  },
  statusTag: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.full,
    borderWidth: 1,
    flexShrink: 0,
  },
  statusTagReady: {
    backgroundColor: colors.successSoft,
    borderColor: '#86EFAC',
  },
  statusTagCheck: {
    backgroundColor: colors.warningSoft,
    borderColor: '#FDE68A',
  },
  statusTagText: {
    ...typography.caption,
    fontSize: 10,
    fontWeight: '800',
  },
  statusTagTextReady: {
    color: colors.success,
  },
  statusTagTextCheck: {
    color: colors.warning,
  },
  emptyCard: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: space.lg,
    backgroundColor: colors.surface,
    gap: 4,
  },
  emptyCardText: {
    ...typography.label,
    color: colors.ink,
    marginTop: 4,
  },
  emptyCardSub: {
    ...typography.caption,
    color: colors.muted,
    textAlign: 'center',
    paddingHorizontal: space.sm,
  },
  downloadCard: {
    backgroundColor: colors.surface,
    padding: space.sm,
    marginBottom: space.xs + 2,
  },
  downloadCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: space.xs,
  },
  downloadTitle: {
    ...typography.label,
    fontSize: 14,
    color: colors.ink,
    flex: 1,
  },
  downloadMeta: {
    ...typography.caption,
    color: colors.muted,
    marginTop: 2,
  },
  downloadActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    marginTop: space.sm,
  },
  outboxCard: {
    backgroundColor: colors.surface,
    padding: space.sm,
    marginBottom: space.xs + 2,
  },
  outboxHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  outboxStatusTitle: {
    ...typography.label,
    fontSize: 13,
    color: colors.ink,
  },
  outboxRunId: {
    ...typography.caption,
    color: colors.muted,
    ...typography.tabular,
  },
  outboxDate: {
    ...typography.caption,
    color: colors.muted,
    marginTop: 2,
  },
  outboxMessage: {
    ...typography.caption,
    color: colors.inkSecondary,
    marginTop: 4,
  },
  confirmDiscardBox: {
    backgroundColor: colors.dangerSoft,
    padding: space.xs + 2,
    borderRadius: radius.sm,
    marginTop: space.xs,
    gap: space.xs,
  },
  confirmDiscardText: {
    ...typography.caption,
    color: colors.danger,
  },
  confirmDiscardRow: {
    flexDirection: 'row',
    gap: space.xs,
  },
  discardLink: {
    alignSelf: 'flex-start',
    marginTop: space.xs,
  },
  discardLinkText: {
    ...typography.caption,
    color: colors.muted,
    textDecorationLine: 'underline',
  },
});
