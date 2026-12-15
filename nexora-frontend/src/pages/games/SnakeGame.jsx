import { useEffect, useRef, useState } from "react";

const GRID_SIZE = 18;
const INITIAL_SNAKE = [
  { x: 9, y: 9 },
  { x: 8, y: 9 },
  { x: 7, y: 9 },
];

const DIFFICULTIES = {
  easy: {
    label: "Easy",
    baseMs: 210,
    stepMs: 3,
    minMs: 115,
    wrapWalls: true,
    points: 10,
    bonusPoints: 25,
    badge: "bg-emerald-500/15 text-emerald-500 border-emerald-500/30",
    hint: "Slow start • Wrap-around walls",
  },
  medium: {
    label: "Medium",
    baseMs: 165,
    stepMs: 4,
    minMs: 90,
    wrapWalls: false,
    points: 12,
    bonusPoints: 30,
    badge: "bg-amber-500/15 text-amber-500 border-amber-500/30",
    hint: "Balanced ramp • Solid walls",
  },
  hard: {
    label: "Hard",
    baseMs: 125,
    stepMs: 5,
    minMs: 70,
    wrapWalls: false,
    points: 15,
    bonusPoints: 40,
    badge: "bg-rose-500/15 text-rose-500 border-rose-500/30",
    hint: "Fast ramp • Solid walls • 1.5x pts",
  },
};

function randomFood(snake, exclude = null) {
  let food;
  do {
    food = {
      x: Math.floor(Math.random() * GRID_SIZE),
      y: Math.floor(Math.random() * GRID_SIZE),
    };
  } while (
    snake.some((seg) => seg.x === food.x && seg.y === food.y) ||
    (exclude && exclude.x === food.x && exclude.y === food.y)
  );
  return food;
}

