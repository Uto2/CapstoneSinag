import React from 'react';
import { ActivityIndicator, Image, ImageBackground, StyleSheet, Text } from 'react-native';

export default function BrandSplash() {
  return <ImageBackground source={require('./assets/sinag-splash-background.png')} resizeMode="cover" style={styles.screen}>
    <Image source={require('./assets/sinag-symbol.png')} style={styles.symbol} resizeMode="contain" accessibilityLabel="SINAG" />
    <Text style={styles.name}>sinag</Text>
    <ActivityIndicator color="#793750" style={styles.spinner} accessibilityLabel="Loading SINAG" />
  </ImageBackground>;
}
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFD85A', alignItems: 'center', justifyContent: 'center' },
  symbol: { width: 150, height: 150 },
  name: { color: '#25242A', fontSize: 48, fontWeight: '900', letterSpacing: -2 },
  spinner: { marginTop: 28 },
});
