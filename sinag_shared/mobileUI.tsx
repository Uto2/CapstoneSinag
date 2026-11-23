import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Alert as NativeAlert, AlertButton, AlertOptions, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, ViewStyle, TextStyle, ImageStyle } from 'react-native';
import { SafeAreaView, SafeAreaViewProps } from 'react-native-safe-area-context';
import { Feather } from '@expo/vector-icons';
import Svg, { Circle, Path, Line, Rect } from 'react-native-svg';

/** Opt-in learning/teacher design. Never applied to the student cosmetic or login screens. */
export const light = {
  background: '#FFF8EA',
  surface: '#FFFFFF',
  ink: '#3D2230',
  muted: '#6E535F',
  student: '#7A304A',
  teacher: '#7A304A',
  gold: '#F5A514',
  orange: '#F57431',
  border: '#EED9B4',
  success: '#15803D',
  pending: '#B45309',
};

// Convert legacy learning surfaces while preserving semantic error/success colors.
const surfaces = new Set(['#fff', '#ffffff', '#fff4dd', '#f8fafd', '#f6f9fc', '#f5f8fc', '#f3f7fd', '#f6f9ff', '#f8fafc', '#f4f8fb', '#f3f6fa']);
const soft = new Set(['#f0f4f8', '#eaf0f6', '#dff3fe', '#e1f2fc', '#dff2fe', '#dff3ff', '#eaf6fd', '#e1f3fe', '#e1f4fe', '#ffe9cf', '#fff0dc', '#f0f3f6', '#eaf0f7', '#f3f6fa', '#f0f5fa', '#eaf2fc', '#e7f3fb', '#f1f8fd', '#f1f5f9', '#edf1f5']);
const accents = new Set(['#0061a5', '#0878bd', '#0798ed', '#075e99', '#075f9c', '#0099ff', '#2667a0', '#0667aa', '#0b75b8', '#159de7', '#16a9f1']);
const inks = new Set(['#172b4d', '#17212b', '#152033', '#171b20', '#171c21', '#542e43', '#593848', '#522c4c', '#513451', '#5a1832']);
const muted = new Set(['#66717f', '#778292', '#6f7b89', '#788391', '#768291', '#6d7886', '#778392', '#788493', '#697686', '#7b8794', '#8a675c', '#8a7772', '#707884', '#5e6875']);
type Style = ViewStyle & TextStyle & ImageStyle;

