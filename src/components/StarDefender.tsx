import { useEffect, useRef, useState } from "react";
import { useGameStore } from "../store/gameStore";
import {
  ENEMY_COLORS,
  HEIGHT,
  SHIP_HEIGHT,
  SHIP_WIDTH,
  WIDTH,
  medalFor,
  type GameInput,
  type Phase,
  type Seat,
  type Ship,
  type WorldState,
} from "../utils/starDefender";
import type { MultiplayerRoom } from "../multiplayer/useMultiplayerRoom";
import { ParticipantProfile } from "./ParticipantProfile";

type Props = { room: MultiplayerRoom };

const SEAT_ACCENT: Record<Seat, string> = {
  "1": "#4db6ac",
  "2": "#ff9f1c",
};

const BULLET_COLOR: Record<Seat, string> = {
  "1": "#ffd76e",
  "2": "#ff9f1c",
};

export default function StarDefender({ room }: Props) {
  const worldRef = useRef<WorldState | null>(null);
  const roomRef = useRef(room);
  const [roundStartBest, setRoundStartBest] = useState(0);
  useEffect(() => {
    roomRef.current = room;
  }, [room]);
  const inputRef = useRef<GameInput>({
    left: false,
    right: false,
    pointerX: null,
  });
  const lastSentRef = useRef(0);
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const mutedRef = useRef(false);
  const prevPhaseRef = useRef<Phase | null>(null);
  const prevStatsRef = useRef({
    wave: 0,
    phase: null as Phase | null,
    livesOne: 3,
    livesTwo: 3,
  });

  const best = useGameStore((s) => s.best);
  const muted = useGameStore((s) => s.muted);
  const setBest = useGameStore((s) => s.setBest);
  const setMuted = useGameStore((s) => s.setMuted);
  const toggleMuted = useGameStore((s) => s.toggleMuted);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    if (room.snapshot) worldRef.current = room.snapshot;
  }, [room.snapshot]);

  useEffect(() => {
    const phase = room.snapshot?.phase ?? null;
    if (phase === "playing" && prevPhaseRef.current !== "playing") {
      setRoundStartBest(best);
    }
    prevPhaseRef.current = phase;
  }, [room.snapshot?.phase, best]);

  const mutedBeforeMinimizeRef = useRef(false);
  const hasMinimizedRef = useRef(false);

  useEffect(() => {
    if (room.displayMode === "MINIMIZED") {
      if (!hasMinimizedRef.current) {
        mutedBeforeMinimizeRef.current = muted;
        hasMinimizedRef.current = true;
        setMuted(true);
      }
      return;
    }
    if (hasMinimizedRef.current) {
      setMuted(mutedBeforeMinimizeRef.current);
      hasMinimizedRef.current = false;
    }
  }, [room.displayMode, muted, setMuted]);

  useEffect(() => {
    const local = room.localSeat
      ? room.snapshot?.players[room.localSeat] ?? null
      : null;
    if (local && local.score > best) setBest(local.score);
  }, [room.snapshot, best, setBest, room.localSeat]);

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

    const drawShip = (ship: Ship, accent: string, time: number) => {
      ctx.save();
      ctx.translate(ship.x, ship.y);

      const flame = 6 + Math.sin(time / 60) * 3;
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

      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.ellipse(0, -2, 5, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = accent;
      ctx.fillRect(-SHIP_WIDTH / 2 + 2, SHIP_HEIGHT / 4, 6, 4);
      ctx.fillRect(SHIP_WIDTH / 2 - 8, SHIP_HEIGHT / 4, 6, 4);

      ctx.restore();
    };

    const draw = (world: WorldState | null, time: number) => {
      ctx.save();

      if (!world) {
        const bg = ctx.createLinearGradient(0, 0, 0, HEIGHT);
        bg.addColorStop(0, "#070d1a");
        bg.addColorStop(1, "#111f36");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, WIDTH, HEIGHT);
        for (let i = 0; i < 60; i += 1) {
          const x = (i * 137.5) % WIDTH;
          const y = (i * 89.3) % HEIGHT;
          ctx.fillStyle = "rgba(255,255,255,0.25)";
          ctx.beginPath();
          ctx.arc(x, y, 1, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
        return;
      }

      if (world.shake > 0) {
        ctx.translate(
          (Math.random() - 0.5) * world.shake,
          (Math.random() - 0.5) * world.shake,
        );
      }

      const bg = ctx.createLinearGradient(0, 0, 0, HEIGHT);
      bg.addColorStop(0, "#070d1a");
      bg.addColorStop(1, "#111f36");
      ctx.fillStyle = bg;
      ctx.fillRect(-20, -20, WIDTH + 40, HEIGHT + 40);

      for (const star of world.stars) {
        ctx.fillStyle = `rgba(255,255,255,${0.25 + star.r * 0.4})`;
        ctx.beginPath();
        ctx.arc(star.x, star.y, star.r, 0, Math.PI * 2);
        ctx.fill();
      }

      for (const enemy of world.enemies) {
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

      for (const bullet of world.bullets) {
        const color = BULLET_COLOR[bullet.owner];
        ctx.save();
        ctx.shadowColor = color;
        ctx.shadowBlur = 8;
        ctx.fillStyle = color;
        ctx.fillRect(bullet.x - 1.5, bullet.y - 9, 3, 12);
        ctx.restore();
      }

      ctx.fillStyle = "#ff6b6b";
      for (const bullet of world.enemyBullets) {
        ctx.save();
        ctx.shadowColor = "#ff6b6b";
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(bullet.x, bullet.y, 3.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      const one = world.players["1"];
      const two = world.players["2"];
      if (one && !one.eliminated) drawShip(one.ship, SEAT_ACCENT["1"], time);
      if (two && !two.eliminated) drawShip(two.ship, SEAT_ACCENT["2"], time);

      for (const particle of world.particles) {
        ctx.globalAlpha = Math.max(0, particle.life);
        ctx.fillStyle = particle.color;
        ctx.fillRect(particle.x, particle.y, particle.size, particle.size);
        ctx.globalAlpha = 1;
      }

      if (world.flash > 0) {
        ctx.fillStyle = `rgba(229,72,77,${world.flash * 0.28})`;
        ctx.fillRect(-20, -20, WIDTH + 40, HEIGHT + 40);
      }

      if (world.waveT > 0) {
        ctx.globalAlpha = Math.min(1, world.waveT / 40);
        ctx.fillStyle = "#fff";
        ctx.font = '800 30px -apple-system, "Segoe UI", sans-serif';
        ctx.textAlign = "center";
        ctx.fillText(`WAVE ${world.wave}`, WIDTH / 2, HEIGHT / 2);
        ctx.globalAlpha = 1;
      }

      ctx.restore();
    };

    const isLocalPlaying = () => {
      const current = roomRef.current;
      return Boolean(
        current.snapshot?.phase === "playing" && current.localSeat,
      );
    };

    const sendInput = () => {
      const current = roomRef.current;
      if (!isLocalPlaying()) return;
      current.sendAction({ type: "INPUT", input: inputRef.current });
      lastSentRef.current = performance.now();
    };

    const pointerTo = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      inputRef.current.pointerX =
        ((event.clientX - rect.left) / rect.width) * WIDTH;
    };

    const isOverlayTarget = (target: EventTarget | null) =>
      target instanceof HTMLElement &&
      Boolean(target.closest("button, .overlay"));

    const onPointerMove = (event: PointerEvent) => {
      if (!isLocalPlaying()) return;
      pointerTo(event);
    };

    const onPointerDown = (event: PointerEvent) => {
      if (isOverlayTarget(event.target)) return;
      if (!isLocalPlaying()) return;
      pointerTo(event);
      sendInput();
    };

    const onPointerUp = (event: PointerEvent) => {
      if (event.pointerType !== "touch") return;
      inputRef.current.pointerX = null;
      if (isLocalPlaying()) sendInput();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.code === "ArrowLeft" || event.code === "KeyA") {
        inputRef.current.left = true;
        event.preventDefault();
        sendInput();
      } else if (event.code === "ArrowRight" || event.code === "KeyD") {
        inputRef.current.right = true;
        event.preventDefault();
        sendInput();
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === "ArrowLeft" || event.code === "KeyA") {
        inputRef.current.left = false;
        sendInput();
      }
      if (event.code === "ArrowRight" || event.code === "KeyD") {
        inputRef.current.right = false;
        sendInput();
      }
    };

    let raf = 0;

    const loop = (time: number) => {
      raf = requestAnimationFrame(loop);

      const world = worldRef.current;
      if (world) {
        if (world.wave > prevStatsRef.current.wave) sfx.wave();
        if (world.phase === "over" && prevStatsRef.current.phase !== "over") {
          sfx.over();
        }
        if (
          (world.players["1"]?.lives ?? 3) < prevStatsRef.current.livesOne ||
          (world.players["2"]?.lives ?? 3) < prevStatsRef.current.livesTwo
        ) {
          sfx.hit();
        }
      }
      prevStatsRef.current = {
        wave: world?.wave ?? 0,
        phase: world?.phase ?? null,
        livesOne: world?.players["1"]?.lives ?? 3,
        livesTwo: world?.players["2"]?.lives ?? 3,
      };

      draw(world, time);

      if (isLocalPlaying()) {
        const now = performance.now();
        if (now - lastSentRef.current >= 33) {
          roomRef.current.sendAction({
            type: "INPUT",
            input: inputRef.current,
          });
          lastSentRef.current = now;
        }
      }
    };

    wrap.addEventListener("pointermove", onPointerMove);
    wrap.addEventListener("pointerdown", onPointerDown);
    wrap.addEventListener("pointerup", onPointerUp);
    wrap.addEventListener("pointercancel", onPointerUp);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);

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
    };
  }, []);

  const snapshot = room.snapshot;
  const phase = snapshot?.phase ?? null;
  const one = snapshot?.players["1"] ?? null;
  const two = snapshot?.players["2"] ?? null;
  const local = room.localSeat
    ? snapshot?.players[room.localSeat] ?? null
    : null;

  const rosterRows = room.roster.map((participant) => {
    const player =
      snapshot?.players["1"]?.id === participant.id
        ? snapshot.players["1"]
        : snapshot?.players["2"]?.id === participant.id
          ? snapshot.players["2"]
          : null;
    return {
      participant,
      player,
      seat: player?.seat ?? null,
    };
  });

  const bothReady = Boolean(one?.ready && two?.ready);
  const openSeat = Boolean(
    snapshot && (!snapshot.players["1"] || !snapshot.players["2"]),
  );
  const canJoin = !room.isOwner && !local && openSeat;
  const missingSeated = [one, two]
    .filter((player): player is NonNullable<typeof one> => Boolean(player))
    .filter((player) => !room.roster.some((p) => p.id === player.id));
  const isRecord =
    phase === "over" && local !== null && local.score > roundStartBest;

  const overlay = (() => {
    if (room.status === "error") return "error";
    if (room.status === "host-lost") return "host-lost";
    if (room.status === "connecting") return "connecting";
    if (phase === "lobby") return "lobby";
    if (phase === "paused") return "paused";
    if (phase === "over") return "over";
    return null;
  })();

  return (
    <div className="wrap" id="wrap" ref={wrapRef}>
      <canvas ref={canvasRef} width={WIDTH} height={HEIGHT} />

      <div className="hud">
        <div className={`hud-item${one ? "" : " empty"}`}>
          <small>
            P1{room.localSeat === "1" ? " · YOU" : ""}
          </small>
          {one ? `${one.score} · ${"❤".repeat(Math.max(0, one.lives))}` : "—"}
        </div>
        <div className="hud-center">
          <small>
            {room.localSeat === null && phase !== "lobby"
              ? "SPECTATOR"
              : phase?.toUpperCase() ?? "CONNECTING"}
          </small>
          WAVE {snapshot?.wave ?? 0}
        </div>
        <div className={`hud-item${two ? "" : " empty"}`}>
          <small>
            P2{room.localSeat === "2" ? " · YOU" : ""}
          </small>
          {two ? `${two.score} · ${"❤".repeat(Math.max(0, two.lives))}` : "—"}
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

      {overlay === "lobby" && (
        <div className="overlay">
          <div className="icon-big">🚀</div>
          <div className="title">
            <span>STAR DEFENDER</span>
            <span className="sub">MULTIPLAYER LOBBY</span>
          </div>
          <div className="roster">
            {rosterRows.map((row) => (
              <div
                className={`roster-row${row.participant.id === room.localId ? " you" : ""}`}
                key={row.participant.id}
              >
                <span className="roster-seat">
                  {row.seat ? `P${row.seat}` : "—"}
                </span>
                <span className="roster-name">
                  <ParticipantProfile participantId={row.participant.id} />
                </span>
                <span className="roster-role">
                  {row.participant.role === "OWNER" ? "HOST" : "PLAYER"}
                </span>
                {row.seat && row.player?.ready && (
                  <span className="ready-dot">READY</span>
                )}
                {row.participant.id === room.localId && (
                  <span className="you-badge">YOU</span>
                )}
              </div>
            ))}
          </div>
          <div className="tip">
            {room.isOwner
              ? "Start when both players are ready."
              : local
                ? `You're P${room.localSeat}. Press READY when you're in.`
                : canJoin
                  ? "Join the open seat to play."
                  : "Spectating — you can watch the match."}
          </div>
          <div className="btn-row">
            {canJoin && (
              <button
                className="btn-primary"
                type="button"
                onClick={() => room.sendAction({ type: "JOIN" })}
              >
                JOIN SEAT
              </button>
            )}
            {local && (
              <button
                className={local.ready ? "btn-ghost" : "btn-primary"}
                type="button"
                onClick={() =>
                  room.sendAction({
                    type: local.ready ? "UNREADY" : "READY",
                  })
                }
              >
                {local.ready ? "UNREADY" : "READY"}
              </button>
            )}
            {room.isOwner && (
              <button
                className="btn-primary"
                type="button"
                disabled={!bothReady}
                onClick={() => room.sendAction({ type: "START" })}
              >
                START GAME
              </button>
            )}
          </div>
          {room.isOwner && !bothReady && (
            <div className="best">Waiting for both players to be ready.</div>
          )}
        </div>
      )}

      {overlay === "paused" && (
        <div className="overlay">
          <div className="icon-big">⏸</div>
          <div className="title">
            <span>PAUSED</span>
            <span className="sub">
              {missingSeated.length > 0
                ? "Waiting for a player to return"
                : "The host paused the game"}
            </span>
          </div>
          <div className="btn-row">
            {room.isOwner ? (
              <>
                <button
                  className="btn-primary"
                  type="button"
                  onClick={() => room.sendAction({ type: "RESUME" })}
                >
                  RESUME
                </button>
                <button
                  className="btn-ghost"
                  type="button"
                  onClick={() => room.sendAction({ type: "BACK_TO_LOBBY" })}
                >
                  END ROUND
                </button>
              </>
            ) : (
              <div className="tip">Waiting for the host...</div>
            )}
          </div>
        </div>
      )}

      {overlay === "over" && (
        <div className="overlay">
          <div className="medal">
            {local ? medalFor(local.score) : "🏆"}
          </div>
          <div className="title">
            <span>ROUND OVER</span>
            <span className="sub">
              {snapshot?.winner === "draw"
                ? "DRAW"
                : snapshot?.winner
                  ? `P${snapshot.winner} WINS`
                  : "ROUND OVER"}
            </span>
          </div>
          <div className="final-grid">
            <div className="final-player">
              <small>P1</small>
              <b>{one?.score ?? 0}</b>
              <span>{medalFor(one?.score ?? 0)}</span>
            </div>
            <div className="final-player">
              <small>P2</small>
              <b>{two?.score ?? 0}</b>
              <span>{medalFor(two?.score ?? 0)}</span>
            </div>
          </div>
          {isRecord && <div className="new-record">NEW RECORD</div>}
          <div className="best">Best: {best}</div>
          <div className="btn-row">
            {room.isOwner ? (
              <>
                <button
                  className="btn-primary"
                  type="button"
                  onClick={() => room.sendAction({ type: "REMATCH" })}
                >
                  REMATCH
                </button>
                <button
                  className="btn-ghost"
                  type="button"
                  onClick={() => room.sendAction({ type: "BACK_TO_LOBBY" })}
                >
                  BACK TO LOBBY
                </button>
              </>
            ) : (
              <div className="tip">
                Waiting for the host to start a new round.
              </div>
            )}
          </div>
        </div>
      )}

      {overlay === "connecting" && (
        <div className="overlay">
          <div className="icon-big">🛰</div>
          <div className="title">
            <span>CONNECTING</span>
            <span className="sub">JOINING THE ROOM</span>
          </div>
          <div className="tip">Waiting for the room and the host.</div>
        </div>
      )}

      {overlay === "host-lost" && (
        <div className="overlay">
          <div className="icon-big">📡</div>
          <div className="title">
            <span>HOST DISCONNECTED</span>
            <span className="sub">ROUND ENDED</span>
          </div>
          <div className="tip">
            The host left the room. Ask them to return or start a new session.
          </div>
        </div>
      )}

      {overlay === "error" && (
        <div className="overlay">
          <div className="icon-big">⚠</div>
          <div className="title">
            <span>NOT AVAILABLE</span>
            <span className="sub">MULTIPLAYER NEEDS A ROOM</span>
          </div>
          <div className="tip">{room.error ?? "Something went wrong."}</div>
        </div>
      )}
    </div>
  );
}