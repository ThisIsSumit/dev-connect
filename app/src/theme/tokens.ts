/**
 * DevConnect design tokens: the only source of colours, fonts, type, spacing and radii.
 * See CLAUDE.md "DevConnect rules". Never hard-code these values in components.
 */

export const colors = {
  bg: '#0A0C10',
  surface: '#12151B',
  surface2: '#181C24',
  border: '#242A35',
  divider: '#1C2029',
  text: '#E6E8EB',
  textSoft: '#C9CED6',
  muted: '#9AA3B2',
  accent: '#6E9BFF',
  success: '#3FB97A',
  like: '#F2708A',
  /** Form validation and sign-in errors. Same value as `like`: the palette's one warm colour. */
  danger: '#F2708A',
} as const;

export type ColorToken = keyof typeof colors;

/**
 * Colours that design/*.png uses outside the core palette. Each one appears in exactly one kind of
 * place, named here; don't reuse them elsewhere.
 */
export const surfaceColors = {
  /** Profile cover fill and its dot grid (design/profile.png). */
  cover: '#141A26',
  coverDot: '#2A3448',
  /** Round buttons over the cover: bg at 70%. */
  coverButton: `${colors.bg}B3`,
  /** Outline of SHIPPED / OPEN TO WORK badges: success at 50%. */
  statusBorder: `${colors.success}80`,
  /** Unread rows (design/notifications.png). */
  unreadRow: '#10141C',
  /** "92% stack match" chip fill (design/discover.png). */
  matchFill: '#16291F',
  /** Outline of a code snippet you sent (design/chat.png). Theirs has the usual border. */
  myCodeBorder: '#2B3A5C',
} as const;

/**
 * Avatar fills (design/*.png): muted, with `text`-coloured initials. A person's colour is picked
 * from their name, so it's stable.
 */
export const avatarFills = ['#2F6B55', '#2E4A7A', '#5A3E7A', '#7A4A2E', '#3B5560'] as const;

/** Contribution graph: 5 solid shades from empty (level 0) to full accent (level 4). */
export const contributionShades = [
  '#161B22',
  '#1D3A66',
  '#2B5BA8',
  '#4C7FE0',
  colors.accent,
] as const;

/** Syntax highlighting for CodeBlock. Anything not listed here renders in `plain`. */
export const syntaxColors = {
  plain: colors.textSoft,
  keyword: '#C792EA',
  function: '#82AAFF',
  string: '#A5D6A7',
  number: '#F2B36B',
  comment: '#7B8494',
  punctuation: colors.muted,
} as const;

/** Repo language dots (GitHub linguist colours). Unknown languages use `muted`. */
export const languageColors: Readonly<Record<string, string>> = {
  TypeScript: '#3178C6',
  JavaScript: '#F1E05A',
  Rust: '#DEA584',
  Go: '#00ADD8',
  Python: '#3572A5',
  Swift: '#F05138',
  Kotlin: '#A97BFF',
  C: '#555555',
  'C++': '#F34B7D',
  Zig: '#EC915C',
};

/**
 * Font family names as registered by `useFonts` in the root layout. Each weight is its own family,
 * so pick the weight here and never set `fontWeight` alongside it.
 * Inter for UI text, JetBrains Mono for @handles, tags and code.
 */
export const fonts = {
  sans: {
    regular: 'Inter_400Regular',
    medium: 'Inter_500Medium',
    semibold: 'Inter_600SemiBold',
    bold: 'Inter_700Bold',
  },
  mono: {
    regular: 'JetBrainsMono_400Regular',
    semibold: 'JetBrainsMono_600SemiBold',
  },
} as const;

export type FontFamily =
  (typeof fonts.sans)[keyof typeof fonts.sans] | (typeof fonts.mono)[keyof typeof fonts.mono];

type TypeStyle = {
  readonly fontFamily: FontFamily;
  readonly fontSize: number;
  readonly lineHeight: number;
  readonly letterSpacing?: number;
};

/**
 * Type scale. The first five sizes come from the rules; the rest were measured from design/*.png
 * (390pt frames at 3x) by matching each string's rendered width.
 */
