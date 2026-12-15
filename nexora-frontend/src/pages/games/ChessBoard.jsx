import { useState } from "react";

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

export function applyChessMove(board, from, to) {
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

  if (piece === "P" && r2 === 0) piece = "Q";
  if (piece === "p" && r2 === 7) piece = "q";
  next[to] = piece;
  next[from] = "";
  return next;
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
  const legalTargets = selected !== null && canPlay ? getLegalChessMoves(board, selected, whiteTurn, lastMove) : [];
  const [lmFrom, lmTo] = lastMove ? lastMove.split("-").map(Number) : [-1, -1];
  const checkedKingIdx = isKingInCheck(board, whiteTurn)
    ? board.indexOf(whiteTurn ? "K" : "k")
    : -1;

  const handleSquareClick = (idx) => {
    if (!canPlay) return;
    if (selected !== null && legalTargets.includes(idx)) {
      const from = selected;
      setSelected(null);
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

  return (
    <div className="w-full max-w-[480px] sm:max-w-[520px] select-none">
      {/* 3D Beveled Wooden Tournament Frame */}
      <div
        className="p-3 sm:p-4 rounded-2xl bg-gradient-to-b from-[#6e4526] via-[#4b2b14] to-[#2c1708] border-t border-amber-300/25 border-x border-[#59351a] border-b-[10px] border-b-[#1e0f05] shadow-[0_24px_55px_rgba(0,0,0,0.72)] aspect-square"
      >
        <div className="p-1 rounded-lg bg-[#2a1507] ring-1 ring-amber-400/35 w-full h-full shadow-[inset_0_3px_10px_rgba(0,0,0,0.8)]">
          <div className="grid grid-cols-8 grid-rows-8 w-full h-full rounded overflow-hidden">
            {board.map((piece, idx) => {
              const r = Math.floor(idx / 8);
              const c = idx % 8;
              const isDark = (r + c) % 2 === 1;
              const isSelected = selected === idx;
              const isLegal = legalTargets.includes(idx);
              const isLast = idx === lmFrom || idx === lmTo;
              const isCheckedKing = idx === checkedKingIdx;
              const fileLabel = r === 7 ? String.fromCharCode(97 + c) : null;
              const rankLabel = c === 0 ? String(8 - r) : null;

              return (
                <button
                  key={idx}
                  onClick={() => handleSquareClick(idx)}
                  className={`relative w-full h-full aspect-square flex items-center justify-center text-2xl sm:text-3xl md:text-4xl leading-none transition-all duration-150 touch-manipulation ${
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
                      className={`absolute top-0.5 left-1 text-[9px] font-bold leading-none ${
                        isDark ? "text-[#f0d9b5]" : "text-[#9c6f49]"
                      }`}
                    >
                      {rankLabel}
                    </span>
                  )}
                  {fileLabel && (
                    <span
                      className={`absolute bottom-0.5 right-1 text-[9px] font-bold leading-none ${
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
                          ? "inset-1 border-[3px] border-emerald-600/85 shadow-sm"
                          : "w-3 h-3 sm:w-3.5 sm:h-3.5 bg-slate-900/35"
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export default ChessBoard;
