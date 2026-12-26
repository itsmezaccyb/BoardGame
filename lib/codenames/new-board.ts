import { loadWordList, selectWords } from './words';
import { loadImageList, selectImages } from './images';
import { boardSeed, createGameState, type GameState } from './game';

/** Deal board number `round` for a game code: new cards, new key and possibly a new starting team. */
export async function buildBoard(
  code: string,
  mode: 'word' | 'image',
  variant: string,
  round = 0
): Promise<GameState> {
  const seed = boardSeed(code, round);
  const contents = mode === 'word'
    ? selectWords(await loadWordList(variant), seed)
    : selectImages(await loadImageList(variant), seed);
  return createGameState(code, mode, variant, contents, round);
}
