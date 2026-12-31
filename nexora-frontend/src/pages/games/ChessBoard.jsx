import { useContext, useState } from "react";
import { playGameSound } from "../../utils/soundAndNotify";

export const INITIAL_CHESS_BOARD = [
  "r", "n", "b", "q", "k", "b", "n", "r",
  "p", "p", "p", "p", "p", "p", "p", "p",
  "", "", "", "", "", "", "", "",
  "", "", "", "", "", "", "", "",
  "", "", "", "", "", "", "", "",
  "", "", "", "", "", "", "", "",
  "P", "P", "P", "P", "P", "P", "P", "P",
  "R", "N", "B", "Q", "K", "B", "N", "R",
];

const PIECE_GLYPHS = {
  K: "♔\uFE0E", Q: "♕\uFE0E", R: "♖\uFE0E", B: "♗\uFE0E", N: "♘\uFE0E", P: "♙\uFE0E",
  k: "♚\uFE0E", q: "♛\uFE0E", r: "♜\uFE0E", b: "♝\uFE0E", n: "♞\uFE0E", p: "♟\uFE0E",
};

export function isWhitePiece(piece) {
  return Boolean(piece) && piece === piece.toUpperCase();
}

function isPathClear(board, r1, c1, r2, c2) {
  const sr = Math.sign(r2 - r1);
  const sc = Math.sign(c2 - c1);
  let r = r1 + sr;
  let c = c1 + sc;
  while (r !== r2 || c !== c2) {
    if (board[r * 8 + c]) return false;
    r += sr;
    c += sc;
  }
  return true;
}

function parseLastMove(lastMove) {
  if (!lastMove || typeof lastMove !== "string" || !lastMove.includes("-")) return [-1, -1];
  const [f, t] = lastMove.split("-").map(Number);
  return Number.isFinite(f) && Number.isFinite(t) ? [f, t] : [-1, -1];
}

function getPseudoMoves(board, from, whiteTurn, lastMove = "", includeCastling = true) {
  const piece = board[from];
  if (!piece || isWhitePiece(piece) !== whiteTurn) return [];

  const r1 = Math.floor(from / 8);
  const c1 = from % 8;
  const type = piece.toLowerCase();
  const moves = [];
  const [lmFrom, lmTo] = parseLastMove(lastMove);

  for (let to = 0; to < 64; to++) {
    if (to === from) continue;
    const target = board[to];
    if (target && isWhitePiece(target) === whiteTurn) continue;

    const r2 = Math.floor(to / 8);
    const c2 = to % 8;
    const dr = r2 - r1;
    const dc = c2 - c1;
    const adr = Math.abs(dr);
    const adc = Math.abs(dc);
    const isCap = Boolean(target);

    let ok = false;
    if (type === "p") {
      const dir = whiteTurn ? -1 : 1;
      const startRow = whiteTurn ? 6 : 1;
      if (dc === 0 && !isCap) {
        if (dr === dir) ok = true;
        else if (r1 === startRow && dr === 2 * dir && !board[(r1 + dir) * 8 + c1]) ok = true;
      } else if (adc === 1 && dr === dir && isCap) {
        ok = true;
      } else if (
        adc === 1 &&
        dr === dir &&
        !isCap &&
        lmFrom !== -1 &&
        lmTo !== -1 &&
        board[lmTo] === (whiteTurn ? "p" : "P") &&
        Math.abs(Math.floor(lmTo / 8) - Math.floor(lmFrom / 8)) === 2 &&
        Math.floor(lmTo / 8) === r1 &&
        lmTo % 8 === c2
      ) {
        ok = true; // En Passant
      }
    } else if (type === "n") {
      ok = (adr === 2 && adc === 1) || (adr === 1 && adc === 2);
    } else if (type === "k") {
      if (adr <= 1 && adc <= 1) {
        ok = true;
      } else if (includeCastling && dr === 0 && adc === 2) {
        const homeRow = whiteTurn ? 7 : 0;
        const rookChar = whiteTurn ? "R" : "r";
        if (r1 === homeRow && c1 === 4 && !isKingInCheck(board, whiteTurn)) {
          if (c2 === 6 && board[homeRow * 8 + 7] === rookChar && !board[homeRow * 8 + 5] && !board[homeRow * 8 + 6]) {
            const stepBoard = applyChessMove(board, from, homeRow * 8 + 5);
            if (!isKingInCheck(stepBoard, whiteTurn)) ok = true;
          } else if (
            c2 === 2 &&
            board[homeRow * 8 + 0] === rookChar &&
            !board[homeRow * 8 + 1] &&
            !board[homeRow * 8 + 2] &&
            !board[homeRow * 8 + 3]
          ) {
            const stepBoard = applyChessMove(board, from, homeRow * 8 + 3);
            if (!isKingInCheck(stepBoard, whiteTurn)) ok = true;
          }
        }
      }
    } else if (type === "r") {
      ok = (dr === 0 || dc === 0) && isPathClear(board, r1, c1, r2, c2);
    } else if (type === "b") {
      ok = adr === adc && isPathClear(board, r1, c1, r2, c2);
    } else if (type === "q") {
      ok = (dr === 0 || dc === 0 || adr === adc) && isPathClear(board, r1, c1, r2, c2);
    }

    if (ok) moves.push(to);
  }
  return moves;
}

