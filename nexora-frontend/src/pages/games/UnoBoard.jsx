import { useEffect, useState } from "react";
import { AlertTriangle, Megaphone, SkipForward } from "lucide-react";
import { playGameSound } from "../../utils/soundAndNotify";

const CARD_BG = {
  RED: "bg-[#dc2626] border-white text-white",
  BLUE: "bg-[#2563eb] border-white text-white",
  GREEN: "bg-[#16a34a] border-white text-white",
  YELLOW: "bg-[#eab308] border-white text-slate-950",
  WILD: "bg-slate-950 border-white text-white",
};

const COLOR_GLOW = {
  RED: "shadow-[0_0_25px_rgba(220,38,38,0.65)] ring-rose-400",
  BLUE: "shadow-[0_0_25px_rgba(37,99,235,0.65)] ring-blue-400",
  GREEN: "shadow-[0_0_25px_rgba(22,163,74,0.65)] ring-emerald-400",
  YELLOW: "shadow-[0_0_25px_rgba(234,179,8,0.65)] ring-amber-300",
};

function formatSymbol(value) {
  if (value === "SKIP") return "⊘";
  if (value === "REVERSE") return "⇄";
  if (value === "WILD") return "🌈";
  return value;
}

function UnoCard({ card, playable = false, disabled = false, onClick, large = false }) {
  const sym = formatSymbol(card.value);
  const bg = CARD_BG[card.color] || CARD_BG.WILD;
  const sizeCls = large ? "w-24 h-36 sm:w-28 sm:h-40" : "w-16 h-24 sm:w-20 sm:h-28";

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`relative rounded-2xl border-[3px] shadow-xl flex items-center justify-center overflow-hidden select-none touch-manipulation transition-all duration-150 ${bg} ${sizeCls} ${
        playable
          ? "hover:-translate-y-4 hover:scale-110 hover:z-20 ring-2 ring-white cursor-pointer"
          : disabled
          ? "opacity-55 cursor-not-allowed"
          : ""
      }`}
    >
      <span className="absolute top-1.5 left-2 text-[11px] sm:text-xs font-black leading-none">
        {sym}
      </span>

      <div
        className={`w-[76%] h-[62%] rounded-full border-2 border-white/85 flex items-center justify-center -rotate-12 ${
          card.color === "WILD"
            ? "bg-gradient-to-br from-rose-500 via-amber-400 to-blue-600"
            : "bg-white/20"
        }`}
      >
        <span className={`${large ? "text-3xl sm:text-4xl" : "text-xl sm:text-2xl"} font-black rotate-12 drop-shadow`}>
          {sym}
        </span>
      </div>

      <span className="absolute bottom-1.5 right-2 text-[11px] sm:text-xs font-black leading-none rotate-180">
        {sym}
      </span>
    </button>
  );
}

