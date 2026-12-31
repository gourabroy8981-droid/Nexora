import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import SockJS from "sockjs-client";
import { Client } from "@stomp/stompjs";
import API, { resolveImageUrl } from "../../services/api";
import { useToast } from "../../context/ToastContext";
import { useActiveGame } from "../../context/ActiveGameContext";
import GameRulesModal from "../../components/GameRulesModal";
import ChessBoard, { INITIAL_CHESS_BOARD, getChessStatus, isKingInCheck } from "./ChessBoard";
import ConfettiBurst from "./ConfettiBurst";
import { useGameFullscreen } from "./useFullscreen";
import {
  AlertTriangle,
  ArrowLeft,
  Copy,
  HelpCircle,
  Maximize2,
  Minimize2,
  RotateCcw,
  Trophy,
} from "lucide-react";

const WS_URL = import.meta.env.VITE_WS_URL || "http://localhost:8080/ws";

function PlayerPill({ name, avatar, active, scoreLabel }) {
  const url = resolveImageUrl(avatar);
  return (
    <div
      className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border transition ${
        active
          ? "bg-emerald-50 dark:bg-emerald-500/15 border-emerald-400"
          : "bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700"
      }`}
    >
      {url ? (
        <img src={url} alt={name} className="w-8 h-8 rounded-full object-cover shrink-0" />
      ) : (
        <div className="w-8 h-8 rounded-full bg-indigo-600 text-white text-xs font-bold flex items-center justify-center shrink-0">
          {name?.charAt(0)?.toUpperCase()}
        </div>
      )}
      <div className="min-w-0">
        <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
          {name}
        </p>
        {scoreLabel && (
          <p className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
            {scoreLabel}
          </p>
        )}
      </div>
    </div>
  );
}

function MultiplayerRoom() {
  const { roomId } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { containerRef, isFullscreen, toggleFullscreen } = useGameFullscreen();

  const [room, setRoom] = useState(null);
  const [myId, setMyId] = useState(null);
  const [error, setError] = useState(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [movePending, setMovePending] = useState(false);
  const [typedText, setTypedText] = useState("");
  const [rulesOpen, setRulesOpen] = useState(false);
  const { registerActiveGame, clearActiveGame } = useActiveGame();
  const battleStartRef = useRef(null);
  const lastTyperSentRef = useRef(0);

  useEffect(() => {
    if (!room) return;
    if (room.status === "FINISHED") {
      clearActiveGame();
      return;
    }
    registerActiveGame({
      title: room.gameTitle || "1v1 Match",
      path: `/games/multi/${roomId}`,
      basePath: `/games/multi/${roomId}`,
      subtitle: myId === room.currentTurnUserId ? "Your Turn!" : `Room ${room.roomId}`,
    });
  }, [room?.status, room?.currentTurnUserId, room?.gameTitle, myId, roomId]);

  const applyRoomUpdate = (incoming) => {
    if (!incoming) return;
    setRoom((prev) => {
      if (!prev) return incoming;
      if (incoming.updatedAt && prev.updatedAt && incoming.updatedAt < prev.updatedAt) {
        return prev;
      }
      return incoming;
    });
  };

  useEffect(() => {
    const init = async () => {
      try {
        const token = localStorage.getItem("token");
        const email = token ? jwtDecode(token)?.sub : null;
        if (email) {
          const me = await API.get(`/users/email/${email}`);
          setMyId(me.data.id);
        }
        const res = await API.post(`/multiplayer/rooms/${roomId}/join`);
        applyRoomUpdate(res.data);
      } catch (err) {
        setError(err.response?.data?.message || "Game room not found or expired.");
      }
    };
    init();
  }, [roomId]);

  useEffect(() => {
    if (!myId) return;
    const client = new Client({
      webSocketFactory: () => new SockJS(`${WS_URL}?userId=${myId}`),
      reconnectDelay: 2500,
      onConnect: async () => {
        setWsConnected(true);
        client.subscribe(`/topic/game-room/${roomId}`, (frame) => {
          const updated = JSON.parse(frame.body);
          applyRoomUpdate(updated);
          if (updated.status === "ACTIVE" && updated.gameSlug === "typer-battle") {
            const myProg =
              myId === updated.player1Id
                ? updated.state?.p1Progress
                : updated.state?.p2Progress;
            if (myProg === 0) {
              setTypedText("");
              battleStartRef.current = null;
            }
          }
        });
        try {
          const syncRes = await API.post(`/multiplayer/rooms/${roomId}/join`);
          applyRoomUpdate(syncRes.data);
        } catch {
          // ignore
        }
      },
      onDisconnect: () => setWsConnected(false),
      onWebSocketClose: () => setWsConnected(false),
    });
    client.activate();
    return () => {
      setWsConnected(false);
      client.deactivate();
    };
  }, [myId, roomId]);

  // Lightweight fallback sync only when WebSocket is disconnected
  useEffect(() => {
    if (!myId || wsConnected) return;
    const id = setInterval(async () => {
      try {
        const res = await API.post(`/multiplayer/rooms/${roomId}/join`);
        applyRoomUpdate(res.data);
      } catch {
        // ignore
      }
    }, 3000);
    return () => clearInterval(id);
  }, [myId, roomId, wsConnected]);

  const sendMove = async (payload, { lock = true } = {}) => {
    if (lock && movePending) return;
    if (lock) setMovePending(true);
    try {
      const res = await API.post(`/multiplayer/rooms/${roomId}/move`, payload);
      applyRoomUpdate(res.data);
    } catch (err) {
      const msg = err.response?.data?.message || "Invalid move";
      showToast(msg, "error");
    } finally {
      if (lock) setMovePending(false);
    }
  };

  const handleRematch = async () => {
    try {
      setTypedText("");
      battleStartRef.current = null;
      const res = await API.post(`/multiplayer/rooms/${roomId}/rematch`);
      setRoom(res.data);
    } catch {
      showToast("Failed to start rematch", "error");
    }
  };

  if (error) {
    return (
      <div className="min-h-[calc(100vh-64px)] bg-[#F8FAFC] dark:bg-[#090D16] p-8 text-center">
        <p className="text-rose-500 font-semibold mb-4">{error}</p>
        <button
          onClick={() => navigate("/games")}
          className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold"
        >
          Back to Dev Arcade
        </button>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="min-h-[calc(100vh-64px)] bg-[#F8FAFC] dark:bg-[#090D16] p-8 text-center text-sm text-slate-400">
        Connecting to game room...
      </div>
    );
  }

  const isPlayer1 = myId === room.player1Id;
  const isMyTurn = myId === room.currentTurnUserId;
  const winnerName =
    room.winnerId === room.player1Id
      ? room.player1Name
      : room.winnerId === room.player2Id
      ? room.player2Name
      : null;

  const renderResultBanner = () => {
    if (room.status !== "FINISHED") return null;
    return (
      <div className="p-4 rounded-xl bg-indigo-50 dark:bg-indigo-500/15 border border-indigo-300 dark:border-indigo-500/40 flex flex-wrap items-center justify-between gap-3 mb-4">
        <p className="inline-flex items-center gap-2 text-sm sm:text-base font-extrabold text-indigo-700 dark:text-indigo-300">
          <Trophy className="w-4 h-4 text-amber-500" />
          <span>
            {room.draw
              ? "Match Draw!"
              : room.winnerId === myId
              ? "You Won the Match!"
              : `${winnerName} Won the Match!`}
          </span>
        </p>
        <button
          onClick={handleRematch}
          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs sm:text-sm font-bold"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Rematch</span>
        </button>
      </div>
    );
  };

  const renderTtt = () => {
    const board = room.state?.board || Array(9).fill("");
    return (
      <div className="flex flex-col items-center space-y-4">
        <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
          {room.status === "FINISHED"
            ? "Match Complete"
            : isMyTurn
            ? `Your turn (${isPlayer1 ? "X" : "O"})`
            : `Waiting for ${isPlayer1 ? room.player2Name : room.player1Name}...`}
        </p>
        <div className="grid grid-cols-3 gap-2.5 w-64 sm:w-72">
          {board.map((cell, idx) => (
            <button
              key={idx}
              disabled={!isMyTurn || Boolean(cell) || room.status === "FINISHED"}
              onClick={() => sendMove({ index: idx })}
              className="aspect-square rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-3xl font-extrabold flex items-center justify-center hover:border-indigo-400 disabled:cursor-not-allowed transition"
            >
              <span className={cell === "X" ? "text-indigo-500" : "text-rose-500"}>{cell}</span>
            </button>
          ))}
        </div>
      </div>
    );
  };

  const renderConnect4 = () => {
    const board = room.state?.board || Array(42).fill(0);
    return (
      <div className="flex flex-col items-center space-y-4">
        <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
          {room.status === "FINISHED"
            ? "Match Complete"
            : isMyTurn
            ? `Your turn (${isPlayer1 ? "🔴 Red" : "🟡 Yellow"})`
            : `Waiting for ${isPlayer1 ? room.player2Name : room.player1Name}...`}
        </p>

        <div className="bg-blue-700 dark:bg-blue-900 p-3 rounded-2xl shadow-lg">
          <div className="grid grid-cols-7 gap-1.5 sm:gap-2 mb-2">
            {[0, 1, 2, 3, 4, 5, 6].map((col) => (
              <button
                key={col}
                disabled={!isMyTurn || room.status === "FINISHED"}
                onClick={() => sendMove({ col })}
                className="py-1 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white text-xs font-bold"
              >
                ▼
              </button>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
            {board.map((cell, idx) => (
              <div
                key={idx}
                onClick={() => isMyTurn && room.status !== "FINISHED" && sendMove({ col: idx % 7 })}
                className={`w-9 h-9 sm:w-11 sm:h-11 rounded-full border-2 border-blue-800 cursor-pointer transition ${
                  cell === 1
                    ? "bg-rose-500"
                    : cell === 2
                    ? "bg-amber-400"
                    : "bg-slate-900/60"
                }`}
              />
            ))}
          </div>
        </div>
      </div>
    );
  };

  const renderTyperBattle = () => {
    const snippet = room.state?.snippet || "";
    const p1Prog = room.state?.p1Progress || 0;
    const p2Prog = room.state?.p2Progress || 0;
    const p1Wpm = room.state?.p1Wpm || 0;
    const p2Wpm = room.state?.p2Wpm || 0;

    const handleType = (val) => {
      if (room.status === "FINISHED") return;
      if (!battleStartRef.current) battleStartRef.current = Date.now();
      if (!snippet.startsWith(val)) return;
      setTypedText(val);
      const progress = Math.round((val.length / snippet.length) * 100);
      const elapsedSec = Math.max(1, (Date.now() - battleStartRef.current) / 1000);
      const wpm = Math.round((val.length / 5 / elapsedSec) * 60);
      const now = Date.now();
      if (progress === 100 || now - lastTyperSentRef.current >= 220) {
        lastTyperSentRef.current = now;
        sendMove({ progress, wpm }, { lock: false });
      }
    };

    return (
      <div className="space-y-4">
        <div className="space-y-2">
          <div>
            <div className="flex justify-between text-xs font-bold mb-1 text-slate-700 dark:text-slate-300">
              <span>{room.player1Name}</span>
              <span>{p1Prog}% ({p1Wpm} WPM)</span>
            </div>
            <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div className="h-full bg-indigo-500 transition-all" style={{ width: `${p1Prog}%` }} />
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs font-bold mb-1 text-slate-700 dark:text-slate-300">
              <span>{room.player2Name}</span>
              <span>{p2Prog}% ({p2Wpm} WPM)</span>
            </div>
            <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
              <div className="h-full bg-emerald-500 transition-all" style={{ width: `${p2Prog}%` }} />
            </div>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-slate-900 text-slate-300 font-mono text-sm leading-relaxed select-none">
          <span className="text-emerald-400">{typedText}</span>
          <span className="text-slate-400">{snippet.slice(typedText.length)}</span>
        </div>

        <input
          type="text"
          value={typedText}
          disabled={room.status === "FINISHED"}
          onChange={(e) => handleType(e.target.value)}
          placeholder="Type the exact snippet above to race..."
          className="w-full px-4 py-3 rounded-xl font-mono text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
        />
      </div>
    );
  };

  const renderRps = () => {
    const s = room.state || {};
    const myChoice = isPlayer1 ? s.p1Choice : s.p2Choice;
    const oppChoice = isPlayer1 ? s.p2Choice : s.p1Choice;

    return (
      <div className="flex flex-col items-center space-y-5">
        <div className="text-center">
          <p className="text-xs font-bold uppercase tracking-wider text-indigo-500">
            Round {s.round || 1} (First to 3 wins)
          </p>
          <p className="text-sm font-semibold text-slate-700 dark:text-slate-200 mt-1">
            {s.lastRoundText}
          </p>
        </div>

        <div className="flex gap-4">
          {[
            { id: "ROCK", icon: "🪨", label: "Rock" },
            { id: "PAPER", icon: "📄", label: "Paper" },
            { id: "SCISSORS", icon: "✂️", label: "Scissors" },
          ].map((opt) => (
            <button
              key={opt.id}
              disabled={room.status === "FINISHED" || Boolean(myChoice)}
              onClick={() => sendMove({ choice: opt.id })}
              className={`w-24 py-4 rounded-2xl border flex flex-col items-center gap-1 transition ${
                myChoice === opt.id
                  ? "bg-indigo-600 text-white border-indigo-500"
                  : "bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-indigo-400 disabled:opacity-50"
              }`}
            >
              <span className="text-3xl">{opt.icon}</span>
              <span className="text-xs font-bold">{opt.label}</span>
            </button>
          ))}
        </div>

        {room.status !== "FINISHED" && (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {myChoice
              ? oppChoice
                ? "Resolving round..."
                : "Locked in! Waiting for opponent..."
              : oppChoice
              ? "Opponent already picked — your turn!"
              : "Both players pick simultaneously."}
          </p>
        )}
      </div>
    );
  };

  return (
    <div
      ref={containerRef}
      className={`min-h-[calc(100vh-64px)] bg-[#F8FAFC] dark:bg-[#090D16] px-4 sm:px-6 py-5 transition-colors overflow-y-auto ${
        isFullscreen ? "fixed inset-0 z-50" : ""
      }`}
    >
      <div className="max-w-3xl mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 mb-4 sm:mb-5">
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              onClick={() => navigate("/games?tab=multiplayer")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Arcade</span>
            </button>
            <h1 className="text-lg sm:text-2xl font-extrabold text-slate-900 dark:text-white truncate">
              {room.gameTitle}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <span
              className={`text-[11px] font-bold px-2.5 py-1 rounded-full ${
                wsConnected
                  ? "bg-emerald-500/15 text-emerald-500"
                  : "bg-amber-500/15 text-amber-500"
              }`}
            >
              {wsConnected ? "● Live" : "◌ Syncing"}
            </span>
            <button
              type="button"
              onClick={() => {
                navigator.clipboard?.writeText(window.location.href);
                showToast("Room invite link copied!", "success");
              }}
              className="inline-flex items-center gap-1 text-xs font-mono px-2.5 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-slate-700 transition"
              title="Copy Room Link"
            >
              <Copy className="w-3 h-3" />
              <span>{room.roomId}</span>
            </button>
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

        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-3.5 sm:p-5 shadow-sm">
          <ConfettiBurst active={room.status === "FINISHED" && !room.draw} />
          <div className="grid grid-cols-2 gap-3 mb-5">
            <PlayerPill
              name={room.player1Name}
              avatar={room.player1Avatar}
              active={room.status !== "FINISHED" && room.currentTurnUserId === room.player1Id}
              scoreLabel={
                room.gameSlug === "rps-duel" ? `Score: ${room.state?.p1Score || 0}` : undefined
              }
            />
            <PlayerPill
              name={room.player2Name}
              avatar={room.player2Avatar}
              active={room.status !== "FINISHED" && room.currentTurnUserId === room.player2Id}
              scoreLabel={
                room.gameSlug === "rps-duel" ? `Score: ${room.state?.p2Score || 0}` : undefined
              }
            />
          </div>

          {room.status === "WAITING" && (
            <div className="mb-4 p-3 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-xs sm:text-sm text-amber-800 dark:text-amber-200">
              Invite sent via Chat! Waiting for <strong>{room.player2Name}</strong> to click Join & Play (you can also start playing right away).
            </div>
          )}

          {renderResultBanner()}

          {room.gameSlug === "multi-ttt" && renderTtt()}
          {room.gameSlug === "connect-4" && renderConnect4()}
          {room.gameSlug === "typer-battle" && renderTyperBattle()}
          {room.gameSlug === "rps-duel" && renderRps()}
          {room.gameSlug === "chess" && (() => {
            const chessBoard = room.state?.board || INITIAL_CHESS_BOARD;
            const whiteTurnNow = room.currentTurnUserId === room.player1Id;
            const chessStatus = getChessStatus(chessBoard, whiteTurnNow, room.state?.lastMove);
            const inCheck = chessStatus === "CHECK" || isKingInCheck(chessBoard, whiteTurnNow);
            return (
              <div className="flex flex-col items-center space-y-3 w-full">
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                    {room.status === "FINISHED"
                      ? "Match Complete"
                      : chessStatus === "CHECKMATE"
                      ? "🏆 Checkmate!"
                      : chessStatus === "STALEMATE"
                      ? "🤝 Stalemate!"
                      : isMyTurn
                      ? `Your turn (${isPlayer1 ? "White" : "Black"})`
                      : `Waiting for ${isPlayer1 ? room.player2Name : room.player1Name}...`}
                  </p>
                  {room.status !== "FINISHED" && inCheck && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-xs font-black animate-pulse">
                      <AlertTriangle className="w-3 h-3" />
                      <span>CHECK!</span>
                    </span>
                  )}
                </div>
                <ChessBoard
                  board={chessBoard}
                  canPlay={isMyTurn && !movePending && room.status !== "FINISHED"}
                  whiteTurn={whiteTurnNow}
                  lastMove={room.state?.lastMove}
                  onMove={(from, to, promotion) => sendMove({ from, to, promotion })}
                />
              </div>
            );
          })()}
        </div>
      </div>
      <GameRulesModal slug={room.gameSlug} open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </div>
  );
}

export default MultiplayerRoom;
