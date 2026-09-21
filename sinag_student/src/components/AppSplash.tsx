import React from 'react';
import { Image, ImageBackground, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';

export default function AppSplash() {
  return <ImageBackground source={require('../../assets/images/sinag-splash-background.png')} resizeMode="cover" style={styles.background}>
    <StatusBar style="dark" />
    <View style={styles.brand}>
      <Image source={require('../../assets/images/sinag-splash-logo.png')} resizeMode="contain" style={styles.logo} />
    </View>
  </ImageBackground>;
}

const styles = StyleSheet.create({
  background: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  brand: { width: '100%', alignItems: 'center', paddingHorizontal: 28, transform: [{ translateY: -20 }] },
  logo: { width: 250, height: 240 },
});