export const typography = {
  /** Tracked in slightly: the designs' Inter is optically sized, which is tighter at display sizes. */
  screenTitle: { fontFamily: fonts.sans.bold, fontSize: 26, lineHeight: 32, letterSpacing: -0.6 },
  sectionTitle: { fontFamily: fonts.sans.semibold, fontSize: 16, lineHeight: 22 },
  body: { fontFamily: fonts.sans.regular, fontSize: 15, lineHeight: 21 },
  name: { fontFamily: fonts.sans.semibold, fontSize: 14, lineHeight: 20 },
  handle: { fontFamily: fonts.mono.regular, fontSize: 12, lineHeight: 16 },

  /** A notification's sentence; names in it are `name`. */
  notice: { fontFamily: fonts.sans.regular, fontSize: 14, lineHeight: 20 },
  /** The comment quoted under it. */
  quote: { fontFamily: fonts.sans.regular, fontSize: 13, lineHeight: 19.5 },
  /** Accent text button in a header: "Mark all read". */
  headerAction: { fontFamily: fonts.sans.medium, fontSize: 14, lineHeight: 20 },

  /** Button label, md. */
  label: { fontFamily: fonts.sans.semibold, fontSize: 14, lineHeight: 20 },
  /** Button label, lg (auth screens). */
  labelLg: { fontFamily: fonts.sans.semibold, fontSize: 15, lineHeight: 20 },
  /** Button label, sm. */
  labelSm: { fontFamily: fonts.sans.semibold, fontSize: 13, lineHeight: 18 },
  /** Underline tab labels: regular when inactive, semibold when active (both 15/20). */
  tab: { fontFamily: fonts.sans.regular, fontSize: 15, lineHeight: 20 },
  tabActive: { fontFamily: fonts.sans.semibold, fontSize: 15, lineHeight: 20 },
  /** Filter pill text. */
  chip: { fontFamily: fonts.sans.medium, fontSize: 13, lineHeight: 18 },
  /** Tag chip text (mono, same metrics as handles). */
  tag: { fontFamily: fonts.mono.regular, fontSize: 12, lineHeight: 16 },
  /** Status badge text (SHIPPED, OPEN TO WORK), rendered uppercase. */
  status: { fontFamily: fonts.sans.semibold, fontSize: 11, lineHeight: 14 },
  /** Small uppercase label, e.g. PINNED on a project card. */
  tiny: { fontFamily: fonts.sans.medium, fontSize: 11, lineHeight: 14 },
  /** Body copy in tighter spots: the composer prompt, profile bio, profile stats. */
  bodySm: { fontFamily: fonts.sans.regular, fontSize: 14, lineHeight: 21 },
  /** List-row and card titles on Discover (developer names, job titles). */
  rowTitle: { fontFamily: fonts.sans.semibold, fontSize: 15, lineHeight: 20 },
  /** Small sans text: action counts, job chips, graph caption and legend, repo meta. */
  small: { fontFamily: fonts.sans.regular, fontSize: 12, lineHeight: 16 },
  /** Filename and Copy in a code block's bar. */
  codeMeta: { fontFamily: fonts.mono.regular, fontSize: 11, lineHeight: 16 },
  /** Handle under the profile name. */
  handleLg: { fontFamily: fonts.mono.regular, fontSize: 13, lineHeight: 18 },
  /** Project name on a profile project card. */
  project: { fontFamily: fonts.mono.semibold, fontSize: 14, lineHeight: 20 },
  /** Count inside an IconButton badge. */
  badge: { fontFamily: fonts.sans.semibold, fontSize: 10, lineHeight: 12 },
  /** Code in CodeBlock (from the spec: JetBrains Mono 11.5/18). */
  code: { fontFamily: fonts.mono.regular, fontSize: 11.5, lineHeight: 18 },
  /** Secondary UI text: repo descriptions, list-row subtitles. */
  caption: { fontFamily: fonts.sans.regular, fontSize: 13, lineHeight: 18 },
  /** A handle being typed (onboarding): mono at the input size. */
  handleInput: { fontFamily: fonts.mono.regular, fontSize: 15, lineHeight: 20 },
  /** "Seen 10:31" under a chat message. */
  seen: { fontFamily: fonts.sans.regular, fontSize: 11, lineHeight: 14 },
  /** Mono metadata: times, counts, repo stats, filenames. */
  meta: { fontFamily: fonts.mono.regular, fontSize: 12, lineHeight: 16 },
  /** owner/name on RepoCard. */
  repo: { fontFamily: fonts.mono.semibold, fontSize: 13, lineHeight: 18 },
  /** Profile name, stack-screen titles. */
  title: { fontFamily: fonts.sans.semibold, fontSize: 21, lineHeight: 26 },
  /** Group labels like NEW / EARLIER, rendered uppercase. */
  overline: { fontFamily: fonts.sans.semibold, fontSize: 12, lineHeight: 16, letterSpacing: 0.9 },
  /** App wordmark in the Feed header. */
  wordmark: { fontFamily: fonts.sans.bold, fontSize: 20, lineHeight: 26 },
} as const satisfies Record<string, TypeStyle>;

