/** "React Native" → "react-native", to match post and job tags (stored lowercase, without #). */
export const skillTag = (skill: string) =>
  skill.trim().toLowerCase().replace(/^#+/, '').replace(/\s+/g, '-');
