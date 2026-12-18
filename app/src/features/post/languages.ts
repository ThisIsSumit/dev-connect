/**
 * Languages a post's code block can be in: Prism ids the CodeBlock highlights. The API accepts the
 * same ids (server/src/lib/code-languages.ts).
 */
export const CODE_LANGUAGES = [
  { id: 'typescript', label: 'TypeScript', extension: 'ts' },
  { id: 'tsx', label: 'TSX', extension: 'tsx' },
  { id: 'javascript', label: 'JavaScript', extension: 'js' },
  { id: 'jsx', label: 'JSX', extension: 'jsx' },
  { id: 'python', label: 'Python', extension: 'py' },
  { id: 'go', label: 'Go', extension: 'go' },
  { id: 'rust', label: 'Rust', extension: 'rs' },
  { id: 'swift', label: 'Swift', extension: 'swift' },
  { id: 'kotlin', label: 'Kotlin', extension: 'kt' },
  { id: 'cpp', label: 'C++', extension: 'cpp' },
  { id: 'c', label: 'C', extension: 'c' },
  { id: 'sql', label: 'SQL', extension: 'sql' },
  { id: 'json', label: 'JSON', extension: 'json' },
  { id: 'yaml', label: 'YAML', extension: 'yaml' },
  { id: 'graphql', label: 'GraphQL', extension: 'graphql' },
  { id: 'css', label: 'CSS', extension: 'css' },
  { id: 'markdown', label: 'Markdown', extension: 'md' },
] as const;

export type CodeLanguage = (typeof CODE_LANGUAGES)[number]['id'];

export const DEFAULT_LANGUAGE: CodeLanguage = 'typescript';

export const languageLabel = (id: CodeLanguage) =>
  CODE_LANGUAGES.find((l) => l.id === id)?.label ?? id;
