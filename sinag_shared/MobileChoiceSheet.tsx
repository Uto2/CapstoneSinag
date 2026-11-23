import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { SheetBackdrop } from './mobileUI';
import { teacherColors } from './teacherTheme';

export type ChoiceOption = {
  id: string;
  name: string;
  subtitle?: string;
  group?: string;
  badge?: string;
  code?: string;
};

type ChoiceSheetContentProps = {
  title: string;
  subtitle?: string;
  contextBanner?: string;
  options: ChoiceOption[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  onCancel: () => void;
  searchable?: boolean;
  searchPlaceholder?: string;
  emptyTitle?: string;
  emptyMessage?: string;
  tone?: 'teacher' | 'student';
};

type ChoiceSheetHostContextValue = {
  setSheet: (sheet: ChoiceSheetContentProps | null) => void;
};

const ChoiceSheetHostContext = createContext<ChoiceSheetHostContextValue | null>(null);

/**
 * Use instead of raw <Modal> whenever a modal contains a CompactChoiceField or MobileChoiceSheet.
 * Prevents nested native <Modal> deadlocks/freezes on iOS, Android (Fabric), and Web by rendering
 * any child MobileChoiceSheet as an in-modal full-screen overlay and unmounting cleanly on close.
 */
export function ChoiceSheetHostModal({
  visible,
  animationType = 'slide',
  transparent = true,
  onRequestClose,
  onDismiss,
  children,
}: {
  visible: boolean;
  animationType?: 'none' | 'slide' | 'fade';
  transparent?: boolean;
  onRequestClose: () => void;
  onDismiss?: () => void;
  children: React.ReactNode;
}) {
  const [activeSheet, setActiveSheet] = useState<ChoiceSheetContentProps | null>(null);

  useEffect(() => {
    if (!visible) {
      setActiveSheet(null);
    }
  }, [visible]);

  const setSheet = useCallback((sheet: ChoiceSheetContentProps | null) => {
    setActiveSheet(sheet);
  }, []);

  const contextValue = useMemo(() => ({ setSheet }), [setSheet]);

  return (
    <Modal
      visible={visible}
      transparent={transparent}
      animationType={animationType}
      onDismiss={onDismiss}
      onRequestClose={() => {
        if (activeSheet) {
          const cancel = activeSheet.onCancel;
          setActiveSheet(null);
          cancel();
        } else {
          onRequestClose();
        }
      }}
    >
      {visible ? (
        <ChoiceSheetHostContext.Provider value={contextValue}>
          <View style={{ flex: 1 }}>
            {children}
            {activeSheet ? (
              <View style={styles.inlineOverlay}>
                <MobileChoiceSheetBody {...activeSheet} />
              </View>
            ) : null}
          </View>
        </ChoiceSheetHostContext.Provider>
      ) : null}
    </Modal>
  );
}

export type CompactChoiceFieldProps = {
  label: string;
  value: string | null | undefined;
  options: ChoiceOption[];
  onChange: (id: string) => void;
  placeholder?: string;
  sheetTitle?: string;
  sheetSubtitle?: string;
  contextBanner?: string;
  actionLabel?: string;
  searchable?: boolean;
  searchPlaceholder?: string;
  loading?: boolean;
  disabled?: boolean;
  locked?: boolean;
  lockedNote?: string;
  notice?: string;
  emptyTitle?: string;
  emptyMessage?: string;
  tone?: 'teacher' | 'student';
};

export function CompactChoiceField({
  label,
  value,
  options,
  onChange,
  placeholder = 'Select an option…',
  sheetTitle,
  sheetSubtitle,
  contextBanner,
  actionLabel,
  searchable = true,
  searchPlaceholder = 'Search options…',
  loading = false,
  disabled = false,
  locked = false,
  lockedNote,
  notice,
  emptyTitle = 'No options available',
  emptyMessage = 'There are no items to choose from right now.',
  tone = 'teacher',
}: CompactChoiceFieldProps) {
  const [open, setOpen] = useState(false);
  const selected = useMemo(
    () => options.find((opt) => opt.id === value) || null,
    [options, value],
  );

  const accent = tone === 'student' ? '#7A304A' : teacherColors.primary;
  const accentSoft = tone === 'student' ? '#FFE9CF' : teacherColors.primarySoft;
  const accentBorder = tone === 'student' ? '#E9BC58' : teacherColors.primaryBorder;
  const surfaceBg = tone === 'student' ? '#FFFDF8' : teacherColors.surface;
  const buttonText = actionLabel || (selected ? 'Change' : 'Choose');

  return (
    <View style={styles.fieldWrap}>
      <View style={styles.labelRow}>
        <Text style={[styles.fieldLabel, tone === 'student' && { color: '#7A304A' }]}>
          {label}
        </Text>
        {selected?.group ? (
          <View style={[styles.groupTag, { backgroundColor: accentSoft, borderColor: accentBorder }]}>
            <Text style={[styles.groupTagText, { color: accent }]}>{selected.group}</Text>
          </View>
        ) : null}
      </View>

      {loading ? (
        <View style={[styles.closedRow, { backgroundColor: surfaceBg, borderColor: accentBorder }]}>
          <ActivityIndicator size="small" color={accent} />
          <Text style={styles.loadingText}>Loading options…</Text>
        </View>
      ) : (
        <Pressable
          disabled={disabled || locked}
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${selected?.name || placeholder}. ${locked ? lockedNote || 'Locked to current context' : `Tap to ${buttonText.toLowerCase()}`}`}
          accessibilityState={{ disabled: disabled || locked }}
          onPress={() => setOpen(true)}
          style={[
            styles.closedRow,
            { backgroundColor: surfaceBg, borderColor: selected ? accentBorder : teacherColors.border },
            disabled && styles.disabledRow,
          ]}
        >
          <View style={styles.closedCopy}>
            <Text
              style={[
                styles.selectedTitle,
                !selected && styles.placeholderTitle,
                tone === 'student' && selected && { color: '#3D2230' },
              ]}
            >
              {selected ? selected.name : placeholder}
            </Text>
            {selected?.subtitle ? (
              <Text style={styles.selectedSubtitle}>{selected.subtitle}</Text>
            ) : null}
            {locked && lockedNote ? (
              <Text style={[styles.lockedNoteText, { color: accent }]}>{lockedNote}</Text>
            ) : null}
          </View>

          {locked ? (
            <View style={[styles.lockedPill, { backgroundColor: accentSoft, borderColor: accentBorder }]}>
              <MaterialIcons name="lock-outline" size={14} color={accent} />
              <Text style={[styles.actionBtnText, { color: accent }]}>In Context</Text>
            </View>
          ) : (
            <View style={[styles.actionBtn, { backgroundColor: accentSoft, borderColor: accentBorder }]}>
              <Text style={[styles.actionBtnText, { color: accent }]}>{buttonText}</Text>
              <MaterialIcons name="expand-more" size={18} color={accent} />
            </View>
          )}
        </Pressable>
      )}

      {notice ? (
        <View style={styles.noticeRow} accessibilityLiveRegion="polite">
          <MaterialIcons name="info-outline" size={15} color={teacherColors.warning} />
          <Text style={styles.noticeText}>{notice}</Text>
        </View>
      ) : null}

      <MobileChoiceSheet
        visible={open}
        title={sheetTitle || label}
        subtitle={sheetSubtitle}
        contextBanner={contextBanner}
        options={options}
        selectedId={value || null}
        onSelect={(id) => {
          setOpen(false);
          if (id !== value) {
            onChange(id);
          }
        }}
        onCancel={() => setOpen(false)}
        searchable={searchable}
        searchPlaceholder={searchPlaceholder}
        emptyTitle={emptyTitle}
        emptyMessage={emptyMessage}
        tone={tone}
      />
    </View>
  );
}

function MobileChoiceSheetBody({
  title,
  subtitle,
  contextBanner,
  options,
  selectedId,
  onSelect,
  onCancel,
  searchable = true,
  searchPlaceholder = 'Search…',
  emptyTitle = 'No options available',
  emptyMessage = 'Try another search term or filter.',
  tone = 'teacher',
}: ChoiceSheetContentProps) {
  const [query, setQuery] = useState('');
  const [activeGroup, setActiveGroup] = useState<string>('ALL');

  const accent = tone === 'student' ? '#7A304A' : teacherColors.primary;
  const accentSoft = tone === 'student' ? '#FFE9CF' : teacherColors.primarySoft;
  const accentBorder = tone === 'student' ? '#E9BC58' : teacherColors.primaryBorder;

  const groups = useMemo(() => {
    const seen: string[] = [];
    for (const opt of options) {
      if (opt.group && !seen.includes(opt.group)) {
        seen.push(opt.group);
      }
    }
    return seen;
  }, [options]);

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    return options.filter((opt) => {
      if (activeGroup !== 'ALL' && opt.group !== activeGroup) return false;
      if (!q) return true;
      const haystack = `${opt.name} ${opt.subtitle || ''} ${opt.group || ''} ${opt.code || ''} ${opt.badge || ''}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [options, query, activeGroup]);

  const groupedSections = useMemo(() => {
    if (groups.length === 0) {
      return [{ group: '', items: filteredOptions }];
    }
    const map = new Map<string, ChoiceOption[]>();
    for (const opt of filteredOptions) {
      const g = opt.group || 'Other';
      const arr = map.get(g) ?? [];
      arr.push(opt);
      map.set(g, arr);
    }
    return Array.from(map.entries()).map(([group, items]) => ({ group, items }));
  }, [filteredOptions, groups.length]);

  const handleClose = () => {
    setQuery('');
    setActiveGroup('ALL');
    onCancel();
  };

  const handlePick = (id: string) => {
    setQuery('');
    setActiveGroup('ALL');
    onSelect(id);
  };

  const selectedOption = useMemo(
    () => options.find((opt) => opt.id === selectedId) || null,
    [options, selectedId],
  );

  return (
    <SheetBackdrop style={styles.overlay}>
      <View style={styles.sheet} accessibilityViewIsModal>
          {/* Sheet Header */}
          <View style={styles.sheetHeader}>
            <View style={{ flex: 1 }}>
              <Text accessibilityRole="header" style={styles.sheetTitle}>
                {title}
              </Text>
              {subtitle ? <Text style={styles.sheetSubtitle}>{subtitle}</Text> : null}
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Cancel and keep current selection"
              onPress={handleClose}
              style={styles.cancelBtn}
            >
              <Text style={[styles.cancelBtnText, { color: accent }]}>Cancel</Text>
            </Pressable>
          </View>

          {/* Optional Context Banner (e.g., Prerequisite Pair Preview or Current Selection) */}
          {contextBanner ? (
            <View style={[styles.contextBannerBox, { backgroundColor: accentSoft, borderColor: accentBorder }]}>
              <MaterialIcons name="link" size={16} color={accent} />
              <Text style={[styles.contextBannerText, { color: accent }]}>{contextBanner}</Text>
            </View>
          ) : selectedOption ? (
            <View style={styles.currentSelectionStrip}>
              <Text style={styles.currentSelectionLabel}>CURRENT SELECTION:</Text>
              <Text style={styles.currentSelectionValue} numberOfLines={1}>
                {selectedOption.name}
                {selectedOption.group ? ` (${selectedOption.group})` : ''}
              </Text>
            </View>
          ) : null}

          {/* Search Input */}
          {searchable && options.length > 3 && (
            <View style={styles.searchBar}>
              <MaterialIcons name="search" size={19} color={teacherColors.inkMuted} />
              <TextInput
                accessibilityLabel={searchPlaceholder}
                placeholder={searchPlaceholder}
                placeholderTextColor={teacherColors.inkMuted}
                value={query}
                onChangeText={setQuery}
                style={styles.searchInput}
              />
              {query.length > 0 && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Clear search text"
                  onPress={() => setQuery('')}
                  style={styles.clearSearchBtn}
                >
                  <MaterialIcons name="close" size={18} color={teacherColors.inkMuted} />
                </Pressable>
              )}
            </View>
          )}

          {/* Group Filter Pills */}
          {groups.length > 1 && (
            <View style={styles.groupFilterWrap}>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.groupFilterScroll}>
                {(['ALL', ...groups] as const).map((g) => {
                  const active = activeGroup === g;
                  return (
                    <Pressable
                      key={g}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: active }}
                      onPress={() => setActiveGroup(g)}
                      style={[
                        styles.groupFilterPill,
                        active && { backgroundColor: accent, borderColor: accent },
                      ]}
                    >
                      <Text
                        style={[
                          styles.groupFilterPillText,
                          active && { color: '#FFFFFF', fontWeight: '800' },
                        ]}
                      >
                        {g === 'ALL' ? `All (${options.length})` : g}
                      </Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            </View>
          )}

          {/* Scrollable Options List */}
          <ScrollView
            style={styles.optionsList}
            contentContainerStyle={styles.optionsListContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            {filteredOptions.length === 0 ? (
              <View style={styles.emptyBox}>
                <MaterialIcons name="search-off" size={32} color={teacherColors.inkMuted} />
                <Text style={styles.emptyTitle}>
                  {options.length === 0 ? emptyTitle : 'No matching options'}
                </Text>
                <Text style={styles.emptyMessage}>
                  {options.length === 0
                    ? emptyMessage
                    : `No items matched "${query.trim()}". Try clearing your search or switching groups.`}
                </Text>
                {(query.length > 0 || activeGroup !== 'ALL') && (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      setQuery('');
                      setActiveGroup('ALL');
                    }}
                    style={[styles.resetSearchBtn, { backgroundColor: accentSoft, borderColor: accentBorder }]}
                  >
                    <Text style={[styles.resetSearchBtnText, { color: accent }]}>Reset filters</Text>
                  </Pressable>
                )}
              </View>
            ) : (
              groupedSections.map((section) => (
                <View key={section.group || 'all'} style={styles.sectionBlock}>
                  {section.group ? (
                    <Text style={[styles.sectionHeaderLabel, { color: accent }]}>
                      {section.group.toUpperCase()}
                    </Text>
                  ) : null}
                  {section.items.map((opt) => {
                    const isSelected = opt.id === selectedId;
                    return (
                      <Pressable
                        key={opt.id}
                        accessibilityRole="radio"
                        accessibilityState={{ selected: isSelected }}
                        onPress={() => handlePick(opt.id)}
                        style={[
                          styles.optionRow,
                          isSelected && {
                            backgroundColor: accentSoft,
                            borderColor: accent,
                          },
                        ]}
                      >
                        <MaterialIcons
                          name={isSelected ? 'radio-button-checked' : 'radio-button-unchecked'}
                          size={21}
                          color={isSelected ? accent : teacherColors.inkMuted}
                        />
                        <View style={styles.optionCopy}>
                          <Text
                            style={[
                              styles.optionTitle,
                              isSelected && { color: accent, fontWeight: '800' },
                            ]}
                          >
                            {opt.name}
                          </Text>
                          {opt.subtitle || opt.code ? (
                            <Text style={styles.optionSubtitle}>
                              {[opt.code, opt.subtitle].filter(Boolean).join(' · ')}
                            </Text>
                          ) : null}
                        </View>
                        {opt.badge ? (
                          <View style={[styles.optionBadge, { backgroundColor: accentSoft }]}>
                            <Text style={[styles.optionBadgeText, { color: accent }]}>
                              {opt.badge}
                            </Text>
                          </View>
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
              ))
            )}
          </ScrollView>
      </View>
    </SheetBackdrop>
  );
}

export function MobileChoiceSheet(
  props: ChoiceSheetContentProps & { visible: boolean },
) {
  const host = useContext(ChoiceSheetHostContext);
  const {
    visible,
    title,
    subtitle,
    contextBanner,
    options,
    selectedId,
    onSelect,
    onCancel,
    searchable = true,
    searchPlaceholder = 'Search…',
    emptyTitle = 'No options available',
    emptyMessage = 'Try another search term or filter.',
    tone = 'teacher',
  } = props;

  const callbacksRef = useRef({ onSelect, onCancel });
  callbacksRef.current = { onSelect, onCancel };

  const stableSelect = useCallback((id: string) => callbacksRef.current.onSelect(id), []);
  const stableCancel = useCallback(() => callbacksRef.current.onCancel(), []);

  useEffect(() => {
    if (!host) return;
    if (visible) {
      host.setSheet({
        title,
        subtitle,
        contextBanner,
        options,
        selectedId,
        onSelect: stableSelect,
        onCancel: stableCancel,
        searchable,
        searchPlaceholder,
        emptyTitle,
        emptyMessage,
        tone,
      });
    } else {
      host.setSheet(null);
    }
  }, [
    host,
    visible,
    title,
    subtitle,
    contextBanner,
    options,
    selectedId,
    stableSelect,
    stableCancel,
    searchable,
    searchPlaceholder,
    emptyTitle,
    emptyMessage,
    tone,
  ]);

  useEffect(() => {
    if (!host) return;
    return () => {
      host.setSheet(null);
    };
  }, [host]);

  if (host) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={stableCancel}
    >
      {visible ? (
        <MobileChoiceSheetBody
          title={title}
          subtitle={subtitle}
          contextBanner={contextBanner}
          options={options}
          selectedId={selectedId}
          onSelect={stableSelect}
          onCancel={stableCancel}
          searchable={searchable}
          searchPlaceholder={searchPlaceholder}
          emptyTitle={emptyTitle}
          emptyMessage={emptyMessage}
          tone={tone}
        />
      ) : null}
    </Modal>
  );
}

const styles = StyleSheet.create({
  inlineOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 9999,
    elevation: 24,
  },
  fieldWrap: {
    gap: 6,
    marginBottom: 8,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    flexWrap: 'wrap',
  },
  fieldLabel: {
    fontSize: 11,
    fontWeight: '900',
    color: teacherColors.inkMuted,
    letterSpacing: 0.7,
  },
  groupTag: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
  },
  groupTagText: {
    fontSize: 10,
    fontWeight: '800',
  },
  closedRow: {
    minHeight: 54,
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: 1.5,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  disabledRow: {
    opacity: 0.6,
  },
  closedCopy: {
    flex: 1,
    flexShrink: 1,
    gap: 2,
  },
  selectedTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: teacherColors.ink,
    lineHeight: 20,
  },
  placeholderTitle: {
    color: teacherColors.inkMuted,
    fontWeight: '600',
  },
  selectedSubtitle: {
    fontSize: 12,
    color: teacherColors.inkSecondary,
    lineHeight: 17,
  },
  lockedNoteText: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 2,
  },
  loadingText: {
    fontSize: 13,
    color: teacherColors.inkSecondary,
    fontWeight: '600',
    flex: 1,
  },
  actionBtn: {
    minHeight: 38,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  lockedPill: {
    minHeight: 34,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  actionBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
  noticeRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: teacherColors.warningSoft,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  noticeText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    color: teacherColors.warning,
    fontWeight: '700',
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(28, 25, 23, 0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: teacherColors.surface,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    maxHeight: '88%',
    minHeight: '52%',
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 22,
    gap: 10,
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  sheetTitle: {
    fontSize: 19,
    fontWeight: '900',
    color: teacherColors.ink,
  },
  sheetSubtitle: {
    fontSize: 12,
    color: teacherColors.inkSecondary,
    marginTop: 2,
    lineHeight: 17,
  },
  cancelBtn: {
    minHeight: 42,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: teacherColors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: '800',
  },
  contextBannerBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
  },
  contextBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 17,
  },
  currentSelectionStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: teacherColors.surfaceWarm,
    borderWidth: 1,
    borderColor: teacherColors.border,
  },
  currentSelectionLabel: {
    fontSize: 10,
    fontWeight: '900',
    color: teacherColors.inkMuted,
    letterSpacing: 0.6,
  },
  currentSelectionValue: {
    flex: 1,
    fontSize: 12,
    fontWeight: '800',
    color: teacherColors.ink,
  },
  searchBar: {
    minHeight: 46,
    borderRadius: 13,
    backgroundColor: teacherColors.surfaceMuted,
    borderWidth: 1,
    borderColor: teacherColors.border,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    color: teacherColors.ink,
    paddingVertical: 8,
  },
  clearSearchBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupFilterWrap: {
    marginVertical: 2,
  },
  groupFilterScroll: {
    gap: 8,
    paddingVertical: 2,
  },
  groupFilterPill: {
    minHeight: 36,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: teacherColors.surfaceWarm,
    borderWidth: 1,
    borderColor: teacherColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  groupFilterPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: teacherColors.inkSecondary,
  },
  optionsList: {
    flexGrow: 0,
  },
  optionsListContent: {
    gap: 10,
    paddingBottom: 16,
  },
  sectionBlock: {
    gap: 6,
  },
  sectionHeaderLabel: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.8,
    marginTop: 4,
    marginBottom: 2,
  },
  optionRow: {
    minHeight: 52,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: 13,
    backgroundColor: teacherColors.surfaceWarm,
    borderWidth: 1,
    borderColor: teacherColors.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  optionCopy: {
    flex: 1,
    flexShrink: 1,
    gap: 2,
  },
  optionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: teacherColors.ink,
    lineHeight: 20,
  },
  optionSubtitle: {
    fontSize: 12,
    color: teacherColors.inkSecondary,
    lineHeight: 17,
  },
  optionBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  optionBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  emptyBox: {
    paddingVertical: 32,
    paddingHorizontal: 16,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: teacherColors.ink,
  },
  emptyMessage: {
    fontSize: 13,
    color: teacherColors.inkSecondary,
    textAlign: 'center',
    lineHeight: 19,
  },
  resetSearchBtn: {
    marginTop: 6,
    minHeight: 40,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  resetSearchBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
});
