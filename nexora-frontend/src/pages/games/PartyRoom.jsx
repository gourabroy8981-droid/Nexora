import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { jwtDecode } from "jwt-decode";
import SockJS from "sockjs-client";
import { Client } from "@stomp/stompjs";
import API, { resolveImageUrl } from "../../services/api";
import { useToast } from "../../context/ToastContext";
import { useActiveGame } from "../../context/ActiveGameContext";
import GameRulesModal from "../../components/GameRulesModal";
import LudoBoard from "./LudoBoard";
import UnoBoard from "./UnoBoard";
import CarromBoard from "./CarromBoard";
import ConfettiBurst from "./ConfettiBurst";
import { useGameFullscreen } from "./useFullscreen";
import {
  ArrowLeft,
  Copy,
  HelpCircle,
  Maximize2,
  Minimize2,
  Play,
  RotateCcw,
  Trophy,
} from "lucide-react";

const WS_URL = import.meta.env.VITE_WS_URL || "http://localhost:8080/ws";

function PartyRoom() {
  const { roomId } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { containerRef, isFullscreen, toggleFullscreen } = useGameFullscreen();

  const [room, setRoom] = useState(null);
  const [myId, setMyId] = useState(null);
  const [error, setError] = useState(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [movePending, setMovePending] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const { registerActiveGame, clearActiveGame } = useActiveGame();

  useEffect(() => {
    if (!room) return;
    if (room.status === "FINISHED") {
      clearActiveGame();
      return;
    }
    const playersList = room.players || [];
    const myTurnNow = myId && playersList[room.currentTurnIndex]?.id === myId;
    registerActiveGame({
      title: room.gameTitle || "Party Match",
      path: `/games/party/${roomId}`,
      basePath: `/games/party/${roomId}`,
      subtitle: myTurnNow ? "Your Turn!" : `Room ${room.roomId}`,
    });
  }, [room?.status, room?.currentTurnIndex, room?.gameTitle, myId, roomId]);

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
        const res = await API.post(`/party/rooms/${roomId}/join`);
        applyRoomUpdate(res.data);
      } catch (err) {
        setError(err.response?.data?.message || "Party room not found or full.");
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
        client.subscribe(`/topic/party-room/${roomId}`, (frame) => {
          applyRoomUpdate(JSON.parse(frame.body));
        });
        try {
          const syncRes = await API.post(`/party/rooms/${roomId}/join`);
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

  // Fallback sync only when WebSocket is disconnected
  useEffect(() => {
    if (!myId || wsConnected) return;
    const id = setInterval(async () => {
      try {
        const res = await API.post(`/party/rooms/${roomId}/join`);
        applyRoomUpdate(res.data);
      } catch {
        // ignore
      }
    }, 3000);
    return () => clearInterval(id);
  }, [myId, roomId, wsConnected]);

  const sendMove = async (payload) => {
    if (movePending) return;
    setMovePending(true);
    try {
      const res = await API.post(`/party/rooms/${roomId}/move`, payload);
      applyRoomUpdate(res.data);
    } catch (err) {
      showToast(err.response?.data?.message || "Invalid move", "error");
    } finally {
      setMovePending(false);
    }
  };

  const handleStartEarly = async () => {
    try {
      const res = await API.post(`/party/rooms/${roomId}/start`);
      setRoom(res.data);
    } catch (err) {
      showToast(err.response?.data?.message || "Need at least 2 players to start", "error");
    }
  };

  const handleRematch = async () => {
    try {
      const res = await API.post(`/party/rooms/${roomId}/rematch`);
      setRoom(res.data);
    } catch {
      showToast("Could not restart party", "error");
    }
  };

  if (error) {
    return (
      <div className="min-h-[calc(100vh-64px)] bg-[#F8FAFC] dark:bg-[#090D16] p-8 text-center">
        <p className="text-rose-500 font-semibold mb-4">{error}</p>
        <button
          onClick={() => navigate("/games?tab=party")}
          className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-semibold"
        >
          Back to Party Arcade
        </button>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="min-h-[calc(100vh-64px)] bg-[#F8FAFC] dark:bg-[#090D16] p-8 text-center text-sm text-slate-400">
        Joining party room...
      </div>
    );
  }

  const players = room.players || [];
  const myIndex = players.findIndex((p) => p.id === myId);
  const myTurn = room.status === "ACTIVE" && room.currentTurnIndex === myIndex && !movePending;

  return (
    <div
      ref={containerRef}
      className={`min-h-[calc(100vh-64px)] bg-[#F8FAFC] dark:bg-[#090D16] px-2.5 sm:px-6 py-3.5 sm:py-5 transition-colors overflow-y-auto overflow-x-hidden ${
        isFullscreen ? "fixed inset-0 z-50" : ""
      }`}
    >
      <div className="max-w-5xl mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3 mb-4 sm:mb-5">
          <div className="flex items-center gap-2 sm:gap-3">
            <button
              onClick={() => navigate("/games?tab=party")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Arcade</span>
            </button>
            <h1 className="text-lg sm:text-2xl font-extrabold text-slate-900 dark:text-white truncate">
              {room.gameTitle} ({players.length}/{room.maxPlayers}P)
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

        <div className="w-full">
          <ConfettiBurst active={room.status === "FINISHED"} />
          {room.status === "WAITING" && (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-bold text-amber-800 dark:text-amber-200">
                    Waiting for friends to join ({players.length}/{room.maxPlayers})...
                  </p>
                  <p className="text-xs text-amber-700/80 dark:text-amber-300/80">
                    Friends can click "Join Party →" in their Chat messages!
                  </p>
                </div>
                {myId === room.hostId && players.length >= 2 && (
                  <button
                    onClick={handleStartEarly}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs sm:text-sm"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Start Now ({players.length}P)</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {players.map((p) => {
                  const avatar = resolveImageUrl(p.avatar);
                  return (
                    <div
                      key={p.id}
                      className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700"
                    >
                      {avatar ? (
                        <img src={avatar} alt={p.name} className="w-9 h-9 rounded-full object-cover" />
                      ) : (
                        <div className="w-9 h-9 rounded-full bg-indigo-600 text-white text-xs font-bold flex items-center justify-center">
                          {p.name?.charAt(0)?.toUpperCase()}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 dark:text-white truncate">{p.name}</p>
                        <p className="text-[11px] text-emerald-500 font-semibold">
                          {p.id === room.hostId ? "Host" : "Ready"}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {room.status === "FINISHED" && (
            <div className="mb-4 p-4 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-300 dark:border-emerald-500/40 flex flex-wrap items-center justify-between gap-3">
              <p className="inline-flex items-center gap-2 text-base font-extrabold text-emerald-700 dark:text-emerald-300">
                <Trophy className="w-5 h-5 text-amber-500" />
                <span>{room.winnerName} Won the Party Match!</span>
              </p>
              <button
                onClick={handleRematch}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-emerald-600 text-white font-bold text-xs sm:text-sm"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Rematch</span>
              </button>
            </div>
          )}

          {room.status !== "WAITING" && room.gameSlug === "ludo" && (
            <LudoBoard
              players={players}
              tokens={room.state?.tokens}
              dice={room.state?.dice}
              playerDice={room.state?.playerDice}
              phase={room.state?.phase}
              currentTurnIndex={room.currentTurnIndex}
              myTurn={myTurn}
              log={room.state?.log}
              onRoll={() => sendMove({ action: "ROLL" })}
              onMoveToken={(tokenIndex) => sendMove({ action: "MOVE", tokenIndex })}
            />
          )}

          {room.status !== "WAITING" && room.gameSlug === "uno" && (
            <UnoBoard
              players={players}
              hands={room.state?.hands}
              topCard={room.state?.topCard}
              activeColor={room.state?.activeColor}
              direction={room.state?.direction}
              currentTurnIndex={room.currentTurnIndex}
              myPlayerIndex={Math.max(0, myIndex)}
              myTurn={myTurn}
              unoSafe={room.state?.unoSafe || []}
              canPassAfterDraw={Boolean(room.state?.canPassAfterDraw)}
              log={room.state?.log}
              onPlayCard={(cardIndex, chosenColor) =>
                sendMove({ action: "PLAY", cardIndex, chosenColor })
              }
              onDrawCard={() => sendMove({ action: "DRAW" })}
              onPassTurn={() => sendMove({ action: "PASS" })}
              onCallUno={() => sendMove({ action: "CALL_UNO" })}
              onCatchUno={(targetIndex) => sendMove({ action: "CATCH_UNO", targetIndex })}
            />
          )}

          {room.status !== "WAITING" && room.gameSlug === "carrom" && (
            <CarromBoard
              players={players}
              coins={room.state?.coins}
              currentTurnIndex={room.currentTurnIndex}
              myPlayerIndex={Math.max(0, myIndex)}
              myTurn={myTurn}
              teamMode={players.length === 4}
              log={room.state?.log}
              onShotComplete={(coins, pointsGained, oppPoints) =>
                sendMove({ coins, pointsGained, oppPoints })
              }
            />
          )}
        </div>
      </div>
      <GameRulesModal slug={room.gameSlug} open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </div>
  );
}

export default PartyRoom;