export function learningStyles<T extends Record<string, Style>>(input: T, role: 'student' | 'teacher' = 'student'): T {
  const accent = light[role];
  const result: Record<string, Style> = {};
  for (const [key, source] of Object.entries(input)) {
    const style = { ...source };
    for (const prop of ['backgroundColor', 'color', 'borderColor', 'borderTopColor', 'borderBottomColor', 'shadowColor'] as const) {
      const value = style[prop]; if (typeof value !== 'string') continue;
      const c = value.toLowerCase();
      if (accents.has(c)) style[prop] = accent;
      else if (prop === 'backgroundColor' && (surfaces.has(c) || c.startsWith('rgba(255, 25'))) style[prop] = /screen|background|loading/.test(key) ? light.background : light.surface;
      else if (prop === 'backgroundColor' && soft.has(c)) style[prop] = '#F3EFE6';
      else if (prop === 'color' && inks.has(c)) style[prop] = light.ink;
      else if (prop === 'color' && muted.has(c)) style[prop] = light.muted;
      else if (prop.toLowerCase().includes('border') && /#e[23789abcdef]|#dde|#edf|#f0f/.test(c)) style[prop] = light.border;
    }
    if (typeof style.shadowOpacity === 'number') style.shadowOpacity = Math.min(style.shadowOpacity, .06);
    if (typeof style.elevation === 'number') style.elevation = Math.min(style.elevation, 2);
    if (role === 'student') {
      if (typeof style.borderRadius === 'number' && style.borderRadius > 18 && style.borderRadius < 100) style.borderRadius = 18;
      if (/button|btn|close|remove|regenerate|back$|tab$|chip$|select$/i.test(key) && !/text|label/i.test(key)) {
        if (typeof style.height === 'number') { style.minHeight = Math.max(48, style.height > 58 ? 48 : style.height); delete style.height; }
        else style.minHeight = Math.max(48, typeof style.minHeight === 'number' ? style.minHeight : 0);
        if (typeof style.width === 'number' && style.width < 48) style.width = 48;
        if (typeof style.paddingVertical === 'number') style.paddingVertical = Math.min(style.paddingVertical, 12);
      }
      if (style.fontWeight === '900' || style.fontWeight === '800') style.fontWeight = '700';
    }
    if (typeof style.fontSize === 'number' && style.fontSize < 11) style.fontSize = 11;
    if (typeof style.lineHeight === 'number' && typeof style.fontSize === 'number') style.lineHeight = Math.max(style.lineHeight, style.fontSize * 1.35);
    if (/copy|headerTitle|titleCopy|sheetHeader/.test(key)) style.flexShrink = 1;
    result[key] = style;
  }
  return StyleSheet.create(result) as T;
}

export function MobileScreen({ children, style, edges = ['top', 'bottom', 'left', 'right'], ...props }: SafeAreaViewProps) {
  return <SafeAreaView {...props} edges={edges} style={[{ flex: 1, backgroundColor: light.background }, style]}>{children}</SafeAreaView>;
}
export function SheetBackdrop({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={[{ flex: 1 }, style]}>
    <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={{ flex: 1, justifyContent: style?.justifyContent ?? 'flex-end' }}>{children}</SafeAreaView>
  </KeyboardAvoidingView>;
}
/** Short editor sheets become scrollable on narrow screens or with enlarged text. */
export function FormSheet({ children, style }: { children: React.ReactNode; style?: import('react-native').StyleProp<ViewStyle> }) {
  return <ScrollView keyboardShouldPersistTaps="handled" nestedScrollEnabled style={[style, { flexGrow: 0, maxHeight: '90%' }]} contentContainerStyle={{ paddingBottom: 8 }}>{children}</ScrollView>;
}

/** Small original vector art: no external assets, no looping animation. */
export function LightArt({ kind = 'book', size = 110 }: { kind?: 'book' | 'teacher' | 'path' | 'seal'; size?: number }) {
  return <View pointerEvents="none" accessible={false} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: size, height: size * .8, flexShrink: 0 }}>
    <Svg width="100%" height="100%" viewBox="0 0 140 112">
      <Circle cx="76" cy="52" r="44" fill="#FBEAC6" />
      <Circle cx="76" cy="45" r="22" fill={light.gold} />
      {[0, 1, 2, 3, 4].map(n => <Line key={n} x1={35 + n * 20} y1={20 + Math.abs(n - 2) * 6} x2={40 + n * 18} y2={10 + Math.abs(n - 2) * 6} stroke={light.orange} strokeWidth="2" strokeLinecap="round" />)}
      {kind === 'seal' ? <><Circle cx="76" cy="61" r="31" fill="#EFF7F1" stroke={light.success} strokeWidth="2" /><Path d="M60 62l10 10 22-24" stroke={light.success} strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" /></> : kind === 'path' ? <><Path d="M36 96C100 86 34 66 92 36" stroke={light.student} strokeWidth="4" fill="none" strokeLinecap="round" strokeDasharray="3 8" /><Circle cx="36" cy="96" r="7" fill={light.student} /><Circle cx="92" cy="36" r="8" fill={light.orange} /></> : <><Path d="M24 58Q48 51 70 64Q94 51 117 58V92Q92 86 70 99Q48 86 24 92Z" fill={light.surface} stroke={kind === 'teacher' ? light.teacher : light.student} strokeWidth="2.5" /><Line x1="70" y1="64" x2="70" y2="99" stroke={light.border} strokeWidth="2" /><Path d="M34 69l25 3M34 78l25 3M83 72l23-3M83 81l23-3" stroke={light.border} strokeWidth="2" />{kind === 'teacher' && <><Rect x="99" y="30" width="7" height="42" rx="3" transform="rotate(24 99 30)" fill={light.teacher} /><Path d="M82 77l-2 9 8-5" fill={light.orange} /></>}</>}
    </Svg>
  </View>;
}
export function Entrance({ children }: { children: React.ReactNode }) {
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    let live = true; let animation: Animated.CompositeAnimation | undefined;
    // Initially visible: reduced-motion users never wait for a hidden screen.
    AccessibilityInfo.isReduceMotionEnabled().then(reduced => {
      if (!live || reduced) return;
      opacity.setValue(.65); animation = Animated.timing(opacity, { toValue: 1, duration: 220, useNativeDriver: Platform.OS !== 'web' }); animation.start();
    }).catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', reduced => { if (reduced) { animation?.stop(); opacity.setValue(1); } });
    return () => { live = false; animation?.stop(); sub.remove(); };
  }, [opacity]);
  return <Animated.View style={{ opacity }}>{children}</Animated.View>;
}

