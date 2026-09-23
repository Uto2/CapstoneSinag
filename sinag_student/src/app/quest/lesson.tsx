import React, { useState } from 'react';
import { View, Text, ScrollView, Pressable, StyleSheet, Image } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';

const steps = [
  { title: 'Find your two clues', text: 'For x² + 5x + 6, find two numbers whose product is 6 and whose sum is 5. This method applies to quadratics where the coefficient of x² is 1.', formula: 'Multiply → 6     Add → 5' },
  { title: 'Test a pair of numbers', text: 'Both clues must match. The pair 1 and 6 has the right product, but its sum is 7. The pair 2 and 3 matches both clues.', formula: '2 × 3 = 6     2 + 3 = 5' },
  { title: 'Build the two factors', text: 'Place each number beside x in its own bracket. Expand the brackets to check that you get the original expression.', formula: '(x + 2)(x + 3) = x² + 5x + 6' },
];
const pairs = [[1, 6], [2, 3], [-2, -3]];

export default function LessonScreen() {
  const router = useRouter();
  const [openStep, setOpenStep] = useState<number | null>(0);
  const [visited, setVisited] = useState<number[]>([0]);
  const [selected, setSelected] = useState<number | null>(null);
  const [showSolution, setShowSolution] = useState(false);
  const correct = selected === 1;

  return (
    <SafeAreaView style={s.screen}>
      <View style={s.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back to skill tree" onPress={() => router.back()} style={s.close}>
          <MaterialIcons name="arrow-back" size={22} color="#EEE7FF" />
        </Pressable>
        <View style={{ flex: 1 }}><Text style={s.eyebrow}>DARK WORLD</Text><Text style={s.headerTitle}>The first spark</Text></View>
        <View style={s.sample}><Text style={s.sampleText}>Sample lesson</Text></View>
      </View>

      <ScrollView contentContainerStyle={s.content}>
        <View style={s.hero}>
          <View style={s.glow} />
          <Image source={require('../../../assets/images/skill-tree/1darkISLAND.png')} style={s.art} resizeMode="contain" accessibilityLabel="Dark World crystal island" />
          <Text style={s.eyebrow}>ALGEBRA BASICS · EXPLORE & LEARN</Text>
          <Text style={s.title}>Light the way with{ '\n' }factoring</Text>
          <Text style={s.body}>Every discovery begins with a small spark. Turn one quadratic expression into two simpler factors.</Text>
        </View>

        <View style={s.goal}>
          <MaterialIcons name="auto-awesome" size={24} color="#E9CD83" />
          <View style={{ flex: 1 }}><Text style={s.cardTitle}>Your mission</Text><Text style={s.body}>Learn to factor x² + 5x + 6, then test your understanding.</Text></View>
        </View>

        <View style={s.sectionRow}><Text style={s.sectionTitle}>Discover the method</Text><Text style={s.small}>{visited.length} / 3 explored</Text></View>
        <View style={s.progressTrack}><View style={[s.progress, { width: `${visited.length / 3 * 100}%` }]} /></View>
        {steps.map((step, index) => (
          <View key={step.title} style={[s.card, openStep === index && s.activeCard]}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: openStep === index }} style={s.stepHeader} onPress={() => {
              setOpenStep(openStep === index ? null : index);
              setVisited((previous) => previous.includes(index) ? previous : [...previous, index]);
            }}>
              <View style={s.stepNumber}><Text style={s.stepNumberText}>{index + 1}</Text></View>
              <Text style={[s.cardTitle, { flex: 1 }]}>{step.title}</Text>
              <MaterialIcons name={openStep === index ? 'expand-less' : 'expand-more'} size={24} color="#C7B0EF" />
            </Pressable>
            {openStep === index && <View style={s.stepBody}><Text style={s.body}>{step.text}</Text><View style={s.formulaBox}><Text style={s.formula}>{step.formula}</Text></View></View>}
          </View>
        ))}

        <View style={[s.card, s.practice]}>
          <Text style={s.eyebrow}>TRY IT · NO XP AT STAKE</Text>
          <Text style={s.sectionTitle}>Find the matching crystals</Text>
          <Text style={s.body}>Which pair multiplies to 6 and adds to 5? Tap a pair to test it.</Text>
          <View style={s.choices}>{pairs.map((pair, index) => (
            <Pressable key={index} accessibilityRole="button" accessibilityLabel={`${pair[0]} and ${pair[1]}`} accessibilityState={{ selected: selected === index }} onPress={() => { setSelected(index); setShowSolution(false); }} style={({ pressed }) => [s.choice, selected === index && s.selectedChoice, pressed && { opacity: 0.75 }]}>
              <MaterialIcons name="diamond" size={25} color={selected === index ? '#F4D58D' : '#B991F1'} />
              <Text style={s.choiceText}>{pair[0]} & {pair[1]}</Text>
            </Pressable>
          ))}</View>
          {selected !== null && <View accessibilityLiveRegion="polite" style={[s.feedback, correct && s.correctFeedback]}>
            <Text style={s.cardTitle}>{correct ? 'You found the spark!' : 'One clue is still missing'}</Text>
            <Text style={s.body}>{pairs[selected][0]} × {pairs[selected][1]} = {pairs[selected][0] * pairs[selected][1]}, and {pairs[selected][0]} + ({pairs[selected][1]}) = {pairs[selected][0] + pairs[selected][1]}. {correct ? 'Both clues match. These numbers belong in the brackets.' : 'The product is 6, but the sum must be 5. Try another pair.'}</Text>
          </View>}
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: showSolution }} onPress={() => setShowSolution(!showSolution)} style={s.reveal}><MaterialIcons name="lightbulb-outline" size={20} color="#E9CD83" /><Text style={s.revealText}>{showSolution ? 'Hide worked solution' : 'Reveal worked solution'}</Text></Pressable>
          {showSolution && <View style={s.formulaBox}><Text style={s.formula}>(x + 2)(x + 3)</Text><Text style={s.body}>= x² + 3x + 2x + 6{'\n'}= x² + 5x + 6</Text></View>}
        </View>
        <Text style={s.endNote}>Take your time. You can revisit this lesson whenever you need a little light.</Text>
      </ScrollView>

      <View style={s.footer}>
        <Pressable accessibilityRole="button" onPress={() => router.push('/quest/splash')} style={({ pressed }) => [s.start, pressed && { opacity: 0.85 }]}><Text style={s.startText}>Enter the quest</Text><MaterialIcons name="arrow-forward" size={22} color="#FFFFFF" /></Pressable>
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#130F24' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16, borderBottomWidth: 1, borderColor: '#332747' },
  close: { padding: 10, borderRadius: 18, backgroundColor: '#2A203D' },
  eyebrow: { color: '#C5A5F3', fontSize: 10, fontWeight: '800', letterSpacing: 1.6 },
  headerTitle: { color: '#F7F0FF', fontSize: 16, fontWeight: '800', marginTop: 3 },
  sample: { backgroundColor: '#2A223B', borderRadius: 12, padding: 8 },
  sampleText: { color: '#CEBEDF', fontSize: 10 },
  content: { padding: 20, maxWidth: 640, width: '100%', alignSelf: 'center', paddingBottom: 28 },
  hero: { alignItems: 'center', paddingBottom: 24, overflow: 'hidden' },
  glow: { position: 'absolute', top: 30, width: 220, height: 220, borderRadius: 110, backgroundColor: '#281A46' },
  art: { width: 240, height: 240, marginBottom: 12 },
  title: { color: '#F8F2FF', fontSize: 32, fontWeight: '900', textAlign: 'center', marginVertical: 12, lineHeight: 39 },
  body: { color: '#D0C4DF', fontSize: 15, lineHeight: 24 },
  goal: { flexDirection: 'row', gap: 12, backgroundColor: '#2A2337', borderWidth: 1, borderColor: '#675332', borderRadius: 20, padding: 18, marginBottom: 28 },
  cardTitle: { color: '#F2EAFD', fontSize: 16, fontWeight: '700', marginBottom: 4 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  sectionTitle: { color: '#F2EAFD', fontSize: 19, fontWeight: '800', marginVertical: 10, flexShrink: 1 },
  small: { color: '#BCA5D8', fontSize: 12 },
  progressTrack: { height: 4, borderRadius: 2, backgroundColor: '#322644', marginBottom: 16 },
  progress: { height: 4, borderRadius: 2, backgroundColor: '#BE8FFF' },
  card: { borderRadius: 20, borderWidth: 1, borderColor: '#3C2D50', backgroundColor: '#21192F', marginBottom: 12 },
  activeCard: { borderColor: '#9F71D3' },
  stepHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  stepNumber: { width: 32, height: 32, borderRadius: 12, backgroundColor: '#493062', alignItems: 'center', justifyContent: 'center' },
  stepNumberText: { color: '#F2DCFF', fontWeight: '800' },
  stepBody: { paddingHorizontal: 18, paddingBottom: 18 },
  formulaBox: { padding: 16, backgroundColor: '#171020', borderRadius: 12, marginTop: 14, gap: 8 },
  formula: { color: '#E9CD83', fontSize: 17, fontWeight: '700', lineHeight: 27 },
  practice: { padding: 18, marginTop: 18 },
  choices: { flexDirection: 'row', gap: 10, marginTop: 18 },
  choice: { flex: 1, alignItems: 'center', gap: 10, paddingVertical: 18, borderRadius: 16, borderWidth: 1, borderColor: '#57406F', backgroundColor: '#30213F' },
  selectedChoice: { borderColor: '#E9CD83', backgroundColor: '#4A3553' },
  choiceText: { color: '#F1E7FE', fontWeight: '800', fontSize: 16 },
  feedback: { padding: 14, borderRadius: 12, backgroundColor: '#392A45', marginTop: 16 },
  correctFeedback: { backgroundColor: '#203F3A' },
  reveal: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 16 },
  revealText: { color: '#E9CD83', fontSize: 14, fontWeight: '700' },
  endNote: { color: '#B6A5CA', textAlign: 'center', fontSize: 13, lineHeight: 21, marginTop: 12 },
  footer: { paddingHorizontal: 20, paddingVertical: 12, backgroundColor: '#191127', borderTopWidth: 1, borderColor: '#3B2B50' },
  start: { backgroundColor: '#7844B5', borderRadius: 18, padding: 17, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 12 },
  startText: { color: '#FFFFFF', fontWeight: '800', fontSize: 17 },
});
