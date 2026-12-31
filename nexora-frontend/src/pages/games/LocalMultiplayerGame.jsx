import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { MULTIPLAYER_GAMES_CATALOG } from "./gamesCatalog";
import ChessBoard, {
  INITIAL_CHESS_BOARD,
  applyChessMove,
  getChessStatus,
  getLegalChessMoves,
  isKingInCheck,
  isWhitePiece,
} from "./ChessBoard";
import ConfettiBurst from "./ConfettiBurst";
import { useGameFullscreen } from "./useFullscreen";
import {
  AlertTriangle,
  ArrowLeft,
  Bot,
  Flag,
  HelpCircle,
  Maximize2,
  Minimize2,
  RotateCcw,
  Trophy,
  Users,
} from "lucide-react";
import GameRulesModal from "../../components/GameRulesModal";

function LocalTicTacToe({ mode }) {
  const [board, setBoard] = useState(Array(9).fill(null));
  const [turn, setTurn] = useState("X");
  const [status, setStatus] = useState(mode === "ai" ? "Your turn (X)" : "Player 1 (X) turn");
  const [winner, setWinner] = useState(null);
  const [aiThinking, setAiThinking] = useState(false);

  const wins = [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6],
  ];

  const getWinner = (b) => {
    for (const [a, c, d] of wins) {
      if (b[a] && b[a] === b[c] && b[a] === b[d]) return b[a];
    }
    return b.every(Boolean) ? "DRAW" : null;
  };

  const pickSmartTttMove = (b) => {
    const empty = b.map((v, i) => (v ? null : i)).filter((v) => v !== null);
    for (const i of empty) {
      const test = [...b];
      test[i] = "O";
      if (getWinner(test) === "O") return i;
    }
    for (const i of empty) {
      const test = [...b];
      test[i] = "X";
      if (getWinner(test) === "X") return i;
    }
    if (empty.includes(4)) return 4;
    return empty[Math.floor(Math.random() * empty.length)];
  };

  const handleClick = (idx) => {
    if (board[idx] || winner || aiThinking) return;
    const next = [...board];
    next[idx] = turn;
    const res = getWinner(next);
    if (res) {
      setBoard(next);
      setWinner(res === "DRAW" ? null : res);
      setStatus(
        res === "DRAW"
          ? "Match Draw!"
          : res === "X"
          ? "Player 1 (X) Wins!"
          : mode === "ai"
          ? "AI (O) Wins!"
          : "Player 2 (O) Wins!"
      );
      return;
    }

    if (mode === "ai") {
      setBoard(next);
      setAiThinking(true);
      setStatus("🤖 AI is thinking...");
      setTimeout(() => {
        const aiPick = pickSmartTttMove(next);
        if (aiPick !== undefined) {
          next[aiPick] = "O";
        }
        const aiRes = getWinner(next);
        setBoard([...next]);
        setAiThinking(false);
        if (aiRes === "O") {
          setWinner("O");
          setStatus("AI (O) Wins!");
        } else if (aiRes === "DRAW") {
          setStatus("Match Draw!");
        } else {
          setStatus("Your turn (X)");
        }
      }, 1050);
    } else {
      const nextTurn = turn === "X" ? "O" : "X";
      setBoard(next);
      setTurn(nextTurn);
      setStatus(nextTurn === "X" ? "Player 1 (X) turn" : "Player 2 (O) turn");
    }
  };

  const reset = () => {
    setBoard(Array(9).fill(null));
    setTurn("X");
    setWinner(null);
    setAiThinking(false);
    setStatus(mode === "ai" ? "Your turn (X)" : "Player 1 (X) turn");
  };

  return (
    <div className="flex flex-col items-center space-y-4 w-full">
      <ConfettiBurst active={Boolean(winner)} />
      <p className="text-sm font-bold text-slate-700 dark:text-slate-200">{status}</p>
      <div className="grid grid-cols-3 gap-2.5 w-64 sm:w-72">
        {board.map((cell, idx) => (
          <button
            key={idx}
            disabled={aiThinking}
            onClick={() => handleClick(idx)}
            className="aspect-square rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-3xl font-extrabold flex items-center justify-center hover:border-indigo-400 transition touch-manipulation select-none"
          >
            <span className={cell === "X" ? "text-indigo-500" : "text-rose-500"}>{cell}</span>
          </button>
        ))}
      </div>
      <button
        onClick={reset}
        className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-semibold"
      >
        Play Again
      </button>
    </div>
  );
}

