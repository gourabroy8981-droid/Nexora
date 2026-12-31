import { HelpCircle, X } from "lucide-react";

const GAME_RULES = {
  ludo: {
    title: "Ludo Party Rules",
    points: [
      "Roll a 6 to bring a pawn out of your home yard onto the board.",
      "Rolling a 6 or capturing an opponent's pawn grants a bonus roll.",
      "Rolling three 6s in a row forfeits your turn.",
      "Star (★) squares are safe zones where no pawn can be captured.",
      "Get all 4 pawns to the center crown with an exact roll to win!",
    ],
  },
  uno: {
    title: "UNO Cards Rules",
    points: [
      "Match the top discard card by color, number, or symbol.",
      "Wild & Wild +4 can be played anytime to change the active color.",
      "If you draw a card and it's playable, you can play it immediately or tap Pass Turn.",
      "Tap SHOUT UNO! when you're down to 1 card — or opponents can catch you for +2!",
      "First player to empty their hand wins the round.",
    ],
  },
  carrom: {
    title: "Carrom Board Rules",
    points: [
      "Use the bottom slider to position your striker, then drag back on the board to aim and shoot.",
      "Freestyle: Any pocketed coin scores +10 pts; Black & White: Pocket only your assigned color (+20).",
      "Queen Cover Rule: After pocketing the Red Queen, you must pocket your own coin on the next shot to cover it (+50 pts), otherwise Queen returns to the center.",
      "Striker Foul: Pocketing the striker awards +10 pts to the opponent.",
    ],
  },
  chess: {
    title: "Chess 1v1 Rules",
    points: [
      "Standard FIDE rules apply: Castling, En Passant, Check, Checkmate & Stalemate.",
      "When a pawn reaches the last rank, choose Queen, Rook, Bishop, or Knight promotion.",
      "Use Flip to rotate the board view anytime, and Resign to concede a match.",
    ],
  },
  "multi-ttt": {
    title: "Tic-Tac-Toe 1v1 Rules",
    points: [
      "Take turns placing X and O on the 3×3 grid.",
      "First player to align 3 marks horizontally, vertically, or diagonally wins.",
    ],
  },
  "connect-4": {
    title: "Connect 4 Rules",
    points: [
      "Tap any column to drop your disc to the lowest empty slot.",
      "First player to connect 4 discs in a row (horizontal, vertical, or diagonal) wins!",
    ],
  },
  "typer-battle": {
    title: "Dev Typer Battle Rules",
    points: [
      "Type the displayed code/developer snippet as fast and accurately as possible.",
      "Highest WPM with accuracy wins the duel!",
    ],
  },
  "rps-duel": {
    title: "Rock Paper Scissors Rules",
    points: [
      "Pick Rock, Paper, or Scissors each round.",
      "Best score across rounds wins the match!",
    ],
  },
};

export default function GameRulesModal({ slug, open, onClose }) {
  if (!open) return null;
  const info = GAME_RULES[slug] || {
    title: "Game Rules",
    points: ["Follow on-screen turn indicators and enjoy playing!"],
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[60] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 shadow-2xl space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-indigo-500" />
            <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
              {info.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <ul className="space-y-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300 list-disc pl-5">
          {info.points.map((pt, i) => (
            <li key={i}>{pt}</li>
          ))}
        </ul>

        <button
          type="button"
          onClick={onClose}
          className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-bold transition"
        >
          Got it!
        </button>
      </div>
    </div>
  );
}
