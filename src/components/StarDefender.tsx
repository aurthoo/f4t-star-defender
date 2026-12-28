import { useEffect, useRef, useState } from "react";
import { useGameStore } from "../store/gameStore";
import {
  ENEMY_COLORS,
  HEIGHT,
  SHIP_HEIGHT,
  SHIP_WIDTH,
  WIDTH,
  createGameState,
  medalFor,
  startGame,
  updateGame,
  type GameEvent,
  type GameInput,
  type GameState,
} from "../utils/starDefender";

type Overlay = "ready" | "over";

interface Hud {
  score: number;
  wave: number;
  lives: number;
}

export default function StarDefender() {
  const [initialWorld] = useState(createGameState);
  const worldRef = useRef<GameState>(initialWorld);
  const inputRef = useRef<GameInput>({
    left: false,
    right: false,
    pointerX: null,
  });
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<AudioContext | null>(null);

  const best = useGameStore((s) => s.best);
  const muted = useGameStore((s) => s.muted);
  const setBest = useGameStore((s) => s.setBest);
  const toggleMuted = useGameStore((s) => s.toggleMuted);

  const [hud, setHud] = useState<Hud>(() => ({
    score: initialWorld.score,
    wave: initialWorld.wave,
    lives: initialWorld.lives,
  }));
  const [overlay, setOverlay] = useState<Overlay | null>("ready");
  const [finalScore, setFinalScore] = useState(0);
  const [isRecord, setIsRecord] = useState(false);
  const [medal, setMedal] = useState("🛸");
  const [shareLabel, setShareLabel] = useState("SHARE SCORE");

  const bestRef = useRef(best);
  const mutedRef = useRef(muted);
  const phaseRef = useRef<GameState["phase"]>(initialWorld.phase);

  useEffect(() => {
    bestRef.current = best;
  }, [best]);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const fitDPR = () => {
      const dpr = window.devicePixelRatio || 1;
      canvas.width = WIDTH * dpr;
      canvas.height = HEIGHT * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    fitDPR();
    window.addEventListener("resize", fitDPR);

    const beep = (
      freq: number,
      dur: number,
      type: OscillatorType = "sine",
      vol = 0.12,
    ) => {
      if (mutedRef.current) return;
      try {
        const AudioCtor =
          window.AudioContext ??
          (
            window as unknown as {
              webkitAudioContext?: typeof AudioContext;
            }
          ).webkitAudioContext;
        if (!AudioCtor) return;
        const ac = audioRef.current ?? (audioRef.current = new AudioCtor());
        if (ac.state === "suspended") void ac.resume();
        const oscillator = ac.createOscillator();
        const gain = ac.createGain();
        oscillator.type = type;
        oscillator.frequency.value = freq;
        gain.gain.setValueAtTime(vol, ac.currentTime);
        gain.gain.exponentialRampToValueAtTime(
          0.001,
          ac.currentTime + dur,
        );
        oscillator.connect(gain);
        gain.connect(ac.destination);
        oscillator.start();
        oscillator.stop(ac.currentTime + dur);
      } catch {
        // Audio is optional; ignore unsupported browsers.
      }
    };

    const sfx = {
      shoot: () => beep(920, 0.03, "square", 0.035),
      kill: () => {
        beep(300, 0.1, "sawtooth", 0.08);
        setTimeout(() => beep(180, 0.12, "sawtooth", 0.06), 60);
      },
      hit: () => beep(150, 0.3, "sawtooth", 0.14),
      wave: () => {
        [523, 698, 880].forEach((freq, index) =>
          setTimeout(() => beep(freq, 0.14, "sine", 0.09), index * 110),
        );
      },
      over: () => {
        beep(240, 0.3, "sawtooth", 0.14);
        setTimeout(() => beep(140, 0.5, "sawtooth", 0.12), 180);
      },
    };

    const playEvents = (events: GameEvent[]) => {
      for (const event of events) {
        if (event.type === "shoot") sfx.shoot();
        else if (event.type === "kill") sfx.kill();
        else if (event.type === "hit") sfx.hit();
        else if (event.type === "wave") sfx.wave();
        else if (event.type === "over") sfx.over();
      }
    };

    const syncHud = (next: GameState) => {
      setHud((previous) => {
        if (
          previous.score === next.score &&
          previous.wave === next.wave &&
          previous.lives === next.lives
        ) {
          return previous;
        }
        return {
          score: next.score,
          wave: next.wave,
          lives: Math.max(0, next.lives),
        };
      });
    };

    const drawShip = (ship: { x: number; y: number }) => {
      ctx.save();
      ctx.translate(ship.x, ship.y);

      const flame = 6 + Math.sin(performance.now() / 60) * 3;
      const flameGradient = ctx.createLinearGradient(
        0,
        SHIP_HEIGHT / 2,
        0,
        SHIP_HEIGHT / 2 + flame,
      );
      flameGradient.addColorStop(0, "#ffd76e");
      flameGradient.addColorStop(1, "rgba(229,72,77,0)");
      ctx.fillStyle = flameGradient;
      ctx.beginPath();
      ctx.moveTo(-6, SHIP_HEIGHT / 2 - 4);
      ctx.lineTo(6, SHIP_HEIGHT / 2 - 4);
      ctx.lineTo(0, SHIP_HEIGHT / 2 + flame);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "#e8eef5";
      ctx.beginPath();
      ctx.moveTo(0, -SHIP_HEIGHT / 2);
      ctx.lineTo(SHIP_WIDTH / 2, SHIP_HEIGHT / 3);
      ctx.lineTo(SHIP_WIDTH / 4, SHIP_HEIGHT / 2 - 2);
      ctx.lineTo(-SHIP_WIDTH / 4, SHIP_HEIGHT / 2 - 2);
      ctx.lineTo(-SHIP_WIDTH / 2, SHIP_HEIGHT / 3);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "#4db6ac";
      ctx.beginPath();
      ctx.ellipse(0, -2, 5, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#ff9f1c";
      ctx.fillRect(-SHIP_WIDTH / 2 + 2, SHIP_HEIGHT / 4, 6, 4);
      ctx.fillRect(SHIP_WIDTH / 2 - 8, SHIP_HEIGHT / 4, 6, 4);

      ctx.restore();
    };

    const draw = () => {
      const s = worldRef.current;
      ctx.save();
      if (s.shake > 0) {
        ctx.translate(
          (Math.random() - 0.5) * s.shake,
          (Math.random() - 0.5) * s.shake,
        );
      }

      const bg = ctx.createLinearGradient(0, 0, 0, HEIGHT);
      bg.addColorStop(0, "#070d1a");
      bg.addColorStop(1, "#111f36");
      ctx.fillStyle = bg;
      ctx.fillRect(-20, -20, WIDTH + 40, HEIGHT + 40);

      for (const star of s.stars) {
        ctx.fillStyle = `rgba(255,255,255,${0.25 + star.r * 0.4})`;
        ctx.beginPath();
        ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
        ctx.fill();
      }

      for (const enemy of s.enemies) {
        if (!enemy.alive) continue;
        const color = ENEMY_COLORS[enemy.row % ENEMY_COLORS.length];
        ctx.save();
        ctx.translate(enemy.x, enemy.y);
        ctx.fillStyle = color;

        ctx.beginPath();
        ctx.moveTo(-enemy.w / 2, -enemy.h / 3);
        ctx.lineTo(enemy.w / 2, -enemy.h / 3);
        ctx.lineTo(enemy.w / 2.6, enemy.h / 2);
        ctx.lineTo(-enemy.w / 2.6, enemy.h / 2);
        ctx.closePath();
        ctx.fill();

        ctx.beginPath();
        ctx.arc(0, -enemy.h / 3, enemy.w / 3.4, Math.PI, 0);
        ctx.fill();

        ctx.fillStyle = "rgba(10,18,30,.75)";
        ctx.beginPath();
        ctx.arc(0, -enemy.h / 3 + 1, enemy.w / 6, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = color;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-enemy.w / 4, -enemy.h / 2.2);
        ctx.lineTo(-enemy.w / 3.4, -enemy.h / 1.5);
        ctx.moveTo(enemy.w / 4, -enemy.h / 2.2);
        ctx.lineTo(enemy.w / 3.4, -enemy.h / 1.5);
        ctx.stroke();
        ctx.restore();
      }

      ctx.fillStyle = "#ffd76e";
      for (const bullet of s.bullets) {
        ctx.save();
        ctx.shadowColor = "#ffd76e";
        ctx.shadowBlur = 8;
        ctx.fillRect(bullet.x - 1.5, bullet.y - 9, 3, 12);
        ctx.restore();
      }

      ctx.fillStyle = "#ff6b6b";
      for (const bullet of s.enemyBullets) {
        ctx.save();
        ctx.shadowColor = "#ff6b6b";
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(bullet.x, bullet.y, 3.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (s.phase === "playing" || s.phase === "ready") {
        drawShip(s.ship);
      }

      for (const particle of s.particles) {
        ctx.globalAlpha = Math.max(0, particle.life);
        ctx.fillStyle = particle.color;
        ctx.fillRect(particle.x, particle.y, particle.size, particle.size);
        ctx.globalAlpha = 1;
      }

      if (s.flash > 0) {
        ctx.fillStyle = `rgba(229,72,77,${s.flash * 0.28})`;
        ctx.fillRect(-20, -20, WIDTH + 40, HEIGHT + 40);
      }

      if (s.waveT > 0) {
        ctx.globalAlpha = Math.min(1, s.waveT / 40);
        ctx.fillStyle = "#fff";
        ctx.font = '800 30px -apple-system, "Segoe UI", sans-serif';
        ctx.textAlign = "center";
        ctx.fillText(`WAVE ${s.wave}`, WIDTH / 2, HEIGHT / 2);
        ctx.globalAlpha = 1;
      }

      ctx.restore();
    };

    const onVisibility = () => {
      last = performance.now();
    };

    let raf = 0;
    let last = performance.now();

    const loop = (time: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min((time - last) / 16.666, 2.5);
      last = time;

      const result = updateGame(
        worldRef.current,
        dt,
        inputRef.current,
        bestRef.current,
      );
      worldRef.current = result.state;
      playEvents(result.events);
      syncHud(result.state);
      draw();

      if (result.state.phase !== phaseRef.current) {
        phaseRef.current = result.state.phase;
        if (result.state.phase === "playing") {
          setOverlay(null);
        } else if (result.state.phase === "over") {
          setFinalScore(result.state.score);
          setIsRecord(result.state.isRecord);
          setMedal(medalFor(result.state.score));
          setOverlay("over");
          if (result.state.isRecord) setBest(result.state.score);
        }
      }
    };

    const pointerTo = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      inputRef.current.pointerX =
        ((event.clientX - rect.left) / rect.width) * WIDTH;
    };

    const onPointerMove = (event: PointerEvent) => {
      if (worldRef.current.phase !== "playing") return;
      pointerTo(event);
    };

    const onPointerDown = (event: PointerEvent) => {
      if (
        event.target instanceof HTMLElement &&
        event.target.closest("button")
      ) {
        return;
      }
      if (
        worldRef.current.phase === "ready" ||
        worldRef.current.phase === "over"
      ) {
        worldRef.current = startGame(worldRef.current);
        inputRef.current = { left: false, right: false, pointerX: null };
        return;
      }
      pointerTo(event);
    };

    const onPointerUp = (event: PointerEvent) => {
      if (event.pointerType === "touch") {
        inputRef.current.pointerX = null;
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === "ArrowLeft" || event.code === "KeyA") {
        inputRef.current.left = true;
        event.preventDefault();
      } else if (event.code === "ArrowRight" || event.code === "KeyD") {
        inputRef.current.right = true;
        event.preventDefault();
      } else if (event.code === "Space") {
        event.preventDefault();
        if (
          worldRef.current.phase === "ready" ||
          worldRef.current.phase === "over"
        ) {
          worldRef.current = startGame(worldRef.current);
          inputRef.current = { left: false, right: false, pointerX: null };
        }
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === "ArrowLeft" || event.code === "KeyA") {
        inputRef.current.left = false;
      }
      if (event.code === "ArrowRight" || event.code === "KeyD") {
        inputRef.current.right = false;
      }
    };

    wrap.addEventListener("pointermove", onPointerMove);
    wrap.addEventListener("pointerdown", onPointerDown);
    wrap.addEventListener("pointerup", onPointerUp);
    wrap.addEventListener("pointercancel", onPointerUp);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    document.addEventListener("visibilitychange", onVisibility);

    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", fitDPR);
      wrap.removeEventListener("pointermove", onPointerMove);
      wrap.removeEventListener("pointerdown", onPointerDown);
      wrap.removeEventListener("pointerup", onPointerUp);
      wrap.removeEventListener("pointercancel", onPointerUp);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [setBest]);

  const begin = () => {
    worldRef.current = startGame(worldRef.current);
    inputRef.current = { left: false, right: false, pointerX: null };
  };

  const fallbackCopy = (text: string, done: () => void) => {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    try {
      document.execCommand("copy");
      done();
    } catch {
      // Clipboard unavailable; leave the label unchanged.
    }
    document.body.removeChild(textarea);
  };

  const shareScore = async () => {
    const text = `Star Defender — ${finalScore} points (wave ${hud.wave})\n${window.location.href}`;
    const done = () => {
      setShareLabel("Copied!");
      window.setTimeout(() => setShareLabel("SHARE SCORE"), 1500);
    };

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        fallbackCopy(text, done);
      }
    } catch {
      fallbackCopy(text, done);
    }
  };

  return (
    <div className="wrap" id="wrap" ref={wrapRef}>
      <canvas ref={canvasRef} width={WIDTH} height={HEIGHT} />

      <div className="hud">
        <div className="hud-item">
          <small>SCORE</small>
          {hud.score}
        </div>
        <div className="hud-item">
          <small>WAVE</small>
          {hud.wave}
        </div>
        <div className="hud-item">
          <small>LIVES</small>
          {"❤".repeat(Math.max(0, hud.lives))}
        </div>
      </div>

      <button
        id="mute-btn"
        type="button"
        onClick={toggleMuted}
        aria-label="Toggle sound"
      >
        {muted ? "🔇" : "🔊"}
      </button>

      <div className={overlay === "ready" ? "overlay" : "overlay hidden"}>
        <div className="icon-big">🚀</div>
        <div className="title">
          <span>STAR DEFENDER</span>
          <span className="sub">SURVIVE THE WAVES</span>
        </div>
        <div className="tip">
          Move with <b>mouse</b> / <b>touch</b> / <b>← →</b>
          <br />
          Your ship <b>fires automatically</b> — just dodge and aim by moving
        </div>
        <div className="best">
          {best > 0 ? `Best: ${best}` : "First time!"}
        </div>
        <div className="btn-row">
          <button className="btn-primary" type="button" onClick={begin}>
            START
          </button>
        </div>
      </div>

      <div className={overlay === "over" ? "overlay" : "overlay hidden"}>
        <div className="medal">{medal}</div>
        <div className="score-final">
          {finalScore}
          <small>FINAL SCORE</small>
        </div>
        {isRecord && <div className="new-record">🏆 NEW RECORD!</div>}
        <div className="best">Best: {best}</div>
        <div className="btn-row">
          <button className="btn-primary" type="button" onClick={begin}>
            PLAY AGAIN
          </button>
          <button className="btn-ghost" type="button" onClick={shareScore}>
            {shareLabel}
          </button>
        </div>
      </div>
    </div>
  );
}