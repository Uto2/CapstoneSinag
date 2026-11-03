import NumericVisualAnswer from '../../../../sinag_shared/visual/NumericVisualAnswer';
import { validWidget } from '../../../../sinag_shared/visual/bridge';
import React from 'react';
import { View, Text, TouchableOpacity, TextInput, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
import { colors, radius, space, typography } from '../../../../sinag_shared/ui';

const OPTION_LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

export default function StepCard({
  step,
  answer,
  onChange,
  disabled = false,
}: {
  step: any;
  answer: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}) {
  const config = step.widget_config || step.visual_widget_config;

  if (step.step_type === 'widget' && validWidget(config) && config.mode !== 'math_input') {
    if (['chart', 'stem_leaf', 'outcome_grid'].includes(config.mode)) {
      return (
        <View style={styles.chartNoticeBox}>
          <Feather name="bar-chart-2" size={18} color={colors.brand} />
          <Text style={styles.chartNoticeText}>Use the interactive chart and numeric fields below.</Text>
        </View>
      );
    }
    return (
      <NumericVisualAnswer
        key={step.id}
        config={config}
        value={answer}
        onChange={onChange}
        disabled={disabled || config.readonly}
      />
    );
  }

  if (step.step_type === 'multiple_choice' && step.options && step.options.length > 0) {
    return (
      <View style={styles.optionsList}>
        {step.options.map((opt: string, i: number) => {
          const isSelected = answer === opt;
          const letter = OPTION_LETTERS[i] || `${i + 1}`;

          return (
            <TouchableOpacity
              key={i}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              disabled={disabled}
              onPress={() => onChange(opt)}
              style={[
                styles.optionCard,
                isSelected ? styles.optionCardSelected : styles.optionCardNormal,
              ]}
            >
              <View
                style={[
                  styles.optionLetterBadge,
                  isSelected ? styles.optionLetterSelected : styles.optionLetterNormal,
                ]}
              >
                <Text
                  style={[
                    styles.optionLetterText,
                    isSelected ? styles.optionLetterTextSelected : styles.optionLetterTextNormal,
                  ]}
                >
                  {letter}
                </Text>
              </View>

              <Text
                style={[
                  styles.optionText,
                  isSelected ? styles.optionTextSelected : styles.optionTextNormal,
                ]}
              >
                {opt}
              </Text>

              {isSelected ? (
                <View style={styles.checkCircle}>
                  <Feather name="check" size={16} color={colors.surfaceWhite} />
                </View>
              ) : (
                <View style={styles.emptyCircle} />
              )}
            </TouchableOpacity>
          );
        })}
      </View>
    );
  }

  return (
    <View style={styles.inputContainer}>
      <TextInput
        accessibilityLabel={
          step.step_type === 'widget'
            ? 'Plain math answer, alternative to the math keypad'
            : 'Your answer'
        }
        maxLength={128}
        editable={!disabled}
        value={answer}
        onChangeText={onChange}
        placeholder="Type your answer here..."
        placeholderTextColor={colors.muted}
        style={styles.textInput}
        autoCapitalize="none"
        autoCorrect={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  optionsList: {
    gap: space.xs + 2,
    marginVertical: space.xs,
  },
  optionCard: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: space.xs + 2,
    paddingHorizontal: space.sm,
    borderRadius: radius.md,
    borderWidth: 1.5,
    gap: space.sm,
  },
  optionCardNormal: {
    backgroundColor: colors.surface,
    borderColor: colors.line,
    borderBottomWidth: 3,
    borderBottomColor: colors.lineStrong,
  },
  optionCardSelected: {
    backgroundColor: colors.brandSoft,
    borderColor: colors.brand,
    borderBottomWidth: 3,
    borderBottomColor: colors.brandDark,
  },
  optionLetterBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    flexShrink: 0,
  },
  optionLetterNormal: {
    backgroundColor: colors.surfaceWhite,
    borderColor: colors.lineStrong,
  },
  optionLetterSelected: {
    backgroundColor: colors.brand,
    borderColor: colors.brandDark,
  },
  optionLetterText: {
    ...typography.label,
    fontSize: 13,
  },
  optionLetterTextNormal: {
    color: colors.inkWarm,
  },
  optionLetterTextSelected: {
    color: colors.surfaceWhite,
  },
  optionText: {
    flex: 1,
    ...typography.body,
    fontSize: 15,
    lineHeight: 22,
  },
  optionTextNormal: {
    color: colors.ink,
  },
  optionTextSelected: {
    color: colors.brandDark,
    fontWeight: '800',
  },
  checkCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.brand,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  emptyCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.lineStrong,
    backgroundColor: colors.surfaceWhite,
    flexShrink: 0,
  },
  inputContainer: {
    marginVertical: space.xs,
  },
  textInput: {
    minHeight: 52,
    backgroundColor: colors.surfaceWhite,
    borderWidth: 2,
    borderColor: colors.lineStrong,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    ...typography.body,
    fontSize: 16,
    color: colors.ink,
  },
  chartNoticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    padding: space.sm,
    backgroundColor: colors.brandSoft,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.brand,
    marginVertical: space.xs,
  },
  chartNoticeText: {
    ...typography.bodySm,
    color: colors.brand,
    flex: 1,
  },
});
