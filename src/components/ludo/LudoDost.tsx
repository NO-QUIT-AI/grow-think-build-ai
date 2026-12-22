import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Copy, Dices, Gem, Lock, Mic, MicOff, Music, Phone, PhoneOff, Send, Trophy, Users,
  Volume2, VolumeX,
} from "lucide-react";
import { toast } from "sonner";
import type { RealtimeChannel } from "@supabase/supabase-js";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/i18n/LanguageContext";
import { ludoTexts } from "@/i18n/ludo";
import { FREE_STUN_SERVERS } from "@/lib/webrtc-call";
import {
  applyMove, awardWinDiamonds, chooseAiMove, freshLedger, isLudoState, isValidRoomCode,
  legalMoves, loopIndex, LUDO_PLAYERS, makeRoomCode, MAX_LEVEL, newLudoGame,
  receiveDiamonds, rollDice, SAFE_LOOP, sendDiamonds, unlockedAfterWin,
  type DiamondLedger, type LudoPlayer, type LudoState,
} from "@/lib/ludo";

// Ludo Dost: 4 colours x 4 tokens, full-screen board. Solo Levels are
// vs computer only; friend invite rooms have NO levels (host + friend are
// gold/emerald, ruby/sapphire are computer colours driven by the host).
// Online rooms sync over a Supabase Realtime
// broadcast channel named by an unguessable-ish room code (no DB table, $0).
// Room chat rides the same channel; live voice is free WebRTC audio
// (phone-to-phone, free STUN) with signaling on the same channel.
// Diamonds are game TEST POINTS only (local ledger in this phase; a server
// ledger is the next phase) — no monetary value, no coin promise.

type Mode = "menu" | "solo" | "local" | "online";
type ChatMsg = { id: string; from: string; text: string };
type RoomEvent =
  | { kind: "hello"; from: string }
  | { kind: "state"; from: string; seq: number; state: LudoState }
  | { kind: "chat"; from: string; text: string }
  | { kind: "gift"; from: string; amount: number }
  | { kind: "voice-ready"; from: string }
  | { kind: "voice-offer"; from: string; sdp: string }
  | { kind: "voice-answer"; from: string; sdp: string }
  | { kind: "voice-ice"; from: string; candidate: RTCIceCandidateInit }
  | { kind: "voice-bye"; from: string };

