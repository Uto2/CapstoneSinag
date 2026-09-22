import React from 'react';
import { ActivityIndicator, Image, ImageBackground, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';

export default function AppSplash() {
  return <ImageBackground source={require('../../assets/images/sinag-splash-background.png')} resizeMode="cover" style={styles.background}>
    <StatusBar style="dark" />
    <View style={styles.brand}>
      <Image source={require('../../assets/images/sinag-splash-logo.png')} resizeMode="contain" style={styles.logo} />
      <ActivityIndicator size="large" color="#58233A" style={styles.spinner} accessibilityLabel="Loading SINAG" />
      <Text style={styles.loadingText}>Loading SINAG...</Text>
    </View>
  </ImageBackground>;
}

const styles = StyleSheet.create({
  background: { flex: 1, backgroundColor: '#FFD85A', alignItems: 'center', justifyContent: 'center' },
  brand: { width: '100%', alignItems: 'center', paddingHorizontal: 28, transform: [{ translateY: -20 }] },
  logo: { width: 250, height: 240 },
  spinner: { marginTop: 16 },
  loadingText: { color: '#58233A', fontSize: 14, fontWeight: '700', marginTop: 12 },
});