function LocalConnect4({ mode }) {
  const [board, setBoard] = useState(Array(42).fill(0));
  const [turn, setTurn] = useState(1);
  const [winner, setWinner] = useState(null);
  const [aiThinking, setAiThinking] = useState(false);

  const hasWin = (b, p) => {
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 7; c++) {
        if (c + 3 < 7 && b[r * 7 + c] === p && b[r * 7 + c + 1] === p && b[r * 7 + c + 2] === p && b[r * 7 + c + 3] === p) return true;
        if (r + 3 < 6 && b[r * 7 + c] === p && b[(r + 1) * 7 + c] === p && b[(r + 2) * 7 + c] === p && b[(r + 3) * 7 + c] === p) return true;
        if (r + 3 < 6 && c + 3 < 7 && b[r * 7 + c] === p && b[(r + 1) * 7 + c + 1] === p && b[(r + 2) * 7 + c + 2] === p && b[(r + 3) * 7 + c + 3] === p) return true;
        if (r - 3 >= 0 && c + 3 < 7 && b[r * 7 + c] === p && b[(r - 1) * 7 + c + 1] === p && b[(r - 2) * 7 + c + 2] === p && b[(r - 3) * 7 + c + 3] === p) return true;
      }
    }
    return false;
  };

  const dropInCol = (b, col, piece) => {
    for (let r = 5; r >= 0; r--) {
      if (b[r * 7 + col] === 0) {
        const next = [...b];
        next[r * 7 + col] = piece;
        return next;
      }
    }
    return null;
  };

  const handleCol = (col) => {
    if (winner || aiThinking) return;
    const afterP1 = dropInCol(board, col, turn);
    if (!afterP1) return;

    if (hasWin(afterP1, turn)) {
      setBoard(afterP1);
      setWinner(turn);
      return;
    }
    if (afterP1.every((v) => v !== 0)) {
      setBoard(afterP1);
      setWinner("DRAW");
      return;
    }

    if (mode === "ai") {
      setBoard(afterP1);
      setAiThinking(true);
      setTimeout(() => {
        const validCols = [0, 1, 2, 3, 4, 5, 6].filter((c) => afterP1[c] === 0);
        if (validCols.length > 0) {
          // Win if possible, else block player 1 win, else prefer center
          let aiCol = validCols.find((c) => {
            const sim = dropInCol(afterP1, c, 2);
            return sim && hasWin(sim, 2);
          });
          if (aiCol === undefined) {
            aiCol = validCols.find((c) => {
              const sim = dropInCol(afterP1, c, 1);
              return sim && hasWin(sim, 1);
            });
          }
          if (aiCol === undefined) {
            aiCol = validCols.includes(3) && Math.random() < 0.65
              ? 3
              : validCols[Math.floor(Math.random() * validCols.length)];
          }
          const afterAi = dropInCol(afterP1, aiCol, 2);
          setBoard(afterAi);
          if (hasWin(afterAi, 2)) setWinner(2);
          else if (afterAi.every((v) => v !== 0)) setWinner("DRAW");
        }
        setAiThinking(false);
      }, 1050);
    } else {
      setBoard(afterP1);
      setTurn(turn === 1 ? 2 : 1);
    }
  };

  const reset = () => {
    setBoard(Array(42).fill(0));
    setTurn(1);
    setWinner(null);
    setAiThinking(false);
  };

  return (
    <div className="flex flex-col items-center space-y-4 w-full">
      <ConfettiBurst active={Boolean(winner)} />
      <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
        {winner === "DRAW"
          ? "Match Draw!"
          : winner === 1
          ? "🔴 Player 1 Wins!"
          : winner === 2
          ? mode === "ai"
            ? "🟡 AI Wins!"
            : "🟡 Player 2 Wins!"
          : aiThinking
          ? "🤖 AI is dropping disc..."
          : turn === 1
          ? "🔴 Player 1 Turn"
          : "🟡 Player 2 Turn"}
      </p>

      <div className="bg-blue-700 dark:bg-blue-900 p-2.5 sm:p-3 rounded-2xl shadow-lg max-w-full">
        <div className="grid grid-cols-7 gap-1 sm:gap-2">
          {board.map((cell, idx) => (
            <div
              key={idx}
              onClick={() => handleCol(idx % 7)}
              className={`w-9 h-9 sm:w-11 sm:h-11 rounded-full border-2 border-blue-800 cursor-pointer transition touch-manipulation ${
                cell === 1 ? "bg-rose-500" : cell === 2 ? "bg-amber-400" : "bg-slate-900/60"
              }`}
            />
          ))}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <button
          onClick={reset}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-semibold"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>New Game</span>
        </button>
        {!winner && gameStatus !== "STALEMATE" && (
          <button
            onClick={() =>
              setWinner(
                whiteTurn
                  ? mode === "ai"
                    ? "AI (Black) — White Resigned"
                    : "Black (Player 2) — White Resigned"
                  : "White (Player 1) — Black Resigned"
              )
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600/15 hover:bg-rose-600/25 text-rose-600 dark:text-rose-400 text-xs sm:text-sm font-semibold"
          >
            <Flag className="w-3.5 h-3.5" />
            <span>Resign</span>
          </button>
        )}
      </div>
    </div>
  );
}

