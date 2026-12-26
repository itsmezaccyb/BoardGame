'use client';

import { useState, useEffect, Suspense, useMemo } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { inchesToPixels } from '@/lib/dimensions';
import { GameSettingsPanel } from '@/components/GameSettingsPanel';
import { DarkModeToggle, ThemeIconButton, useCodenamesTheme } from '@/lib/codenames/theme';
import { buildBoard } from '@/lib/codenames/new-board';
import { fitFontSize } from '@/lib/codenames/fit-text';
import {
  loadGameStateFromServer,
  saveGameStateToServer,
  revealCard,
  type GameState,
  type CardType,
} from '@/lib/codenames/game';

const CARD_COLORS: Record<CardType, string> = {
  red: '#d32f2f',
  blue: '#1976d2',
  neutral: '#9e9e9e',
  assassin: '#000000',
};

interface CardStackIndicatorProps {
  team: 'red' | 'blue';
  count: number;
  total: number;
  cardSize: number;
  rotation: number;
}

function CardStackIndicator({ team, count, total, cardSize, rotation }: CardStackIndicatorProps) {
  const color = CARD_COLORS[team];
  const stackOffset = cardSize * 0.08; // Smaller offset for square cards

  // Always show at least 1 card (the bottom/fixed card), and up to 5 cards total
  const visibleCards = Math.min(5, Math.max(1, count || 1));
  // Calculate how many cards are above the bottom card
  const cardsAboveBottom = Math.max(0, visibleCards - 1);

  return (
    <div className="flex flex-col items-center">
      {/* Card Stack */}
      <div
        className="relative"
        style={{
          width: cardSize,
          height: cardSize + cardsAboveBottom * stackOffset,
          transform: `rotate(${rotation}deg)`
        }}
      >
        {/* Bottom card (always visible, stays in place) */}
        <div
          className="absolute border-2 rounded-lg flex items-center justify-center font-bold text-white"
          style={{
            width: cardSize,
            height: cardSize,
            backgroundColor: count === 0 ? 'transparent' : color,
            borderColor: team === 'red' ? '#b71c1c' : '#0d47a1',
            top: 0,
            left: 0,
            zIndex: 1,
            boxShadow: count === 0 ? 'none' : '0 2px 4px rgba(0,0,0,0.3)',
          }}
        >
          {count === 1 ? (
            <span style={{ fontSize: `${cardSize * 0.35}px`, fontWeight: 'bold' }}>
              {count}
            </span>
          ) : null}
        </div>

        {/* Cards above bottom card */}
        {Array.from({ length: cardsAboveBottom }).map((_, index) => {
          const cardIndex = index + 1; // Start from 1 since 0 is the bottom card
          const isTopCard = cardIndex === visibleCards - 1;
          return (
            <div
              key={cardIndex}
              className="absolute border-2 rounded-lg flex items-center justify-center font-bold text-white"
              style={{
                width: cardSize,
                height: cardSize,
                backgroundColor: color,
                borderColor: team === 'red' ? '#b71c1c' : '#0d47a1',
                top: cardIndex * stackOffset,
                left: cardIndex * (stackOffset * 0.5),
                zIndex: cardIndex + 1,
                boxShadow: '0 2px 4px rgba(0,0,0,0.3)',
              }}
            >
              {isTopCard ? (
                <span style={{ fontSize: `${cardSize * 0.35}px`, fontWeight: 'bold' }}>
                  {count}
                </span>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function SpymasterViewContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [loading, setLoading] = useState(true);
  const [cardRotation, setCardRotation] = useState(0); // 0, 90, 180, 270 degrees

  const code = searchParams.get('code') || '';
  const mode = (searchParams.get('mode') as 'word' | 'image') || 'word';
  const variant = searchParams.get('variant') || '';

  useEffect(() => {
    if (!code || !variant) {
      router.push('/codenames');
      return;
    }

    const initializeGame = async () => {
      setLoading(true);
      try {
        // Try to load existing state from server
        const storedState = await loadGameStateFromServer(code);
        
        if (storedState && storedState.mode === mode && storedState.variant === variant) {
          // Use stored state if it matches
          setGameState(storedState);
          setLoading(false);
          return;
        }

        // Otherwise, deal the first board for this code
        const state = await buildBoard(code, mode, variant, 0);
        setGameState(state);
        await saveGameStateToServer(state);
      } catch (error) {
        console.error('Error initializing game:', error);
      } finally {
        setLoading(false);
      }
    };

    initializeGame();
  }, [code, mode, variant, router]);

  // Sync state from server to show revealed cards
  useEffect(() => {
    if (gameState) {
      let cancelled = false;
      const interval = setInterval(async () => {
        const serverState = await loadGameStateFromServer(code);
        if (cancelled || !serverState) return;
        // Never step back to an older board (e.g. a poll that started before "New Game" saved).
        if ((serverState.round ?? 0) < (gameState.round ?? 0)) return;
        if (JSON.stringify(serverState.cards) !== JSON.stringify(gameState.cards)) {
          setGameState(serverState);
        }
      }, 1000); // Check every 1 second

      return () => {
        cancelled = true;
        clearInterval(interval);
      };
    }
  }, [gameState, code]);

  const [dealing, setDealing] = useState(false);

  // Deal a fresh board under the same code; every connected screen picks it up on its next poll.
  const handleNewGame = async () => {
    if (!gameState || dealing) return;
    if (!window.confirm('Deal a new board? Every screen in this game will switch to it.')) return;
    setDealing(true);
    try {
      const next = await buildBoard(code, mode, variant, (gameState.round ?? 0) + 1);
      setGameState(next);
      await saveGameStateToServer(next);
    } catch (error) {
      console.error('Error dealing new board:', error);
      alert('Could not deal a new board. Please try again.');
    } finally {
      setDealing(false);
    }
  };

  const handleExit = () => {
    router.push('/codenames');
  };

  const handleRevealCard = async (cardId: number) => {
    if (!gameState) return;
    const newState = revealCard(gameState, cardId);
    setGameState(newState);
    await saveGameStateToServer(newState);
  };

  // Calculate remaining cards for each team
  const remainingCards = useMemo(() => {
    if (!gameState) return { red: 0, blue: 0, neutral: 0, assassin: 1 };

    const unrevealed = gameState.cards.filter(card => !card.revealed);
    return {
      red: unrevealed.filter(card => card.type === 'red').length,
      blue: unrevealed.filter(card => card.type === 'blue').length,
      neutral: unrevealed.filter(card => card.type === 'neutral').length,
      assassin: unrevealed.filter(card => card.type === 'assassin').length,
    };
  }, [gameState]);

  // Phone list: starting team, other team, neutral, then assassin.
  const mobileGroups = useMemo(() => {
    if (!gameState) return [];
    const other = gameState.startingTeam === 'red' ? 'blue' : 'red';
    const order: CardType[] = [gameState.startingTeam, other, 'neutral', 'assassin'];
    return order
      .map((type) => ({ type, cards: gameState.cards.filter((c) => c.type === type) }))
      .filter((g) => g.cards.length > 0);
  }, [gameState]);

  if (loading) {
    return (
      <main className="h-screen w-screen flex items-center justify-center bg-[#fafafa] dark:bg-gray-950">
        <p className="text-2xl text-gray-600 dark:text-gray-300">Loading game...</p>
      </main>
    );
  }

  if (!gameState) {
    return (
      <main className="h-screen w-screen flex items-center justify-center bg-[#fafafa] dark:bg-gray-950">
        <div className="text-center">
          <p className="text-2xl text-gray-600 dark:text-gray-300 mb-4">Error loading game</p>
          <button
            onClick={handleExit}
            className="px-6 py-3 bg-blue-600 text-white rounded-lg font-semibold hover:bg-blue-700"
          >
            Go Back
          </button>
        </div>
      </main>
    );
  }

  const cardSize = inchesToPixels(2.5); // Each card is 2.5 inches
  const gap = inchesToPixels(0.2); // Gap between cards
  const gridSize = 5 * cardSize + 4 * gap;

  return (
    <main className="h-screen w-screen flex flex-col bg-[#fafafa] dark:bg-gray-950">
      {/* Desktop View */}
      <div className="hidden md:flex h-screen flex-col items-center justify-center overflow-hidden">
        <GameSettingsPanel>
          {/* Game Info */}
          <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 rounded-lg">
            <p className="text-sm text-gray-600 dark:text-gray-300 mb-2">
              Game Code: <span className="font-bold text-gray-900 dark:text-gray-100">{gameState.code}</span>
            </p>
            <p className="text-sm text-gray-600 dark:text-gray-300">
              Starting Team: <span className="font-semibold" style={{ color: CARD_COLORS[gameState.startingTeam] }}>
                {gameState.startingTeam.toUpperCase()}
              </span>
            </p>
          </div>
          <DarkModeToggle />
          <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-700 flex items-center justify-between bg-gray-50 dark:bg-gray-800 rounded-lg">
            <span className="font-semibold text-gray-900 dark:text-gray-100">Rotate Cards ({cardRotation}°)</span>
            <button
              onClick={() => setCardRotation((prev) => (prev + 90) % 360)}
              className="px-3 py-1 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-semibold text-sm"
            >
              ↻ Rotate 90°
            </button>
          </div>
          <button
            onClick={handleNewGame}
            className="w-full px-6 py-3 rounded-lg font-semibold text-lg transition-colors bg-gray-700 text-white hover:bg-gray-600 text-left"
          >
            {dealing ? 'Dealing…' : 'New Game'}
          </button>
          <button
            onClick={handleExit}
            className="w-full px-6 py-2 rounded-lg font-semibold text-base transition-colors bg-transparent text-gray-600 dark:text-gray-300 hover:bg-gray-200 dark:hover:bg-gray-700 text-left"
          >
            Leave Game
          </button>
        </GameSettingsPanel>

        {/* Game Board with Card Indicators */}
        <div className="flex items-center justify-center gap-8">
          {/* Red Team Card Stack (Left Side) */}
          <CardStackIndicator
            team="red"
            count={remainingCards.red}
            total={gameState.startingTeam === 'red' ? 9 : 8}
            cardSize={cardSize}
            rotation={cardRotation}
          />

          {/* Key Card Grid */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: `repeat(5, ${cardSize}px)`,
              gridTemplateRows: `repeat(5, ${cardSize}px)`,
              gap: `${gap}px`,
              width: `${gridSize}px`,
              height: `${gridSize}px`,
            }}
          >
            {gameState.cards.map((card) => (
              <KeyCard
                key={card.id}
                card={card}
                mode={mode}
                size={cardSize}
                onReveal={() => handleRevealCard(card.id)}
              />
            ))}
          </div>

          {/* Blue Team Card Stack (Right Side) */}
          <CardStackIndicator
            team="blue"
            count={remainingCards.blue}
            total={gameState.startingTeam === 'blue' ? 9 : 8}
            cardSize={cardSize}
            rotation={cardRotation}
          />
        </div>

        {/* Revealed Status */}
        <div className="absolute bottom-8 left-8 right-8">
          <p className="text-center text-gray-600 dark:text-gray-300">
            Revealed: {gameState.cards.filter(c => c.revealed).length} / 25
          </p>
        </div>
      </div>

      {/* Mobile View */}
      <div className="md:hidden flex flex-col h-screen">
        {/* Game Info Header */}
        <div className="px-4 py-3 bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 shadow-sm">
          <div className="flex justify-between items-center">
            <div>
              <p className="text-sm text-gray-600 dark:text-gray-300">
                Code: <span className="font-bold text-gray-900 dark:text-gray-100">{gameState.code}</span>
              </p>
              <p className="text-sm text-gray-600 dark:text-gray-300">
                Start: <span className="font-semibold" style={{ color: CARD_COLORS[gameState.startingTeam] }}>
                  {gameState.startingTeam.toUpperCase()}
                </span>
              </p>
            </div>
            <div className="text-right flex items-center gap-3">
              <p className="text-sm text-gray-600 dark:text-gray-300">
                Revealed: {gameState.cards.filter(c => c.revealed).length}/25
              </p>
              <ThemeIconButton />
            </div>
          </div>

          {/* Card Stack Indicators */}
          <div className="flex justify-center gap-8 mt-3">
            <CardStackIndicator
              team="red"
              count={remainingCards.red}
              total={gameState.startingTeam === 'red' ? 9 : 8}
              cardSize={40}
              rotation={cardRotation}
            />
            <CardStackIndicator
              team="blue"
              count={remainingCards.blue}
              total={gameState.startingTeam === 'blue' ? 9 : 8}
              cardSize={40}
              rotation={cardRotation}
            />
          </div>
        </div>

        {/* Word List */}
        <div className="flex-1 overflow-y-auto px-4 py-4">
          {/* Grouped by color on the phone only; gameState.cards (the table order) is never reordered. */}
          <div className="space-y-5">
            {mobileGroups.map(({ type, cards }) => (
              <section key={type}>
                <h3 className="mb-2 flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-gray-600 dark:text-gray-300">
                  <span className="inline-block h-3 w-3 rounded-full" style={{ backgroundColor: CARD_COLORS[type] }} />
                  {GROUP_LABELS[type]}
                  <span className="font-normal normal-case text-gray-500 dark:text-gray-400">
                    {cards.filter(c => !c.revealed).length} left
                  </span>
                </h3>
                {mode === 'image' ? (
                  <div className="grid grid-cols-2 gap-3">
                    {cards.map((card) => (
                      <MobileImageTile
                        key={card.id}
                        card={card}
                        color={CARD_COLORS[card.type]}
                        onReveal={() => handleRevealCard(card.id)}
                      />
                    ))}
                  </div>
                ) : (
                <div className="space-y-3">
                  {cards.map((card) => (
                    <MobileWordItem
                      key={card.id}
                      card={card}
                      mode={mode}
                      onReveal={() => handleRevealCard(card.id)}
                      cardColors={CARD_COLORS}
                    />
                  ))}
                </div>
                )}
              </section>
            ))}
          </div>
        </div>

        {/* Mobile Settings */}
        <div className="bg-white dark:bg-gray-800 border-t border-gray-200 dark:border-gray-700 p-4 flex gap-3">
          <button
            onClick={handleNewGame}
            className="flex-1 px-6 py-3 rounded-lg font-semibold text-lg transition-colors bg-gray-700 text-white hover:bg-gray-600"
          >
            {dealing ? 'Dealing…' : 'New Game'}
          </button>
          <button
            onClick={handleExit}
            className="px-4 py-3 rounded-lg font-semibold text-base transition-colors bg-gray-200 dark:bg-gray-700 text-gray-800 dark:text-gray-100"
          >
            Leave
          </button>
        </div>
      </div>
    </main>
  );
}

const GROUP_LABELS: Record<CardType, string> = { red: 'Red', blue: 'Blue', neutral: 'Neutral', assassin: 'Assassin' };

/** Big square picture for the phone list; matches the square crop players see on the table. */
function MobileImageTile({ card, color, onReveal }: {
  card: { id: number; content: string; type: CardType; revealed: boolean };
  color: string;
  onReveal: () => void;
}) {
  return (
    <div
      className="relative overflow-hidden rounded-xl bg-gray-200 dark:bg-gray-700 shadow-sm"
      style={{ border: `5px solid ${color}` }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={card.content}
        alt=""
        draggable={false}
        className={`block aspect-square w-full object-cover ${card.revealed ? 'opacity-30 grayscale' : ''}`}
      />
      {card.revealed ? (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="w-12 h-12 bg-green-500 rounded-full flex items-center justify-center shadow-lg">
            <svg className="w-7 h-7 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
            </svg>
          </div>
        </div>
      ) : (
        <button
          onClick={onReveal}
          className="absolute bottom-2 right-2 px-3 py-1.5 bg-blue-600/90 text-white text-sm font-semibold rounded-lg shadow-md active:bg-blue-700"
        >
          Reveal
        </button>
      )}
    </div>
  );
}

interface MobileWordItemProps {
  card: { id: number; content: string; type: CardType; revealed: boolean };
  mode: 'word' | 'image';
  onReveal: () => void;
  cardColors: Record<CardType, string>;
}

function MobileWordItem({ card, mode, onReveal, cardColors }: MobileWordItemProps) {
  const color = cardColors[card.type];
  const isRevealed = card.revealed;

  return (
    <div className="flex items-center bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 p-4">
      <div className="flex-1 flex items-center gap-3">
        {/* Color indicator */}
        <div
          className="w-4 h-4 rounded-full flex-shrink-0"
          style={{ backgroundColor: color }}
        />

        {/* Word/Image content */}
        <div className="flex-1 min-w-0">
          {mode === 'word' ? (
            <span
              className={`text-lg font-medium leading-snug break-words text-gray-900 dark:text-gray-100 ${isRevealed ? 'line-through text-gray-500 dark:text-gray-400' : ''}`}
            >
              {card.content.toUpperCase()}
            </span>
          ) : (
            <div className="flex items-center gap-2">
              <img
                src={card.content}
                alt=""
                className={`w-12 h-12 rounded object-cover ${isRevealed ? 'opacity-50' : ''}`}
                onError={(e) => {
                  (e.target as HTMLImageElement).style.display = 'none';
                }}
              />
              <span
                className={`text-sm text-gray-600 dark:text-gray-300 ${isRevealed ? 'line-through' : ''}`}
              >
                {card.content.split('/').pop()?.split('.')[0] || 'Image'}
              </span>
            </div>
          )}
        </div>

        {/* Type label */}
        <div className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">
          {card.type}
        </div>
      </div>

      {/* Reveal button */}
      {!isRevealed && (
        <button
          onClick={onReveal}
          className="ml-4 px-4 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 transition-colors"
        >
          Reveal
        </button>
      )}

      {/* Revealed indicator */}
      {isRevealed && (
        <div className="ml-4 w-6 h-6 bg-green-500 rounded-full flex items-center justify-center">
          <svg className="w-4 h-4 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
        </div>
      )}
    </div>
  );
}

interface KeyCardProps {
  card: { id: number; content: string; type: CardType; revealed: boolean };
  mode: 'word' | 'image';
  size: number;
  onReveal: () => void;
}

function KeyCard({ card, mode, size, onReveal }: KeyCardProps) {
  const [isHovered, setIsHovered] = useState(false);
  const color = CARD_COLORS[card.type];
  const isRevealed = card.revealed;
  const { isDark } = useCodenamesTheme();

  return (
    <div
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        backgroundColor: color,
        border: `3px solid ${isDark ? '#5a5a66' : '#333'}`,
        borderRadius: '8px',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
        overflow: 'hidden',
        boxShadow: '0 2px 4px rgba(0,0,0,0.3)',
        opacity: isRevealed ? 0.7 : 1,
        cursor: isHovered && !isRevealed ? 'pointer' : 'default',
      }}
    >
      {/* Content */}
      {mode === 'word' ? (
        <span
          style={{
            fontSize: `${fitFontSize(card.content, size - 12, size * 0.8, size * 0.12)}px`,
            fontWeight: 'bold',
            color: '#fff',
            textAlign: 'center',
            lineHeight: '1.1',
            padding: '4px',
            textShadow: '1px 1px 2px rgba(0,0,0,0.5)',
            zIndex: 2,
          }}
        >
          {card.content}
        </span>
      ) : (
        <>
          <img
            src={card.content}
            alt=""
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              opacity: 0.3,
              zIndex: 1,
            }}
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = 'none';
            }}
          />
        </>
      )}

      {/* Type Label */}
      <div
        style={{
          position: 'absolute',
          bottom: '4px',
          left: '4px',
          right: '4px',
          backgroundColor: 'rgba(0,0,0,0.6)',
          color: '#fff',
          fontSize: `${size * 0.1}px`,
          fontWeight: 'bold',
          textAlign: 'center',
          padding: '2px',
          borderRadius: '4px',
          zIndex: 3,
        }}
      >
        {card.type.toUpperCase()}
      </div>

      {/* Revealed Indicator */}
      {isRevealed && (
        <div
          style={{
            position: 'absolute',
            top: '4px',
            right: '4px',
            width: '16px',
            height: '16px',
            backgroundColor: '#fff',
            borderRadius: '50%',
            border: '2px solid #000',
            zIndex: 4,
          }}
        />
      )}

      {/* Reveal Button - Shows on hover if not revealed */}
      {isHovered && !isRevealed && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            onReveal();
          }}
          style={{
            position: 'absolute',
            inset: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.7)',
            border: 'none',
            borderRadius: '8px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            zIndex: 5,
            transition: 'opacity 0.2s ease-in-out',
          }}
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
        >
          <span
            style={{
              color: '#fff',
              fontSize: `${size * 0.15}px`,
              fontWeight: 'bold',
              textShadow: '2px 2px 4px rgba(0,0,0,0.8)',
              padding: '8px 16px',
              backgroundColor: 'rgba(255, 255, 255, 0.2)',
              borderRadius: '6px',
              border: '2px solid #fff',
            }}
          >
            Reveal
          </span>
        </button>
      )}
    </div>
  );
}

export default function SpymasterView() {
  return (
    <Suspense fallback={
      <main className="h-screen w-screen flex items-center justify-center bg-[#fafafa] dark:bg-gray-950">
        <p className="text-2xl text-gray-600 dark:text-gray-300">Loading game...</p>
      </main>
    }>
      <SpymasterViewContent />
    </Suspense>
  );
}

// Helper functions
function codeToSeed(code: string): number {
  let seed = 0;
  for (let i = 0; i < code.length; i++) {
    seed = seed * 36 + parseInt(code[i], 36);
  }
  return seed;
}

