import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, Modal, TextInput, ScrollView, StyleSheet } from 'react-native';
import { MaterialIcons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
const { simplify } = require('mathjs/lib/browser/math.js');

type Props = {
  visible: boolean;
  onClose: () => void;
};

export default function ScratchpadModal({ visible, onClose }: Props) {
  const [method, setMethod] = useState<'substitution' | 'elimination' | null>('substitution');
  const [step1Value, setStep1Value] = useState('');
  const [isStep1Correct, setIsStep1Correct] = useState(false);

  useEffect(() => {
    try {
      const cleanedInput = step1Value.toLowerCase().replace(/\s/g, '');
      if (cleanedInput.length > 0) {
        const inputSimp = simplify(cleanedInput).toString();
        const expectedSimp = simplify('10 - 2x').toString();
        setIsStep1Correct(inputSimp === expectedSimp);
      } else {
        setIsStep1Correct(false);
      }
    } catch (e) {
      setIsStep1Correct(false);
    }
  }, [step1Value]);

  return (
    <Modal visible={visible} animationType="slide" transparent={true}>
      <View style={styles.overlay}>
        <SafeAreaView className="flex-1 w-full max-w-3xl self-center" edges={['top']}>
          
          <View className="flex-1 bg-surface-bright rounded-t-3xl overflow-hidden mt-10">
            {/* Header */}
            <View className="flex-row items-center justify-between px-6 py-4 border-b border-surface-container-highest bg-surface/90">
              <TouchableOpacity onPress={onClose} className="p-2 -ml-2">
                <MaterialIcons name="close" size={28} color="#707884" />
              </TouchableOpacity>
              <Text className="text-xl font-bold text-primary flex-1 text-center truncate pr-4">
                Systems of Equations
              </Text>
            </View>

            <ScrollView className="flex-1 px-5 pt-6" contentContainerStyle={{ paddingBottom: 100 }}>
              
              {/* Method Selection */}
              <View className="mb-6">
                <Text className="text-center font-bold text-lg text-on-surface mb-3">Choose solving method:</Text>
                <View className="flex-row gap-3 justify-center">
                  <TouchableOpacity
                    onPress={() => setMethod('substitution')}
                    className={`flex-1 py-3 px-4 rounded-full border-2 items-center justify-center ${
                      method === 'substitution' 
                        ? 'bg-primary border-primary shadow-lg shadow-primary/40' 
                        : 'bg-transparent border-primary/50'
                    }`}
                  >
                    <Text className={`font-bold uppercase tracking-widest ${
                      method === 'substitution' ? 'text-white' : 'text-primary'
                    }`}>
                      Substitution
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => setMethod('elimination')}
                    className={`flex-1 py-3 px-4 rounded-full border-2 items-center justify-center ${
                      method === 'elimination' 
                        ? 'bg-primary border-primary shadow-lg shadow-primary/40' 
                        : 'bg-transparent border-primary/50'
                    }`}
                  >
                    <Text className={`font-bold uppercase tracking-widest ${
                      method === 'elimination' ? 'text-white' : 'text-primary'
                    }`}>
                      Elimination
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Current Problem Display */}
              <View className="bg-white rounded-xl p-6 border border-outline-variant/30 items-center mb-6 shadow-sm overflow-hidden relative">
                <View className="absolute top-0 left-0 w-full h-1 bg-primary-container" />
                <Text className="font-bold text-xs text-on-surface-variant mb-2 uppercase tracking-widest opacity-80">
                  Solve for x and y
                </Text>
                <Text className="font-serif italic text-2xl text-on-surface">2x + y = 10</Text>
                <Text className="font-serif italic text-2xl text-on-surface mt-2">3x - 2y = 8</Text>
              </View>

              {/* Scaffolded Micro-Step UI */}
              <View className="bg-surface-container-lowest rounded-xl p-6 shadow-sm border-l-4 border-primary-container relative">
                <View className="flex-row items-center gap-3 mb-4">
                  <View className="w-8 h-8 rounded-full bg-primary-container items-center justify-center shadow-inner">
                    <Text className="text-on-primary-container font-bold text-sm">1</Text>
                  </View>
                  <Text className="font-bold text-lg text-on-surface flex-1">
                    Isolate <Text className="font-serif italic text-primary">y</Text> in the first equation
                  </Text>
                </View>

                {/* Workspace / Scratchpad */}
                <View className="bg-surface-container-high/30 rounded-lg p-4 border border-outline/20 flex-col min-h-[120px] justify-end">
                  <View className="flex-row items-center gap-2 mb-4 pb-4 border-b border-outline-variant/30">
                    <Text className="font-serif italic text-lg text-on-surface-variant opacity-50">2x + y = 10</Text>
                  </View>
                  
                  <View className="flex-row items-center gap-2">
                    <Text className="font-serif italic text-xl text-primary font-bold">y =</Text>
                    <TextInput 
                      className="flex-1 bg-white border-2 border-primary-container/50 rounded-lg px-4 py-3 font-serif italic text-lg text-on-surface"
                      placeholder="Enter expression..."
                      placeholderTextColor="#707884"
                      value={step1Value}
                      onChangeText={setStep1Value}
                    />
                    {isStep1Correct && (
                      <View className="w-10 h-10 rounded-full bg-green-100 border border-green-300 items-center justify-center">
                        <MaterialIcons name="check" size={24} color="#4caf50" />
                      </View>
                    )}
                  </View>
                </View>
              </View>

            </ScrollView>

            <View className="p-5 bg-white border-t border-surface-container-highest">
              <TouchableOpacity 
                className="w-full bg-primary py-4 rounded-full items-center shadow-lg shadow-primary/30"
                onPress={onClose}
              >
                <Text className="text-white font-bold text-lg uppercase tracking-widest">Apply to Answer</Text>
              </TouchableOpacity>
            </View>

          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.4)',
  }
});