export type TypographyVariant = keyof typeof typography;

/** 4-pt spacing scale: `spacing[n]` = n × 4 px, plus half-steps (0.5, 1.5, 2.5, 3.5) where the designs use them. */
export const spacing = {
  0: 0,
  0.5: 2,
  1: 4,
  1.5: 6,
  2: 8,
  2.5: 10,
  3: 12,
  3.5: 14,
  4: 16,
  5: 20,
  6: 24,
  7: 28,
  8: 32,
  10: 40,
  12: 48,
  14: 56,
  16: 64,
} as const;

export type SpacingToken = keyof typeof spacing;

/** Cards 10-12, chips 6-8, pills and avatars fully round. */
export const radii = {
  chipSm: 6,
  chip: 8,
  cardSm: 10,
  card: 12,
  full: 9999,
} as const;

export type RadiusToken = keyof typeof radii;

/** Borders are always 1px. */
export const borderWidth = 1;

/**
 * lucide-react-native icons: strokeWidth 1.8, colour muted unless active. The rules say 18-24, but
 * design/*.png draws some smaller: xs 14 (repo, profile link), xsm 16 (post actions, search fields,
 * the composer's code button). nav 22 is the tab bar.
 */
export const icon = {
  strokeWidth: 1.8,
  size: { xs: 14, xsm: 16, sm: 18, md: 20, nav: 22, lg: 24 },
  color: colors.muted,
  activeColor: colors.accent,
} as const;

/** Minimum width and height for anything tappable. */
export const touchTarget = 44;

/** Press and disabled feedback. Opacity only: no shadows, glow or colour shifts. */
export const opacity = {
  pressed: 0.7,
  disabled: 0.4,
} as const;

/*
 * Component sizes. Avatar sizes, button heights (sm 32, md 36-40) and the 44px icon button come
 * from the spec; the rest are starting values to check against design/*.png.
 */

/** Avatar diameter → initials font size and online-dot diameter (initials measured from the designs). */
export const avatarSizes = {
  28: { fontSize: 10.5, dot: 8 },
  36: { fontSize: 12.5, dot: 10 },
  38: { fontSize: 13, dot: 13 },
  40: { fontSize: 13.5, dot: 10 },
  44: { fontSize: 13, dot: 12 },
  80: { fontSize: 26, dot: 16 },
} as const;

export type AvatarSize = keyof typeof avatarSizes;

/** Button height and horizontal padding per size. */
export const buttonSizes = {
  sm: { height: 34, paddingHorizontal: spacing[4], iconSize: icon.size.sm, gap: spacing[1.5] },
  md: { height: 36, paddingHorizontal: spacing[4], iconSize: icon.size.sm, gap: spacing[2] },
  /** Full-width calls to action on the auth screens. */
  lg: { height: 48, paddingHorizontal: spacing[5], iconSize: icon.size.sm, gap: spacing[2] },
} as const;

/**
 * Chip heights and horizontal padding per variant. `tag` is the profile skill chip, `topic` a
 * Discover trending-stack chip, `meta` a job-card chip.
 */
export const chipSizes = {
  filter: { height: 34, paddingHorizontal: spacing[4] },
  tag: { height: 24, paddingHorizontal: spacing[2] },
  topic: { height: 33, paddingHorizontal: spacing[3] },
  meta: { height: 23, paddingHorizontal: spacing[2] },
  status: { height: 20, paddingHorizontal: spacing[1.5] },
} as const;

/** IconButton badge: the dot (a rounded square, as in the design) and the count pill. */
export const badgeSizes = {
  dot: 8,
  dotRadius: 2.5,
  count: 18,
} as const;