function LocalTyperBattle({ mode }) {
  const snippet = "const room = await API.post('/multiplayer/invite', { receiverId, gameSlug });";
  const [typed, setTyped] = useState("");
  const [botProg, setBotProg] = useState(0);
  const [p1Wpm, setP1Wpm] = useState(null);
  const [p2Wpm, setP2Wpm] = useState(null);
  const [activePlayer, setActivePlayer] = useState(1);
  const [winner, setWinner] = useState(null);
  const startRef = useRef(null);

  useEffect(() => {
    if (mode !== "ai" || !startRef.current || winner) return;
    const id = setInterval(() => {
      setBotProg((p) => {
        const next = Math.min(100, p + 4);
        if (next >= 100 && !winner) setWinner("AI Bot");
        return next;
      });
    }, 500);
    return () => clearInterval(id);
  }, [mode, winner, typed]);

  const handleType = (val) => {
    if (winner || !snippet.startsWith(val)) return;
    if (!startRef.current) startRef.current = Date.now();
    setTyped(val);
    if (val === snippet) {
      const sec = Math.max(1, (Date.now() - startRef.current) / 1000);
      const wpm = Math.round((snippet.length / 5 / sec) * 60);
      if (mode === "ai") {
        setP1Wpm(wpm);
        setWinner("You");
      } else if (activePlayer === 1) {
        setP1Wpm(wpm);
        setTyped("");
        startRef.current = null;
        setActivePlayer(2);
      } else {
        setP2Wpm(wpm);
        setWinner(wpm > p1Wpm ? "Player 2" : wpm < p1Wpm ? "Player 1" : "Draw");
      }
    }
  };

  const reset = () => {
    setTyped("");
    setBotProg(0);
    setP1Wpm(null);
    setP2Wpm(null);
    setActivePlayer(1);
    setWinner(null);
    startRef.current = null;
  };

  const p1Prog = Math.round((typed.length / snippet.length) * 100);

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200">
        <span>
          {mode === "ai"
            ? `Your Progress: ${p1Prog}% | AI Bot: ${botProg}%`
            : `Player ${activePlayer}'s Turn ${p1Wpm !== null ? `(P1: ${p1Wpm} WPM)` : ""}`}
        </span>
        <button onClick={reset} className="px-3 py-1.5 rounded-xl bg-indigo-600 text-white text-xs">
          Restart
        </button>
      </div>

      {mode === "ai" && (
        <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
          <div className="h-full bg-rose-500 transition-all" style={{ width: `${botProg}%` }} />
        </div>
      )}

      <div className="p-4 rounded-xl bg-slate-900 text-slate-300 font-mono text-sm select-none">
        <span className="text-emerald-400">{typed}</span>
        <span>{snippet.slice(typed.length)}</span>
      </div>

      <input
        type="text"
        value={typed}
        disabled={Boolean(winner)}
        onChange={(e) => handleType(e.target.value)}
        placeholder="Type the snippet above..."
        className="w-full px-4 py-3 rounded-xl font-mono text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none"
      />

      {winner && (
        <p className="text-sm font-extrabold text-emerald-500">
          🏆 Result: {winner === "Draw" ? "Draw!" : `${winner} Wins!`}
          {p1Wpm !== null ? ` (P1: ${p1Wpm} WPM${p2Wpm !== null ? `, P2: ${p2Wpm} WPM` : ""})` : ""}
        </p>
      )}
    </div>
  );
}

