import { useEffect, useRef, useState } from "react";
import { playGameSound } from "../../utils/soundAndNotify";

const BOARD_SIZE = 440;
const POCKETS = [
  { x: 28, y: 28 },
  { x: BOARD_SIZE - 28, y: 28 },
  { x: 28, y: BOARD_SIZE - 28 },
  { x: BOARD_SIZE - 28, y: BOARD_SIZE - 28 },
];

function getPlayerSide(playerIdx, totalPlayers) {
  if (totalPlayers === 2) return playerIdx === 0 ? "bottom" : "top";
  return ["bottom", "right", "top", "left"][playerIdx % 4];
}

function getStrikerCoords(side, offset) {
  const cx = BOARD_SIZE / 2;
  const cy = BOARD_SIZE / 2;
  const margin = 64;
  switch (side) {
    case "top":
      return { x: cx - offset, y: margin };
    case "right":
      return { x: BOARD_SIZE - margin, y: cy - offset };
    case "left":
      return { x: margin, y: cy + offset };
    case "bottom":
    default:
      return { x: cx + offset, y: BOARD_SIZE - margin };
  }
}

function getViewRotation(myPlayerIndex, totalPlayers) {
  if (myPlayerIndex === null || myPlayerIndex === undefined || myPlayerIndex <= 0) return 0;
  if (totalPlayers === 2) return Math.PI;
  return [0, Math.PI / 2, Math.PI, -Math.PI / 2][myPlayerIndex % 4];
}

function rotatePoint(x, y, angle) {
  if (!angle) return { x, y };
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    x: x * cos - y * sin,
    y: x * sin + y * cos,
  };
}

