import { Bookmark } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Chip, IconButton, Text, getInitials } from '@/components/ui';
import { formatRelativeTime, formatSalary } from '@/lib/format';
import type { Job, WorkMode } from '@/lib/types';
import { borderWidth, colors, icon, radii, spacing, touchTarget } from '@/theme';

const MODE_LABEL: Record<WorkMode, string> = {
  remote: 'Remote',
  hybrid: 'Hybrid',
  onsite: 'On-site',
};

/** "React Native" → "react-native", matching job tags. */
const slug = (s: string) => s.trim().toLowerCase().replace(/\s+/g, '-');

/** Share of the job's tags that are among the viewer's skills, as a whole percentage. */
export function stackMatch(job: Job, skills: readonly string[]): number {
  if (job.tags.length === 0) return 0;
  const mine = new Set(skills.map(slug));
  const hits = job.tags.filter((t) => mine.has(slug(t))).length;
  return Math.round((hits / job.tags.length) * 100);
}

const LOGO_SIZE = 40;

export type JobCardProps = {
  job: Job;
  /** The viewer's skills, for the "% stack match" chip. */
  skills?: readonly string[];
};

/** Company tile, title, "Company · posted 1d ago", bookmark; then mode / pay / match chips. */
export function JobCard({ job, skills = [] }: JobCardProps) {
  const [saved, setSaved] = useState(false);
  const match = stackMatch(job, skills);
  const second = job.salary ? formatSalary(job.salary) : job.location;

  return (
    <View style={styles.root}>
      <View style={styles.top}>
        <View style={styles.logo} importantForAccessibility="no-hide-descendants">
          <Text variant="name" color="bg" allowFontScaling={false}>
            {getInitials(job.company)}
          </Text>
        </View>
        <View style={styles.titles}>
          <Text variant="rowTitle" numberOfLines={2}>
            {job.title}
          </Text>
          <Text variant="caption" color="muted" numberOfLines={1}>
            {job.company} · posted {formatRelativeTime(job.postedAt)} ago
          </Text>
        </View>
        <IconButton
          icon={Bookmark}
          iconSize="xsm"
          active={saved}
          filled={saved}
          accessibilityLabel={saved ? `Remove ${job.title} from saved jobs` : `Save ${job.title}`}
          onPress={() => setSaved((s) => !s)}
          style={styles.bookmark}
        />
      </View>
      <View style={styles.chips}>
        <Chip variant="meta" label={MODE_LABEL[job.mode]} />
        {second && second !== MODE_LABEL[job.mode] ? <Chip variant="meta" label={second} /> : null}
        {match > 0 ? <Chip variant="meta" tone="success" label={`${match}% stack match`} /> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: spacing[2.5],
    padding: spacing[3.5],
    borderWidth,
    borderColor: colors.border,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  top: { flexDirection: 'row', alignItems: 'center', gap: spacing[3] },
  logo: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
    borderRadius: radii.cardSm,
    backgroundColor: colors.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titles: { flex: 1, minWidth: 0 },
  // Pulls the 44px button out so the 16px icon sits where design/discover.png has it.
  bookmark: { marginVertical: -(touchTarget - icon.size.xsm) / 2, marginRight: -spacing[0.5] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[1.5] },
});
