import NumericVisualAnswer from '../../../../sinag_shared/visual/NumericVisualAnswer';
import {validWidget} from '../../../../sinag_shared/visual/bridge';
import React from 'react';
import {View,Text,TouchableOpacity,TextInput} from 'react-native';
import {MaterialIcons} from '@expo/vector-icons';
export default function StepCard({step,answer,onChange,disabled=false}:{step:any;answer:string;onChange:(value:string)=>void;disabled?:boolean}) {const config=step.widget_config||step.visual_widget_config;if(step.step_type==='widget'&&validWidget(config)&&config.mode!=='math_input'){if(['chart','stem_leaf','outcome_grid'].includes(config.mode))return <Text>Use the chart and numeric fields below.</Text>;return <NumericVisualAnswer key={step.id} config={config} value={answer} onChange={onChange} disabled={disabled||config.readonly}/>;}return <>
            {step.step_type === 'multiple_choice' && step.options && step.options.length > 0 ? (
              <View className="gap-2.5">
                {step.options.map((opt: string, i: number) => (
                  <TouchableOpacity 
                    key={i}
                    disabled={disabled}
                    onPress={() => onChange(opt)}
                    className={`w-full px-4 py-3.5 rounded-xl border flex-row items-center justify-between ${answer === opt ? 'bg-light-primary border-light-primary' : 'bg-light-card border-light-border'}`}
                  >
                    <Text className={`font-bold text-base flex-1 ${answer === opt ? 'text-white' : 'text-light-heading'}`}>{opt}</Text>
                    {answer === opt && <MaterialIcons name="check-circle" size={20} color="#ffffff" />}
                  </TouchableOpacity>
                ))}
              </View>
            ) : (
              <TextInput
                accessibilityLabel={step.step_type === 'widget' ? 'Plain math answer, alternative to the math keypad' : 'Your answer'}
                maxLength={128}
                editable={!disabled}
                value={answer}
                onChangeText={onChange}
                placeholder="Type your answer here..."
                className="w-full bg-light-card border-2 border-light-primary/30 p-4 rounded-2xl text-lg font-bold text-light-heading shadow-sm focus:border-light-primary focus:bg-light-soft/10"
                autoCapitalize="none"
                autoCorrect={false}
              />
            )}
</>;}