export function applyChessMove(board, from, to, promotion = "q") {
  const next = [...board];
  let piece = next[from];
  const r1 = Math.floor(from / 8);
  const c1 = from % 8;
  const r2 = Math.floor(to / 8);
  const c2 = to % 8;

  // En passant capture: pawn moves diagonally into an empty square
  if (piece && piece.toLowerCase() === "p" && c1 !== c2 && !next[to]) {
    next[r1 * 8 + c2] = "";
  }

  // Castling: king moves 2 squares horizontally -> shift rook
  if (piece && piece.toLowerCase() === "k" && Math.abs(c2 - c1) === 2) {
    if (c2 === 6) {
      next[r1 * 8 + 5] = next[r1 * 8 + 7];
      next[r1 * 8 + 7] = "";
    } else if (c2 === 2) {
      next[r1 * 8 + 3] = next[r1 * 8 + 0];
      next[r1 * 8 + 0] = "";
    }
  }

  const promoChar = ["q", "r", "b", "n"].includes(String(promotion).toLowerCase())
    ? String(promotion).toLowerCase()
    : "q";
  if (piece === "P" && r2 === 0) piece = promoChar.toUpperCase();
  if (piece === "p" && r2 === 7) piece = promoChar.toLowerCase();
  next[to] = piece;
  next[from] = "";
  return next;
}

const PIECE_VALUES = { q: 9, r: 5, b: 3, n: 3, p: 1 };
const BASE_COUNTS = { q: 1, r: 2, b: 2, n: 2, p: 8 };

function getCapturedSummary(board) {
  const whiteLeft = { q: 0, r: 0, b: 0, n: 0, p: 0 };
  const blackLeft = { q: 0, r: 0, b: 0, n: 0, p: 0 };
  let whitePts = 0;
  let blackPts = 0;

  for (const p of board) {
    if (!p) continue;
    const t = p.toLowerCase();
    if (PIECE_VALUES[t]) {
      if (isWhitePiece(p)) {
        whiteLeft[t]++;
        whitePts += PIECE_VALUES[t];
      } else {
        blackLeft[t]++;
        blackPts += PIECE_VALUES[t];
      }
    }
  }

  const capturedByWhite = [];
  const capturedByBlack = [];
  for (const t of ["q", "r", "b", "n", "p"]) {
    const lostBlack = Math.max(0, BASE_COUNTS[t] - blackLeft[t]);
    for (let i = 0; i < lostBlack; i++) capturedByWhite.push(t);
    const lostWhite = Math.max(0, BASE_COUNTS[t] - whiteLeft[t]);
    for (let i = 0; i < lostWhite; i++) capturedByBlack.push(t.toUpperCase());
  }

  return {
    capturedByWhite,
    capturedByBlack,
    whiteAdvantage: whitePts - blackPts,
  };
}

export function isKingInCheck(board, whiteKing) {
  const kingChar = whiteKing ? "K" : "k";
  const kingIdx = board.indexOf(kingChar);
  if (kingIdx === -1) return false;
  for (let i = 0; i < 64; i++) {
    const p = board[i];
    if (p && isWhitePiece(p) !== whiteKing) {
      if (getPseudoMoves(board, i, !whiteKing, "", false).includes(kingIdx)) {
        return true;
      }
    }
  }
  return false;
}

export function getLegalChessMoves(board, from, whiteTurn, lastMove = "") {
  const pseudo = getPseudoMoves(board, from, whiteTurn, lastMove, true);
  return pseudo.filter((to) => {
    const next = applyChessMove(board, from, to);
    return !isKingInCheck(next, whiteTurn);
  });
}

export function hasAnyLegalChessMoves(board, whiteTurn, lastMove = "") {
  for (let i = 0; i < 64; i++) {
    if (board[i] && isWhitePiece(board[i]) === whiteTurn) {
      if (getLegalChessMoves(board, i, whiteTurn, lastMove).length > 0) return true;
    }
  }
  return false;
}

