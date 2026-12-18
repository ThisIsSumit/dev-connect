/**
 * Languages a post's code block can be in: Prism ids the app highlights (prism-react-renderer's
 * bundled grammars). The app keeps the same list, with labels, in features/post/languages.ts.
 */
export const CODE_LANGUAGES = [
  'typescript',
  'tsx',
  'javascript',
  'jsx',
  'python',
  'go',
  'rust',
  'swift',
  'kotlin',
  'cpp',
  'c',
  'sql',
  'json',
  'yaml',
  'graphql',
  'css',
  'markdown',
] as const;

export type CodeLanguage = (typeof CODE_LANGUAGES)[number];
