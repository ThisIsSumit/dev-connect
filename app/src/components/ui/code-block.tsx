import * as Clipboard from 'expo-clipboard';
import { Highlight, type PrismTheme } from 'prism-react-renderer';
import { useEffect, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import {
  borderWidth,
  codeBlock,
  colors,
  opacity,
  radii,
  spacing,
  syntaxColors,
  touchTarget,
  typography,
} from '@/theme';

import { Text } from './text';
import { showToast } from './toast';

export type CodeBlockProps = {
  code: string;
  /** Prism language id, e.g. `tsx`, `typescript`, `rust`, `go`, `python`, `json`. */
  language: string;
  /** Shown in the bar. Defaults to the language. */
  filename?: string;
  /** Hides the Copy action (e.g. code inside a chat bubble). */
  copyable?: boolean;
  style?: StyleProp<ViewStyle>;
};

const COPIED_MS = 1500;
const copySlop = {
  top: (touchTarget - codeBlock.barHeight) / 2,
  bottom: (touchTarget - codeBlock.barHeight) / 2,
  left: spacing[2],
  right: spacing[2],
};

/** Maps Prism token types onto the five syntax colours; everything else is `plain`. */
const theme: PrismTheme = {
  plain: { color: syntaxColors.plain },
  styles: [
    { types: ['comment', 'prolog', 'doctype', 'cdata'], style: { color: syntaxColors.comment } },
    {
      types: ['keyword', 'builtin', 'important', 'atrule', 'tag', 'module', 'control-flow'],
      style: { color: syntaxColors.keyword },
    },
    { types: ['function', 'function-variable', 'method'], style: { color: syntaxColors.function } },
    {
      types: ['string', 'char', 'template-string', 'attr-value', 'regex', 'url'],
      style: { color: syntaxColors.string },
    },
    { types: ['number', 'boolean', 'constant'], style: { color: syntaxColors.number } },
    { types: ['punctuation', 'operator'], style: { color: syntaxColors.punctuation } },
    // JSX: component names stand out and their props don't (design/chat.png).
    { types: ['tag'], languages: ['tsx', 'jsx'], style: { color: syntaxColors.function } },
    {
      types: ['attr-name', 'script', 'punctuation'],
      languages: ['tsx', 'jsx'],
      style: { color: syntaxColors.plain },
    },
    {
      types: ['number', 'boolean'],
      languages: ['tsx', 'jsx'],
      style: { color: syntaxColors.number },
    },
  ],
};

/** Filename bar (with a text Copy action) over syntax-highlighted code that scrolls sideways. */
export function CodeBlock({ code, language, filename, copyable = true, style }: CodeBlockProps) {
  const [copied, setCopied] = useState(false);
  const source = code.replace(/\n+$/, '');

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), COPIED_MS);
    return () => clearTimeout(t);
  }, [copied]);

  const copy = async () => {
    try {
      await Clipboard.setStringAsync(source);
      setCopied(true);
      showToast('Copied to clipboard');
    } catch (error) {
      console.warn('Copy to clipboard failed', error);
      showToast("Couldn't copy the code");
    }
  };

  return (
    <View style={[styles.root, style]}>
      <View style={styles.bar}>
        <Text variant="codeMeta" color="muted" numberOfLines={1} style={styles.filename}>
          {filename ?? language}
        </Text>
        {copyable ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={copied ? 'Code copied' : `Copy ${filename ?? 'code'}`}
            hitSlop={copySlop}
            onPress={() => void copy()}
            style={({ pressed }) => pressed && { opacity: opacity.pressed }}
          >
            <Text variant="codeMeta" color={copied ? 'success' : 'muted'}>
              {copied ? 'Copied' : 'Copy'}
            </Text>
          </Pressable>
        ) : null}
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.code}
      >
        <Highlight code={source} language={language} theme={theme}>
          {({ tokens, getTokenProps }) => (
            <Text variant="code" color="textSoft" selectable>
              {tokens.map((line, i) => (
                // A line's tokens are nested Texts so long lines scroll instead of wrapping.
                <Text key={i} variant="code" color="textSoft">
                  {line.map((token, j) => {
                    if (token.empty) return null;
                    const { children, style: tokenStyle } = getTokenProps({ token });
                    return (
                      <Text key={j} variant="code" style={{ color: tokenStyle?.color }}>
                        {children}
                      </Text>
                    );
                  })}
                  {i < tokens.length - 1 ? '\n' : ''}
                </Text>
              ))}
            </Text>
          )}
        </Highlight>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    borderWidth,
    borderColor: colors.border,
    borderRadius: radii.cardSm,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  bar: {
    height: codeBlock.barHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing[3],
    paddingHorizontal: spacing[3],
    borderBottomWidth: borderWidth,
    borderBottomColor: colors.border,
  },
  filename: { flex: 1 },
  code: {
    paddingHorizontal: spacing[3],
    paddingVertical: codeBlock.paddingVertical,
    minHeight: typography.code.lineHeight + codeBlock.paddingVertical * 2,
  },
});