/**
 * ActionBar: 40 tall with 16px icons. Like, comment and repost sit `maxGap` apart (closer when
 * the counts are long), and the bookmark is right-aligned in a 44px slot.
 */
export const actionBar = {
  height: 40,
  maxGap: 52,
  countGap: spacing[2],
} as const;

/**
 * TabBar: a 1px top divider, 10 above the 50px icon row, then the bottom safe-area inset
 * (at least 24). On a 390x844 frame with no inset that's the design's 84.
 */
export const tabBar = {
  paddingTop: 10,
  contentHeight: 50,
  minBottom: 24,
  paddingHorizontal: spacing[2],
  createButton: { width: 48, height: 40, radius: radii.card },
  avatarSize: 28,
  /** Active profile tab: an accent ring outside a gap of background colour. */
  activeRing: { width: 2, gap: 2 },
} as const satisfies { avatarSize: AvatarSize } & Record<string, unknown>;

/** CodeBlock: filename bar and code padding. Copy gets a 44px target through hitSlop. */
export const codeBlock = {
  barHeight: 26,
  paddingVertical: spacing[2.5],
} as const;

/** PostCard / ListRow avatar size and the gap between avatar and content. */
export const feed = {
  avatarSize: 40,
  avatarGap: spacing[3],
  /** Post padding above the avatar, and below the action bar. */
  paddingTop: spacing[3.5],
  paddingBottom: spacing[1.5],
  /** Between the name row and the body. */
  headerGap: spacing[1.5],
  imageAspectRatio: 16 / 9,
  languageDot: 8,
} as const satisfies { avatarSize: AvatarSize } & Record<string, unknown>;

/** A comment under a post: a smaller avatar than the post's, the same 16px margins. */
export const comment = {
  avatarSize: 36,
  paddingVertical: spacing[3],
  /** Between the name row and the body. */
  headerGap: spacing[0.5],
} as const satisfies { avatarSize: AvatarSize } & Record<string, number>;

/**
 * Loading placeholders (PostCardSkeleton): surface2 bars where text will be, fading between full
 * and `minOpacity`. Opacity only: no shimmer gradient (design rules).
 */
export const skeleton = {
  barHeight: 12,
  minOpacity: 0.45,
  pulseMs: 900,
  /** Bar widths, as a share of the post's text column. */
  widths: { name: '30%', handle: '22%', line: '100%', lastLine: '65%', actions: '55%' },
} as const;

/** Screen header row (wordmark/title + icon buttons). */
export const header = {
  height: 56,
} as const;

/** Feed composer row: avatar, the "Share what you shipped today..." pill and the code button. */
export const composer = {
  avatarSize: 36,
  promptHeight: 40,
  codeButtonSize: 40,
} as const satisfies { avatarSize: AvatarSize } & Record<string, number>;

/**
 * New post (full-screen composer): avatar beside the text, an attachment editor under it, and a
 * toolbar pinned above the keyboard with the character counter.
 */
export const postComposer = {
  avatarSize: 36,
  toolbarHeight: 52,
  /** Code editor: grows from min to max, then scrolls. */
  codeMinHeight: 120,
  codeMaxHeight: 280,
  /** Upload progress bar along the image's bottom edge. */
  progressHeight: 3,
  /** Round remove button on attachments; hitSlop brings it to 44. */
  removeButtonSize: 32,
  /** The tag field keeps room for a short tag beside the chips. */
  tagInputMinWidth: 120,
} as const satisfies { avatarSize: AvatarSize } & Record<string, number>;

/**
 * Underline tabs (For you / Following / Q&A): left-aligned labels 24 apart, 46 tall including the
 * 1px divider. The indicator is a 2px bar exactly as wide as the label.
 */
export const underlineTabs = {
  height: 46,
  gap: spacing[6],
  indicatorHeight: 2,
} as const;

/** Like pop: scale up then settle. Skipped when the OS asks for reduced motion. */
export const likeAnimation = {
  scale: 1.25,
  upMs: 110,
  downMs: 140,
} as const;

/**
 * Toast: a short confirmation ("Copied to clipboard") in a pill above the tab bar. Flat on
 * surface2 with a 1px border, like the other floating controls: no shadow.
 */
