import { FONT } from './fonts';

/** Font files, bundled with the app and cut down to Latin letters to keep the download small. */
export const FONT_FILES = {
  [FONT.fredoka]: require('../assets/fonts/Fredoka-700Bold.ttf'),
  [FONT.baloo]: require('../assets/fonts/Baloo2-800ExtraBold.ttf'),
  [FONT.nunito]: require('../assets/fonts/Nunito-700Bold.ttf'),
  [FONT.lexend]: require('../assets/fonts/Lexend-400Regular.ttf'),
  [FONT.lexendBold]: require('../assets/fonts/Lexend-700Bold.ttf'),
};
