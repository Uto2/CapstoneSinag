import React from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView, Edge } from 'react-native-safe-area-context';
import { colors, space } from './tokens';

export interface ScreenProps {
  children: React.ReactNode;
  style?: ViewStyle;
  contentContainerStyle?: ViewStyle;
  scrollable?: boolean;
  edges?: Edge[];
  refreshing?: boolean;
  onRefresh?: () => void;
  hasBottomTabs?: boolean;
}

export function Screen({
  children,
  style,
  contentContainerStyle,
  scrollable = true,
  edges = ['top', 'left', 'right'],
  refreshing,
  onRefresh,
  hasBottomTabs = false,
}: ScreenProps) {
  const bottomPadding = hasBottomTabs ? space.huge + 24 : space.lg;

  const content = scrollable ? (
    <ScrollView
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[
        styles.scrollContent,
        { paddingBottom: bottomPadding },
        contentContainerStyle,
      ]}
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={Boolean(refreshing)}
            onRefresh={onRefresh}
            colors={[colors.brand, colors.action]}
            tintColor={colors.brand}
          />
        ) : undefined
      }
    >
      {children}
    </ScrollView>
  ) : (
    <View
      style={[
        styles.nonScrollContent,
        { paddingBottom: bottomPadding },
        contentContainerStyle,
      ]}
    >
      {children}
    </View>
  );

  return (
    <SafeAreaView edges={edges} style={[styles.safeArea, style]}>
      <KeyboardAvoidingView
        style={styles.keyboardContainer}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {content}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  keyboardContainer: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: space.md,
    paddingTop: space.sm,
  },
  nonScrollContent: {
    flex: 1,
    paddingHorizontal: space.md,
    paddingTop: space.sm,
  },
});