// 52-square loop coordinates [row, col] on a 15x15 board.
const LOOP: Array<[number, number]> = [
  [6, 0], [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
  [0, 7],
  [0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
  [7, 14],
  [8, 14], [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  [14, 7],
  [14, 6], [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  [7, 0],
];
const HOME_COL: Record<LudoPlayer, Array<[number, number]>> = {
  0: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
  1: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
  2: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
  3: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]],
};
// Yard socket centres: yard is 6 cells, white panel inset 15% (0.9..5.1),
// sockets at 27%/73% of the panel => centres 2.034 and 3.966 cells from the
// yard corner. tokenPos returns cell coords and the button sits at
// (coord + 0.5), so subtract 0.5 — this centres every pawn (incl. emerald)
// exactly inside its socket, fully visible.
const SOCKET = [2.034 - 0.5, 3.966 - 0.5];
function basePos(row0: number, col0: number): Array<[number, number]> {
  return [
    [row0 + SOCKET[0]!, col0 + SOCKET[0]!],
    [row0 + SOCKET[0]!, col0 + SOCKET[1]!],
    [row0 + SOCKET[1]!, col0 + SOCKET[0]!],
    [row0 + SOCKET[1]!, col0 + SOCKET[1]!],
  ];
}
const BASE_POS: Record<LudoPlayer, Array<[number, number]>> = {
  0: basePos(0, 0), // gold, top-left
  1: basePos(0, 9), // ruby, top-right
  2: basePos(9, 9), // emerald, bottom-right
  3: basePos(9, 0), // sapphire, bottom-left
};
const CENTER_POS: Record<LudoPlayer, Array<[number, number]>> = {
  0: [[6.55, 6.55], [6.55, 7.05], [7.05, 6.55], [7.05, 7.05]],
  1: [[6.55, 7.55], [6.55, 8.05], [7.05, 7.55], [7.05, 8.05]],
  2: [[7.55, 7.55], [7.55, 8.05], [8.05, 7.55], [8.05, 8.05]],
  3: [[7.55, 6.55], [7.55, 7.05], [8.05, 6.55], [8.05, 7.05]],
};

function tokenPos(player: LudoPlayer, token: number, progress: number): [number, number] {
  if (progress === -1) return BASE_POS[player][token] ?? [7, 7];
  if (progress >= 56) return CENTER_POS[player][token] ?? [7, 7];
  if (progress >= 51) return HOME_COL[player][progress - 51] ?? [7, 7];
  return LOOP[loopIndex(player, progress) ?? 0] ?? [7, 7];
}

const LEDGER_KEY = "nqai-ludo-diamonds";
const LEVEL_KEY = "nqai-ludo-unlocked-level";
function loadLedger(): DiamondLedger {
  try {
    const raw = localStorage.getItem(LEDGER_KEY);
    if (raw) return { ...freshLedger(), ...(JSON.parse(raw) as DiamondLedger) };
  } catch { /* fresh */ }
  return freshLedger();
}

export function LudoDost({ initialRoom }: { initialRoom?: string | undefined }) {
  const { lang } = useLanguage();
  const tx = ludoTexts(lang);
  const [mode, setMode] = useState<Mode>("menu");
  const [level, setLevel] = useState(1);
  const [unlocked, setUnlocked] = useState(1);
  const [game, setGame] = useState<LudoState>(newLudoGame);
  const [room, setRoom] = useState(initialRoom && isValidRoomCode(initialRoom) ? initialRoom : "");
  const [joinCode, setJoinCode] = useState("");
  const [mySeat, setMySeat] = useState<LudoPlayer>(0);
  const [peerHere, setPeerHere] = useState(false);
  const [chat, setChat] = useState<ChatMsg[]>([]);
  const [chatText, setChatText] = useState("");
  const [ledger, setLedger] = useState<DiamondLedger>(freshLedger);
  const [giftAmount, setGiftAmount] = useState("5");
  const [musicOn, setMusicOn] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [voiceOn, setVoiceOn] = useState(false);
  const [muted, setMuted] = useState(false);
  const [rolling, setRolling] = useState(false);

  const myId = useRef(crypto.randomUUID());
  const channelRef = useRef<RealtimeChannel | null>(null);
  const seqRef = useRef(0);
  const gameRef = useRef(game);
  gameRef.current = game;
  const seatRef = useRef(mySeat);
  seatRef.current = mySeat;
  const audioCtxRef = useRef<AudioContext | null>(null);
  const musicTimerRef = useRef<number | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const micRef = useRef<MediaStream | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const voiceOnRef = useRef(false);
  const awardedRef = useRef<string | null>(null);

  useEffect(() => {
    setLedger(loadLedger());
    try {
      const saved = Number.parseInt(localStorage.getItem(LEVEL_KEY) ?? "1", 10);
      if (Number.isFinite(saved)) setUnlocked(Math.min(MAX_LEVEL, Math.max(1, saved)));
    } catch { /* level 1 */ }
  }, []);
  const saveLedger = useCallback((next: DiamondLedger) => {
    setLedger(next);
    try { localStorage.setItem(LEDGER_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  }, []);

  const beep = useCallback((freq: number, ms = 120) => {
    if (!soundOn) return;
    try {
      audioCtxRef.current ??= new AudioContext();
      const ctx = audioCtxRef.current;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.12, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + ms / 1000);
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + ms / 1000);
    } catch { /* audio unavailable */ }
  }, [soundOn]);

  // Simple generated music loop (no audio file, no cost).
  useEffect(() => {
    if (!musicOn) {
      if (musicTimerRef.current) window.clearInterval(musicTimerRef.current);
      musicTimerRef.current = null;
      return;
    }
    const notes = [392, 440, 523, 440, 392, 330, 392, 440];
    let i = 0;
    const play = () => { beep(notes[i % notes.length] ?? 440, 260); i++; };
    play();
    musicTimerRef.current = window.setInterval(play, 340);
    return () => { if (musicTimerRef.current) window.clearInterval(musicTimerRef.current); };
  }, [musicOn, beep]);

  const broadcast = useCallback((event: RoomEvent) => {
    void channelRef.current?.send({ type: "broadcast", event: "ludo", payload: event });
  }, []);

  const pushState = useCallback((next: LudoState) => {
    setGame(next);
    seqRef.current += 1;
    broadcast({ kind: "state", from: myId.current, seq: seqRef.current, state: next });
  }, [broadcast]);

  // Award win diamonds once per finished game (test points, daily cap).
  useEffect(() => {
    if (game.winner === null) { awardedRef.current = null; return; }
    const iWon =
      mode === "solo" ? game.winner === 0
      : mode === "local" ? game.winner === 0 || game.winner === 2
      : game.winner === mySeat;
    if (mode === "solo" && game.winner === 0) {
      setUnlocked((prev) => {
        const next = unlockedAfterWin(prev, level);
        try { localStorage.setItem(LEVEL_KEY, String(next)); } catch { /* ignore */ }
        return next;
      });
    }
    const key = `${room}-${game.winner}-${game.tokens.flat().join(",")}`;
    if (iWon && awardedRef.current !== key) {
      awardedRef.current = key;
      const { ledger: next, granted } = awardWinDiamonds(loadLedger());
      if (granted > 0) { saveLedger(next); toast.success(tx.diamondWon(granted)); }
    }
    beep(880, 300);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.winner]);

  const stopVoice = useCallback((notify = true) => {
    if (notify) broadcast({ kind: "voice-bye", from: myId.current });
    pcRef.current?.close();
    pcRef.current = null;
    micRef.current?.getTracks().forEach((t) => t.stop());
    micRef.current = null;
    voiceOnRef.current = false;
    setVoiceOn(false);
    setMuted(false);
  }, [broadcast]);

  const ensurePeer = useCallback(() => {
    if (pcRef.current) return pcRef.current;
    const pc = new RTCPeerConnection({ iceServers: FREE_STUN_SERVERS });
    micRef.current?.getTracks().forEach((t) => pc.addTrack(t, micRef.current!));
    pc.onicecandidate = (e) => {
      if (e.candidate) broadcast({ kind: "voice-ice", from: myId.current, candidate: e.candidate.toJSON() });
    };
    pc.ontrack = (e) => {
      if (remoteAudioRef.current) {
        remoteAudioRef.current.srcObject = e.streams[0] ?? null;
        void remoteAudioRef.current.play().catch(() => {});
      }
    };
    pcRef.current = pc;
    return pc;
  }, [broadcast]);

  const handleEvent = useCallback(async (event: RoomEvent) => {
    if (!event || event.from === myId.current) return;
    switch (event.kind) {
      case "hello": {
        setPeerHere(true);
        // Host shares current state so a late joiner syncs.
        if (seatRef.current === 0) {
          seqRef.current += 1;
          broadcast({ kind: "state", from: myId.current, seq: seqRef.current, state: gameRef.current });
        }
        break;
      }
      case "state":
        setPeerHere(true);
        if (event.seq >= seqRef.current && isLudoState(event.state)) {
          seqRef.current = event.seq; setGame(event.state);
        }
        break;
      case "chat":
        setChat((prev) => [...prev.slice(-49), { id: crypto.randomUUID(), from: tx.friend, text: event.text.slice(0, 300) }]);
        break;
      case "gift": {
        const next = receiveDiamonds(loadLedger(), event.amount);
        saveLedger(next);
        toast.success(tx.diamondReceived(event.amount));
        break;
      }
      case "voice-ready": {
        // Host offers when both are in voice.
        if (voiceOnRef.current && seatRef.current === 0) {
          const pc = ensurePeer();
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          broadcast({ kind: "voice-offer", from: myId.current, sdp: offer.sdp ?? "" });
        }
        break;
      }
      case "voice-offer": {
        if (!voiceOnRef.current) break;
        const pc = ensurePeer();
        await pc.setRemoteDescription({ type: "offer", sdp: event.sdp });
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        broadcast({ kind: "voice-answer", from: myId.current, sdp: answer.sdp ?? "" });
        break;
      }
      case "voice-answer":
        await pcRef.current?.setRemoteDescription({ type: "answer", sdp: event.sdp }).catch(() => {});
        break;
      case "voice-ice":
        await pcRef.current?.addIceCandidate(event.candidate).catch(() => {});
        break;
      case "voice-bye":
        pcRef.current?.close();
        pcRef.current = null;
        break;
    }
  }, [broadcast, ensurePeer, saveLedger, tx]);

  const joinChannel = useCallback((code: string, seat: LudoPlayer) => {
    channelRef.current?.unsubscribe();
    const channel = supabase.channel(`ludo-dost-${code}`, {
      config: { broadcast: { self: false } },
    });
    channel.on("broadcast", { event: "ludo" }, ({ payload }) => {
      void handleEvent(payload as RoomEvent);
    });
    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") broadcast({ kind: "hello", from: myId.current });
    });
    channelRef.current = channel;
    setRoom(code);
    setMySeat(seat);
    seatRef.current = seat;
    setMode("online");
    setPeerHere(false);
    setChat([]);
    setGame(newLudoGame());
    seqRef.current = 0;
  }, [broadcast, handleEvent]);

  useEffect(() => () => {
    channelRef.current?.unsubscribe();
    stopVoice(false);
  }, [stopVoice]);

  // Human seats: solo = gold only; local = gold + emerald on this phone;
  // online friend room = my seat (gold host / emerald friend). Ruby and
  // sapphire are computer colours (host drives them online). No levels
  // outside solo.
  const humanSeats: LudoPlayer[] =
    mode === "solo" ? [0] : mode === "local" ? [0, 2] : [mySeat];
  const isComputerTurn = mode !== "menu" && !humanSeats.includes(game.turn);
  const iDriveComputer = mode === "solo" || mode === "local" || (mode === "online" && mySeat === 0);
  const myTurn = mode !== "menu" && humanSeats.includes(game.turn);
  const moves = useMemo(() => (myTurn ? legalMoves(game) : []), [game, myTurn]);

  // Computer colours roll and move by themselves.
  useEffect(() => {
    if (!isComputerTurn || !iDriveComputer || game.winner !== null) return;
    const timer = window.setTimeout(() => {
      const current = gameRef.current;
      if (current.winner !== null || humanSeats.includes(current.turn)) return;
      let next: LudoState;
      if (current.dice === null) {
        next = rollDice(current, 1 + Math.floor(Math.random() * 6));
      } else {
        const move = chooseAiMove(current, mode === "solo" ? level : 4);
        if (move === null) return;
        next = applyMove(current, move);
        beep(next.lastEvent === "capture" ? 220 : 560, 110);
      }
      if (mode === "online") pushState(next); else setGame(next);
    }, 750);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game, mode, mySeat, level]);

  function startSolo(lvl: number) {
    setLevel(lvl);
    setMode("solo");
    setGame(newLudoGame());
  }

  function doRoll() {
    if (!myTurn || game.dice !== null || game.winner !== null || rolling) return;
    setRolling(true);
    beep(520, 90);
    window.setTimeout(() => {
      setRolling(false);
      const value = 1 + Math.floor(Math.random() * 6);
      const next = rollDice(gameRef.current, value);
      if (mode === "online") pushState(next); else setGame(next);
      if (next.lastEvent === "pass") toast.info(tx.needSix);
    }, 450);
  }

  function doMove(token: number) {
    if (!moves.includes(token)) return;
    const next = applyMove(game, token);
    beep(next.lastEvent === "capture" ? 220 : 660, 140);
    if (next.lastEvent === "capture") toast.success(tx.captured);
    if (next.lastEvent === "finish") toast.success(tx.finishedToken);
    if (mode === "online") pushState(next); else setGame(next);
  }

  function playAgain() {
    const next = newLudoGame();
    if (mode === "online") pushState(next); else setGame(next);
  }

  function nextLevel() {
    startSolo(Math.min(MAX_LEVEL, level + 1));
  }

  async function toggleVoice() {
    if (voiceOn) { stopVoice(); return; }
    try {
      micRef.current = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      voiceOnRef.current = true;
      setVoiceOn(true);
      ensurePeer();
      broadcast({ kind: "voice-ready", from: myId.current });
      toast.success(tx.voiceOn);
    } catch {
      toast.error(tx.voiceDenied);
    }
  }

  function toggleMute() {
    const next = !muted;
    micRef.current?.getAudioTracks().forEach((t) => { t.enabled = !next; });
    setMuted(next);
  }

  function sendChat() {
    const text = chatText.trim().slice(0, 300);
    if (!text) return;
    setChat((prev) => [...prev.slice(-49), { id: crypto.randomUUID(), from: tx.you, text }]);
    broadcast({ kind: "chat", from: myId.current, text });
    setChatText("");
  }

  function sendGift() {
    const amount = Number.parseInt(giftAmount, 10);
    const next = sendDiamonds(loadLedger(), amount);
    if (!next) { toast.error(tx.diamondFail); return; }
    saveLedger(next);
    broadcast({ kind: "gift", from: myId.current, amount });
    toast.success(tx.diamondSent(amount));
  }

  async function copyInvite() {
    const link = `${window.location.origin}/ludo-dost?room=${room}`;
    try {
      if (navigator.share) await navigator.share({ title: tx.title, text: tx.subtitle, url: link });
      else { await navigator.clipboard.writeText(link); toast.success(tx.copied); }
    } catch { /* share cancelled */ }
  }

  const colourName = (p: LudoPlayer) =>
    p === 0 ? tx.red : p === 1 ? tx.ruby : p === 2 ? tx.green : tx.blue;
  const turnLabel = game.winner !== null
    ? mode === "solo" && game.winner === 0
      ? tx.levelComplete(level)
      : mode === "online"
        ? game.winner === mySeat ? tx.youWin : tx.friendWins
        : tx.playerWins(colourName(game.winner))
    : isComputerTurn
      ? tx.computerTurn(colourName(game.turn))
      : mode === "online"
        ? myTurn ? tx.yourTurn : tx.friendTurn
        : mode === "solo"
          ? tx.yourTurn
          : tx.playerTurn(colourName(game.turn));

  const inGame = mode !== "menu";
  return (
    <main className={inGame
      ? "fixed inset-0 z-[60] overflow-y-auto bg-background px-2 pb-8 pt-2"
      : "mx-auto w-full max-w-xl px-3 pb-10 pt-4"}>
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />
      <header className="text-center">
        <h1 className={inGame ? "text-xl font-bold" : "text-2xl font-bold"}>🎲 {tx.title}</h1>
        {!inGame && <p className="mt-1 text-sm text-muted-foreground">{tx.subtitle}</p>}
        <p className="mt-1 inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-3 py-1 text-sm font-semibold text-sky-600">
          <Gem className="h-4 w-4" /> {ledger.balance} {tx.diamonds}
          {mode === "solo" && <span className="ml-1">· 🏆 {tx.level(level)}</span>}
        </p>
      </header>

      {mode === "menu" && (
        <section className="mt-6 space-y-3">
          <div className="rounded-2xl border border-border bg-card p-3">
            <h2 className="flex items-center gap-2 text-base font-semibold">
              <Trophy className="h-5 w-5 text-amber-500" /> {tx.soloLevels}
            </h2>
            <div className="mt-3 grid grid-cols-5 gap-2">
              {Array.from({ length: MAX_LEVEL }, (_, i) => i + 1).map((lvl) => (
                <Button key={lvl} variant={lvl <= unlocked ? "default" : "outline"}
                  className="h-12 flex-col gap-0 px-0 text-sm"
                  disabled={lvl > unlocked} onClick={() => startSolo(lvl)}
                  aria-label={lvl <= unlocked ? tx.level(lvl) : `${tx.level(lvl)} ${tx.locked}`}>
                  {lvl <= unlocked ? lvl : <Lock className="h-4 w-4" />}
                </Button>
              ))}
            </div>
          </div>
          <Button className="h-12 w-full text-base" onClick={() => { setMode("local"); setGame(newLudoGame()); }}>
            <Users className="mr-2 h-5 w-5" /> {tx.playLocal}
          </Button>
          <Button className="h-12 w-full text-base" variant="secondary"
            onClick={() => joinChannel(makeRoomCode(), 0)}>
            <Dices className="mr-2 h-5 w-5" /> {tx.createRoom}
          </Button>
          <div className="flex gap-2">
            <Input value={joinCode} onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder={tx.roomCode} maxLength={6} className="h-12 text-center uppercase tracking-widest" />
            <Button className="h-12" disabled={!isValidRoomCode(joinCode)}
              onClick={() => joinChannel(joinCode, 2)}>{tx.joinRoom}</Button>
          </div>
          {room && (
            <Button className="h-12 w-full" variant="outline" onClick={() => joinChannel(room, 2)}>
              {tx.joinRoom}: {room}
            </Button>
          )}
          <p className="rounded-xl bg-secondary/60 p-3 text-sm text-muted-foreground">{tx.howTo}</p>
          <p className="text-center text-xs text-muted-foreground">{tx.diamondNote}</p>
        </section>
      )}

      {mode !== "menu" && (
        <>
          {mode === "online" && (
            <section className="mt-4 flex flex-wrap items-center justify-center gap-2 text-sm">
              <span className="rounded-full bg-secondary px-3 py-1 font-semibold tracking-widest">
                {tx.roomCode}: {room}
              </span>
              <Button size="sm" variant="outline" onClick={copyInvite}>
                <Copy className="mr-1 h-4 w-4" /> {tx.inviteLink}
              </Button>
              <span className={peerHere ? "text-emerald-600" : "text-muted-foreground"}>
                {peerHere ? `✅ ${tx.friendJoined}` : tx.waitingFriend}
              </span>
            </section>
          )}

          <p className="mt-4 text-center text-base font-semibold" aria-live="polite">{turnLabel}</p>
          {game.dice !== null && myTurn && (
            <p className="text-center text-sm text-muted-foreground">{tx.tapToken}</p>
          )}

          <Board game={game} moves={moves} onToken={doMove} />

          <section className="mt-4 flex items-center justify-center gap-3">
            <DiceFace value={game.dice} rolling={rolling} />
            {game.winner === null ? (
              <Button className="h-14 px-8 text-lg" disabled={!myTurn || game.dice !== null || rolling}
                onClick={doRoll}>
                <Dices className="mr-2 h-6 w-6" /> {tx.roll}
              </Button>
            ) : (
              <span className="flex gap-2">
                <Button className="h-14 px-6 text-lg" variant="secondary" onClick={playAgain}>
                  {tx.playAgain}
                </Button>
                {mode === "solo" && game.winner === 0 && level < MAX_LEVEL && (
                  <Button className="h-14 px-6 text-lg" onClick={nextLevel}>
                    <Trophy className="mr-2 h-5 w-5" /> {tx.nextLevel}
                  </Button>
                )}
              </span>
            )}
          </section>

          <section className="mt-4 flex flex-wrap justify-center gap-2">
            <Button size="sm" variant={musicOn ? "default" : "outline"} onClick={() => setMusicOn(!musicOn)}>
              <Music className="mr-1 h-4 w-4" /> {tx.music} {musicOn ? "ON" : "OFF"}
            </Button>
            <Button size="sm" variant={soundOn ? "default" : "outline"} onClick={() => setSoundOn(!soundOn)}>
              {soundOn ? <Volume2 className="mr-1 h-4 w-4" /> : <VolumeX className="mr-1 h-4 w-4" />}
              {tx.sound} {soundOn ? "ON" : "OFF"}
            </Button>
            {mode === "online" && (
              <>
                <Button size="sm" variant={voiceOn ? "destructive" : "outline"} onClick={toggleVoice}>
                  {voiceOn ? <PhoneOff className="mr-1 h-4 w-4" /> : <Phone className="mr-1 h-4 w-4" />}
                  {voiceOn ? tx.voiceLeave : tx.voiceJoin}
                </Button>
                {voiceOn && (
                  <Button size="sm" variant="outline" onClick={toggleMute}>
                    {muted ? <MicOff className="mr-1 h-4 w-4" /> : <Mic className="mr-1 h-4 w-4" />}
                    {muted ? tx.unmute : tx.mute}
                  </Button>
                )}
              </>
            )}
            <Button size="sm" variant="ghost" onClick={() => { stopVoice(); channelRef.current?.unsubscribe(); setMode("menu"); }}>
              {tx.leave}
            </Button>
          </section>

          {mode === "online" && (
            <>
              <section className="mt-5 rounded-2xl border border-border bg-card p-3">
                <h2 className="text-sm font-semibold">💬 {tx.chat}</h2>
                <div className="mt-2 max-h-40 space-y-1 overflow-y-auto text-sm">
                  {chat.map((m) => (
                    <p key={m.id}><span className="font-semibold">{m.from}:</span> {m.text}</p>
                  ))}
                </div>
                <div className="mt-2 flex gap-2">
                  <Input value={chatText} onChange={(e) => setChatText(e.target.value)}
                    placeholder={tx.chatPlaceholder} maxLength={300}
                    onKeyDown={(e) => { if (e.key === "Enter") sendChat(); }} />
                  <Button onClick={sendChat} aria-label={tx.send}><Send className="h-4 w-4" /></Button>
                </div>
              </section>

              <section className="mt-3 rounded-2xl border border-border bg-card p-3">
                <h2 className="text-sm font-semibold">💎 {tx.sendDiamond}</h2>
                <div className="mt-2 flex gap-2">
                  <Input type="number" min={1} max={20} value={giftAmount}
                    onChange={(e) => setGiftAmount(e.target.value)} className="w-24" />
                  <Button onClick={sendGift} disabled={!peerHere}>{tx.send}</Button>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">{tx.diamondNote}</p>
              </section>
            </>
          )}
        </>
      )}
    </main>
  );
}

