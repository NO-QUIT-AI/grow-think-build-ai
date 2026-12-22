import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Copy, Dices, Gem, Mic, MicOff, Music, Phone, PhoneOff, Send, Users, Volume2, VolumeX,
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
  applyMove, awardWinDiamonds, freshLedger, isValidRoomCode, legalMoves, loopIndex,
  makeRoomCode, newLudoGame, receiveDiamonds, rollDice, SAFE_LOOP, sendDiamonds,
  type DiamondLedger, type LudoPlayer, type LudoState,
} from "@/lib/ludo";

// Ludo Dost: 2-player quick Ludo. Online rooms sync over a Supabase Realtime
// broadcast channel named by an unguessable-ish room code (no DB table, $0).
// Room chat rides the same channel; live voice is free WebRTC audio
// (phone-to-phone, free STUN) with signaling on the same channel.
// Diamonds are game TEST POINTS only (local ledger in this phase; a server
// ledger is the next phase) — no monetary value, no coin promise.

type Mode = "menu" | "local" | "online";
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
  1: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
};
const BASE_POS: Record<LudoPlayer, Array<[number, number]>> = {
  0: [[1.6, 1.6], [1.6, 3.4]],
  1: [[11.6, 11.6], [11.6, 13.4]],
};
const CENTER_POS: Record<LudoPlayer, Array<[number, number]>> = {
  0: [[6.7, 6.7], [6.7, 7.6]],
  1: [[7.6, 6.7], [7.6, 7.6]],
};

function tokenPos(player: LudoPlayer, token: number, progress: number): [number, number] {
  if (progress === -1) return BASE_POS[player][token] ?? [7, 7];
  if (progress >= 56) return CENTER_POS[player][token] ?? [7, 7];
  if (progress >= 51) return HOME_COL[player][progress - 51] ?? [7, 7];
  return LOOP[loopIndex(player, progress) ?? 0] ?? [7, 7];
}