function CarromBoard({
  players,
  coins,
  currentTurnIndex,
  myPlayerIndex = 0,
  myTurn,
  isBotTurn,
  teamMode = false,
  carromRule = "freestyle", // "freestyle" | "bw"
  log,
  onShotComplete,
}) {
  const canvasRef = useRef(null);
  const dragStartRef = useRef(null);
  const pocketFlashRef = useRef([]); // { x, y, life, color }

  const [strikerOffset, setStrikerOffset] = useState(0);
  const [dragAim, setDragAim] = useState(null);
  const [botAim, setBotAim] = useState(null);
  const [animating, setAnimating] = useState(false);
  const [scorePop, setScorePop] = useState(null);
  const [queenPendingPlayer, setQueenPendingPlayer] = useState(null);

  const viewAngle = getViewRotation(myPlayerIndex, players.length);
  const relativeTurnIndex =
    players.length > 0
      ? (currentTurnIndex - (myPlayerIndex || 0) + players.length) % players.length
      : 0;
  const activeSide = getPlayerSide(relativeTurnIndex, players.length);
  const isPairs = teamMode && players.length === 4;
  const isBW = carromRule === "bw";
  const myAssignedColor = currentTurnIndex % 2 === 0 ? "WHITE" : "BLACK";
  const viewCoins = (coins || []).map((c) => {
    const r = rotatePoint(c.x, c.y, viewAngle);
    return { ...c, x: r.x, y: r.y };
  });

  const drawBoard = (coinList, strikerPos = null, aim = dragAim || botAim) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const cx = BOARD_SIZE / 2;
    const cy = BOARD_SIZE / 2;

    // Rosewood outer frame
    ctx.fillStyle = "#3b1b0a";
    ctx.fillRect(0, 0, BOARD_SIZE, BOARD_SIZE);
    ctx.strokeStyle = "#854d0e";
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, BOARD_SIZE - 8, BOARD_SIZE - 8);

    // Birch surface
    const surfaceGrad = ctx.createRadialGradient(cx, cy, 20, cx, cy, BOARD_SIZE * 0.6);
    surfaceGrad.addColorStop(0, "#faebd7");
    surfaceGrad.addColorStop(1, "#e8cfa8");
    ctx.fillStyle = surfaceGrad;
    ctx.fillRect(18, 18, BOARD_SIZE - 36, BOARD_SIZE - 36);

    // Center rings
    ctx.strokeStyle = "#b45309";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, 62, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = "#dc2626";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 16, 0, Math.PI * 2);
    ctx.stroke();

    // Diagonal foul lines
    ctx.strokeStyle = "#92400e";
    ctx.lineWidth = 1.4;
    for (const [x1, y1, x2, y2] of [
      [58, 58, 136, 136],
      [BOARD_SIZE - 58, 58, BOARD_SIZE - 136, 136],
      [58, BOARD_SIZE - 58, 136, BOARD_SIZE - 136],
      [BOARD_SIZE - 58, BOARD_SIZE - 58, BOARD_SIZE - 136, BOARD_SIZE - 136],
    ]) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    // 4 Baselines
    const drawBase = (x1, y1, x2, y2, highlight) => {
      ctx.strokeStyle = highlight ? "#4f46e5" : "#78350f";
      ctx.lineWidth = highlight ? 2.8 : 1.6;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      for (const [ex, ey] of [[x1, y1], [x2, y2]]) {
        ctx.fillStyle = "#dc2626";
        ctx.beginPath();
        ctx.arc(ex, ey, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#78350f";
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    };
    drawBase(82, BOARD_SIZE - 64, BOARD_SIZE - 82, BOARD_SIZE - 64, activeSide === "bottom");
    drawBase(82, 64, BOARD_SIZE - 82, 64, activeSide === "top");
    drawBase(64, 82, 64, BOARD_SIZE - 82, activeSide === "left");
    drawBase(BOARD_SIZE - 64, 82, BOARD_SIZE - 64, BOARD_SIZE - 82, activeSide === "right");

    // 4 Corner Pockets + Pocket Ripple Flashes
    for (const p of POCKETS) {
      ctx.fillStyle = "#090d16";
      ctx.beginPath();
      ctx.arc(p.x, p.y, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#b45309";
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    for (const pf of pocketFlashRef.current) {
      ctx.strokeStyle = pf.color;
      ctx.lineWidth = 3;
      ctx.globalAlpha = Math.max(0, pf.life / 20);
      ctx.beginPath();
      ctx.arc(pf.x, pf.y, 18 + (20 - pf.life) * 1.1, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // 3D-shaded Coins
    for (const c of coinList) {
      if (c.pocketed) continue;
      const x = cx + c.x;
      const y = cy + c.y;
      const g = ctx.createRadialGradient(x - 3, y - 3, 1, x, y, 10.5);
      if (c.color === "RED") {
        g.addColorStop(0, "#fb7185");
        g.addColorStop(1, "#be123c");
      } else if (c.color === "WHITE") {
        g.addColorStop(0, "#ffffff");
        g.addColorStop(1, "#d6b88d");
      } else {
        g.addColorStop(0, "#475569");
        g.addColorStop(1, "#0f172a");
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, 10.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(0,0,0,0.35)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // Striker + 360 Slingshot Power Circle & Aim Line
    const defaultPos = getStrikerCoords(activeSide, strikerOffset);
    const sx = strikerPos ? strikerPos.x : defaultPos.x;
    const sy = strikerPos ? strikerPos.y : defaultPos.y;

    if (!strikerPos && !animating && aim) {
      ctx.strokeStyle = "rgba(225, 29, 72, 0.45)";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(sx, sy, 18 + aim.power * 0.35, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = "#4f46e5";
      ctx.lineWidth = 2.8;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(
        sx + Math.cos(aim.angle) * (aim.power * 1.75),
        sy + Math.sin(aim.angle) * (aim.power * 1.75)
      );
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const sg = ctx.createRadialGradient(sx - 3, sy - 3, 2, sx, sy, 13);
    sg.addColorStop(0, "#818cf8");
    sg.addColorStop(1, "#312e81");
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(sx, sy, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2.2;
    ctx.stroke();
  };

  useEffect(() => {
    if (!animating) drawBoard(viewCoins);
  }, [coins, strikerOffset, dragAim, botAim, myTurn, animating, currentTurnIndex, myPlayerIndex]);

  // Realistic Bot Turn: 1) Slide Striker + Show Aim -> 2) Pause -> 3) Shoot
  useEffect(() => {
    if (!isBotTurn || animating) return;
    const remaining = (coins || []).filter((c) => !c.pocketed);
    if (remaining.length === 0) return;

    const preferredCoins = isBW
      ? remaining.filter((c) => c.color === myAssignedColor || c.color === "RED")
      : remaining;
    const targetPool = preferredCoins.length > 0 ? preferredCoins : remaining;

    let bestShot = null;
    let bestScore = -Infinity;
    const cx = BOARD_SIZE / 2;
    const cy = BOARD_SIZE / 2;

    for (const offsetCandidate of [-85, -45, 0, 45, 85]) {
      const sp = getStrikerCoords(activeSide, offsetCandidate);
      for (const coin of targetPool) {
        const coinX = cx + coin.x;
        const coinY = cy + coin.y;
        for (const pocket of POCKETS) {
          const toPocketX = pocket.x - coinX;
          const toPocketY = pocket.y - coinY;
          const distToPocket = Math.hypot(toPocketX, toPocketY);
          if (distToPocket < 5) continue;

          const ghostX = coinX - (toPocketX / distToPocket) * 20;
          const ghostY = coinY - (toPocketY / distToPocket) * 20;
          const toGhostX = ghostX - sp.x;
          const toGhostY = ghostY - sp.y;
          const distStriker = Math.hypot(toGhostX, toGhostY);

          const align =
            (toGhostX * toPocketX + toGhostY * toPocketY) /
            (Math.max(1, distStriker) * distToPocket);
          const valueBonus = coin.color === "RED" ? 0.35 : 0;
          const score = align + valueBonus - distToPocket / 900;

          if (score > bestScore) {
            bestScore = score;
            bestShot = {
              offset: offsetCandidate,
              angle: Math.atan2(toGhostY, toGhostX),
              power: Math.min(96, Math.max(62, 55 + distStriker * 0.16)),
            };
          }
        }
      }
    }

    const chosen = bestShot || {
      offset: 0,
      angle: Math.atan2(cy - getStrikerCoords(activeSide, 0).y, cx - getStrikerCoords(activeSide, 0).x),
      power: 78,
    };

    // Smoothly slide bot striker along baseline, aim, then strike at human pace
    let slideStep = 0;
    const totalSlideSteps = 20;
    const startOffset = 0;
    const slideInterval = setInterval(() => {
      slideStep += 1;
      const t = slideStep / totalSlideSteps;
      const eased = 1 - Math.pow(1 - t, 3);
      setStrikerOffset(Math.round(startOffset + (chosen.offset - startOffset) * eased));
      if (slideStep >= totalSlideSteps) {
        clearInterval(slideInterval);
      }
    }, 42);

    const aimTimer = setTimeout(() => {
      setStrikerOffset(chosen.offset);
      setBotAim({ angle: chosen.angle, power: chosen.power });
    }, 920);

    const shootTimer = setTimeout(() => {
      setBotAim(null);
      fireShot(chosen.angle, chosen.power, chosen.offset);
    }, 1950);

    return () => {
      clearInterval(slideInterval);
      clearTimeout(aimTimer);
      clearTimeout(shootTimer);
      setBotAim(null);
    };
  }, [isBotTurn, currentTurnIndex, coins]);

  const getCanvasPoint = (e) => {
    const rect = canvasRef.current.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * BOARD_SIZE,
      y: ((e.clientY - rect.top) / rect.height) * BOARD_SIZE,
    };
  };

  const handlePointerDown = (e) => {
    if (!myTurn || animating) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    const pt = getCanvasPoint(e);
    dragStartRef.current = pt;
    const sp = getStrikerCoords(activeSide, strikerOffset);
    setDragAim({
      angle: Math.atan2(BOARD_SIZE / 2 - sp.y, BOARD_SIZE / 2 - sp.x),
      power: 45,
    });
  };

  const handlePointerMove = (e) => {
    if (!dragStartRef.current || !myTurn || animating) return;
    e.preventDefault();
    const pt = getCanvasPoint(e);
    // True 360-degree slingshot pull-back from pointerDown origin!
    const pullDx = dragStartRef.current.x - pt.x;
    const pullDy = dragStartRef.current.y - pt.y;
    const pullDist = Math.hypot(pullDx, pullDy);
    if (pullDist > 6) {
      setDragAim({
        angle: Math.atan2(pullDy, pullDx),
        power: Math.min(100, Math.max(25, pullDist * 0.95)),
      });
    }
  };

  const handlePointerUp = (e) => {
    if (!dragStartRef.current || !myTurn || animating) return;
    e.preventDefault();
    try {
      e.currentTarget.releasePointerCapture?.(e.pointerId);
    } catch {
      // ignore
    }
    const aim = dragAim;
    dragStartRef.current = null;
    setDragAim(null);
    if (aim && aim.power >= 25) {
      fireShot(aim.angle, aim.power, strikerOffset);
    }
  };

  const fireShot = (rad, power, offsetUsed = strikerOffset) => {
    setAnimating(true);
    pocketFlashRef.current = [];
    const cx = BOARD_SIZE / 2;
    const cy = BOARD_SIZE / 2;
    const speed = power * 0.175;
    const sp = getStrikerCoords(activeSide, offsetUsed);

    const simCoins = viewCoins.map((c) => ({
      ...c,
      px: cx + c.x,
      py: cy + c.y,
      vx: 0,
      vy: 0,
    }));

    const striker = {
      px: sp.x,
      py: sp.y,
      vx: Math.cos(rad) * speed,
      vy: Math.sin(rad) * speed,
    };

    let myPoints = 0;
    let oppPoints = 0;
    let pocketedOwnThisShot = false;
    let pocketedQueenThisShot = false;
    let strikerPocketed = false;
    let steps = 0;

    const tick = () => {
      steps++;
      const allBodies = [striker, ...simCoins.filter((c) => !c.pocketed)];

      for (const b of allBodies) {
        b.px += b.vx;
        b.py += b.vy;
        b.vx *= 0.968;
        b.vy *= 0.968;
        if (b.px < 28 || b.px > BOARD_SIZE - 28) {
          b.vx *= -0.82;
          b.px = Math.max(28, Math.min(BOARD_SIZE - 28, b.px));
        }
        if (b.py < 28 || b.py > BOARD_SIZE - 28) {
          b.vy *= -0.82;
          b.py = Math.max(28, Math.min(BOARD_SIZE - 28, b.py));
        }
      }

      for (let i = 0; i < allBodies.length; i++) {
        for (let j = i + 1; j < allBodies.length; j++) {
          const a = allBodies[i];
          const b = allBodies[j];
          const dx = b.px - a.px;
          const dy = b.py - a.py;
          const dist = Math.hypot(dx, dy);
          const minDist = i === 0 ? 23.2 : 20.5;
          if (dist > 0 && dist < minDist) {
            const nx = dx / dist;
            const ny = dy / dist;
            const overlap = minDist - dist;
            a.px -= nx * overlap * 0.5;
            a.py -= ny * overlap * 0.5;
            b.px += nx * overlap * 0.5;
            b.py += ny * overlap * 0.5;
            const dvx = a.vx - b.vx;
            const dvy = a.vy - b.vy;
            const dot = dvx * nx + dvy * ny;
            if (dot > 0) {
              a.vx -= dot * nx * 0.92;
              a.vy -= dot * ny * 0.92;
              b.vx += dot * nx * 0.92;
              b.vy += dot * ny * 0.92;
            }
          }
        }
      }

      for (const p of POCKETS) {
        if (!strikerPocketed && Math.hypot(striker.px - p.x, striker.py - p.y) < 19) {
          strikerPocketed = true;
          striker.vx = 0;
          striker.vy = 0;
          pocketFlashRef.current.push({ x: p.x, y: p.y, life: 20, color: "#f43f5e" });
          break;
        }
      }

      for (const c of simCoins) {
        if (c.pocketed) continue;
        for (const p of POCKETS) {
          if (Math.hypot(c.px - p.x, c.py - p.y) < 19) {
            c.pocketed = true;
            playGameSound("card");
            pocketFlashRef.current.push({
              x: p.x,
              y: p.y,
              life: 20,
              color: c.color === "RED" ? "#fb7185" : "#34d399",
            });
            if (c.color === "RED") {
              pocketedQueenThisShot = true;
            } else if (!isBW) {
              myPoints += 10;
              pocketedOwnThisShot = true;
            } else if (c.color === myAssignedColor) {
              myPoints += 20;
              pocketedOwnThisShot = true;
            } else {
              oppPoints += 20;
            }
            break;
          }
        }
      }

      pocketFlashRef.current = pocketFlashRef.current
        .map((pf) => ({ ...pf, life: pf.life - 1 }))
        .filter((pf) => pf.life > 0);

      drawBoard(
        simCoins.map((c) => ({ ...c, x: c.px - cx, y: c.py - cy })),
        { x: striker.px, y: striker.py },
        null
      );

      const moving = allBodies.some((b) => Math.hypot(b.vx, b.vy) > 0.14);
      if (moving && steps < 155) {
        requestAnimationFrame(tick);
      } else {
        setAnimating(false);
        setStrikerOffset(0);

        let nextCoins = simCoins.map((c) => {
          const canon = rotatePoint(c.px - cx, c.py - cy, -viewAngle);
          return {
            x: Math.round(canon.x * 10) / 10,
            y: Math.round(canon.y * 10) / 10,
            color: c.color,
            pocketed: c.pocketed,
          };
        });

        // Striker Foul
        if (strikerPocketed) {
          oppPoints += 10;
          myPoints = 0;
          setScorePop("Foul! Striker Pocketed (-10)");
          setTimeout(() => setScorePop(null), 1400);
        }

        // Queen Cover Rule
        if (queenPendingPlayer === currentTurnIndex) {
          if (pocketedOwnThisShot && !strikerPocketed) {
            myPoints += 50;
            setQueenPendingPlayer(null);
            setScorePop(`+${myPoints} Queen Covered!`);
            setTimeout(() => setScorePop(null), 1400);
          } else {
            nextCoins = nextCoins.map((c) =>
              c.color === "RED" ? { ...c, x: 0, y: 0, pocketed: false } : c
            );
            setQueenPendingPlayer(null);
            if (!strikerPocketed) {
              setScorePop("Queen Returned to Center!");
              setTimeout(() => setScorePop(null), 1400);
            }
          }
        } else if (pocketedQueenThisShot && !strikerPocketed) {
          if (pocketedOwnThisShot) {
            myPoints += 50;
            setScorePop(`+${myPoints} Queen Covered!`);
            setTimeout(() => setScorePop(null), 1400);
          } else {
            setQueenPendingPlayer(currentTurnIndex);
            setScorePop("Queen Pocketed! Cover next shot");
            setTimeout(() => setScorePop(null), 1400);
          }
        } else if (pocketedQueenThisShot && strikerPocketed) {
          nextCoins = nextCoins.map((c) =>
            c.color === "RED" ? { ...c, x: 0, y: 0, pocketed: false } : c
          );
        } else if (myPoints > 0 && !strikerPocketed) {
          setScorePop(`+${myPoints} pts!`);
          setTimeout(() => setScorePop(null), 1300);
        }

        onShotComplete(nextCoins, myPoints, oppPoints);
      }
    };

    requestAnimationFrame(tick);
  };

  const teamAScore = isPairs ? (players[0]?.score || 0) + (players[2]?.score || 0) : 0;
  const teamBScore = isPairs ? (players[1]?.score || 0) + (players[3]?.score || 0) : 0;

  return (
    <div className="flex flex-col items-center space-y-3 w-full select-none">
      {/* Player / Team Score HUD */}
      {isPairs ? (
        <div className="w-full max-w-[480px] grid grid-cols-2 gap-2.5">
          <div
            className={`px-3.5 py-2 rounded-xl border text-xs font-extrabold flex items-center justify-between ${
              currentTurnIndex === 0 || currentTurnIndex === 2
                ? "bg-amber-400 text-slate-950 border-white shadow-md"
                : "bg-slate-900/70 text-slate-200 border-slate-700"
            }`}
          >
            <span className="truncate">
              {isBW ? "⚪ " : ""}Team A: {players[0]?.name} & {players[2]?.name}
            </span>
            <span className="px-2 py-0.5 rounded bg-black/20 ml-2">{teamAScore}</span>
          </div>
          <div
            className={`px-3.5 py-2 rounded-xl border text-xs font-extrabold flex items-center justify-between ${
              currentTurnIndex === 1 || currentTurnIndex === 3
                ? "bg-amber-400 text-slate-950 border-white shadow-md"
                : "bg-slate-900/70 text-slate-200 border-slate-700"
            }`}
          >
            <span className="truncate">
              {isBW ? "⚫ " : ""}Team B: {players[1]?.name} & {players[3]?.name}
            </span>
            <span className="px-2 py-0.5 rounded bg-black/20 ml-2">{teamBScore}</span>
          </div>
        </div>
      ) : (
        <div className="w-full max-w-[480px] flex flex-wrap items-center justify-center gap-2">
          {players.map((p, idx) => (
            <div
              key={p.id ?? idx}
              className={`px-3 py-1.5 rounded-xl border text-xs font-extrabold flex items-center gap-2 transition ${
                idx === currentTurnIndex
                  ? "bg-amber-400 text-slate-950 border-white shadow-md scale-105"
                  : "bg-slate-900/70 text-slate-200 border-slate-700"
              }`}
            >
              <span>
                {isBW ? (idx % 2 === 0 ? "⚪ " : "⚫ ") : ""}
                {p.name}
              </span>
              <span className="px-1.5 py-0.5 rounded bg-black/20">{p.score || 0}</span>
            </div>
          ))}
        </div>
      )}

      {/* Live Turn / Action Banner */}
      <div className="px-4 py-1.5 rounded-full bg-slate-900/80 border border-amber-500/40 text-xs font-bold text-amber-200 text-center shadow">
        {isBotTurn
          ? `🤖 ${players[currentTurnIndex]?.name} is sliding striker & aiming...`
          : myTurn
          ? `🎯 Your Turn (${players[currentTurnIndex]?.name}) — Slide & pull back to shoot`
          : log}
      </div>

      {/* Main Carrom King Board */}
      <div className="relative w-full max-w-[460px] aspect-square">
        {scorePop && (
          <div className="pointer-events-none absolute top-4 left-1/2 -translate-x-1/2 z-20 px-4 py-1.5 rounded-full bg-amber-400 text-slate-950 font-black text-sm shadow-xl animate-bounce border-2 border-white">
            {scorePop}
          </div>
        )}
        <canvas
          ref={canvasRef}
          width={BOARD_SIZE}
          height={BOARD_SIZE}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={() => {
            dragStartRef.current = null;
            setDragAim(null);
          }}
          className="w-full h-full rounded-2xl shadow-2xl border-4 border-[#3b1b0a] touch-none cursor-crosshair select-none"
        />
      </div>

      {/* Striker Position Slider */}
      <div className="w-full max-w-[360px] px-4 py-2 rounded-full bg-amber-950/85 border-2 border-amber-700/70 flex items-center gap-3 shadow-inner">
        <span className="text-xs font-bold text-amber-200 shrink-0">◀ Striker ▶</span>
        <input
          type="range"
          min="-110"
          max="110"
          value={strikerOffset}
          disabled={!myTurn || animating}
          onChange={(e) => setStrikerOffset(Number(e.target.value))}
          className="w-full h-2 accent-indigo-400 cursor-pointer touch-manipulation"
        />
      </div>

      <p className="text-xs font-semibold text-slate-500 dark:text-slate-300 text-center">
        {log} • {isBW ? "Black & White Rules" : "Freestyle"} • Pull back anywhere on board to shoot
      </p>
    </div>
  );
}

export default CarromBoard;