// Glossy 3D dice with real pips.
function DiceFace({ value, rolling }: { value: number | null; rolling: boolean }) {
  const pips: Record<number, Array<[number, number]>> = {
    1: [[50, 50]],
    2: [[28, 28], [72, 72]],
    3: [[26, 26], [50, 50], [74, 74]],
    4: [[28, 28], [72, 28], [28, 72], [72, 72]],
    5: [[26, 26], [74, 26], [50, 50], [26, 74], [74, 74]],
    6: [[28, 24], [72, 24], [28, 50], [72, 50], [28, 76], [72, 76]],
  };
  return (
    <div aria-label={value ? `dice ${value}` : "dice"}
      className={`relative h-16 w-16 rounded-[18px] ${rolling ? "animate-spin [animation-duration:0.45s]" : ""}`}
      style={{
        background: "linear-gradient(145deg,#ffffff 0%,#f1f5f9 45%,#cbd5e1 100%)",
        boxShadow: "0 10px 18px rgba(0,0,0,.45), inset 0 2px 3px rgba(255,255,255,.95), inset 0 -6px 10px rgba(100,116,139,.45), inset 3px 0 6px rgba(255,255,255,.7)",
        border: "1px solid rgba(148,163,184,.7)",
      }}>
      {(value ? pips[value] ?? [] : pips[5]!).map(([x, y], i) => (
        <span key={i} className="absolute rounded-full"
          style={{
            left: `${x}%`, top: `${y}%`, width: "17%", height: "17%",
            transform: "translate(-50%,-50%)",
            background: value === 1
              ? "radial-gradient(circle at 35% 30%,#fca5a5,#dc2626 55%,#7f1d1d)"
              : "radial-gradient(circle at 35% 30%,#64748b,#1e293b 55%,#020617)",
            boxShadow: "inset 0 2px 3px rgba(0,0,0,.65), 0 1px 1px rgba(255,255,255,.8)",
          }} />
      ))}
    </div>
  );
}

