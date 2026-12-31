import { useEffect, useState } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, Bot, HelpCircle, Maximize2, Minimize2, RotateCcw, Trophy, Users } from "lucide-react";
import { useActiveGame } from "../../context/ActiveGameContext";
import GameRulesModal from "../../components/GameRulesModal";
import { PARTY_GAMES_CATALOG } from "./gamesCatalog";
import LudoBoard from "./LudoBoard";
import UnoBoard from "./UnoBoard";
import CarromBoard from "./CarromBoard";
import ConfettiBurst from "./ConfettiBurst";
import { useGameFullscreen } from "./useFullscreen";

const UNO_COLORS = ["RED", "BLUE", "GREEN", "YELLOW"];
const UNO_VALUES = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "SKIP", "REVERSE", "+2"];

function buildUnoDeck() {
  const deck = [];
  for (const color of UNO_COLORS) {
    for (const value of UNO_VALUES) {
      deck.push({ color, value });
      if (value !== "0") deck.push({ color, value });
    }
  }
  for (let i = 0; i < 4; i++) {
    deck.push({ color: "WILD", value: "WILD" });
    deck.push({ color: "WILD", value: "+4" });
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function buildCarromCoins() {
  const coins = [{ x: 0, y: 0, color: "RED", pocketed: false }];
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    coins.push({ x: Math.cos(a) * 20, y: Math.sin(a) * 20, color: i % 2 === 0 ? "WHITE" : "BLACK", pocketed: false });
  }
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    coins.push({ x: Math.cos(a) * 38, y: Math.sin(a) * 38, color: i % 2 === 0 ? "BLACK" : "WHITE", pocketed: false });
  }
  return coins;
}

const LUDO_START_OFFSET = [0, 13, 26, 39];
const LUDO_SAFE_TRACK = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

function getGlobalLudoCell(playerIdx, pos) {
  if (pos < 0 || pos > 50) return -1;
  return (LUDO_START_OFFSET[playerIdx % 4] + pos) % 52;
}

function makePlayers(count, mode) {
  return Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    name: mode === "ai" ? (i === 0 ? "You" : `Bot ${i}`) : `Player ${i + 1}`,
    isBot: mode === "ai" && i > 0,
    score: 0,
  }));
}

