import { describe, expect, it } from 'vitest';

import { conversationId, conversationMembers, messageFields } from '@/lib/chat';

describe('conversationId', () => {
  it('is the same whoever starts the chat', () => {
    expect(conversationId('bobUid', 'aliceUid')).toBe('aliceUid_bobUid');
    expect(conversationId('aliceUid', 'bobUid')).toBe('aliceUid_bobUid');
  });

  it('sorts capitals before lowercase, like the rules do', () => {
    expect(conversationMembers('a1', 'Z1')).toEqual(['Z1', 'a1']);
  });

  it('refuses yourself and anything that is not a uid', () => {
    expect(() => conversationId('aliceUid', 'aliceUid')).toThrow();
    for (const bad of ['', 'a_b', 'a/b', 'a'.repeat(129)])
      expect(() => conversationId('aliceUid', bad)).toThrow();
  });
});

describe('messageFields', () => {
  it('leaves out empty fields and trims the caption', () => {
    expect(
      messageFields({ type: 'code', code: 'x', lang: 'ts', filename: '', text: '  ' }),
    ).toEqual({ type: 'code', code: 'x', lang: 'ts' });
    expect(
      messageFields({ type: 'image', imageUrl: 'https://res.cloudinary.com/x', text: ' Look ' }),
    ).toEqual({ type: 'image', imageUrl: 'https://res.cloudinary.com/x', text: 'Look' });
  });

  it('keeps an image ratio within what the rules allow', () => {
    const image = { type: 'image', imageUrl: 'https://res.cloudinary.com/x' } as const;
    expect(messageFields({ ...image, aspectRatio: 1.5 })).toEqual({ ...image, aspectRatio: 1.5 });
    expect(messageFields({ ...image, aspectRatio: 40 })).toEqual({ ...image, aspectRatio: 5 });
    expect(messageFields({ ...image, aspectRatio: 0.01 })).toEqual({ ...image, aspectRatio: 0.2 });
  });

  it('keeps only the repo card fields', () => {
    const repo = { owner: 'mara', name: 'ferro', stars: 3, pinned: true, description: undefined };
    expect(messageFields({ type: 'repo', repo })).toEqual({
      type: 'repo',
      repo: { owner: 'mara', name: 'ferro', stars: 3 },
    });
  });
});
