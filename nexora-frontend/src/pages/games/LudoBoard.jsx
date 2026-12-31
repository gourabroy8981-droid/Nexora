import { useEffect, useRef, useState } from "react";
import { Crown, Dices, Home, Star } from "lucide-react";
import { playGameSound } from "../../utils/soundAndNotify";

const PLAYER_THEMES = [
  { name: "Red", hex: "#e11d48", bg: "bg-rose-600", soft: "bg-rose-500/20", border: "border-rose-500", text: "text-rose-400" },
  { name: "Green", hex: "#16a34a", bg: "bg-emerald-600", soft: "bg-emerald-500/20", border: "border-emerald-500", text: "text-emerald-400" },
  { name: "Yellow", hex: "#eab308", bg: "bg-amber-400", soft: "bg-amber-400/20", border: "border-amber-400", text: "text-amber-300" },
  { name: "Blue", hex: "#2563eb", bg: "bg-blue-600", soft: "bg-blue-500/20", border: "border-blue-500", text: "text-blue-400" },
];

const DICE_PIPS = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

function DiceFace({ value, canRoll, rolling, onClick }) {
  const pips = DICE_PIPS[value] || [];
  return (
    <button
      type="button"
      disabled={!canRoll}
      onClick={onClick}
      title={canRoll ? "Tap to Roll Dice" : "Dice"}
      className={`w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-white border-2 border-slate-200 shadow-lg p-1.5 grid grid-cols-3 grid-rows-3 gap-0.5 place-items-center transition touch-manipulation select-none active:scale-95 ${
        canRoll
          ? "ring-4 ring-amber-400/90 hover:scale-105 cursor-pointer"
          : "opacity-80 cursor-default"
      }`}
    >
      {value ? (
        Array.from({ length: 9 }).map((_, i) => (
          <span
            key={i}
            className={`w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full ${
              pips.includes(i) ? (value === 6 ? "bg-rose-600" : "bg-slate-900") : "bg-transparent"
            }`}
          />
        ))
      ) : (
        <span className={`col-span-3 row-span-3 flex items-center justify-center text-indigo-600 ${rolling ? "animate-spin" : ""}`}>
          <Dices className="w-6 h-6" />
        </span>
      )}
    </button>
  );
}

// 52-cell clockwise outer track on a 15x15 grid ([row, col])
const OUTER_TRACK = [
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
  [0, 7], [0, 8],
  [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
  [7, 14], [8, 14],
  [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  [14, 7], [14, 6],
  [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  [7, 0], [6, 0],
];

const START_OFFSET = [0, 13, 26, 39];

const HOME_LANES = [
  [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5], [7, 6]],
  [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7], [6, 7]],
  [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9], [7, 8]],
  [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7], [8, 7]],
];

const YARD_SLOTS = [
  [[2, 2], [2, 3], [3, 2], [3, 3]],
  [[2, 11], [2, 12], [3, 11], [3, 12]],
  [[11, 11], [11, 12], [12, 11], [12, 12]],
  [[11, 2], [11, 3], [12, 2], [12, 3]],
];

const SAFE_TRACK_INDICES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

function getTokenCoords(pIdx, tIdx, pos) {
  if (pos === -1) return YARD_SLOTS[pIdx % 4][tIdx];
  if (pos >= 57) return [7, 7];
  if (pos <= 50) {
    const trackIdx = (START_OFFSET[pIdx % 4] + pos) % 52;
    return OUTER_TRACK[trackIdx];
  }
  const laneIdx = Math.min(5, pos - 51);
  return HOME_LANES[pIdx % 4][laneIdx];
}

function getCellBackground(r, c) {
  if (r < 6 && c < 6) return r >= 1 && r <= 4 && c >= 1 && c <= 4 ? "bg-white" : "bg-[#e11d48]";
  if (r < 6 && c > 8) return r >= 1 && r <= 4 && c >= 10 && c <= 13 ? "bg-white" : "bg-[#16a34a]";
  if (r > 8 && c > 8) return r >= 10 && r <= 13 && c >= 10 && c <= 13 ? "bg-white" : "bg-[#eab308]";
  if (r > 8 && c < 6) return r >= 10 && r <= 13 && c >= 1 && c <= 4 ? "bg-white" : "bg-[#2563eb]";

  if (r >= 6 && r <= 8 && c >= 6 && c <= 8) {
    if (r === 7 && c === 7) return "bg-amber-100";
    if (r === 6 && c === 7) return "bg-[#16a34a]";
    if (r === 7 && c === 8) return "bg-[#eab308]";
    if (r === 8 && c === 7) return "bg-[#2563eb]";
    if (r === 7 && c === 6) return "bg-[#e11d48]";
    return "bg-slate-200";
  }

  if (r === 7 && c >= 1 && c <= 5) return "bg-[#e11d48]/85";
  if (r === 6 && c === 1) return "bg-[#e11d48]";
  if (c === 7 && r >= 1 && r <= 5) return "bg-[#16a34a]/85";
  if (r === 1 && c === 8) return "bg-[#16a34a]";
  if (r === 7 && c >= 9 && c <= 13) return "bg-[#eab308]/90";
  if (r === 8 && c === 13) return "bg-[#eab308]";
  if (c === 7 && r >= 9 && r <= 13) return "bg-[#2563eb]/85";
  if (r === 13 && c === 6) return "bg-[#2563eb]";

  return "bg-white";
}