function LocalRps({ mode }) {
  const [p1Score, setP1Score] = useState(0);
  const [p2Score, setP2Score] = useState(0);
  const [p1Pick, setP1Pick] = useState(null);
  const [turn, setTurn] = useState(1);
  const [result, setResult] = useState("Pick Rock, Paper, or Scissors!");

  const opts = [
    { id: "ROCK", icon: "🪨", label: "Rock" },
    { id: "PAPER", icon: "📄", label: "Paper" },
    { id: "SCISSORS", icon: "✂️", label: "Scissors" },
  ];

  const resolve = (c1, c2) => {
    if (c1 === c2) {
      setResult(`Draw! Both picked ${c1}`);
    } else if (
      (c1 === "ROCK" && c2 === "SCISSORS") ||
      (c1 === "PAPER" && c2 === "ROCK") ||
      (c1 === "SCISSORS" && c2 === "PAPER")
    ) {
      setP1Score((s) => s + 1);
      setResult(`Player 1 wins round! (${c1} beats ${c2})`);
    } else {
      setP2Score((s) => s + 1);
      setResult(`${mode === "ai" ? "AI" : "Player 2"} wins round! (${c2} beats ${c1})`);
    }
  };

  const handlePick = (choice) => {
    if (p1Score >= 3 || p2Score >= 3) return;
    if (mode === "ai") {
      const ai = opts[Math.floor(Math.random() * 3)].id;
      resolve(choice, ai);
    } else if (turn === 1) {
      setP1Pick(choice);
      setTurn(2);
      setResult("Player 1 locked! Pass device to Player 2...");
    } else {
      resolve(p1Pick, choice);
      setP1Pick(null);
      setTurn(1);
    }
  };

  const reset = () => {
    setP1Score(0);
    setP2Score(0);
    setP1Pick(null);
    setTurn(1);
    setResult("Pick Rock, Paper, or Scissors!");
  };

  const finished = p1Score >= 3 || p2Score >= 3;

  return (
    <div className="flex flex-col items-center space-y-5">
      <div className="text-sm font-bold text-slate-800 dark:text-white">
        Player 1: <span className="text-indigo-500">{p1Score}</span> —{" "}
        {mode === "ai" ? "AI" : "Player 2"}: <span className="text-rose-500">{p2Score}</span>
      </div>
      <p className="text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300">{result}</p>

      <div className="flex gap-4">
        {opts.map((o) => (
          <button
            key={o.id}
            disabled={finished}
            onClick={() => handlePick(o.id)}
            className="w-24 py-4 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-indigo-400 disabled:opacity-50 flex flex-col items-center gap-1 transition"
          >
            <span className="text-3xl">{o.icon}</span>
            <span className="text-xs font-bold">{o.label}</span>
          </button>
        ))}
      </div>

      {finished && (
        <div className="text-center space-y-2">
          <p className="text-base font-extrabold text-emerald-500">
            🏆 {p1Score >= 3 ? "Player 1" : mode === "ai" ? "AI" : "Player 2"} Won the Match!
          </p>
          <button onClick={reset} className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold">
            Play Again
          </button>
        </div>
      )}
    </div>
  );
}

