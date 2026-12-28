import { loadFont } from '@remotion/google-fonts/DMSans';

const { fontFamily } = loadFont('normal', { weights: ['400', '500', '700'], subsets: ['latin'] });

export const theme = {
  fontFamily,
  bg: '#F5EFE3',
  card: '#FFFFFF',
  ink: '#1E2A2F',
  muted: '#5B6B70',
  teal: '#0E7C74',
  tealSoft: '#D5EDE9',
  coral: '#E4704F',
  line: '#D9D1C2',
  captionBg: '#1E2A2F',
  captionInk: '#FFFFFF',
};

/** Layout zones on the 1080x1920 frame. Caption zone stays clear of Instagram's bottom UI. */
export const layout = {
  sidePadding: 90,
  kickerTop: 250,
  contentTop: 400,
  contentBottom: 1380,
  captionBottom: 400,
};
