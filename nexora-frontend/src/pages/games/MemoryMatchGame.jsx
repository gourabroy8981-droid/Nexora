import { useEffect, useRef, useState } from "react";

const TECH_PAIRS = [
  { id: "react", label: "React", icon: "⚛️" },
  { id: "java", label: "Java", icon: "☕" },
  { id: "spring", label: "Spring", icon: "🍃" },
  { id: "mysql", label: "MySQL", icon: "🐬" },
  { id: "docker", label: "Docker", icon: "🐳" },
  { id: "git", label: "Git", icon: "🌿" },
  { id: "vite", label: "Vite", icon: "⚡" },
  { id: "js", label: "JS", icon: "🟨" },
];

function createShuffledDeck() {
  const deck = [...TECH_PAIRS, ...TECH_PAIRS].map((item, idx) => ({
    ...item,
    uid: `${item.id}-${idx}`,
  }));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function MemoryMatchGame({ onScoreSubmit }) {
  const [cards, setCards] = useState(createShuffledDeck);
  const [flipped, setFlipped] = useState([]);
  const [matched, setMatched] = useState([]);
  const [moves, setMoves] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [won, setWon] = useState(false);
  const submittedRef = useRef(false);

  useEffect(() => {
    if (won || (moves === 0 && flipped.length === 0)) return;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [won, moves, flipped.length]);

  useEffect(() => {
    if (matched.length === TECH_PAIRS.length && !won) {
      setWon(true);
    }
  }, [matched, won]);

  const finalScore = Math.max(100, 1000 - moves * 20 - seconds * 3);

  useEffect(() => {
    if (won && !submittedRef.current) {
      submittedRef.current = true;
      onScoreSubmit?.(finalScore);
    }
  }, [won, finalScore, onScoreSubmit]);

  const handleCardClick = (index) => {
    if (won || flipped.length === 2 || flipped.includes(index)) return;
    if (matched.includes(cards[index].id)) return;

    const nextFlipped = [...flipped, index];
    setFlipped(nextFlipped);

    if (nextFlipped.length === 2) {
      setMoves((m) => m + 1);
      const [a, b] = nextFlipped;
      if (cards[a].id === cards[b].id) {
        setMatched((prev) => [...prev, cards[a].id]);
        setFlipped([]);
      } else {
        setTimeout(() => setFlipped([]), 700);
      }
    }
  };

  const resetGame = () => {
    submittedRef.current = false;
    setCards(createShuffledDeck());
    setFlipped([]);
    setMatched([]);
    setMoves(0);
    setSeconds(0);
    setWon(false);
  };

  return (
    <div className="flex flex-col items-center space-y-4">
      <div className="w-full flex items-center justify-between text-xs sm:text-sm">
        <div className="flex gap-4 font-bold text-slate-900 dark:text-white">
          <span>Moves: {moves}</span>
          <span>Time: {seconds}s</span>
        </div>
        <button
          onClick={resetGame}
          className="px-3.5 py-1.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white font-semibold"
        >
          Restart
        </button>
      </div>

      <div className="grid grid-cols-4 gap-2.5 sm:gap-3 w-full max-w-sm">
        {cards.map((card, idx) => {
          const isOpen = flipped.includes(idx) || matched.includes(card.id);
          return (
            <button
              key={card.uid}
              onClick={() => handleCardClick(idx)}
              className={`aspect-square rounded-xl border flex flex-col items-center justify-center transition-all duration-200 touch-manipulation select-none active:scale-95 ${
                isOpen
                  ? "bg-indigo-600/10 dark:bg-indigo-500/20 border-indigo-400 text-slate-900 dark:text-white"
                  : "bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-indigo-400"
              }`}
            >
              {isOpen ? (
                <>
                  <span className="text-2xl">{card.icon}</span>
                  <span className="text-[10px] font-bold mt-1">{card.label}</span>
                </>
              ) : (
                <span className="text-lg font-extrabold text-slate-400">?</span>
              )}
            </button>
          );
        })}
      </div>

      {won && (
        <p className="text-sm font-bold text-emerald-500">
          Matched all pairs! Score: {finalScore} pts
        </p>
      )}
    </div>
  );
}

export default MemoryMatchGame;