// Metal pawn token (SVG, gold / emerald gradients, real drop shadow).
const PAWN_FILL = ["url(#pawn-gold)", "url(#pawn-ruby)", "url(#pawn-emerald)", "url(#pawn-sapphire)"];
const PAWN_EDGE = ["#78350f", "#7f1d1d", "#022c22", "#1e3a8a"];
const PAWN_NAME = ["golden", "ruby", "emerald", "sapphire"];
function Pawn({ player }: { player: LudoPlayer }) {
  const fill = PAWN_FILL[player];
  const edge = PAWN_EDGE[player];
  return (
    <svg viewBox="0 0 48 52" className="h-full w-full"
      style={{ filter: "drop-shadow(0 5px 4px rgba(0,0,0,.55))" }} aria-hidden="true">
      <ellipse cx="24" cy="47" rx="13" ry="3.6" fill="rgba(0,0,0,.35)" />
      <path d="M13 46 L16.5 31 Q17.5 26 24 26 Q30.5 26 31.5 31 L35 46 Q35 48.5 24 48.5 Q13 48.5 13 46 Z"
        fill={fill} stroke={edge} strokeWidth="1.4" />
      <ellipse cx="24" cy="27.5" rx="10.5" ry="4" fill={fill} stroke={edge} strokeWidth="1.4" />
      <circle cx="24" cy="15" r="10" fill={fill} stroke={edge} strokeWidth="1.4" />
      <ellipse cx="20" cy="11" rx="4.2" ry="2.8" fill="rgba(255,255,255,.85)" transform="rotate(-24 20 11)" />
      <path d="M17 34 Q19 41 18 45" stroke="rgba(255,255,255,.55)" strokeWidth="2.4"
        fill="none" strokeLinecap="round" />
    </svg>
  );
}

