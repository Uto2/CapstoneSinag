import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useFocusEffect, useRouter } from 'expo-router';
import api from '../lib/api';
import StudentAvatar from '../components/StudentAvatar';
import {
  AppHeader,
  ChunkyButton,
  Screen,
  colors,
  radius,
  shadows,
  space,
  typography,
} from '../../../sinag_shared/ui';

export default function AvatarCreatorScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const [selected, setSelected] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useFocusEffect(
    useCallback(() => {
      let active = true;
      api
        .get<{ avatar_id: number }>('/auth/profile/')
        .then(({ data }) => {
          if (active) setSelected(data.avatar_id || 0);
        })
        .catch(() => {
          if (active) Alert.alert('Could not load avatar', 'Please try again.');
        })
        .finally(() => {
          if (active) setLoading(false);
        });
      return () => {
        active = false;
      };
    }, []),
  );

  const save = async () => {
    if (!selected || saving) return;
    setSaving(true);
    try {
      await api.patch('/auth/profile/', { avatar_id: selected });
      router.back();
    } catch {
      Alert.alert('Could not save avatar', 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const avatarSize = Math.min(82, (width - 64) / 3 - 16);

  return (
    <Screen scrollable={false}>
      <AppHeader title="Choose Your Avatar" onBack={() => router.back()} />

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color={colors.brand} />
          <Text style={styles.loadingText}>Loading avatars...</Text>
        </View>
      ) : (
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.gridContainer}
        >
          {Array.from({ length: 12 }, (_, index) => index + 1).map((id) => {
            const isSelected = selected === id;
            return (
              <TouchableOpacity
                key={id}
                onPress={() => setSelected(id)}
                accessibilityLabel={`Avatar option ${id}`}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                style={[
                  styles.avatarCard,
                  isSelected ? styles.avatarCardSelected : styles.avatarCardNormal,
                ]}
              >
                <StudentAvatar avatarId={id} name="" size={avatarSize} />
                {isSelected && (
                  <View style={styles.checkCircle}>
                    <Feather name="check" size={14} color={colors.surfaceWhite} />
                  </View>
                )}
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      )}

      {/* Sticky Bottom Save Action */}
      <View style={styles.footer}>
        <ChunkyButton
          title="Save Avatar"
          variant="primary"
          size="lg"
          icon="check"
          fullWidth
          disabled={!selected || saving}
          loading={saving}
          onPress={save}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  centerBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.xs,
  },
  loadingText: {
    ...typography.bodySm,
    color: colors.muted,
  },
  gridContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    paddingTop: space.xs,
    paddingBottom: space.xl,
    gap: space.xs,
  },
  avatarCard: {
    width: '31%',
    aspectRatio: 1,
    borderRadius: radius.lg,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarCardNormal: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderBottomWidth: 3.5,
    borderBottomColor: colors.lineStrong,
  },
  avatarCardSelected: {
    backgroundColor: colors.brandSoft,
    borderColor: colors.brand,
    borderBottomWidth: 3.5,
    borderBottomColor: colors.brandDark,
  },
  checkCircle: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.sm,
  },
  footer: {
    padding: space.md,
    backgroundColor: colors.surface,
    borderTopWidth: 1.5,
    borderTopColor: colors.line,
    ...shadows.md,
  },
});
