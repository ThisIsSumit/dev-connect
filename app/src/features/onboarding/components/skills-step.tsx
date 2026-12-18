import { ScrollView, StyleSheet, View } from 'react-native';

import { Chip } from '@/components/ui';
import { spacing } from '@/theme';

import { MIN_SKILLS, SKILL_OPTIONS } from '../skills';
import { StepHeading } from './onboarding-layout';

export type SkillsStepProps = {
  selected: readonly string[];
  onToggle: (skill: string) => void;
};

/** Step 2: skills from chips. Continue waits for at least MIN_SKILLS (the footer says how many). */
export function SkillsStep({ selected, onToggle }: SkillsStepProps) {
  return (
    <ScrollView contentContainerStyle={styles.content} indicatorStyle="white">
      <StepHeading
        title="What do you work with?"
        subtitle={`Pick at least ${MIN_SKILLS}. We use them to tailor your feed, suggestions and job matches.`}
      />
      <View style={styles.chips} accessibilityRole="list">
        {SKILL_OPTIONS.map((skill) => (
          <Chip
            key={skill}
            variant="filter"
            label={skill}
            selected={selected.includes(skill)}
            onPress={() => onToggle(skill)}
          />
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing[4], paddingTop: spacing[2], paddingBottom: spacing[6] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2], marginTop: spacing[6] },
});