function LocalChess({ mode }) {
  const [board, setBoard] = useState([...INITIAL_CHESS_BOARD]);
  const [whiteTurn, setWhiteTurn] = useState(true);
  const [lastMove, setLastMove] = useState("");
  const [winner, setWinner] = useState(null);
  const [gameStatus, setGameStatus] = useState("OK"); // "OK" | "CHECK" | "CHECKMATE" | "STALEMATE"
  const [aiThinking, setAiThinking] = useState(false);

  const pieceValue = (p) => {
    if (!p) return 0;
    switch (p.toLowerCase()) {
      case "k": return 100;
      case "q": return 9;
      case "r": return 5;
      case "b":
      case "n": return 3;
      default: return 1;
    }
  };

  const handleMove = (from, to, promotion = "q") => {
    if (winner || gameStatus === "STALEMATE" || aiThinking) return;
    const moveKey = `${from}-${to}`;
    const next = applyChessMove(board, from, to, promotion);
    setLastMove(moveKey);
    setBoard(next);

    const nextIsWhite = !whiteTurn;
    const statusAfter = getChessStatus(next, nextIsWhite, moveKey);
    setGameStatus(statusAfter);

    if (statusAfter === "CHECKMATE") {
      setWinner(whiteTurn ? "White (Player 1) — Checkmate!" : mode === "ai" ? "AI (Black) — Checkmate!" : "Black (Player 2) — Checkmate!");
      return;
    }
    if (statusAfter === "STALEMATE") {
      return;
    }

    if (mode === "ai") {
      setAiThinking(true);
      setTimeout(() => {
        const allMoves = [];
        for (let i = 0; i < 64; i++) {
          if (next[i] && !isWhitePiece(next[i])) {
            for (const dst of getLegalChessMoves(next, i, false, moveKey)) {
              const sim = applyChessMove(next, i, dst);
              const oppStatus = getChessStatus(sim, true, `${i}-${dst}`);
              let score = pieceValue(next[dst]) * 12 + (dst >= 24 && dst <= 39 ? 2 : 0);
              if (oppStatus === "CHECKMATE") score += 10000;
              else if (oppStatus === "CHECK") score += 6;
              allMoves.push({ from: i, to: dst, score });
            }
          }
        }
        setAiThinking(false);
        if (allMoves.length === 0) {
          const fallbackStatus = getChessStatus(next, false);
          setGameStatus(fallbackStatus);
          if (fallbackStatus === "CHECKMATE") setWinner("White (Player 1) — Checkmate!");
          return;
        }
        allMoves.sort((a, b) => b.score - a.score);
        const topScore = allMoves[0].score;
        const bestPool = allMoves.filter((m) => m.score === topScore);
        const pick = bestPool[Math.floor(Math.random() * bestPool.length)];
        const aiBoard = applyChessMove(next, pick.from, pick.to);
        setBoard(aiBoard);
        setLastMove(`${pick.from}-${pick.to}`);

        const statusAfterAi = getChessStatus(aiBoard, true);
        setGameStatus(statusAfterAi);
        if (statusAfterAi === "CHECKMATE") {
          setWinner("AI (Black) — Checkmate!");
        }
      }, 1350);
    } else {
      setWhiteTurn(nextIsWhite);
    }
  };

  const reset = () => {
    setBoard([...INITIAL_CHESS_BOARD]);
    setWhiteTurn(true);
    setLastMove("");
    setWinner(null);
    setGameStatus("OK");
    setAiThinking(false);
  };

  const inCheckNow = gameStatus === "CHECK" || isKingInCheck(board, whiteTurn);

  return (
    <div className="flex flex-col items-center space-y-4 w-full">
      <ConfettiBurst active={Boolean(winner)} />
      <div className="flex flex-wrap items-center justify-center gap-2">
        <p className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-700 dark:text-slate-200">
          {winner ? (
            <>
              <Trophy className="w-4 h-4 text-amber-500" />
              <span>{winner}</span>
            </>
          ) : gameStatus === "STALEMATE" ? (
            <span>Stalemate! Match Draw!</span>
          ) : aiThinking ? (
            <>
              <Bot className="w-4 h-4 text-indigo-500 animate-pulse" />
              <span>AI is thinking...</span>
            </>
          ) : whiteTurn ? (
            <span>White&apos;s Turn (Player 1)</span>
          ) : (
            <span>Black&apos;s Turn (Player 2)</span>
          )}
        </p>
        {!winner && gameStatus !== "STALEMATE" && inCheckNow && (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-xs font-black animate-pulse">
            <AlertTriangle className="w-3 h-3" />
            <span>CHECK!</span>
          </span>
        )}
      </div>
      <ChessBoard
        board={board}
        canPlay={!winner && gameStatus !== "STALEMATE" && !aiThinking && (mode === "local" || whiteTurn)}
        whiteTurn={whiteTurn}
        lastMove={lastMove}
        onMove={handleMove}
      />
      <div className="flex items-center gap-2">
        <button
          onClick={reset}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-semibold"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>New Game</span>
        </button>
        {!winner && gameStatus !== "STALEMATE" && (
          <button
            onClick={() =>
              setWinner(
                whiteTurn
                  ? mode === "ai"
                    ? "AI (Black) — White Resigned"
                    : "Black (Player 2) — White Resigned"
                  : "White (Player 1) — Black Resigned"
              )
            }
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600/15 hover:bg-rose-600/25 text-rose-600 dark:text-rose-400 text-xs sm:text-sm font-semibold"
          >
            <Flag className="w-3.5 h-3.5" />
            <span>Resign</span>
          </button>
        )}
      </div>
    </div>
  );
}

