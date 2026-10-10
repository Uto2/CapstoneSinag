import React from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView, SafeAreaViewProps } from 'react-native-safe-area-context';

/** Warm SINAG canvas, scoped to student learning screens. */
export default function StudentScreen({ children, style, ...props }: SafeAreaViewProps) {
  return (
    <View style={styles.background}>
      <SafeAreaView edges={['top', 'bottom', 'left', 'right']} {...props} style={[styles.screen, style]}>
        {children}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  background: { flex: 1, backgroundColor: '#FFF8EA' },
  screen: { flex: 1, backgroundColor: '#FFF8EA' },
});