type Notice = { title: string; message?: string; buttons?: AlertButton[]; options?: AlertOptions; appearance?: 'profile' | 'shop' };
let showNotice: ((notice: Notice) => void) | undefined;
/** Alert-compatible opt-in: existing confirmation callbacks and cancel semantics remain. */
export const AppAlert = { alert(title: string, message?: string, buttons?: AlertButton[], options?: AlertOptions) {
  if (showNotice) showNotice({ title, message, buttons, options });
  else NativeAlert.alert(title, message, buttons, options);
} };
function preservedAlert(appearance: 'profile' | 'shop') {
  return { alert(title: string, message?: string, buttons?: AlertButton[], options?: AlertOptions) {
    if (showNotice) showNotice({ title, message, buttons, options, appearance });
    else NativeAlert.alert(title, message, buttons, options);
  } };
}
export const ProfileAlert = preservedAlert('profile');
export const ShopAlert = preservedAlert('shop');
export function NoticeProvider({ children, role = 'student' }: { children: React.ReactNode; role?: 'student' | 'teacher' }) {
  const [queue, setQueue] = useState<Notice[]>([]);
  useEffect(() => { const handler = (n: Notice) => setQueue(q => [...q, n]); showNotice = handler; return () => { if (showNotice === handler) showNotice = undefined; }; }, []);
  const notice = queue[0];
  const colors = notice?.appearance === 'profile'
    ? { surface: '#2B2D35', ink: '#F3F3F6', muted: '#B9BBC5', accent: '#6E79C8', soft: '#363840', border: '#383A42' }
    : notice?.appearance === 'shop'
      ? { surface: '#FFF8EC', ink: '#553A18', muted: '#9A6C32', accent: '#F57431', soft: '#FFF3C7', border: '#E9AA56' }
      : { surface: light.surface, ink: light.ink, muted: light.muted, accent: light[role], soft: '#F3EFE6', border: light.border };
  const dismiss = () => setQueue(q => q.slice(1));
  const cancel = () => { if (!notice || !notice.options?.cancelable) return; dismiss(); notice.options?.onDismiss?.(); };
  const buttons = notice?.buttons?.length ? notice.buttons : [{ text: 'Continue' }];
  return <>{children}<Modal visible={Boolean(notice)} transparent animationType="none" onRequestClose={cancel}>
    {notice ? <View style={noticeStyles.backdrop}><View style={[noticeStyles.card, { backgroundColor: colors.surface, borderColor: colors.border }]} accessibilityViewIsModal>
      <View style={[noticeStyles.badge, { backgroundColor: colors.soft }]}><Feather name={buttons.some(b => b.style === 'destructive') ? 'alert-triangle' : 'info'} size={23} color={colors.accent} /></View>
      <Text accessibilityRole="header" style={[noticeStyles.title, { color: colors.ink }]}>{notice.title}</Text>
      <ScrollView style={{ maxHeight: 280 }}><Text style={[noticeStyles.message, { color: colors.muted }]}>{notice.message}</Text></ScrollView>
      <View style={noticeStyles.actions}>{buttons.map((button, index) => <Pressable key={index} accessibilityRole="button" style={[noticeStyles.button, { backgroundColor: button.style === 'cancel' ? colors.soft : button.style === 'destructive' ? '#A33C36' : colors.accent }]} onPress={() => { dismiss(); button.onPress?.(); }}>
        <Text style={{ color: button.style === 'cancel' ? colors.ink : '#FFF', fontWeight: '700', textAlign: 'center', fontSize: 14 }}>{button.text ?? 'Continue'}</Text>
      </Pressable>)}</View>
    </View></View> : null}
  </Modal></>;
}
const noticeStyles = StyleSheet.create({ backdrop: { flex: 1, justifyContent: 'center', padding: 22, backgroundColor: '#25192280' }, card: { width: '100%', maxWidth: 440, alignSelf: 'center', padding: 22, backgroundColor: light.surface, borderWidth: 1, borderColor: light.border, borderRadius: 22 }, badge: { width: 48, height: 48, borderRadius: 15, backgroundColor: '#F3EFE6', alignItems: 'center', justifyContent: 'center', marginBottom: 14 }, title: { fontSize: 20, fontWeight: '700', color: light.ink, marginBottom: 10 }, message: { fontSize: 15, lineHeight: 23, color: light.muted }, actions: { gap: 8, marginTop: 20 }, button: { minHeight: 48, padding: 12, borderRadius: 14, justifyContent: 'center' } });