const LEDGER_KEY = "nqai-ludo-diamonds";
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

  useEffect(() => { setLedger(loadLedger()); }, []);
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
    const iWon = mode === "local" || game.winner === mySeat;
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
        if (event.seq >= seqRef.current) { seqRef.current = event.seq; setGame(event.state); }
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

  const myTurn = mode === "local" || game.turn === mySeat;
  const moves = useMemo(() => (myTurn ? legalMoves(game) : []), [game, myTurn]);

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

  const turnLabel = game.winner !== null
    ? mode === "local"
      ? tx.playerWins(game.winner === 0 ? tx.red : tx.green)
      : game.winner === mySeat ? tx.youWin : tx.friendWins
    : mode === "local"
      ? tx.playerTurn(game.turn === 0 ? tx.red : tx.green)
      : myTurn ? tx.yourTurn : tx.friendTurn;

  return (
    <main className="mx-auto w-full max-w-xl px-3 pb-10 pt-4">
      <audio ref={remoteAudioRef} autoPlay playsInline className="hidden" />
      <header className="text-center">
        <h1 className="text-2xl font-bold">🎲 {tx.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{tx.subtitle}</p>
        <p className="mt-2 inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-3 py-1 text-sm font-semibold text-sky-600">
          <Gem className="h-4 w-4" /> {ledger.balance} {tx.diamonds}
        </p>
      </header>

      {mode === "menu" && (
        <section className="mt-6 space-y-3">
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
              onClick={() => joinChannel(joinCode, 1)}>{tx.joinRoom}</Button>
          </div>
          {room && (
            <Button className="h-12 w-full" variant="outline" onClick={() => joinChannel(room, 1)}>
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
            <div className={`flex h-16 w-16 items-center justify-center rounded-2xl border-2 text-3xl font-bold shadow ${rolling ? "animate-spin" : ""}`}
              aria-label="dice">
              {game.dice ?? "🎲"}
            </div>
            {game.winner === null ? (
              <Button className="h-14 px-8 text-lg" disabled={!myTurn || game.dice !== null || rolling}
                onClick={doRoll}>
                <Dices className="mr-2 h-6 w-6" /> {tx.roll}
              </Button>
            ) : (
              <Button className="h-14 px-8 text-lg" onClick={playAgain}>{tx.playAgain}</Button>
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

function Board({ game, moves, onToken }: {
  game: LudoState;
  moves: number[];
  onToken: (token: number) => void;
}) {
  const cells = useMemo(() => {
    const map = new Map<string, { safe?: boolean; home?: LudoPlayer; start?: LudoPlayer }>();
    LOOP.forEach(([r, c], i) => map.set(`${r},${c}`, { safe: SAFE_LOOP.has(i) }));
    ([0, 1] as LudoPlayer[]).forEach((p) => {
      HOME_COL[p].forEach(([r, c]) => map.set(`${r},${c}`, { home: p }));
    });
    return map;
  }, []);

  return (
    <div className="relative mx-auto mt-3 aspect-square w-full max-w-[520px] overflow-hidden rounded-2xl border-4 border-amber-900/70 shadow-xl"
      style={{ background: "linear-gradient(145deg,#fef3c7,#fde68a 45%,#fcd34d)" }}>
      {/* base yards */}
      <div className="absolute left-0 top-0 h-[40%] w-[40%] rounded-br-3xl bg-amber-500/90 shadow-inner" />
      <div className="absolute bottom-0 right-0 h-[40%] w-[40%] rounded-tl-3xl bg-emerald-600/85 shadow-inner" />
      <div className="absolute left-[6%] top-[6%] h-[28%] w-[28%] rounded-2xl bg-white/90 shadow" />
      <div className="absolute bottom-[6%] right-[6%] h-[28%] w-[28%] rounded-2xl bg-white/90 shadow" />
      {/* centre */}
      <div className="absolute left-[40%] top-[40%] flex h-[20%] w-[20%] items-center justify-center text-2xl"
        style={{ background: "conic-gradient(from 45deg,#f59e0b 0 25%,#f8fafc 0 50%,#10b981 0 75%,#f8fafc 0)" }}>
        🏠
      </div>
      {/* track cells */}
      {[...cells.entries()].map(([key, cell]) => {
        const [r = 0, c = 0] = key.split(",").map(Number);
        return (
          <div key={key} className="absolute flex items-center justify-center border border-black/25 text-[10px]"
            style={{
              left: `${(c / 15) * 100}%`, top: `${(r / 15) * 100}%`,
              width: `${100 / 15}%`, height: `${100 / 15}%`,
              background: cell.home === 0 ? "#fcd34d" : cell.home === 1 ? "#6ee7b7" : "#fffbeb",
              boxShadow: "inset 0 1px 2px rgba(0,0,0,.18)",
            }}>
            {cell.safe ? "★" : ""}
          </div>
        );
      })}
      {/* tokens — polished metal look: radial highlight, bevel ring, drop shadow */}
      {([0, 1] as LudoPlayer[]).map((player) =>
        game.tokens[player].map((progress, token) => {
          const [r, c] = tokenPos(player, token, progress);
          const movable = player === game.turn && moves.includes(token);
          const metal = player === 0
            ? "radial-gradient(circle at 32% 28%, #fffbeb 0%, #fde68a 18%, #fbbf24 42%, #d97706 72%, #92400e 100%)"
            : "radial-gradient(circle at 32% 28%, #ecfdf5 0%, #a7f3d0 18%, #34d399 42%, #047857 72%, #064e3b 100%)";
          return (
            <button key={`${player}-${token}`} type="button" disabled={!movable}
              onClick={() => onToken(token)}
              aria-label={`${player === 0 ? "golden" : "emerald"} metal token ${token + 1}`}
              className={`absolute z-10 flex items-center justify-center rounded-full font-bold text-white transition-all duration-500 ${movable ? "animate-bounce ring-4 ring-amber-300" : ""}`}
              style={{
                left: `${((c + 0.5) / 15) * 100}%`, top: `${((r + 0.5) / 15) * 100}%`,
                width: "5.6%", height: "5.6%", transform: "translate(-50%,-58%)",
                background: metal,
                border: "2px solid rgba(255,255,255,.85)",
                boxShadow: "0 4px 6px rgba(0,0,0,.45), inset 0 -3px 5px rgba(0,0,0,.45), inset 0 2px 3px rgba(255,255,255,.8)",
                textShadow: "0 1px 2px rgba(0,0,0,.6)",
                fontSize: "clamp(9px,2.4vw,14px)",
              }}>
              ♟
            </button>
          );
        }),
      )}
    </div>
  );
}