const YARDS = [
  { pos: "left-0 top-0", round: "rounded-br-[28px]", active: true,
    bg: "linear-gradient(145deg,#fbbf24 0%,#f59e0b 45%,#b45309 100%)", ring: "#92400e" },
  { pos: "right-0 top-0", round: "rounded-bl-[28px]", active: true,
    bg: "linear-gradient(215deg,#f87171 0%,#dc2626 45%,#7f1d1d 100%)", ring: "#7f1d1d" },
  { pos: "bottom-0 left-0", round: "rounded-tr-[28px]", active: true,
    bg: "linear-gradient(35deg,#60a5fa 0%,#2563eb 45%,#1e3a8a 100%)", ring: "#1e3a8a" },
  { pos: "bottom-0 right-0", round: "rounded-tl-[28px]", active: true,
    bg: "linear-gradient(325deg,#34d399 0%,#059669 45%,#064e3b 100%)", ring: "#064e3b" },
] as const;

function Board({ game, moves, onToken }: {
  game: LudoState;
  moves: number[];
  onToken: (token: number) => void;
}) {
  const cells = useMemo(() => {
    const map = new Map<string, { safe?: boolean; home?: LudoPlayer; start?: LudoPlayer | undefined }>();
    LOOP.forEach(([r, c], i) => map.set(`${r},${c}`, {
      safe: SAFE_LOOP.has(i),
      start: i === 0 ? 0 : i === 13 ? 1 : i === 26 ? 2 : i === 39 ? 3 : undefined,
    }));
    LUDO_PLAYERS.forEach((p) => {
      HOME_COL[p].forEach(([r, c]) => map.set(`${r},${c}`, { home: p }));
    });
    return map;
  }, []);

  return (
    // Polished wooden frame around a glossy raised board — HD table look.
    <div className="relative mx-auto mt-2 rounded-[30px] p-[8px]"
      style={{
        // Full-screen board: as wide as the phone, capped by height so the
        // dice/buttons stay on screen.
        width: "min(98vw, 60dvh, 720px)",
        background:
          "repeating-linear-gradient(93deg, rgba(255,220,160,.10) 0 3px, rgba(0,0,0,.12) 3px 6px), linear-gradient(145deg,#92600f 0%,#6b3f0a 35%,#4a2a06 70%,#7c4a10 100%)",
        boxShadow: "0 24px 44px rgba(0,0,0,.55), 0 6px 14px rgba(0,0,0,.45), inset 0 2px 3px rgba(255,224,168,.65), inset 0 -4px 8px rgba(0,0,0,.6)",
      }}>
      <div className="relative aspect-square w-full overflow-hidden rounded-[20px]"
        style={{
          background:
            "radial-gradient(120% 90% at 30% 18%, rgba(255,255,255,.85), rgba(255,255,255,0) 55%), repeating-linear-gradient(45deg, rgba(180,130,40,.05) 0 2px, transparent 2px 5px), linear-gradient(150deg,#fffbeb 0%,#fef3c7 55%,#fde68a 100%)",
          boxShadow: "inset 0 3px 10px rgba(120,72,10,.45), inset 0 -8px 18px rgba(120,72,10,.35)",
        }}>
        <svg width="0" height="0" className="absolute" aria-hidden="true">
          <defs>
            <linearGradient id="pawn-gold" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fffbeb" />
              <stop offset="28%" stopColor="#fde68a" />
              <stop offset="55%" stopColor="#f59e0b" />
              <stop offset="82%" stopColor="#b45309" />
              <stop offset="100%" stopColor="#78350f" />
            </linearGradient>
            <linearGradient id="pawn-ruby" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#fef2f2" />
              <stop offset="28%" stopColor="#fca5a5" />
              <stop offset="55%" stopColor="#ef4444" />
              <stop offset="82%" stopColor="#b91c1c" />
              <stop offset="100%" stopColor="#7f1d1d" />
            </linearGradient>
            <linearGradient id="pawn-sapphire" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#eff6ff" />
              <stop offset="28%" stopColor="#93c5fd" />
              <stop offset="55%" stopColor="#3b82f6" />
              <stop offset="82%" stopColor="#1d4ed8" />
              <stop offset="100%" stopColor="#1e3a8a" />
            </linearGradient>
            <linearGradient id="pawn-emerald" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#ecfdf5" />
              <stop offset="28%" stopColor="#6ee7b7" />
              <stop offset="55%" stopColor="#10b981" />
              <stop offset="82%" stopColor="#047857" />
              <stop offset="100%" stopColor="#022c22" />
            </linearGradient>
          </defs>
        </svg>

        {/* four rich yards — all four colours play, 4 tokens in each */}
        {YARDS.map((yard, i) => (
          <div key={i} className={`absolute h-[40%] w-[40%] ${yard.pos} ${yard.round}`}
            style={{
              background: yard.bg,
              opacity: yard.active ? 1 : 0.92,
              boxShadow: "inset 0 3px 6px rgba(255,255,255,.5), inset 0 -10px 18px rgba(0,0,0,.4), 0 2px 6px rgba(0,0,0,.3)",
            }}>
            <div className="absolute inset-[15%] rounded-[22px]"
              style={{
                background: "linear-gradient(150deg,#ffffff 0%,#fef9ec 60%,#e7dcc3 100%)",
                boxShadow: "inset 0 4px 10px rgba(0,0,0,.28), inset 0 -3px 6px rgba(255,255,255,.9), 0 2px 5px rgba(0,0,0,.3)",
              }}>
              {/* recessed token sockets */}
              {[[27, 27], [73, 27], [27, 73], [73, 73]].map(([x, y], j) => (
                <span key={j} className="absolute rounded-full"
                  style={{
                    left: `${x}%`, top: `${y}%`, width: "30%", height: "30%",
                    transform: "translate(-50%,-50%)",
                    background: "radial-gradient(circle at 38% 32%, #ffffff, #e5d9bd 70%, #cbb98a 100%)",
                    backgroundColor: "#efe4c8",
                    border: `2px solid ${yard.ring}55`,
                    boxShadow: "inset 0 4px 7px rgba(0,0,0,.35), inset 0 -2px 3px rgba(255,255,255,.9)",
                  }} />
              ))}
            </div>
          </div>
        ))}

        {/* centre pyramid */}
        <div className="absolute left-[40%] top-[40%] h-[20%] w-[20%]"
          style={{
            background: "conic-gradient(from 45deg,#f59e0b 0 25%,#dc2626 0 50%,#059669 0 75%,#2563eb 0)",
            boxShadow: "inset 0 0 0 2px rgba(120,72,10,.5), inset 0 6px 12px rgba(255,255,255,.45), inset 0 -8px 14px rgba(0,0,0,.4), 0 3px 8px rgba(0,0,0,.35)",
            clipPath: "polygon(50% 0, 100% 50%, 50% 100%, 0 50%)",
          }} />
        <div className="absolute left-1/2 top-1/2 z-[6] flex h-[9%] w-[9%] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-base"
          style={{
            background: "radial-gradient(circle at 35% 28%,#ffffff,#fde68a 55%,#d97706)",
            boxShadow: "0 4px 8px rgba(0,0,0,.45), inset 0 -3px 5px rgba(146,64,14,.6), inset 0 2px 3px rgba(255,255,255,.9)",
          }}>
          🏠
        </div>

        {/* raised glossy track tiles */}
        {[...cells.entries()].map(([key, cell]) => {
          const [r = 0, c = 0] = key.split(",").map(Number);
          const homeBg: Record<number, string> = {
            0: "linear-gradient(150deg,#fde68a,#f59e0b 70%,#d97706)",
            1: "linear-gradient(150deg,#fecaca,#ef4444 70%,#b91c1c)",
            2: "linear-gradient(150deg,#a7f3d0,#10b981 70%,#047857)",
            3: "linear-gradient(150deg,#bfdbfe,#3b82f6 70%,#1d4ed8)",
          };
          const colour = cell.home ?? cell.start;
          const bg = colour !== undefined
            ? homeBg[colour]
            : "linear-gradient(150deg,#ffffff,#fff7e0 65%,#eadfc2)";
          return (
            <div key={key} className="absolute flex items-center justify-center text-[11px] font-bold"
              style={{
                left: `${(c / 15) * 100}%`, top: `${(r / 15) * 100}%`,
                width: `${100 / 15}%`, height: `${100 / 15}%`,
                background: bg,
                color: "#b45309",
                border: "1px solid rgba(120,72,10,.4)",
                boxShadow: "inset 0 2px 2px rgba(255,255,255,.9), inset 0 -3px 4px rgba(120,72,10,.35), 0 1px 2px rgba(0,0,0,.22)",
                textShadow: "0 1px 0 rgba(255,255,255,.8)",
              }}>
              {cell.safe && cell.start === undefined ? "★" : ""}
            </div>
          );
        })}

        {/* glass gloss sweep over the board, under the tokens */}
        <div className="pointer-events-none absolute inset-0 z-[5]"
          style={{
            background: "linear-gradient(118deg, rgba(255,255,255,.30) 0%, rgba(255,255,255,.06) 34%, transparent 52%, rgba(120,72,10,.10) 100%)",
          }} />

        {/* metal pawn tokens */}
        {LUDO_PLAYERS.map((player) =>
          (game.tokens[player] ?? []).map((progress, token) => {
            const [r, c] = tokenPos(player, token, progress);
            const movable = player === game.turn && moves.includes(token);
            // Tokens sharing a square fan out slightly so every pawn stays
            // fully visible instead of hiding under another.
            const sharing = LUDO_PLAYERS.flatMap((pl) =>
              (game.tokens[pl] ?? []).map((pr, tk) => ({ pl, tk, pos: tokenPos(pl, tk, pr) })),
            ).filter((t) => Math.abs(t.pos[0] - r) < 0.01 && Math.abs(t.pos[1] - c) < 0.01);
            const slot = sharing.findIndex((t) => t.pl === player && t.tk === token);
            const fan = sharing.length > 1 ? (slot - (sharing.length - 1) / 2) * 9 : 0;
            const inBase = progress === -1;
            return (
              <button key={`${player}-${token}`} type="button" disabled={!movable}
                onClick={() => onToken(token)}
                aria-label={`${PAWN_NAME[player]} metal token ${token + 1}`}
                className="absolute z-10 transition-all duration-500"
                style={{
                  left: `${((c + 0.5) / 15) * 100}%`, top: `${((r + 0.5) / 15) * 100}%`,
                  width: inBase ? "7.2%" : "6.4%", height: inBase ? "7.9%" : "7%",
                  transform: `translate(calc(-50% + ${fan}px), -68%)`,
                  filter: movable ? "drop-shadow(0 0 7px rgba(251,191,36,.95))" : undefined,
                }}>
                <span className={`block h-full w-full ${movable ? "animate-bounce" : ""}`}>
                  <Pawn player={player} />
                </span>
              </button>
            );
          }),
        )}
      </div>
    </div>
  );
}