function PlayerCornerHud({ player, theme, isTurn, dice, phase, myTurn, rolling, onRoll, homeCount = 0 }) {
  if (!player) return <div />;
  return (
    <div
      className={`flex items-center justify-between gap-2 px-2.5 sm:px-3 py-1.5 sm:py-2 rounded-2xl border backdrop-blur-sm transition min-w-0 ${
        isTurn
          ? `${theme.soft} ${theme.border} ring-2 ring-amber-400 shadow-lg`
          : "bg-slate-900/70 border-slate-700/80 opacity-85"
      }`}
    >
      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${theme.bg}`} />
          <span className="text-[11px] sm:text-sm font-extrabold text-white truncate">
            {player.name}
          </span>
        </div>
        <p className="text-[10px] font-semibold text-slate-300 truncate inline-flex items-center gap-1">
          {isTurn ? (
            phase === "ROLL" ? "Tap Dice" : phase === "NO_MOVE" ? "No Move" : "Move Pawn"
          ) : (
            <>
              <Home className="w-3 h-3" />
              <span>{homeCount}/4</span>
            </>
          )}
        </p>
      </div>
      <DiceFace
        value={dice}
        canRoll={isTurn && myTurn && phase === "ROLL"}
        rolling={isTurn && rolling}
        onClick={onRoll}
      />
    </div>
  );
}

function LudoBoard({ players, tokens, dice, playerDice, phase, currentTurnIndex, myTurn, log, onRoll, onMoveToken }) {
  const [rolling, setRolling] = useState(false);
  const [displayTokens, setDisplayTokens] = useState(tokens);
  const prevTokensRef = useRef(tokens);

  // Brief dice spin whenever a new dice value lands (human, bot, or online opponent)
  useEffect(() => {
    if (dice === null || dice === undefined) return;
    setRolling(true);
    const t = setTimeout(() => setRolling(false), 260);
    return () => clearTimeout(t);
  }, [dice, currentTurnIndex, phase]);

  // Step-by-step token hop animation so every player's movement is clearly visible
  useEffect(() => {
    const prev = prevTokensRef.current;
    if (!prev || !tokens || prev.length !== tokens.length) {
      prevTokensRef.current = tokens;
      setDisplayTokens(tokens);
      return;
    }

    let movedP = -1;
    let movedT = -1;
    let fromPos = 0;
    let toPos = 0;

    for (let p = 0; p < tokens.length; p++) {
      for (let t = 0; t < 4; t++) {
        const oldVal = prev[p]?.[t] ?? -1;
        const newVal = tokens[p]?.[t] ?? -1;
        if (oldVal >= 0 && newVal > oldVal && newVal - oldVal <= 6) {
          movedP = p;
          movedT = t;
          fromPos = oldVal;
          toPos = newVal;
          break;
        }
      }
      if (movedP !== -1) break;
    }

    if (movedP === -1) {
      prevTokensRef.current = tokens;
      setDisplayTokens(tokens);
      return;
    }

    let step = fromPos;
    const hopTimer = setInterval(() => {
      step += 1;
      setDisplayTokens((cur) => {
        const base = (cur || tokens).map((arr) => [...arr]);
        if (base[movedP]) base[movedP][movedT] = step;
        return base;
      });
      if (step >= toPos) {
        clearInterval(hopTimer);
        prevTokensRef.current = tokens;
        setDisplayTokens(tokens);
      }
    }, 105);

    return () => {
      clearInterval(hopTimer);
      prevTokensRef.current = tokens;
    };
  }, [tokens]);

  const triggerRoll = () => {
    if (!myTurn || phase !== "ROLL") return;
    setRolling(true);
    playGameSound("dice");
    onRoll();
  };
  const cellTokens = {};
  players.forEach((_, pIdx) => {
    const pTokens = (displayTokens || tokens)?.[pIdx] || [-1, -1, -1, -1];
    pTokens.forEach((pos, tIdx) => {
      const [r, c] = getTokenCoords(pIdx, tIdx, pos);
      const key = `${r}-${c}`;
      if (!cellTokens[key]) cellTokens[key] = [];
      cellTokens[key].push({ pIdx, tIdx, pos });
    });
  });

  const safeCells = new Set(
    [...SAFE_TRACK_INDICES].map((idx) => `${OUTER_TRACK[idx][0]}-${OUTER_TRACK[idx][1]}`)
  );

  return (
    <div className="flex flex-col items-center justify-center gap-3 w-full">
      {/* Live Action Banner (visible on all devices) */}
      <div className="w-full max-w-[520px] px-3.5 py-1.5 rounded-full bg-slate-900/85 border border-amber-500/40 text-xs font-bold text-amber-200 text-center truncate shadow">
        {log || "Ludo King"}
      </div>

      {/* Top Corners: Red (0) & Green (1) */}
      <div className="w-full max-w-[min(96vw,520px)] grid grid-cols-2 gap-1.5 sm:gap-2">
        <PlayerCornerHud
          player={players[0]}
          theme={PLAYER_THEMES[0]}
          isTurn={currentTurnIndex === 0}
          dice={playerDice ? playerDice[0] : currentTurnIndex === 0 ? dice : null}
          phase={phase}
          myTurn={myTurn}
          rolling={rolling}
          onRoll={triggerRoll}
          homeCount={(tokens?.[0] || []).filter((p) => p === 57).length}
        />
        <PlayerCornerHud
          player={players[1]}
          theme={PLAYER_THEMES[1]}
          isTurn={currentTurnIndex === 1}
          dice={playerDice ? playerDice[1] : currentTurnIndex === 1 ? dice : null}
          phase={phase}
          myTurn={myTurn}
          rolling={rolling}
          onRoll={triggerRoll}
          homeCount={(tokens?.[1] || []).filter((p) => p === 57).length}
        />
      </div>

      {/* Real 15x15 Ludo King Board */}
      <div className="w-full max-w-[min(96vw,520px)] aspect-square p-1 sm:p-2 rounded-2xl bg-gradient-to-br from-amber-700 via-amber-900 to-slate-900 shadow-2xl border-4 border-amber-600/70">
        <div
          className="grid w-full h-full rounded-xl overflow-hidden border-2 border-slate-900"
          style={{
            gridTemplateColumns: "repeat(15, minmax(0, 1fr))",
            gridTemplateRows: "repeat(15, minmax(0, 1fr))",
          }}
        >
          {Array.from({ length: 225 }).map((_, idx) => {
            const r = Math.floor(idx / 15);
            const c = idx % 15;
            const key = `${r}-${c}`;
            const here = cellTokens[key] || [];
            const isSafe = safeCells.has(key);
            const isCenterHome = r === 7 && c === 7;

            return (
              <div
                key={key}
                style={
                  isCenterHome
                    ? {
                        background:
                          "conic-gradient(from -45deg, #16a34a 0deg 90deg, #eab308 90deg 180deg, #2563eb 180deg 270deg, #e11d48 270deg 360deg)",
                      }
                    : undefined
                }
                className={`relative border-[0.5px] border-slate-400/60 flex items-center justify-center ${
                  isCenterHome ? "" : getCellBackground(r, c)
                }`}
              >
                {isSafe && here.length === 0 && (
                  <Star className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-slate-700/75 select-none" />
                )}
                {isCenterHome && here.length === 0 && (
                  <Crown className="w-3.5 h-3.5 sm:w-5 sm:h-5 text-white drop-shadow select-none" />
                )}

                {here.length > 0 && (
                  <div className="flex flex-wrap items-center justify-center gap-0.5 w-full h-full p-0.5">
                    {here.map(({ pIdx, tIdx, pos }) => {
                      const theme = PLAYER_THEMES[pIdx % 4];
                      const canMove =
                        myTurn &&
                        pIdx === currentTurnIndex &&
                        phase === "MOVE" &&
                        ((pos === -1 && dice === 6) || (pos >= 0 && pos < 57 && pos + dice <= 57));

                      return (
                        <button
                          key={`${pIdx}-${tIdx}`}
                          disabled={!canMove}
                          onClick={() => canMove && onMoveToken(tIdx)}
                          className={`rounded-full border-2 border-white shadow-[0_3px_6px_rgba(0,0,0,0.45)] transition-transform touch-manipulation ${
                            theme.bg
                          } ${here.length > 1 ? "w-2 h-2 sm:w-3 sm:h-3" : "w-3.5 h-3.5 sm:w-5 sm:h-5"} ${
                            canMove
                              ? "ring-2 ring-slate-950 scale-125 animate-bounce cursor-pointer z-10"
                              : "cursor-default"
                          }`}
                        />
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Corners: Blue (3) & Yellow (2) */}
      <div className="w-full max-w-[min(96vw,520px)] grid grid-cols-2 gap-1.5 sm:gap-2">
        <PlayerCornerHud
          player={players[3]}
          theme={PLAYER_THEMES[3]}
          isTurn={currentTurnIndex === 3}
          dice={playerDice ? playerDice[3] : currentTurnIndex === 3 ? dice : null}
          phase={phase}
          myTurn={myTurn}
          rolling={rolling}
          onRoll={triggerRoll}
          homeCount={(tokens?.[3] || []).filter((p) => p === 57).length}
        />
        <PlayerCornerHud
          player={players[2]}
          theme={PLAYER_THEMES[2]}
          isTurn={currentTurnIndex === 2}
          dice={playerDice ? playerDice[2] : currentTurnIndex === 2 ? dice : null}
          phase={phase}
          myTurn={myTurn}
          rolling={rolling}
          onRoll={triggerRoll}
          homeCount={(tokens?.[2] || []).filter((p) => p === 57).length}
        />
      </div>
    </div>
  );
}

export default LudoBoard;