function PartyLocalGame() {
  const { slug } = useParams();
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { containerRef, isFullscreen, toggleFullscreen } = useGameFullscreen();
  const { registerActiveGame, clearActiveGame } = useActiveGame();
  const [rulesOpen, setRulesOpen] = useState(false);

  const game = PARTY_GAMES_CATALOG.find((g) => g.slug === slug);
  const mode = searchParams.get("mode") === "local" ? "local" : "ai";
  const count = Math.max(2, Math.min(game?.maxPlayers || 4, Number(searchParams.get("players")) || 4));
  const teamMode = searchParams.get("team") === "team" && count === 4;
  const carromRule = searchParams.get("rule") === "bw" ? "bw" : "freestyle";

  const storageKey = `nexora_party_local_${slug}_${mode}_${count}`;

  const [players, setPlayers] = useState(() => {
    try {
      const saved = sessionStorage.getItem(storageKey);
      if (saved) return JSON.parse(saved).players || makePlayers(count, mode);
    } catch { /* ignore */ }
    return makePlayers(count, mode);
  });
  const [turn, setTurn] = useState(() => {
    try {
      const saved = sessionStorage.getItem(storageKey);
      if (saved) return JSON.parse(saved).turn ?? 0;
    } catch { /* ignore */ }
    return 0;
  });
  const [winner, setWinner] = useState(null);

  // Ludo state
  const [tokens, setTokens] = useState(() => {
    try {
      const saved = sessionStorage.getItem(storageKey);
      if (saved && JSON.parse(saved).tokens) return JSON.parse(saved).tokens;
    } catch { /* ignore */ }
    return Array.from({ length: count }, () => [-1, -1, -1, -1]);
  });
  const [dice, setDice] = useState(null);
  const [playerDice, setPlayerDice] = useState(() => Array(count).fill(null));
  const [ludoPhase, setLudoPhase] = useState("ROLL");
  const [consecutiveSixes, setConsecutiveSixes] = useState(0);
  const [log, setLog] = useState("Match started!");

  // UNO state
  const [canPassAfterDraw, setCanPassAfterDraw] = useState(false);
  const [unoState, setUnoState] = useState(() => {
    try {
      const saved = sessionStorage.getItem(storageKey);
      if (saved && JSON.parse(saved).unoState) return JSON.parse(saved).unoState;
    } catch { /* ignore */ }
    const deck = buildUnoDeck();
    const hands = Array.from({ length: count }, () => deck.splice(0, 7));
    let topCard = deck.shift();
    while (topCard.color === "WILD") {
      deck.push(topCard);
      topCard = deck.shift();
    }
    return {
      deck,
      hands,
      topCard,
      activeColor: topCard.color,
      direction: 1,
      unoSafe: Array(count).fill(false),
    };
  });

  // Carrom state
  const [coins, setCoins] = useState(() => {
    try {
      const saved = sessionStorage.getItem(storageKey);
      if (saved && JSON.parse(saved).coins) return JSON.parse(saved).coins;
    } catch { /* ignore */ }
    return buildCarromCoins();
  });

  useEffect(() => {
    if (!game) return;
    if (winner) {
      clearActiveGame();
      try { sessionStorage.removeItem(storageKey); } catch { /* ignore */ }
      return;
    }
    try {
      sessionStorage.setItem(
        storageKey,
        JSON.stringify({ players, turn, tokens, unoState, coins })
      );
    } catch { /* ignore */ }
    registerActiveGame({
      title: `${game.title} (${count}P)`,
      path: `${location.pathname}${location.search}`,
      basePath: location.pathname,
      subtitle: `${players[turn]?.name || "Player"}'s Turn`,
    });
  }, [players, turn, tokens, unoState, coins, winner, game?.title, count]);

  const resetAll = (nextMode = mode, nextCount = count) => {
    setPlayers(makePlayers(nextCount, nextMode));
    setTurn(0);
    setWinner(null);
    setTokens(Array.from({ length: nextCount }, () => [-1, -1, -1, -1]));
    setDice(null);
    setPlayerDice(Array(nextCount).fill(null));
    setLudoPhase("ROLL");
    setConsecutiveSixes(0);
    setCanPassAfterDraw(false);
    setLog("Match started!");
    const deck = buildUnoDeck();
    const hands = Array.from({ length: nextCount }, () => deck.splice(0, 7));
    let topCard = deck.shift();
    while (topCard.color === "WILD") {
      deck.push(topCard);
      topCard = deck.shift();
    }
    setUnoState({
      deck,
      hands,
      topCard,
      activeColor: topCard.color,
      direction: 1,
      unoSafe: Array(nextCount).fill(false),
    });
    setCoins(buildCarromCoins());
  };

  useEffect(() => {
    if (!sessionStorage.getItem(storageKey)) {
      resetAll(mode, count);
    }
  }, [slug, mode, count]);

  // Smart realistic Bot automation for Ludo & UNO (Carrom Bot animates on CarromBoard)
  useEffect(() => {
    if (winner || !players[turn]?.isBot || slug === "carrom") return;
    if (slug === "ludo" && ludoPhase === "NO_MOVE") return;
    const delayMs = slug === "ludo" ? 950 : 1800;
    const timer = setTimeout(() => {
      if (slug === "ludo") {
        if (ludoPhase === "ROLL") {
          handleLudoRoll();
        } else if (ludoPhase === "MOVE") {
          const myTokens = tokens[turn];
          // Smart priority: 1) capture opponent, 2) reach Home (57), 3) unlock from base on 6, 4) furthest active token
          let bestIdx = myTokens.findIndex((p) => {
            if (p < 0 || p + dice > 50) return false;
            const gCell = getGlobalLudoCell(turn, p + dice);
            if (gCell === -1 || LUDO_SAFE_TRACK.has(gCell)) return false;
            return tokens.some(
              (oppArr, oppIdx) =>
                oppIdx !== turn && oppArr.some((op) => getGlobalLudoCell(oppIdx, op) === gCell)
            );
          });
          if (bestIdx === -1) {
            bestIdx = myTokens.findIndex((p) => p >= 0 && p + dice === 57);
          }
          if (bestIdx === -1 && dice === 6) {
            bestIdx = myTokens.findIndex((p) => p === -1);
          }
          if (bestIdx === -1) {
            let maxPos = -2;
            myTokens.forEach((p, idx) => {
              if (p >= 0 && p + dice <= 57 && p > maxPos) {
                maxPos = p;
                bestIdx = idx;
              }
            });
          }
          if (bestIdx !== -1) handleLudoMove(bestIdx);
        }
      } else if (slug === "uno") {
        const hand = unoState.hands[turn] || [];
        const candidates = hand
          .map((c, idx) => ({ c, idx }))
          .filter(
            ({ c }) =>
              c.color === "WILD" || c.color === unoState.activeColor || c.value === unoState.topCard.value
          );
        if (candidates.length > 0) {
          // Prefer non-wild colored/action cards before spending WILD
          const nonWild = candidates.filter(({ c }) => c.color !== "WILD");
          const chosen = nonWild.length > 0 ? nonWild[0] : candidates[0];
          let chosenColor = chosen.c.color;
          if (chosenColor === "WILD") {
            const counts = { RED: 0, BLUE: 0, GREEN: 0, YELLOW: 0 };
            hand.forEach((c) => {
              if (counts[c.color] !== undefined) counts[c.color]++;
            });
            chosenColor = Object.entries(counts).sort((a, b) => b[1] - a[1])[0][0];
          }
          // Bot calls UNO automatically 75% of the time when playing down to 1 card
          if (hand.length === 2 && Math.random() < 0.75) {
            handleCallUno(turn);
          }
          handleUnoPlay(chosen.idx, chosenColor);
        } else {
          handleUnoDraw();
        }
      }
    }, delayMs);
    return () => clearTimeout(timer);
  }, [turn, ludoPhase, dice, winner, slug, players, tokens, unoState]);

  const advanceLudoTurn = (nextIdx) => {
    setDice(null);
    setLudoPhase("ROLL");
    setPlayerDice((prev) => {
      const copy = [...prev];
      copy[nextIdx] = null;
      return copy;
    });
    setTurn(nextIdx);
  };

  const handleLudoRoll = () => {
    if (winner || ludoPhase !== "ROLL") return;
    const d = Math.floor(Math.random() * 6) + 1;
    setDice(d);
    setPlayerDice((prev) => {
      const copy = [...prev];
      copy[turn] = d;
      return copy;
    });

    if (d === 6 && consecutiveSixes >= 2) {
      setConsecutiveSixes(0);
      setLudoPhase("NO_MOVE");
      const nxt = (turn + 1) % players.length;
      setLog(`${players[turn].name} rolled three 6s in a row! Turn forfeited → ${players[nxt].name}`);
      setTimeout(() => advanceLudoTurn(nxt), 850);
      return;
    }

    const myTokens = tokens[turn];
    const canMove = myTokens.some((p) => (p === -1 && d === 6) || (p >= 0 && p < 57 && p + d <= 57));
    if (!canMove) {
      setConsecutiveSixes(0);
      setLudoPhase("NO_MOVE");
      const nxt = (turn + 1) % players.length;
      setLog(`${players[turn].name} rolled ${d} (no moves).`);
      setTimeout(() => advanceLudoTurn(nxt), 750);
    } else {
      setConsecutiveSixes(d === 6 ? consecutiveSixes + 1 : 0);
      setLudoPhase("MOVE");
      setLog(`${players[turn].name} rolled ${d}! Pick a token.`);
    }
  };

  const handleLudoMove = (tIdx) => {
    if (winner || ludoPhase !== "MOVE") return;
    const nextTokens = tokens.map((arr) => [...arr]);
    const cur = nextTokens[turn][tIdx];
    let newPos = cur;
    if (cur === -1 && dice === 6) newPos = 0;
    else if (cur >= 0 && cur + dice <= 57) newPos = cur + dice;
    else return;

    nextTokens[turn][tIdx] = newPos;

    // Check real Ludo capture on non-safe outer track cells
    let capturedName = null;
    const landedGlobal = getGlobalLudoCell(turn, newPos);
    if (landedGlobal !== -1 && !LUDO_SAFE_TRACK.has(landedGlobal)) {
      for (let p = 0; p < nextTokens.length; p++) {
        if (p === turn) continue;
        for (let t = 0; t < 4; t++) {
          if (getGlobalLudoCell(p, nextTokens[p][t]) === landedGlobal) {
            nextTokens[p][t] = -1;
            capturedName = players[p].name;
          }
        }
      }
    }

    setTokens(nextTokens);
    if (nextTokens[turn].every((p) => p === 57)) {
      setWinner(players[turn].name);
      setLog(`🏆 ${players[turn].name} Won Ludo!`);
      return;
    }
    setLudoPhase("ROLL");
    if (capturedName) {
      setDice(null);
      setPlayerDice((prev) => {
        const copy = [...prev];
        copy[turn] = null;
        return copy;
      });
      setLog(`${players[turn].name} captured ${capturedName}'s token! Bonus roll!`);
    } else if (dice === 6) {
      setDice(null);
      setPlayerDice((prev) => {
        const copy = [...prev];
        copy[turn] = null;
        return copy;
      });
      setLog(`${players[turn].name} rolled 6 and rolls again!`);
    } else {
      setConsecutiveSixes(0);
      const nxt = (turn + 1) % players.length;
      advanceLudoTurn(nxt);
      setLog(`${players[turn].name} moved ${dice} → ${players[nxt].name}'s turn.`);
    }
  };

  const handleCallUno = (playerIdx = turn) => {
    setUnoState((prev) => {
      const unoSafe = [...(prev.unoSafe || Array(players.length).fill(false))];
      unoSafe[playerIdx] = true;
      return { ...prev, unoSafe };
    });
    setLog(`📣 ${players[playerIdx]?.name} shouted UNO!`);
  };

  const handleCatchUno = (targetIdx) => {
    setUnoState((prev) => {
      const deck = prev.deck.length > 2 ? [...prev.deck] : [...prev.deck, ...buildUnoDeck()];
      const hands = prev.hands.map((h) => [...h]);
      hands[targetIdx].push(deck.shift(), deck.shift());
      const unoSafe = [...(prev.unoSafe || Array(players.length).fill(false))];
      unoSafe[targetIdx] = false;
      return { ...prev, deck, hands, unoSafe };
    });
    setLog(`🚨 GOTCHA! ${players[targetIdx]?.name} forgot UNO and drew +2 cards!`);
  };

  const handleUnoDraw = () => {
    if (winner || canPassAfterDraw) return;
    const deck = unoState.deck.length ? [...unoState.deck] : buildUnoDeck();
    const drawn = deck.shift();
    const hands = unoState.hands.map((h) => [...h]);
    hands[turn].push(drawn);
    const unoSafe = [...(unoState.unoSafe || Array(players.length).fill(false))];
    unoSafe[turn] = false;
    setUnoState((prev) => ({ ...prev, deck, hands, unoSafe }));

    const isPlayable =
      drawn &&
      (drawn.color === "WILD" ||
        drawn.color === unoState.activeColor ||
        drawn.value === unoState.topCard.value);

    if (isPlayable && !players[turn]?.isBot) {
      setCanPassAfterDraw(true);
      setLog(`${players[turn].name} drew a playable card! Play it or Pass Turn.`);
    } else {
      const nxt = ((turn + unoState.direction) % players.length + players.length) % players.length;
      setLog(`${players[turn].name} drew a card.`);
      setTurn(nxt);
    }
  };

  const handleUnoPassTurn = () => {
    if (!canPassAfterDraw || winner) return;
    setCanPassAfterDraw(false);
    const nxt = ((turn + unoState.direction) % players.length + players.length) % players.length;
    setLog(`${players[turn].name} passed turn → ${players[nxt].name}.`);
    setTurn(nxt);
  };

  const handleUnoPlay = (cardIdx, chosenColor) => {
    if (winner) return;
    setCanPassAfterDraw(false);
    const hand = [...unoState.hands[turn]];
    const card = hand[cardIdx];
    if (!card) return;
    hand.splice(cardIdx, 1);

    const hands = unoState.hands.map((h, i) => (i === turn ? hand : [...h]));
    const deck = unoState.deck.length > 5 ? [...unoState.deck] : [...unoState.deck, ...buildUnoDeck()];
    const activeColor = card.color === "WILD" ? chosenColor : card.color;
    const unoSafe = [...(unoState.unoSafe || Array(players.length).fill(false))];
    if (hand.length !== 1) unoSafe[turn] = false;

    if (hand.length === 0) {
      setUnoState({ ...unoState, hands, topCard: card, activeColor, unoSafe });
      setWinner(players[turn].name);
      setLog(`🏆 ${players[turn].name} Won UNO!`);
      return;
    }

    let dir = unoState.direction;
    let step = 1;
    const n = players.length;
    let actionMsg = `${players[turn].name} played ${
      card.color === "WILD" ? `${card.value} (→ ${activeColor})` : `${card.color} ${card.value}`
    }!`;

    if (card.value === "REVERSE") {
      if (n === 2) {
        step = 2;
        actionMsg = `${players[turn].name} played REVERSE (plays again)!`;
      } else {
        dir = -dir;
        actionMsg = `${players[turn].name} reversed direction!`;
      }
    } else if (card.value === "SKIP") {
      const skipped = ((turn + dir) % n + n) % n;
      step = 2;
      actionMsg = `⊘ ${players[turn].name} skipped ${players[skipped].name}!`;
    } else if (card.value === "+2" || card.value === "+4") {
      const drawCount = card.value === "+4" ? 4 : 2;
      const victim = ((turn + dir) % n + n) % n;
      for (let i = 0; i < drawCount; i++) hands[victim].push(deck.shift());
      unoSafe[victim] = false;
      step = 2;
      actionMsg = `💥 ${players[turn].name} hit ${players[victim].name} with ${card.value}!${
        card.color === "WILD" ? ` Color → ${activeColor}` : ""
      }`;
    }

    setUnoState({ deck, hands, topCard: card, activeColor, direction: dir, unoSafe });
    setLog(actionMsg);
    setTurn(((turn + dir * step) % n + n) % n);
  };

  const handleCarromShot = (nextCoins, myPoints, oppPoints = 0) => {
    if (winner) return;
    setCoins(nextCoins);
    const oppIdx = (turn + 1) % players.length;
    const updatedPlayers = players.map((p, idx) => {
      if (idx === turn) return { ...p, score: p.score + myPoints };
      if (oppPoints > 0 && idx === oppIdx) return { ...p, score: p.score + oppPoints };
      return p;
    });
    setPlayers(updatedPlayers);

    if (nextCoins.every((c) => c.pocketed)) {
      if (teamMode && updatedPlayers.length === 4) {
        const teamA = updatedPlayers[0].score + updatedPlayers[2].score;
        const teamB = updatedPlayers[1].score + updatedPlayers[3].score;
        const label =
          teamA >= teamB
            ? `Team A (${updatedPlayers[0].name} & ${updatedPlayers[2].name}) — ${teamA} pts`
            : `Team B (${updatedPlayers[1].name} & ${updatedPlayers[3].name}) — ${teamB} pts`;
        setWinner(label);
        setLog(`🏆 ${label} Won Carrom!`);
      } else {
        const best = [...updatedPlayers].sort((a, b) => b.score - a.score)[0];
        setWinner(best.name);
        setLog(`🏆 ${best.name} Won Carrom with ${best.score} pts!`);
      }
      return;
    }

    if (myPoints > 0) {
      setLog(`${players[turn].name} pocketed +${myPoints} pts! Shoot again.`);
    } else if (oppPoints > 0) {
      const nxt = (turn + 1) % players.length;
      setTurn(nxt);
      setLog(`Foul! Opponent coin pocketed (+${oppPoints}). ${players[nxt].name}'s turn.`);
    } else {
      const nxt = (turn + 1) % players.length;
      setTurn(nxt);
      setLog(`${players[nxt].name}'s turn.`);
    }
  };

  if (!game) return null;

  const isHumanTurn = !winner && !players[turn]?.isBot;

  return (
    <div
      ref={containerRef}
      className={`min-h-[calc(100vh-64px)] bg-[#F8FAFC] dark:bg-[#090D16] px-2.5 sm:px-6 py-3.5 sm:py-5 transition-colors overflow-y-auto overflow-x-hidden ${
        isFullscreen ? "fixed inset-0 z-50" : ""
      }`}
    >
      <div className="max-w-5xl mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate("/games?tab=party")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Arcade</span>
            </button>
            <h1 className="text-lg sm:text-2xl font-extrabold text-slate-900 dark:text-white">
              {game.icon} {game.title} ({count}P)
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200">
              {mode === "ai" ? <Bot className="w-3.5 h-3.5" /> : <Users className="w-3.5 h-3.5" />}
              <span>{mode === "ai" ? "vs Smart Bots" : "Pass & Play"}</span>
              {teamMode ? " • 2v2" : ""}
            </span>
            <button
              type="button"
              onClick={() => setRulesOpen(true)}
              className="p-1.5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              title="Game Rules"
              aria-label="Game Rules"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
            <button
              onClick={toggleFullscreen}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{isFullscreen ? "Exit Full" : "Fullscreen"}</span>
            </button>
          </div>
        </div>

        <div className="w-full">
          <ConfettiBurst active={Boolean(winner)} />
          {winner && (
            <div className="mb-4 p-3.5 sm:p-4 rounded-xl bg-amber-50 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/40 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 font-extrabold text-sm text-amber-800 dark:text-amber-200">
                <Trophy className="w-4 h-4 shrink-0" />
                <span>{winner} Won the Party Match!</span>
              </span>
              <button
                onClick={() => resetAll(mode, count)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Play Again</span>
              </button>
            </div>
          )}

          {slug === "ludo" && (
            <LudoBoard
              players={players}
              tokens={tokens}
              dice={dice}
              playerDice={playerDice}
              phase={ludoPhase}
              currentTurnIndex={turn}
              myTurn={isHumanTurn}
              log={log}
              onRoll={handleLudoRoll}
              onMoveToken={handleLudoMove}
            />
          )}

          {slug === "uno" && (
            <UnoBoard
              players={players}
              hands={unoState.hands}
              topCard={unoState.topCard}
              activeColor={unoState.activeColor}
              direction={unoState.direction}
              currentTurnIndex={turn}
              myPlayerIndex={mode === "ai" ? 0 : turn}
              myTurn={isHumanTurn}
              unoSafe={unoState.unoSafe}
              canPassAfterDraw={canPassAfterDraw}
              log={log}
              onPlayCard={handleUnoPlay}
              onDrawCard={handleUnoDraw}
              onPassTurn={handleUnoPassTurn}
              onCallUno={() => handleCallUno(mode === "ai" ? 0 : turn)}
              onCatchUno={handleCatchUno}
            />
          )}

          {slug === "carrom" && (
            <CarromBoard
              players={players}
              coins={coins}
              currentTurnIndex={turn}
              myTurn={isHumanTurn}
              isBotTurn={!winner && Boolean(players[turn]?.isBot)}
              teamMode={teamMode}
              carromRule={carromRule}
              log={log}
              onShotComplete={handleCarromShot}
            />
          )}
        </div>
      </div>
      <GameRulesModal slug={slug} open={rulesOpen} onClose={() => setRulesOpen(false)} />
    </div>
  );
}

export default PartyLocalGame;