export function getChessStatus(board, whiteTurn, lastMove = "") {
  const inCheck = isKingInCheck(board, whiteTurn);
  const hasMoves = hasAnyLegalChessMoves(board, whiteTurn, lastMove);
  if (!hasMoves) return inCheck ? "CHECKMATE" : "STALEMATE";
  return inCheck ? "CHECK" : "OK";
}

function ChessBoard({ board, canPlay, whiteTurn, lastMove, onMove }) {
  const [selected, setSelected] = useState(null);
  const [flipped, setFlipped] = useState(false);
  const [pendingPromotion, setPendingPromotion] = useState(null);
  const legalTargets = selected !== null && canPlay ? getLegalChessMoves(board, selected, whiteTurn, lastMove) : [];
  const [lmFrom, lmTo] = lastMove ? lastMove.split("-").map(Number) : [-1, -1];
  const checkedKingIdx = isKingInCheck(board, whiteTurn)
    ? board.indexOf(whiteTurn ? "K" : "k")
    : -1;
  const { capturedByWhite, capturedByBlack, whiteAdvantage } = getCapturedSummary(board);

  const handleSquareClick = (idx) => {
    if (!canPlay || pendingPromotion) return;
    if (selected !== null && legalTargets.includes(idx)) {
      const from = selected;
      const movingPiece = board[from];
      const targetRow = Math.floor(idx / 8);
      if (
        (movingPiece === "P" && targetRow === 0) ||
        (movingPiece === "p" && targetRow === 7)
      ) {
        setPendingPromotion({ from, to: idx, isWhite: movingPiece === "P" });
        return;
      }
      setSelected(null);
      playGameSound("move");
      onMove(from, idx);
      return;
    }
    const piece = board[idx];
    if (piece && isWhitePiece(piece) === whiteTurn) {
      setSelected(selected === idx ? null : idx);
    } else {
      setSelected(null);
    }
  };

  const renderOrder = flipped
    ? Array.from({ length: 64 }, (_, i) => 63 - i)
    : Array.from({ length: 64 }, (_, i) => i);

  const topCaptured = flipped ? capturedByWhite : capturedByBlack;
  const bottomCaptured = flipped ? capturedByBlack : capturedByWhite;
  const topAdv = flipped ? whiteAdvantage : -whiteAdvantage;
  const bottomAdv = -topAdv;

  return (
    <div className="w-full max-w-[min(95vw,500px)] select-none space-y-2">
      {/* Top Captured Bar + Flip */}
      <div className="flex items-center justify-between gap-2 px-1 min-h-[24px]">
        <div className="flex items-center gap-1 flex-wrap text-sm sm:text-base text-slate-700 dark:text-slate-200">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mr-1">
            {flipped ? "White:" : "Black:"}
          </span>
          {topCaptured.map((p, i) => (
            <span key={i} className="leading-none opacity-90">{PIECE_GLYPHS[p]}</span>
          ))}
          {topAdv > 0 && (
            <span className="ml-1 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-extrabold">
              +{topAdv}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          className="px-2.5 py-1 rounded-lg bg-slate-200/80 dark:bg-slate-800 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700 transition shrink-0"
          title="Flip Board"
        >
          ⇅ Flip
        </button>
      </div>

      {/* 3D Beveled Wooden Tournament Frame */}
      <div
        className="relative p-1.5 sm:p-3.5 rounded-2xl bg-gradient-to-b from-[#6e4526] via-[#4b2b14] to-[#2c1708] border-t border-amber-300/25 border-x border-[#59351a] border-b-[8px] sm:border-b-[10px] border-b-[#1e0f05] shadow-[0_20px_50px_rgba(0,0,0,0.65)] aspect-square"
      >
        <div className="p-0.5 sm:p-1 rounded-lg bg-[#2a1507] ring-1 ring-amber-400/35 w-full h-full shadow-[inset_0_3px_10px_rgba(0,0,0,0.8)]">
          <div className="grid grid-cols-8 grid-rows-8 w-full h-full rounded overflow-hidden">
            {renderOrder.map((idx) => {
              const piece = board[idx];
              const r = Math.floor(idx / 8);
              const c = idx % 8;
              const isDark = (r + c) % 2 === 1;
              const isSelected = selected === idx;
              const isLegal = legalTargets.includes(idx);
              const isLast = idx === lmFrom || idx === lmTo;
              const isCheckedKing = idx === checkedKingIdx;
              const isBottomRow = flipped ? r === 0 : r === 7;
              const isLeftCol = flipped ? c === 7 : c === 0;
              const fileLabel = isBottomRow ? String.fromCharCode(97 + c) : null;
              const rankLabel = isLeftCol ? String(8 - r) : null;

              return (
                <button
                  key={idx}
                  onClick={() => handleSquareClick(idx)}
                  className={`relative w-full h-full aspect-square flex items-center justify-center text-[clamp(20px,7vw,38px)] leading-none transition-all duration-150 touch-manipulation ${
                    isCheckedKing
                      ? "bg-rose-600/90 ring-2 ring-inset ring-rose-200 animate-pulse"
                      : isSelected
                      ? "bg-amber-400/95 shadow-[inset_0_0_12px_rgba(0,0,0,0.35)]"
                      : isLast
                      ? isDark
                        ? "bg-[#aaa23a]"
                        : "bg-[#cdd26a]"
                      : isDark
                      ? "bg-gradient-to-br from-[#b88962] to-[#9c6f49] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]"
                      : "bg-gradient-to-br from-[#f6e3c2] to-[#e6cfa8] shadow-[inset_0_1px_0_rgba(255,255,255,0.45)]"
                  }`}
                >
                  {rankLabel && (
                    <span
                      className={`absolute top-0.5 left-0.5 sm:left-1 text-[8px] sm:text-[9px] font-bold leading-none ${
                        isDark ? "text-[#f0d9b5]" : "text-[#9c6f49]"
                      }`}
                    >
                      {rankLabel}
                    </span>
                  )}
                  {fileLabel && (
                    <span
                      className={`absolute bottom-0.5 right-0.5 sm:right-1 text-[8px] sm:text-[9px] font-bold leading-none ${
                        isDark ? "text-[#f0d9b5]" : "text-[#9c6f49]"
                      }`}
                    >
                      {fileLabel}
                    </span>
                  )}
                  {piece && (
                    <span
                      className={`transition-transform duration-150 ${
                        isSelected ? "-translate-y-0.5 scale-110" : "hover:scale-105"
                      } ${
                        isWhitePiece(piece)
                          ? "text-[#fffdf7] drop-shadow-[0_3px_2px_rgba(0,0,0,0.85)]"
                          : "text-[#141418] drop-shadow-[0_2px_1px_rgba(255,255,255,0.28)]"
                      }`}
                    >
                      {PIECE_GLYPHS[piece]}
                    </span>
                  )}
                  {isLegal && (
                    <span
                      className={`absolute rounded-full pointer-events-none ${
                        piece
                          ? "inset-0.5 sm:inset-1 border-[3px] border-emerald-600/85 shadow-sm"
                          : "w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 bg-slate-900/35"
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Pawn Promotion Picker Overlay */}
        {pendingPromotion && (
          <div className="absolute inset-0 z-30 bg-slate-950/75 backdrop-blur-sm rounded-2xl flex flex-col items-center justify-center p-4 gap-3">
            <p className="text-xs sm:text-sm font-extrabold text-white">
              Promote Pawn To:
            </p>
            <div className="grid grid-cols-4 gap-2">
              {["q", "r", "b", "n"].map((promo) => {
                const glyphKey = pendingPromotion.isWhite ? promo.toUpperCase() : promo;
                const label = { q: "Queen", r: "Rook", b: "Bishop", n: "Knight" }[promo];
                return (
                  <button
                    key={promo}
                    type="button"
                    onClick={() => {
                      const { from, to } = pendingPromotion;
                      setPendingPromotion(null);
                      setSelected(null);
                      playGameSound("move");
                      onMove(from, to, promo);
                    }}
                    className="flex flex-col items-center gap-1 px-3 py-2.5 rounded-xl bg-white/10 hover:bg-amber-500/30 border border-white/25 text-white transition"
                  >
                    <span className="text-2xl sm:text-3xl leading-none">{PIECE_GLYPHS[glyphKey]}</span>
                    <span className="text-[10px] font-bold">{label}</span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => setPendingPromotion(null)}
              className="text-xs text-slate-300 hover:text-white underline"
            >
              Cancel
            </button>
          </div>
        )}
      </div>

      {/* Bottom Captured Bar */}
      <div className="flex items-center gap-1 flex-wrap px-1 min-h-[22px] text-sm sm:text-base text-slate-700 dark:text-slate-200">
        <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 mr-1">
          {flipped ? "Black:" : "White:"}
        </span>
        {bottomCaptured.map((p, i) => (
          <span key={i} className="leading-none opacity-90">{PIECE_GLYPHS[p]}</span>
        ))}
        {bottomAdv > 0 && (
          <span className="ml-1 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-extrabold">
            +{bottomAdv}
          </span>
        )}
      </div>
    </div>
  );
}

export default ChessBoard;