export const toast = {
  durationMs: 2000,
  /** Clears the tab bar (its content and top padding) with a little room to spare. */
  bottomOffset: tabBar.contentHeight + tabBar.paddingTop + spacing[3],
  maxWidth: 360,
} as const;

/** Settings: one row of an account card (a 44pt+ target). */
export const settings = {
  rowHeight: 52,
} as const;

/** Text inputs: pill fields (chat, Messages search) and the taller Discover search box. */
export const textField = {
  height: 40,
  searchHeight: 46,
  /** Labelled form inputs (auth screens): same box as the Discover search. */
  fieldHeight: 46,
  /** Multiline inputs grow up to this, then scroll. */
  maxHeight: 120,
  /** Labelled multiline inputs (Edit profile's bio) start this tall. */
  multilineMinHeight: 96,
} as const;

/** Profile header. The cover also runs up behind the status bar. */
export const profile = {
  coverHeight: 115,
  avatarSize: 80,
  /** Ring of background colour around the avatar where it overlaps the cover. */
  avatarRing: 4,
  /** How far the avatar (without ring) rises above the cover's bottom edge. */
  avatarOverlap: 35,
  /** Camera badge on your own avatar, for changing the photo. */
  cameraBadgeSize: 28,
  /** Round back / more buttons over the cover, inset from its corner. */
  coverButtonInset: spacing[1.5],
  /** Dotted cover: dot grid spacing and dot size. */
  dotSpacing: 14,
  dotSize: 2,
} as const satisfies { avatarSize: AvatarSize } & Record<string, number>;

/** Contribution graph: 20 weeks x 7 days of square cells that share the card's width. */
export const contributionGraph = {
  weeks: 20,
  days: 7,
  gap: 3,
  radius: 3,
} as const;

/** A conversation (design/chat.png). */
export const chat = {
  headerHeight: 60,
  headerAvatarSize: 38,
  /** Space beside the messages: less than the app's usual 16. */
  margin: spacing[3],
  /** 309 of the 366 between the margins. */
  bubbleMaxWidth: '84.5%',
  /** Code, repositories and images: always 285 of 366. */
  richBubbleWidth: '78%',
  bubbleRadius: 16,
  /** The corner nearest the sender is squared off. */
  bubbleTailRadius: 4,
  bubblePaddingVertical: 9,
  /** Between messages of one person, and between two people's. */
  gap: spacing[1.5],
  groupGap: spacing[3],
  typingDot: 6,
  /** A new date line after this long without a message. */
  timeGapMs: 60 * 60_000,
  /** The bar at the bottom: a 44 field between two round buttons. */
  barPadding: spacing[2.5],
  fieldHeight: 44,
  attachButtonSize: 40,
  sendButtonSize: 42,
  /** Very wide and very tall images are cropped to these in the list. */
  imageRatio: { min: 0.75, max: 2 },
  /** An attachment waiting above the bar. */
  attachmentImageHeight: 120,
  attachmentCodeMaxHeight: 160,
  /** The Mute button behind an inbox row. */
  swipeActionWidth: 88,
} as const satisfies { headerAvatarSize: AvatarSize } & Record<string, unknown>;

/** Notification rows, measured from design/notifications.png. */
export const notification = {
  avatarSize: 44,
  /** A little under the last line, so a three-line row is as tall as in the design. */
  textBottom: spacing[0.5],
} as const satisfies { avatarSize: AvatarSize } & Record<string, unknown>;

/**
 * Notification type badge on the avatar: a rounded square in a ring of the row's background. Its
 * icon is below the 18px minimum in CLAUDE.md, because an 18px icon would cover most of the avatar.
 */
export const notificationBadge = {
  size: 20,
  ring: 2,
  /** How far the badge, without its ring, sticks out of the avatar. */
  overhang: 1,
  iconSize: 12,
  /** Solid icons look bigger. */
  filledIconSize: 10,
} as const;

/** Unread dot on list rows. */
export const unreadDot = 8;

/**
 * Onboarding: step dots at the top (the current one stretched into a pill) and the footer that
 * pins Continue to the bottom.
 */
export const onboarding = {
  dotSize: 6,
  activeDotWidth: 18,
  dotGap: spacing[1.5],
  footerPaddingTop: spacing[3],
  footerPaddingBottom: spacing[4],
} as const;