function LocalMultiplayerGame() {
  const { slug } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { containerRef, isFullscreen, toggleFullscreen } = useGameFullscreen();
  const [rulesOpen, setRulesOpen] = useState(false);
  const mode = searchParams.get("mode") === "local" ? "local" : "ai";
  const game = MULTIPLAYER_GAMES_CATALOG.find((g) => g.slug === slug);

  if (!game) {
    return (
      <div className="p-8 text-center">
        <button onClick={() => navigate("/games")} className="px-4 py-2 bg-indigo-600 text-white rounded-xl">
          Back to Arcade
        </button>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`min-h-[calc(100vh-64px)] bg-[#F8FAFC] dark:bg-[#090D16] px-2.5 sm:px-6 py-3.5 sm:py-5 transition-colors overflow-y-auto overflow-x-hidden ${
        isFullscreen ? "fixed inset-0 z-50" : ""
      }`}
    >
      <div className="max-w-3xl mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 mb-4 sm:mb-5">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate("/games?tab=multiplayer")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Arcade</span>
            </button>
            <h1 className="text-lg sm:text-2xl font-extrabold text-slate-900 dark:text-white">
              {game.icon} {game.title}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200">
              {mode === "ai" ? <Bot className="w-3.5 h-3.5" /> : <Users className="w-3.5 h-3.5" />}
              <span>{mode === "ai" ? "vs AI" : "2P Local"}</span>
            </span>
            <button
              type="button"
              onClick={() => setRulesOpen(true)}
              className="p-1.5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200"
              title="Game Rules"
              aria-label="Game Rules"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
            <button
              onClick={toggleFullscreen}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200"
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{isFullscreen ? "Exit Full" : "Fullscreen"}</span>
            </button>
          </div>
        </div>

        <div className={slug === "chess" ? "flex justify-center w-full" : "bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-6 shadow-sm"}>
          {slug === "multi-ttt" && <LocalTicTacToe key={mode} mode={mode} />}
          {slug === "connect-4" && <LocalConnect4 key={mode} mode={mode} />}
          {slug === "typer-battle" && <LocalTyperBattle key={mode} mode={mode} />}
          {slug === "rps-duel" && <LocalRps key={mode} mode={mode} />}
          {slug === "chess" && <LocalChess key={mode} mode={mode} />}
        </div>
      </div>
      <GameRulesModal slug={slug} open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </div>
  );
}

export default LocalMultiplayerGame;
