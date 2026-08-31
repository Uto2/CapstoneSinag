import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, Image, StyleSheet, SafeAreaView, KeyboardAvoidingView, Platform } from 'react-native';

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  return (
    <SafeAreaView className="flex-1 bg-[#f6f9ff]">
      <KeyboardAvoidingView 
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        className="flex-1 justify-center items-center px-4 relative"
      >
        {/* Ambient Background Elements */}
        <View className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-[#d2e4ff] rounded-full opacity-50" />
        <View className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-[#d6e3ff] rounded-full opacity-50" />

        {/* Main Content */}
        <View className="w-full max-w-md z-10 flex flex-col items-center">
          
          {/* Logo Area */}
          <View className="mb-8 flex flex-col items-center">
            <View className="w-40 h-40 flex items-center justify-center p-4 rounded-full bg-white shadow-sm">
              <Image 
                source={{ uri: 'https://lh3.googleusercontent.com/aida/AP1WRLsE1T5WooUq9_T6DDY2HR6YEohHouTCrmGjh9lSP0AIOiEgOPXETxtZ1MNr_DyJUs0UIhQ7irmnKuue4M_iVgNzPdo62hjuHkhBaroooDrsndBmbOy36VbHGnLLx2TiLvgYjBGnw561hKT4BevJOxPq8ZjuU3EWS2twczN0pBJWvi7HwRpKkEEequsA_9rfMwtpA_uQ-Y2MpyRpc3aJw3Ii1T9vrC0pkjBLDuDm086VpSeitLS8RgElEQ' }}
                style={{ width: '100%', height: '100%', resizeMode: 'contain' }}
              />
            </View>
            <Text className="text-3xl font-bold text-[#0061a5] mt-4 tracking-wider text-center">
              SINAG
            </Text>
          </View>

          {/* Login Card */}
          <View style={styles.glassPanel} className="w-full rounded-[24px] p-6 flex flex-col gap-6">
            <View className="items-center">
              <Text className="text-xl font-bold text-[#171c21] mb-2">Welcome Back, Explorer!</Text>
              <Text className="text-base text-[#3f4753]">Ready to continue your math quest?</Text>
            </View>

            <View className="flex flex-col gap-4 w-full">
              {/* Email Input */}
              <View className="w-full">
                <TextInput 
                  className="w-full px-4 py-3 bg-[#e4e9f0] rounded-full text-[#171c21] font-normal"
                  placeholder="Email Address"
                  placeholderTextColor="#bfc7d5"
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  keyboardType="email-address"
                />
              </View>

              {/* Password Input */}
              <View className="w-full">
                <TextInput 
                  className="w-full px-4 py-3 bg-[#e4e9f0] rounded-full text-[#171c21] font-normal"
                  placeholder="Password"
                  placeholderTextColor="#bfc7d5"
                  secureTextEntry
                  value={password}
                  onChangeText={setPassword}
                />
              </View>

              <View className="flex flex-row justify-end w-full px-2">
                <TouchableOpacity>
                  <Text className="font-bold text-sm text-[#0061a5]">Forgot Password?</Text>
                </TouchableOpacity>
              </View>

              {/* Primary Action */}
              <TouchableOpacity 
                style={styles.glowingBtn}
                className="w-full py-4 mt-2 bg-[#0061a5] rounded-full flex flex-row items-center justify-center"
              >
                <Text className="text-white font-bold text-sm uppercase tracking-wider">Log In</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  glassPanel: {
    backgroundColor: 'rgba(255, 255, 255, 0.7)',
    borderColor: 'rgba(255, 255, 255, 0.5)',
    borderWidth: 1,
    shadowColor: '#0061a5',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.1,
    shadowRadius: 32,
    elevation: 5,
  },
  glowingBtn: {
    shadowColor: '#0099ff',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.4,
    shadowRadius: 15,
    elevation: 8,
  }
});