function SnakeGame({ onScoreSubmit }) {
  const [difficulty, setDifficulty] = useState("easy");
  const [snake, setSnake] = useState(INITIAL_SNAKE);
  const [food, setFood] = useState(() => randomFood(INITIAL_SNAKE));
  const [bonusFood, setBonusFood] = useState(null); // { x, y, ttl }
  const [dir, setDir] = useState({ x: 1, y: 0 });
  const [running, setRunning] = useState(false);
  const [gameOver, setGameOver] = useState(false);
  const [score, setScore] = useState(0);
  const [eatenCount, setEatenCount] = useState(0);

  const dirRef = useRef(dir);
  const submittedRef = useRef(false);
  const touchStartRef = useRef(null);
  dirRef.current = dir;

  const cfg = DIFFICULTIES[difficulty];
  const level = Math.floor(eatenCount / 4) + 1;
  const speedMs = Math.max(cfg.minMs, cfg.baseMs - eatenCount * cfg.stepMs);
  const speedMultiplier = (cfg.baseMs / speedMs).toFixed(1);

  const changeDirection = (next) => {
    const cur = dirRef.current;
    if (cur.x + next.x === 0 && cur.y + next.y === 0) return;
    setDir(next);
    if (!running && !gameOver) setRunning(true);
  };

  useEffect(() => {
    const onKeyDown = (e) => {
      if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(e.key)) {
        e.preventDefault();
      }
      if (e.key === " " && !gameOver) {
        setRunning((r) => !r);
        return;
      }
      if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") changeDirection({ x: 0, y: -1 });
      if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") changeDirection({ x: 0, y: 1 });
      if (e.key === "ArrowLeft" || e.key === "a" || e.key === "A") changeDirection({ x: -1, y: 0 });
      if (e.key === "ArrowRight" || e.key === "d" || e.key === "D") changeDirection({ x: 1, y: 0 });
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [running, gameOver]);

  useEffect(() => {
    if (!running || gameOver) return;
    const id = setInterval(() => {
      setSnake((prev) => {
        let hx = prev[0].x + dirRef.current.x;
        let hy = prev[0].y + dirRef.current.y;

        if (cfg.wrapWalls) {
          hx = (hx + GRID_SIZE) % GRID_SIZE;
          hy = (hy + GRID_SIZE) % GRID_SIZE;
        } else if (hx < 0 || hx >= GRID_SIZE || hy < 0 || hy >= GRID_SIZE) {
          setGameOver(true);
          setRunning(false);
          return prev;
        }

        const head = { x: hx, y: hy };
        const hitSelf = prev.some((seg) => seg.x === head.x && seg.y === head.y);
        if (hitSelf) {
          setGameOver(true);
          setRunning(false);
          return prev;
        }

        const ateNormal = head.x === food.x && head.y === food.y;
        const ateBonus = bonusFood && head.x === bonusFood.x && head.y === bonusFood.y;
        const grew = ateNormal || ateBonus;
        const nextSnake = grew ? [head, ...prev] : [head, ...prev.slice(0, -1)];

        if (ateNormal) {
          const nextCount = eatenCount + 1;
          setEatenCount(nextCount);
          setScore((s) => s + cfg.points);
          const nextFood = randomFood(nextSnake, bonusFood);
          setFood(nextFood);
          if (nextCount % 5 === 0 && !bonusFood) {
            setBonusFood({ ...randomFood(nextSnake, nextFood), ttl: 35 });
          }
        }

        if (ateBonus) {
          setScore((s) => s + cfg.bonusPoints);
          setBonusFood(null);
        } else if (bonusFood) {
          setBonusFood((bf) => (bf && bf.ttl > 1 ? { ...bf, ttl: bf.ttl - 1 } : null));
        }

        return nextSnake;
      });
    }, speedMs);

    return () => clearInterval(id);
  }, [running, gameOver, food, bonusFood, speedMs, eatenCount, cfg]);

  useEffect(() => {
    if (gameOver && !submittedRef.current) {
      submittedRef.current = true;
      onScoreSubmit?.(score);
    }
  }, [gameOver, score, onScoreSubmit]);

  const resetGame = (nextDiff = difficulty) => {
    submittedRef.current = false;
    setDifficulty(nextDiff);
    setSnake(INITIAL_SNAKE);
    setFood(randomFood(INITIAL_SNAKE));
    setBonusFood(null);
    setDir({ x: 1, y: 0 });
    setScore(0);
    setEatenCount(0);
    setGameOver(false);
    setRunning(false);
  };

  return (
    <div className="flex flex-col items-center space-y-4">
      {/* Difficulty Selector */}
      <div className="w-full flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 gap-1">
          {Object.entries(DIFFICULTIES).map(([key, item]) => (
            <button
              key={key}
              onClick={() => resetGame(key)}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                difficulty === key
                  ? "bg-emerald-600 text-white shadow-sm"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs font-bold">
          <span className="px-2.5 py-1 rounded-lg bg-indigo-500/15 text-indigo-500">
            Lv {level} ({speedMultiplier}x)
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-500">
            Score: {score}
          </span>
        </div>
      </div>

      <div className="w-full flex items-center justify-between text-xs">
        <span className={`px-2.5 py-1 rounded-full border font-semibold ${cfg.badge}`}>
          {cfg.hint}
        </span>
        <div className="flex gap-2">
          <button
            onClick={() => !gameOver && setRunning((r) => !r)}
            className="px-3.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 font-semibold text-slate-700 dark:text-slate-200"
          >
            {running ? "Pause" : gameOver ? "Game Over" : "Start"}
          </button>
          <button
            onClick={() => resetGame(difficulty)}
            className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
          >
            Restart
          </button>
        </div>
      </div>

      <div
        onTouchStart={(e) => {
          const t = e.touches[0];
          touchStartRef.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          if (!touchStartRef.current) return;
          const t = e.changedTouches[0];
          const dx = t.clientX - touchStartRef.current.x;
          const dy = t.clientY - touchStartRef.current.y;
          touchStartRef.current = null;
          if (Math.abs(dx) < 18 && Math.abs(dy) < 18) return;
          if (Math.abs(dx) > Math.abs(dy)) {
            changeDirection(dx > 0 ? { x: 1, y: 0 } : { x: -1, y: 0 });
          } else {
            changeDirection(dy > 0 ? { x: 0, y: 1 } : { x: 0, y: -1 });
          }
        }}
        className={`grid gap-0.5 p-2 rounded-2xl bg-slate-900 shadow-inner touch-none select-none ${
          cfg.wrapWalls ? "border-2 border-dashed border-emerald-500/60" : "border-2 border-rose-500/70"
        }`}
        style={{
          gridTemplateColumns: `repeat(${GRID_SIZE}, minmax(0, 1fr))`,
          width: "min(84vw, 380px)",
          height: "min(84vw, 380px)",
        }}
      >
        {Array.from({ length: GRID_SIZE * GRID_SIZE }).map((_, idx) => {
          const x = idx % GRID_SIZE;
          const y = Math.floor(idx / GRID_SIZE);
          const isHead = snake[0].x === x && snake[0].y === y;
          const isBody = !isHead && snake.some((s) => s.x === x && s.y === y);
          const isFood = food.x === x && food.y === y;
          const isBonus = bonusFood && bonusFood.x === x && bonusFood.y === y;
          return (
            <div
              key={idx}
              className={`rounded-sm ${
                isHead
                  ? "bg-cyan-400"
                  : isBody
                  ? "bg-emerald-500"
                  : isBonus
                  ? "bg-amber-400 animate-bounce"
                  : isFood
                  ? "bg-rose-500 animate-pulse"
                  : "bg-slate-800/70"
              }`}
            />
          );
        })}
      </div>

      {bonusFood && (
        <p className="text-xs font-bold text-amber-500 animate-pulse">
          ⭐ Golden Berry spawned! +{cfg.bonusPoints} pts ({bonusFood.ttl} moves left)
        </p>
      )}

      {gameOver && (
        <p className="text-sm font-bold text-rose-500">
          Game Over! Final Score: {score} pts (Level {level})
        </p>
      )}

      {/* Mobile / Touch D-Pad */}
      <div className="grid grid-cols-3 gap-2 w-40 pt-1 touch-manipulation select-none">
        <div />
        <button
          onClick={() => changeDirection({ x: 0, y: -1 })}
          className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold text-slate-800 dark:text-white active:scale-95 touch-manipulation"
        >
          ▲
        </button>
        <div />
        <button
          onClick={() => changeDirection({ x: -1, y: 0 })}
          className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold text-slate-800 dark:text-white active:scale-95 touch-manipulation"
        >
          ◀
        </button>
        <button
          onClick={() => changeDirection({ x: 0, y: 1 })}
          className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold text-slate-800 dark:text-white active:scale-95 touch-manipulation"
        >
          ▼
        </button>
        <button
          onClick={() => changeDirection({ x: 1, y: 0 })}
          className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold text-slate-800 dark:text-white active:scale-95 touch-manipulation"
        >
          ▶
        </button>
      </div>
    </div>
  );
}

export default SnakeGame;
