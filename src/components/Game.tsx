/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useRef } from "react";
import { useGameStore } from "../store/gameStore";
import { useFree4TalkStore } from "../store/free4talkStore";
import {
  W,
  H,
  PW,
  PH,
  GameState,
  GRAVITY,
  JUMP_V,
  SPRING_V,
  MOVE_ACC,
  MAX_VX,
  createWorld,
  fillPlatforms,
  meters,
  medalFor,
  rand,
  type GameWorld,
} from "../utils/game";

export default function Game() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef<GameState>(GameState.READY);
  const worldRef = useRef<GameWorld>(createWorld());
  const inputsRef = useRef({
    left: false,
    right: false,
    touchX: null as number | null,
  });
  const bestRef = useRef(0);
  const mutedRef = useRef(false);

  const best = useGameStore((s) => s.best);
  const muted = useGameStore((s) => s.muted);
  const setBest = useGameStore((s) => s.setBest);
  const toggleMuted = useGameStore((s) => s.toggleMuted);

  const { myBestHeight, setMyBestHeight } = useFree4TalkStore();

  useEffect(() => {
    bestRef.current = best;
  }, [best]);
  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);
  useEffect(() => {
    // Sync local best height from Free4Talk store
    if (myBestHeight > 0) bestRef.current = myBestHeight;
  }, [myBestHeight]);
  useEffect(() => {
    // Update Free4Talk store with game best when it changes
    setMyBestHeight(bestRef.current);
  }, [bestRef.current]);

  useEffect(() => {
    const canvas = canvasRef.current!;
    const ctx = canvas.getContext("2d")!;
    const fitDPR = () => {
      const dpr = window.devicePixelRatio || 1;
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    fitDPR();
    window.addEventListener("resize", fitDPR);

    // roundRect polyfill
    if (!ctx.roundRect) {
      (CanvasRenderingContext2D.prototype as any).roundRect = function (
        x: number,
        y: number,
        w: number,
        h: number,
        r: number,
      ) {
        r = Math.min(r, w / 2, h / 2);
        this.moveTo(x + r, y);
        this.arcTo(x + w, y, x + w, y + h, r);
        this.arcTo(x + w, y + h, x, y + h, r);
        this.arcTo(x, y + h, x, y, r);
        this.arcTo(x, y, x + w, y, r);
        this.closePath();
        return this;
      };
    }

    const beep = (
      freq: number,
      dur: number,
      type: OscillatorType = "sine",
      vol = 0.12,
    ) => {
      if (mutedRef.current) return;
      try {
        const AC = window.AudioContext || (window as any).webkitAudioContext;
        const ac = (window as any).__ac || ((window as any).__ac = new AC());
        if (ac.state === "suspended") ac.resume();
        const o = ac.createOscillator(),
          g = ac.createGain();
        o.type = type;
        o.frequency.value = freq;
        g.gain.setValueAtTime(vol, ac.currentTime);
        g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
        o.connect(g);
        g.connect(ac.destination);
        o.start();
        o.stop(ac.currentTime + dur);
      } catch {
        console.warn("Web Audio API not supported, sound disabled");
      }
    };
    const sfx = {
      bounce: () => beep(520, 0.06, "sine", 0.06),
      spring: () => {
        beep(880, 0.14, "square", 0.09);
        setTimeout(() => beep(1320, 0.12, "square", 0.06), 80);
      },
      crack: () => beep(220, 0.1, "sawtooth", 0.07),
      record: () => {
        [784, 988, 1175].forEach((f, i) =>
          setTimeout(() => beep(f, 0.12, "sine", 0.08), i * 90),
        );
      },
      dead: () => {
        beep(180, 0.3, "sawtooth", 0.13);
        setTimeout(() => beep(110, 0.4, "sawtooth", 0.12), 150);
      },
    };

    const hudHeight = document.getElementById("hud-height");
    const hudBest = document.getElementById("hud-best");
    const startOverlay = document.getElementById("start-overlay");
    const overOverlay = document.getElementById("over-overlay");
    const finalHeight = document.getElementById("final-height");
    const newRecord = document.getElementById("new-record");
    const medal = document.getElementById("medal");
    const startBest = document.getElementById("start-best");
    const overBest = document.getElementById("over-best");
    const muteBtn = document.getElementById("mute-btn");

    const updateHud = () => {
      const w = worldRef.current;
      if (hudHeight) hudHeight.textContent = String(meters(w.maxHeight));
      if (hudBest)
        hudBest.textContent = String(Math.floor(bestRef.current / 10));
    };
    const refreshBest = () => {
      if (startBest)
        startBest.textContent =
          bestRef.current > 0
            ? `Best: ${Math.floor(bestRef.current / 10)} m`
            : "First time!";
      if (overBest)
        overBest.textContent = `Best: ${Math.floor(bestRef.current / 10)} m`;
    };
    refreshBest();

    const reset = () => {
      const w = createWorld();
      worldRef.current = w;
      stateRef.current = GameState.READY;
      inputsRef.current = { left: false, right: false, touchX: null };
      updateHud();
    };

    const startGame = () => {
      reset();
      stateRef.current = GameState.PLAYING;
      startOverlay?.classList.add("hidden");
    };
    const retry = () => {
      reset();
      stateRef.current = GameState.PLAYING;
      overOverlay?.classList.add("hidden");
    };

    const die = () => {
      stateRef.current = GameState.DYING;
      sfx.dead();
    };
    const gameOver = () => {
      stateRef.current = GameState.OVER;
      const w = worldRef.current;
      const isRecord = w.maxHeight > bestRef.current;
      if (isRecord) {
        bestRef.current = w.maxHeight;
        setBest(w.maxHeight);
      }
      if (finalHeight) finalHeight.textContent = String(meters(w.maxHeight));
      newRecord?.classList.toggle("hidden", !isRecord);
      refreshBest();
      if (medal) medal.textContent = medalFor(meters(w.maxHeight));
      overOverlay?.classList.remove("hidden");
    };

    // input
    const onKey = (e: KeyboardEvent, down: boolean) => {
      if (e.code === "ArrowLeft" || e.code === "KeyA") {
        inputsRef.current.left = down;
        e.preventDefault();
      }
      if (e.code === "ArrowRight" || e.code === "KeyD") {
        inputsRef.current.right = down;
        e.preventDefault();
      }
    };
    const kd = (e: KeyboardEvent) => onKey(e, true);
    const ku = (e: KeyboardEvent) => onKey(e, false);
    window.addEventListener("keydown", kd);
    window.addEventListener("keyup", ku);
    // Multiplayer: send message when Enter pressed during gameplay
    const free4Talk = window.Free4Talk();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Enter" && stateRef.current === GameState.PLAYING) {
        e.preventDefault();
        const msg = `height:${meters(worldRef.current.maxHeight)}`;
        free4Talk.sendMessage("room", msg, { protocol: "TCP" });
      }
    };
    window.addEventListener("keydown", onKeyDown);

    const pointerX = (e: any) => {
      const rect = canvas.getBoundingClientRect();
      const cx = e.touches ? e.touches[0].clientX : e.clientX;
      return ((cx - rect.left) / rect.width) * W;
    };
    const onMove = (e: any) => {
      const st = stateRef.current;
      if (st !== GameState.PLAYING && st !== GameState.READY) return;
      inputsRef.current.touchX = pointerX(e);
      if (e.cancelable) e.preventDefault();
    };
    const wrap = wrapRef.current!;
    wrap.addEventListener("touchstart", onMove, { passive: false });
    wrap.addEventListener("touchmove", onMove, { passive: false });
    wrap.addEventListener("touchend", () => {
      inputsRef.current.touchX = null;
    });
    wrap.addEventListener("mousemove", (e) => {
      if (stateRef.current === GameState.PLAYING)
        inputsRef.current.touchX = pointerX(e);
    });
    wrap.addEventListener("mouseleave", () => {
      inputsRef.current.touchX = null;
    });
    wrap.addEventListener("pointerdown", () => {
      if (stateRef.current === GameState.READY) startGame();
      else if (stateRef.current === GameState.OVER) retry();
    });

    const btnStart = document.getElementById("btn-start");
    const btnRetry = document.getElementById("btn-retry");
    const btnShare = document.getElementById("btn-share");
    btnStart?.addEventListener("click", startGame);
    btnRetry?.addEventListener("click", retry);
    btnShare?.addEventListener("click", () => {
      const m = meters(worldRef.current.maxHeight);
      const full = `Ant Jump — ${m} m`;
      const done = () => {
        if (btnShare) {
          btnShare.textContent = "Copied!";
          setTimeout(() => {
            btnShare.textContent = "Share score";
          }, 1500);
        }
      };
      if (navigator.clipboard?.writeText)
        navigator.clipboard.writeText(full).then(done, () => {});
      else done();
    });

    muteBtn?.addEventListener("click", (e) => {
      e.stopPropagation();
      toggleMuted();
      if (muteBtn) muteBtn.textContent = mutedRef.current ? "🔇" : "🔊";
    });

    // update
    const update = (dt: number) => {
      const w = worldRef.current;
      w.frames++;
      const st = stateRef.current;
      if (st === GameState.READY) {
        w.ant.y = Math.sin(w.frames / 24) * 6;
        return;
      }

      if (st === GameState.PLAYING || st === GameState.DYING) {
        if (st === GameState.PLAYING) {
          const inp = inputsRef.current;
          if (inp.left) w.ant.vx -= MOVE_ACC * dt;
          if (inp.right) w.ant.vx += MOVE_ACC * dt;
          if (inp.touchX !== null) {
            const diff = inp.touchX - w.ant.x;
            if (Math.abs(diff) > 12)
              w.ant.vx += Math.sign(diff) * MOVE_ACC * 0.9 * dt;
          }
          if (w.ant.vx > 0) w.ant.facing = 1;
          else if (w.ant.vx < 0) w.ant.facing = -1;
          w.ant.vx *= Math.pow(0.92, dt);
          w.ant.vx = Math.max(-MAX_VX, Math.min(MAX_VX, w.ant.vx));
        }
        w.ant.x += w.ant.vx * dt;
        if (w.ant.x < -14) w.ant.x = W + 14;
        if (w.ant.x > W + 14) w.ant.x = -14;
        w.ant.vy += GRAVITY * dt;
        w.ant.y += w.ant.vy * dt;
        w.ant.squash +=
          ((w.ant.vy < 0 ? 1.12 : 0.9) - w.ant.squash) * Math.min(1, 0.14 * dt);

        if (w.ant.vy > 0) {
          for (let i = 0; i < w.platforms.length; i++) {
            const p = w.platforms[i];
            if (p.dead) continue;
            const withinX = w.ant.x > p.x - 8 && w.ant.x < p.x + PW + 8;
            const crossed =
              w.ant.y + 12 >= p.y &&
              w.ant.y + 12 <= p.y + PH + 14 &&
              w.ant.y + 12 - w.ant.vy * dt <= p.y + 4;
            if (withinX && crossed) {
              if (p.type === "fragile") {
                p.dead = true;
                sfx.crack();
                for (let k = 0; k < 8; k++)
                  w.particles.push({
                    x: p.x + Math.random() * PW,
                    y: p.y,
                    vx: rand(-1.5, 1.5),
                    vy: rand(0.5, 2.5),
                    life: 1,
                    color: "#8a6d3b",
                    size: 3,
                  });
                break;
              }
              w.ant.y = p.y - 12;
              if (p.type === "spring") {
                w.ant.vy = SPRING_V;
                p.springT = 1;
                sfx.spring();
                for (let s = 0; s < 6; s++)
                  w.particles.push({
                    x: p.x + PW / 2,
                    y: p.y,
                    vx: rand(-1, 1),
                    vy: rand(-3, -1),
                    life: 1,
                    color: "#ffd76e",
                    size: 3,
                  });
              } else {
                w.ant.vy = JUMP_V;
                sfx.bounce();
              }
              w.ant.squash = 0.82;
              break;
            }
          }
        }
        if (w.ant.y < w.camera.y + H * 0.42)
          w.camera.target = w.ant.y - H * 0.42;
        w.camera.y += (w.camera.target - w.camera.y) * Math.min(1, 0.12 * dt);
        w.maxHeight = Math.max(w.maxHeight, -w.ant.y);
        fillPlatforms(w.platforms, w.camera.y - H - 200, w.maxHeight);
        w.platforms = w.platforms.filter((p) => p.y < w.camera.y + H + 240);
        for (let m = 0; m < w.platforms.length; m++) {
          const mp = w.platforms[m];
          if (mp.type === "moving" && !mp.dead) {
            mp.x += mp.vx * dt;
            if (mp.x < 6) {
              mp.x = 6;
              mp.vx = -mp.vx;
            }
            if (mp.x + PW > W - 6) {
              mp.x = W - 6 - PW;
              mp.vx = -mp.vx;
            }
          }
          if (mp.springT > 0) mp.springT = Math.max(0, mp.springT - 0.08 * dt);
        }
        if (w.ant.y - w.camera.y > H + 30 && st === GameState.PLAYING) die();
      }
      if (stateRef.current === GameState.DYING) {
        if (worldRef.current.ant.y - worldRef.current.camera.y > H + 200)
          gameOver();
      }
      const w2 = worldRef.current;
      if (
        stateRef.current === GameState.PLAYING &&
        !w2.recordShown &&
        bestRef.current > 0 &&
        w2.maxHeight > bestRef.current
      ) {
        w2.recordShown = true;
        sfx.record();
      }
      for (let j = w2.particles.length - 1; j >= 0; j--) {
        const pt = w2.particles[j];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += 0.12 * dt;
        pt.life -= 0.03 * dt;
        if (pt.life <= 0) w2.particles.splice(j, 1);
      }
      updateHud();
    };

    const drawBackground = () => {
      const w = worldRef.current;
      const t = Math.min(1, w.maxHeight / 3000);
      const sky = ctx.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(
        0,
        `hsl(${205 - t * 25}, ${72 - t * 20}%, ${72 - t * 26}%)`,
      );
      sky.addColorStop(
        1,
        `hsl(${195 - t * 30}, ${58 - t * 18}%, ${88 - t * 34}%)`,
      );
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = "rgba(255,255,255,.28)";
      for (let i = 0; i < 26; i++) {
        const px = (i * 173) % W;
        let py = (i * 97 - w.camera.y * 0.35) % (H + 40);
        if (py < 0) py += H + 40;
        ctx.beginPath();
        ctx.arc(px, py, 1.6 + (i % 3) * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "rgba(255,255,255,.5)";
      for (let c = 0; c < 3; c++) {
        const cx = ((c * 190 + w.frames * 0.15) % (W + 160)) - 80;
        let cy = (c * 260 - w.camera.y * 0.5) % (H + 200);
        if (cy < 0) cy += H + 200;
        ctx.beginPath();
        ctx.ellipse(cx, cy, 40, 15, 0, 0, Math.PI * 2);
        ctx.ellipse(cx - 26, cy + 5, 24, 11, 0, 0, Math.PI * 2);
        ctx.ellipse(cx + 28, cy + 4, 26, 12, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    const drawPlatforms = () => {
      const w = worldRef.current;
      for (const p of w.platforms) {
        if (p.dead) continue;
        const sy = p.y - w.camera.y;
        if (sy < -40 || sy > H + 40) continue;
        let base = "#7cb342",
          top = "#aed581";
        if (p.type === "moving") {
          base = "#4db6ac";
          top = "#80cbc4";
        }
        if (p.type === "fragile") {
          base = "#c9a86a";
          top = "#e0c894";
        }
        if (p.type === "spring") {
          base = "#8d6e63";
          top = "#bcaaa4";
        }
        if (p.type === "spring") {
          const coil = 6 + (1 - p.springT) * 4;
          ctx.strokeStyle = "#ffd76e";
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(p.x + PW / 2 - 8, sy);
          ctx.lineTo(p.x + PW / 2 + 8, sy - coil);
          ctx.stroke();
        }
        ctx.fillStyle = base;
        ctx.beginPath();
        (ctx as any).roundRect(p.x, sy, PW, PH, 7);
        ctx.fill();
        ctx.fillStyle = top;
        ctx.beginPath();
        (ctx as any).roundRect(p.x + 3, sy + 2, PW - 6, 4, 2);
        ctx.fill();
        if (p.type === "fragile") {
          ctx.strokeStyle = "rgba(90,60,20,.75)";
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(p.x + PW * 0.3, sy + 2);
          ctx.lineTo(p.x + PW * 0.4, sy + PH - 2);
          ctx.moveTo(p.x + PW * 0.66, sy + 3);
          ctx.lineTo(p.x + PW * 0.58, sy + PH - 2);
          ctx.stroke();
        }
        if (p.type === "moving") {
          ctx.fillStyle = "rgba(255,255,255,.7)";
          ctx.font = "9px sans-serif";
          ctx.textAlign = "center";
          ctx.fillText("◀ ▶", p.x + PW / 2, sy + 11);
        }
      }
    };

    const drawAnt = () => {
      const w = worldRef.current;
      const sy = w.ant.y - w.camera.y;
      ctx.save();
      ctx.translate(w.ant.x, sy);
      ctx.scale(2 - w.ant.squash, w.ant.squash);
      ctx.scale(w.ant.facing, 1);
      const rotating =
        stateRef.current === GameState.PLAYING && Math.abs(w.ant.vx) > 2.4;
      if (rotating) ctx.rotate(Math.sin(w.frames / 4) * 0.12);
      ctx.strokeStyle = "#3a2a1e";
      ctx.lineWidth = 1.8;
      const wob = Math.sin(w.frames / 3) * 1.6;
      ctx.beginPath();
      ctx.moveTo(2, 5);
      ctx.lineTo(7, 9 + wob);
      ctx.moveTo(-2, 6);
      ctx.lineTo(-3, 10 - wob);
      ctx.moveTo(-6, 6);
      ctx.lineTo(-10, 9 + wob);
      ctx.stroke();
      ctx.fillStyle = "#5c4228";
      ctx.beginPath();
      ctx.ellipse(-8, 1, 8, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#3a2a1e";
      ctx.lineWidth = 1.8;
      for (let s = -1; s <= 1; s++) {
        ctx.beginPath();
        ctx.moveTo(-8 + s * 3.6, -5);
        ctx.lineTo(-8 + s * 3.6, 7);
        ctx.stroke();
      }
      ctx.fillStyle = "#4a3524";
      ctx.beginPath();
      ctx.ellipse(3, 0, 6, 5.4, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#3a2a1e";
      ctx.beginPath();
      ctx.arc(11, -1, 5.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(13, -6);
      ctx.quadraticCurveTo(17, -12, 21, -10);
      ctx.moveTo(11, -7);
      ctx.quadraticCurveTo(12, -14, 16, -15);
      ctx.stroke();
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(13, -2, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#111";
      ctx.beginPath();
      ctx.arc(13.8, -2, 1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const draw = () => {
      const w = worldRef.current;
      drawBackground();
      drawPlatforms();
      for (const pt of w.particles) {
        ctx.globalAlpha = Math.max(0, pt.life);
        ctx.fillStyle = pt.color;
        ctx.fillRect(pt.x, pt.y - w.camera.y, pt.size, pt.size);
      }
      ctx.globalAlpha = 1;
      drawAnt();
      if (bestRef.current > 0 && stateRef.current === GameState.PLAYING) {
        const by = -bestRef.current - w.camera.y;
        if (by > -20 && by < H + 20) {
          ctx.strokeStyle = "rgba(255,215,110,.7)";
          ctx.setLineDash([7, 6]);
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(0, by);
          ctx.lineTo(W, by);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = "#ffd76e";
          ctx.font = "700 11px -apple-system, sans-serif";
          ctx.textAlign = "left";
          ctx.fillText(`Best ${Math.floor(bestRef.current / 10)} m`, 8, by - 5);
        }
      }
    };

    let last = performance.now();
    let raf = 0;
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min((t - last) / 16.666, 2.5);
      last = t;
      try {
        update(dt);
        draw();
      } catch (e) {
        console.error(e);
      }
    };
    reset();
    raf = requestAnimationFrame(loop);
    document.addEventListener("visibilitychange", () => {
      last = performance.now();
    });

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", fitDPR);
      window.removeEventListener("keydown", kd);
      window.removeEventListener("keyup", ku);
    };
  }, [setBest, toggleMuted]);

  return (
    <div
      className="wrap"
      id="wrap"
      ref={wrapRef}
      style={{
        width: "min(520px, 100%, max(200px, calc((100svh - 32px) * .656)))",
      }}
    >
      <canvas ref={canvasRef} width={W} height={H} />
      <div className="hud">
        <div className="hud-item">
          <small>HEIGHT</small>
          <span id="hud-height">0</span> m
        </div>
        <div className="hud-item accent">
          <small>BEST</small>
          <span id="hud-best">0</span> m
        </div>
      </div>
      <button id="mute-btn" title="Toggle sound" onClick={() => {}}>
        {muted ? "🔇" : "🔊"}
      </button>
      <div className="overlay" id="start-overlay">
        <div className="icon-big">🐜</div>
        <div className="title">
          <span>ANT JUMP</span>
          <span className="sub">CLIMB AS HIGH AS YOU CAN</span>
        </div>
        <div className="tip">
          The ant bounces <b>automatically</b>.<br />
          Steer with <b>← →</b> / <b>A D</b>, or <b>touch</b> the left/right
          side
          <br />
          Hold both to slow down. Wrap around the edges!
        </div>
        <div className="best" id="start-best"></div>
        <div className="btn-row">
          <button className="btn-primary" id="btn-start">
            START
          </button>
        </div>
      </div>
      <div className="overlay hidden" id="over-overlay">
        <div className="medal" id="medal">
          🐛
        </div>
        <div className="score-final">
          <span id="final-height">0</span> m<small>HEIGHT CLIMBED</small>
        </div>
        <div className="new-record hidden" id="new-record">
          🏆 NEW RECORD!
        </div>
        <div className="best" id="over-best"></div>
        <div className="btn-row">
          <button className="btn-primary" id="btn-retry">
            PLAY AGAIN
          </button>
          <button
            style={{ display: "none" }}
            className="btn-ghost"
            id="btn-share"
          >
            SHARE SCORE
          </button>
        </div>
      </div>
    </div>
  );
}
