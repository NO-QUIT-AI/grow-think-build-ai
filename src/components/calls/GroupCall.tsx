import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Loader2, Mic, MicOff, PhoneOff, Users, Video, VideoOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { getGroupCallIceServers } from "@/lib/webrtc-calls.functions";
import { formatCallDuration } from "@/lib/webrtc-call";
import { canAcceptPeer, isGroupSignal, shouldOffer, type GroupSignal } from "@/lib/group-call";
import { fetchRoomInvites, updateCallStatus, type CallInvite } from "@/lib/calls";
import { fetchBlockedByMe } from "@/lib/blocks";
import { fetchProfiles, nameOf, type CommunityProfile } from "@/lib/community";
import { supabase } from "@/integrations/supabase/client";

// Free mesh group call, max 4 people. Media is phone-to-phone per pair;
// signaling is Supabase Realtime broadcast on the group room channel.
// Leaving ends only my invite (host leaving ends the room for everyone);
// the rest keep talking. Blocked peers are never connected.
export function GroupCall({ roomId, type, userId }: { roomId: string; type: "audio" | "video"; userId: string }) {
  const navigate = useNavigate();
  const getIce = useServerFn(getGroupCallIceServers);
  const [failed, setFailed] = useState("");
  const [peerIds, setPeerIds] = useState<string[]>([]);
  const [profiles, setProfiles] = useState<Record<string, CommunityProfile>>({});
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [waiting, setWaiting] = useState(true);
  const streamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const endedRef = useRef(false);
  const invitesRef = useRef<CallInvite[]>([]);
  const sendRef = useRef<(signal: GroupSignal) => void>(() => {});
  const peerStreamsRef = useRef(new Map<string, MediaStream>());

  const leave = async () => {
    if (endedRef.current) return;
    endedRef.current = true;
    sendRef.current({ kind: "bye", from: userId });
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    try {
      // Host: end accepted invites, cancel ringing ones. Guest: end my own.
      for (const invite of invitesRef.current) {
        if (invite.status === "accepted") await updateCallStatus(invite.id, "ended").catch(() => {});
        else if (invite.status === "ringing" && invite.from_user === userId)
          await updateCallStatus(invite.id, "missed").catch(() => {});
      }
    } finally {
      void navigate({ to: "/messages" });
    }
  };

  useEffect(() => {
    if (waiting) return;
    const timer = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [waiting]);

  // Attach remote streams once their tiles render (track may arrive first).
  useEffect(() => {
    for (const peerId of peerIds) {
      const el = document.getElementById(`group-peer-${peerId}`) as HTMLVideoElement | HTMLAudioElement | null;
      const stream = peerStreamsRef.current.get(peerId);
      if (el && stream && el.srcObject !== stream) el.srcObject = stream;
    }
  }, [peerIds]);

  useEffect(() => {
    let cancelled = false;
    endedRef.current = false;
    const peers = new Map<string, { pc: RTCPeerConnection; stream: MediaStream; pendingIce: RTCIceCandidateInit[]; offered: boolean }>();
    const blocked = new Set<string>();
    let channel: ReturnType<typeof supabase.channel> | undefined;
    let announceTimer: number | undefined;
    let poll: number | undefined;

    const syncPeers = () => { if (!cancelled) setPeerIds([...peers.keys()]); };
    const dropPeer = (peerId: string) => {
      peers.get(peerId)?.pc.close();
      peers.delete(peerId);
      peerStreamsRef.current.delete(peerId);
      syncPeers();
    };

    const start = async () => {
      const invites = await fetchRoomInvites(roomId);
      invitesRef.current = invites;
      const { iceServers } = await getIce({ data: { roomId } });
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
        video: type === "video" ? { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 } } : false,
      });
      if (cancelled) { stream.getTracks().forEach((track) => track.stop()); return; }
      streamRef.current = stream;
      if (localVideoRef.current) localVideoRef.current.srcObject = stream;

      channel = supabase.channel(`group-call-signal-${roomId}`);
      const send = (signal: GroupSignal) => {
        void channel?.send({ type: "broadcast", event: "signal", payload: signal });
      };
      sendRef.current = send;

      const ensurePeer = (peerId: string) => {
        const existing = peers.get(peerId);
        if (existing) return existing;
        if (blocked.has(peerId) || !canAcceptPeer([...peers.keys()], peerId, userId)) return null;
        const pc = new RTCPeerConnection({ iceServers });
        const remoteStream = new MediaStream();
        const entry = { pc, stream: remoteStream, pendingIce: [] as RTCIceCandidateInit[], offered: false };
        peers.set(peerId, entry);
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));
        peerStreamsRef.current.set(peerId, remoteStream);
        pc.ontrack = (event) => {
          event.streams[0]?.getTracks().forEach((track) => remoteStream.addTrack(track));
          const el = document.getElementById(`group-peer-${peerId}`) as HTMLVideoElement | HTMLAudioElement | null;
          if (el) el.srcObject = remoteStream;
        };
        pc.onicecandidate = (event) => {
          if (event.candidate) send({ kind: "ice", from: userId, to: peerId, candidate: event.candidate.toJSON() });
        };
        pc.onconnectionstatechange = () => {
          if (pc.connectionState === "connected") setWaiting(false);
          if (pc.connectionState === "failed") dropPeer(peerId);
        };
        void fetchProfiles([peerId]).then((found) => {
          if (!cancelled) setProfiles((prev) => ({ ...prev, ...found }));
        }).catch(() => {});
        syncPeers();
        return entry;
      };

      const makeOffer = async (peerId: string) => {
        const entry = ensurePeer(peerId);
        if (!entry || entry.offered || entry.pc.signalingState !== "stable") return;
        const offer = await entry.pc.createOffer();
        await entry.pc.setLocalDescription(offer);
        entry.offered = true;
        send({ kind: "offer", from: userId, to: peerId, sdp: offer.sdp ?? "" });
      };

      channel
        .on("broadcast", { event: "signal" }, ({ payload }) => {
          if (!isGroupSignal(payload, userId) || cancelled) return;
          void (async () => {
            try {
              if (payload.kind === "bye") { dropPeer(payload.from); return; }
              if (blocked.has(payload.from)) return;
              if (!peers.has(payload.from) &&
                  await fetchBlockedByMe(userId, payload.from).catch(() => false)) {
                blocked.add(payload.from);
                return;
              }
              if (payload.kind === "ready") {
                if (shouldOffer(userId, payload.from)) await makeOffer(payload.from);
                else ensurePeer(payload.from);
              } else if (payload.kind === "offer") {
                const entry = ensurePeer(payload.from);
                if (!entry) return;
                await entry.pc.setRemoteDescription({ type: "offer", sdp: payload.sdp });
                for (const candidate of entry.pendingIce.splice(0))
                  await entry.pc.addIceCandidate(candidate).catch(() => {});
                const answer = await entry.pc.createAnswer();
                await entry.pc.setLocalDescription(answer);
                send({ kind: "answer", from: userId, to: payload.from, sdp: answer.sdp ?? "" });
              } else if (payload.kind === "answer") {
                const entry = peers.get(payload.from);
                if (!entry) return;
                await entry.pc.setRemoteDescription({ type: "answer", sdp: payload.sdp });
                for (const candidate of entry.pendingIce.splice(0))
                  await entry.pc.addIceCandidate(candidate).catch(() => {});
              } else if (payload.kind === "ice") {
                const entry = ensurePeer(payload.from);
                if (!entry) return;
                if (entry.pc.remoteDescription) await entry.pc.addIceCandidate(payload.candidate).catch(() => {});
                else entry.pendingIce.push(payload.candidate);
              }
            } catch { /* transient signaling race; ready re-announce recovers */ }
          })();
        })
        .subscribe((status) => {
          if (status !== "SUBSCRIBED" || cancelled) return;
          const announce = () => send({ kind: "ready", from: userId });
          announce();
          announceTimer = window.setInterval(announce, 3000);
        });

      // If the host ends the room (or my invite closes), leave too.
      poll = window.setInterval(() => {
        void fetchRoomInvites(roomId).then((rows) => {
          if (cancelled) return;
          invitesRef.current = rows;
          const mine = rows.filter((row) => row.from_user === userId || row.to_user === userId);
          const alive = mine.some((row) => row.status === "accepted" || row.status === "ringing");
          if (!alive && !endedRef.current) void leave();
        }).catch(() => {});
      }, 3000);
    };

    void start().catch((error) => {
      if (!cancelled)
        setFailed(
          error instanceof Error && error.name === "NotAllowedError"
            ? "Microphone/camera permission chahiye call ke liye."
            : error instanceof Error ? error.message : "Group call load nahi hui",
        );
    });

    return () => {
      cancelled = true;
      if (announceTimer !== undefined) window.clearInterval(announceTimer);
      if (poll !== undefined) window.clearInterval(poll);
      if (channel) void supabase.removeChannel(channel);
      peers.forEach((entry) => entry.pc.close());
      peers.clear();
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, type, userId]);

  if (failed)
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background px-4 text-center">
        <p role="alert" className="text-sm text-foreground">{failed}</p>
        <Button onClick={() => void navigate({ to: "/messages" })}>Messages par wapas</Button>
      </main>
    );

  return (
    <main className="flex min-h-dvh flex-col bg-background">
      <div className="flex items-center gap-2 px-4 py-3">
        <Users className="h-5 w-5 text-primary" />
        <p className="font-semibold text-foreground">Group {type} call</p>
        <span className="ml-auto rounded-full bg-secondary px-3 py-1 text-sm text-secondary-foreground">
          {waiting ? "Doston ka intezaar…" : formatCallDuration(seconds)} · {peerIds.length + 1}/4
        </span>
      </div>
      <div className="grid flex-1 grid-cols-2 gap-2 px-2">
        <div className="relative overflow-hidden rounded-xl bg-black">
          {type === "video" ? (
            <video ref={localVideoRef} autoPlay playsInline muted className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full min-h-40 items-center justify-center text-white">Aap</div>
          )}
          <span className="absolute bottom-2 left-2 rounded-full bg-black/50 px-2 py-0.5 text-xs text-white">Aap</span>
        </div>
        {peerIds.map((peerId) => (
          <div key={peerId} className="relative overflow-hidden rounded-xl bg-black">
            {type === "video" ? (
              <video id={`group-peer-${peerId}`} autoPlay playsInline className="h-full w-full object-cover" />
            ) : (
              <>
                <audio id={`group-peer-${peerId}`} autoPlay />
                <div className="flex h-full min-h-40 items-center justify-center px-2 text-center text-white">
                  {nameOf(profiles[peerId])}
                </div>
              </>
            )}
            <span className="absolute bottom-2 left-2 rounded-full bg-black/50 px-2 py-0.5 text-xs text-white">
              {nameOf(profiles[peerId])}
            </span>
          </div>
        ))}
        {peerIds.length === 0 && (
          <div className="flex min-h-40 items-center justify-center rounded-xl bg-secondary px-4 text-center text-sm text-secondary-foreground">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Dost join kar rahe hain…
          </div>
        )}
      </div>
      <div className="flex items-center justify-center gap-3 bg-background py-4">
        <Button variant="secondary" size="icon" aria-label={muted ? "Unmute microphone" : "Mute microphone"}
          onClick={() => {
            const next = !muted;
            streamRef.current?.getAudioTracks().forEach((track) => (track.enabled = !next));
            setMuted(next);
          }}>
          {muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
        </Button>
        {type === "video" && (
          <Button variant="secondary" size="icon" aria-label={cameraOff ? "Turn camera on" : "Turn camera off"}
            onClick={() => {
              const next = !cameraOff;
              streamRef.current?.getVideoTracks().forEach((track) => (track.enabled = !next));
              setCameraOff(next);
            }}>
            {cameraOff ? <VideoOff className="h-5 w-5" /> : <Video className="h-5 w-5" />}
          </Button>
        )}
        <Button variant="destructive" onClick={() => { toast.info("Group call chor di"); void leave(); }}
          className="flex items-center gap-2 rounded-full bg-destructive px-6 py-3 text-sm font-semibold text-destructive-foreground">
          <PhoneOff className="h-5 w-5" /> Leave
        </Button>
      </div>
    </main>
  );
}