function UnoBoard({
  players,
  hands,
  topCard,
  activeColor,
  direction,
  currentTurnIndex,
  myPlayerIndex,
  myTurn,
  unoSafe = [],
  canPassAfterDraw = false,
  log,
  onPlayCard,
  onDrawCard,
  onPassTurn,
  onCallUno,
  onCatchUno,
}) {
  const [wildPendingIdx, setWildPendingIdx] = useState(null);
  const [cardPop, setCardPop] = useState(false);

  useEffect(() => {
    if (!topCard) return;
    setCardPop(true);
    const t = setTimeout(() => setCardPop(false), 260);
    return () => clearTimeout(t);
  }, [topCard?.color, topCard?.value, log]);
  const myHand = hands?.[myPlayerIndex] || [];
  const canShoutUno = (myTurn && myHand.length === 2) || (myHand.length === 1 && !unoSafe[myPlayerIndex]);
  const vulnerablePlayers = players
    .map((p, idx) => ({ p, idx, count: hands?.[idx]?.length ?? 0 }))
    .filter(({ idx, count }) => idx !== myPlayerIndex && count === 1 && !unoSafe[idx]);

  const canPlayCard = (card) => {
    if (!myTurn || !topCard) return false;
    return card.color === "WILD" || card.color === activeColor || card.value === topCard.value;
  };

  const handleCardClick = (idx, card) => {
    if (!canPlayCard(card)) return;
    if (card.color === "WILD") setWildPendingIdx(idx);
    else {
      playGameSound("card");
      onPlayCard(idx, card.color);
    }
  };

  return (
    <div
      className="w-full max-w-full overflow-hidden rounded-3xl p-3 sm:p-6 border-4 border-amber-700/60 shadow-2xl space-y-5 text-white"
      style={{
        background: "radial-gradient(circle at center, #065f46 0%, #022c22 65%, #020617 100%)",
      }}
    >
      {/* Opponents Seated Around Top */}
      <div className="flex flex-wrap gap-3 justify-center">
        {players.map((p, idx) => {
          const isTurn = idx === currentTurnIndex;
          const count = hands?.[idx]?.length ?? 0;
          return (
            <div
              key={p.id ?? idx}
              className={`relative px-3.5 py-2 rounded-2xl border flex items-center gap-2.5 transition ${
                isTurn
                  ? "bg-amber-400 text-slate-950 border-white shadow-lg scale-105"
                  : "bg-black/40 text-slate-200 border-white/15"
              }`}
            >
              <span className="font-extrabold text-xs sm:text-sm">{p.name}</span>
              <div className="flex -space-x-2">
                {Array.from({ length: Math.min(5, count) }).map((_, ci) => (
                  <span
                    key={ci}
                    className="w-3.5 h-5 rounded bg-rose-600 border border-white/90 inline-block shadow"
                  />
                ))}
              </div>
              <span className="text-[11px] font-black px-1.5 py-0.5 rounded bg-black/20">
                {count}
              </span>
              {count === 1 && (
                <span className="absolute -top-2 -right-2 px-1.5 py-0.5 rounded-full bg-rose-600 text-white text-[9px] font-black animate-bounce border border-white">
                  UNO!
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Center Felt Ring: Draw Deck & Discard Pile */}
      <div className="flex flex-wrap items-center justify-center gap-6 sm:gap-12 py-3 sm:py-6">
        <button
          disabled={!myTurn || canPassAfterDraw}
          onClick={onDrawCard}
          className="w-20 h-32 sm:w-28 sm:h-40 rounded-2xl bg-slate-950 border-[3px] border-white shadow-2xl flex flex-col items-center justify-center hover:scale-105 disabled:opacity-50 transition -rotate-3 touch-manipulation"
        >
          <div className="w-[78%] h-[58%] rounded-full bg-rose-600 -rotate-12 flex items-center justify-center border-2 border-amber-300 shadow-inner">
            <span className="text-amber-300 font-black text-xl sm:text-2xl tracking-wider rotate-12">
              UNO
            </span>
          </div>
          <span className="text-[10px] font-bold uppercase tracking-widest text-slate-300 mt-1.5">
            {myTurn ? "Tap to Draw" : "Draw Deck"}
          </span>
        </button>

        {topCard && (
          <div className="relative">
            <div className="absolute inset-0 rounded-2xl bg-white/15 rotate-6 scale-95" />
            <div
              className={`relative p-1.5 rounded-3xl ring-4 transition-transform duration-200 ${
                cardPop ? "scale-110" : "scale-100"
              } ${COLOR_GLOW[activeColor] || "ring-white"}`}
            >
              <UnoCard card={topCard} large />
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-center gap-3 text-xs font-bold">
        <span className="px-3 py-1 rounded-full bg-black/40 border border-white/15">
          {direction === 1 ? "↻ Clockwise" : "↺ Counter-Clockwise"}
        </span>
        <span className="px-3.5 py-1 rounded-full bg-amber-400/20 border border-amber-300/60 text-amber-200 shadow">
          {players[currentTurnIndex]?.name}'s Turn • {log}
        </span>

        {canShoutUno && onCallUno && (
          <button
            onClick={onCallUno}
            className={`inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full font-black text-xs shadow-lg border-2 border-white transition ${
              unoSafe[myPlayerIndex]
                ? "bg-emerald-500 text-white"
                : "bg-rose-600 hover:bg-rose-500 text-white animate-bounce"
            }`}
          >
            <Megaphone className="w-3.5 h-3.5" />
            <span>{unoSafe[myPlayerIndex] ? "UNO Called!" : "SHOUT UNO!"}</span>
          </button>
        )}

        {canPassAfterDraw && myTurn && onPassTurn && (
          <button
            type="button"
            onClick={onPassTurn}
            className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-slate-800 hover:bg-slate-700 text-white font-black text-xs shadow-lg border border-white/40 transition"
          >
            <SkipForward className="w-3.5 h-3.5" />
            <span>Pass Turn</span>
          </button>
        )}

        {onCatchUno &&
          vulnerablePlayers.map(({ p, idx }) => (
            <button
              key={idx}
              onClick={() => onCatchUno(idx)}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs shadow-lg border-2 border-white animate-pulse"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>GOTCHA {p.name}! (+2)</span>
            </button>
          ))}
      </div>

      {/* Wild Color Wheel Modal */}
      {wildPendingIdx !== null && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-xs bg-[#0f172a] border border-white/20 rounded-3xl p-5 shadow-2xl text-center space-y-4">
            <h4 className="text-sm font-black text-white">Choose Wild Color</h4>
            <div className="grid grid-cols-2 gap-2.5">
              {["RED", "BLUE", "GREEN", "YELLOW"].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    const idx = wildPendingIdx;
                    setWildPendingIdx(null);
                    onPlayCard(idx, c);
                  }}
                  className={`py-3 rounded-2xl text-xs font-black border-2 shadow-lg transition active:scale-95 ${CARD_BG[c]}`}
                >
                  {c}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setWildPendingIdx(null)}
              className="text-xs text-slate-400 hover:text-white underline"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Fanned Bottom Hand (mobile-friendly horizontal scroll fan) */}
      <div className="pt-1">
        <p className="text-xs font-bold text-emerald-200 mb-2 text-center">
          {players[myPlayerIndex]?.name}'s Cards ({myHand.length})
        </p>
        <div className="flex items-end overflow-x-auto pb-2 pt-5 px-3 -space-x-3 sm:-space-x-2 sm:flex-wrap sm:justify-center sm:overflow-visible sm:gap-2">
          {myHand.map((card, idx) => {
            const playable = canPlayCard(card);
            return (
              <div key={idx} className="shrink-0">
                <UnoCard
                  card={card}
                  playable={playable}
                  disabled={!playable}
                  onClick={() => handleCardClick(idx, card)}
                />
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export default UnoBoard;
