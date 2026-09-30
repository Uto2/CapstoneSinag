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
                Scratchpad
              </Text>
            </View>

            <ScrollView className="flex-1 px-5 pt-6" contentContainerStyle={{ paddingBottom: 100 }}>
              <Text className="text-center font-bold text-lg text-on-surface mb-3">Work out your answer here:</Text>
              
              <View className="bg-surface-container-lowest rounded-xl p-4 shadow-sm border border-primary-container min-h-[300px]">
                <TextInput 
                  className="flex-1 text-on-surface font-serif text-lg leading-8"
                  placeholder="Type your notes or calculations here..."
                  placeholderTextColor="#707884"
                  value={step1Value}
                  onChangeText={setStep1Value}
                  multiline={true}
                  textAlignVertical="top"
                />
              </View>

            </ScrollView>

            <View className="p-5 bg-white border-t border-surface-container-highest">
              <TouchableOpacity 
                className="w-full bg-primary py-4 rounded-full items-center shadow-lg shadow-primary/30"
                onPress={onClose}
              >
                <Text className="text-white font-bold text-lg uppercase tracking-widest">Close</Text>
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
