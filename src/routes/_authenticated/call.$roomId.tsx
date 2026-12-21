import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Loader2, Mic, MicOff, PhoneOff, Video, VideoOff, Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { getCallIceServers } from "@/lib/webrtc-calls.functions";
import { formatCallDuration, isCallSignal, type CallSignal } from "@/lib/webrtc-call";

import { useAuth } from "@/hooks/useAuth";
import { fetchCallInvite, sendCallSystemMessage, updateCallStatus } from "@/lib/calls";
import { supabase } from "@/integrations/supabase/client";
import { BlockReportMenu } from "@/components/community/BlockReportMenu";
import { GroupCall } from "@/components/calls/GroupCall";
import { isGroupRoom } from "@/lib/group-call";

type CallSearch = {
  type?: "audio" | "video" | undefined;
  friendId?: string | undefined;
  inviteId?: string | undefined;
};

export const Route = createFileRoute("/_authenticated/call/$roomId")({
  validateSearch: (search: Record<string, unknown>): CallSearch => ({
    type: search["type"] === "video" ? "video" : "audio",
    friendId: typeof search["friendId"] === "string" ? (search["friendId"] as string) : undefined,
    inviteId: typeof search["inviteId"] === "string" ? (search["inviteId"] as string) : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Call — NO QUIT AI" },
      { name: "description", content: "Private audio and video calls inside NO QUIT AI." },
      { property: "og:title", content: "Call — NO QUIT AI" },
      { property: "og:description", content: "Private audio and video calls inside NO QUIT AI." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: CallPage,
});

// Free WebRTC P2P call: media phone-to-phone, signaling over Supabase
// Realtime broadcast on a channel named by the unguessable invite id.
// Caller offers, callee answers; caller ICE-restarts on failure.
function CallPage() {
  const { roomId } = Route.useParams();
  const { type = "audio" } = Route.useSearch();
  const { user, loading } = useAuth();
  // Group rooms share this route; the 1-to-1 flow below is untouched.
  if (!isGroupRoom(roomId)) return <OneToOneCallPage />;
    if (loading)
      return (
        <main className="flex min-h-screen items-center justify-center bg-background">
          <Loader2 className="h-6 w-6 animate-spin text-primary" />
        </main>
      );
    if (!user)
      return (
        <main className="flex min-h-screen items-center justify-center bg-background">
          <Button asChild>
            <Link to="/auth">Sign in to join call</Link>
          </Button>
        </main>
      );
  return <GroupCall roomId={roomId} type={type} userId={user.id} />;
}

function OneToOneCallPage() {
  const { roomId } = Route.useParams();
  const { type = "audio", friendId, inviteId } = Route.useSearch();
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const getIce = useServerFn(getCallIceServers);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const endedRef = useRef(false);
  const peerRef = useRef<string | undefined>(undefined);
  const [failed, setFailed] = useState("");
  const [connected, setConnected] = useState(false);
  const [reconnecting, setReconnecting] = useState(false);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [seconds, setSeconds] = useState(0);

  const endCall = async () => {
    if (endedRef.current) return;
    endedRef.current = true;
    pcRef.current?.close();
    pcRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    try {
      const changed = inviteId && (await updateCallStatus(inviteId, "ended"));
      if (changed && user && peerRef.current)
        await sendCallSystemMessage(user.id, peerRef.current, user.id, `ended ${type}`);
    } catch {
      toast.error("Call ended; history couldn't be updated");
    } finally {
      void navigate({ to: "/messages", search: { u: peerRef.current } });
    }
  };

  useEffect(() => {
    if (!connected) return;
    const timer = window.setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
  }, [connected]);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    let validated = false;
    let channel: ReturnType<typeof supabase.channel> | undefined;
    let signalChannel: ReturnType<typeof supabase.channel> | undefined;
    let poll: number | undefined;
    let readyTimer: number | undefined;
    endedRef.current = false;
    setFailed("");
    setConnected(false);
    setSeconds(0);

    const start = async () => {
      if (!inviteId) throw new Error("Call invitation not found.");
      const invite = await fetchCallInvite(inviteId);
      if (
        !invite ||
        invite.room_id !== roomId ||
        invite.status !== "accepted" ||
        (invite.from_user !== user.id && invite.to_user !== user.id)
      ) {
        throw new Error("This call is no longer active, or you are not part of it.");
      }
      const peer = invite.from_user === user.id ? invite.to_user : invite.from_user;
      const isCaller = invite.from_user === user.id;
      if (invite.call_type !== type || (friendId && friendId !== peer))
        throw new Error("Call invitation doesn't match.");
      if (cancelled) return;
      validated = true;
      peerRef.current = peer;

      const refresh = () => {
        void fetchCallInvite(inviteId)
          .then((row) => {
            if (!cancelled && row?.status !== "accepted") void endCall();
          })
          .catch(() => {});
      };
      channel = supabase
        .channel(`active-call-${inviteId}`)
        .on(
          "postgres_changes",
          { event: "UPDATE", schema: "public", table: "call_invites", filter: `id=eq.${inviteId}` },
          refresh,
        )
        .subscribe();
      poll = window.setInterval(refresh, 2000);

      const { iceServers } = await getIce({ data: { inviteId, roomId } });
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
        video: type === "video" ? { facingMode: "user", width: { ideal: 1280 }, height: { ideal: 720 } } : false,
      });
      if (cancelled) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      streamRef.current = stream;
      if (localVideoRef.current) localVideoRef.current.srcObject = stream;

      const pc = new RTCPeerConnection({ iceServers });
      pcRef.current = pc;
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));
      const remoteStream = new MediaStream();
      pc.ontrack = (event) => {
        event.streams[0]?.getTracks().forEach((track) => remoteStream.addTrack(track));
        if (remoteVideoRef.current) remoteVideoRef.current.srcObject = remoteStream;
        if (remoteAudioRef.current) remoteAudioRef.current.srcObject = remoteStream;
      };

      signalChannel = supabase.channel(`call-signal-${inviteId}`);
      const send = (signal: CallSignal) => {
        void signalChannel?.send({ type: "broadcast", event: "signal", payload: signal });
      };
      let offered = false;
      const makeOffer = async (iceRestart = false) => {
        if (pc.signalingState !== "stable" && !iceRestart) return;
        const offer = await pc.createOffer(iceRestart ? { iceRestart: true } : undefined);
        await pc.setLocalDescription(offer);
        offered = true;
        send({ kind: "offer", from: user.id, sdp: offer.sdp ?? "" });
      };
      pc.onicecandidate = (event) => {
        if (event.candidate) send({ kind: "ice", from: user.id, candidate: event.candidate.toJSON() });
      };
      pc.onconnectionstatechange = () => {
        if (cancelled) return;
        if (pc.connectionState === "connected") {
          setConnected(true);
          setReconnecting(false);
        } else if (pc.connectionState === "disconnected" || pc.connectionState === "failed") {
          setReconnecting(true);
          if (isCaller) void makeOffer(true).catch(() => {});
        }
      };

      const pendingIce: RTCIceCandidateInit[] = [];
      signalChannel
        .on("broadcast", { event: "signal" }, ({ payload }) => {
          if (!isCallSignal(payload, peer) || cancelled) return;
          void (async () => {
            try {
              if (payload.kind === "ready") {
                if (isCaller && !offered) await makeOffer();
              } else if (payload.kind === "offer" && !isCaller) {
                await pc.setRemoteDescription({ type: "offer", sdp: payload.sdp });
                for (const candidate of pendingIce.splice(0)) await pc.addIceCandidate(candidate).catch(() => {});
                const answer = await pc.createAnswer();
                await pc.setLocalDescription(answer);
                send({ kind: "answer", from: user.id, sdp: answer.sdp ?? "" });
              } else if (payload.kind === "answer" && isCaller) {
                await pc.setRemoteDescription({ type: "answer", sdp: payload.sdp });
                for (const candidate of pendingIce.splice(0)) await pc.addIceCandidate(candidate).catch(() => {});
              } else if (payload.kind === "ice") {
                if (pc.remoteDescription) await pc.addIceCandidate(payload.candidate).catch(() => {});
                else pendingIce.push(payload.candidate);
              } else if (payload.kind === "bye") {
                void endCall();
              }
            } catch {
              /* transient signaling race; ICE restart/poll recovers or ends */
            }
          })();
        })
        .subscribe((status) => {
          if (status !== "SUBSCRIBED" || cancelled) return;
          // Announce until connected so a late-joining peer still hears us.
          const announce = () => send({ kind: "ready", from: user.id });
          announce();
          readyTimer = window.setInterval(() => {
            if (pc.connectionState === "connected") {
              if (readyTimer !== undefined) window.clearInterval(readyTimer);
              return;
            }
            announce();
            if (isCaller && !offered) void makeOffer().catch(() => {});
          }, 2000);
        });
    };
    void start().catch((error) => {
      if (!cancelled)
        setFailed(
          error instanceof Error && error.name === "NotAllowedError"
            ? "Microphone/camera permission chahiye call ke liye."
            : error instanceof Error
              ? error.message
              : "Couldn't load the call",
        );
    });

    return () => {
      cancelled = true;
      if (poll !== undefined) window.clearInterval(poll);
      if (readyTimer !== undefined) window.clearInterval(readyTimer);
      if (channel) void supabase.removeChannel(channel);
      if (signalChannel) void supabase.removeChannel(signalChannel);
      pcRef.current?.close();
      pcRef.current = null;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      if (validated && !endedRef.current && inviteId)
        void updateCallStatus(inviteId, "ended").catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, roomId, type, friendId, inviteId]);

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </main>
    );
  }
  if (!user)
    return (
      <main className="flex min-h-screen items-center justify-center bg-background">
        <Button asChild>
          <Link to="/auth">Sign in to join call</Link>
        </Button>
      </main>
    );

  return (
    <main className="flex min-h-dvh flex-col bg-background">
      <div className="relative min-h-[70dvh] flex-1 overflow-hidden bg-black">
        {type === "video" ? (
          <video ref={remoteVideoRef} autoPlay playsInline className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white">
            <p className="text-lg font-semibold">Audio call</p>
            <p className="text-sm opacity-80">
              {connected ? formatCallDuration(seconds) : reconnecting ? "Reconnecting…" : "Connecting…"}
            </p>
          </div>
        )}
        <audio ref={remoteAudioRef} autoPlay />
        {type === "video" && (
          <video
            ref={localVideoRef}
            autoPlay
            playsInline
            muted
            className="absolute bottom-4 right-4 h-36 w-24 rounded-xl object-cover shadow-lg"
          />
        )}
        {type === "video" && (
          <p className="absolute left-4 top-4 rounded-full bg-black/50 px-3 py-1 text-sm text-white">
            {connected ? formatCallDuration(seconds) : reconnecting ? "Reconnecting…" : "Connecting…"}
          </p>
        )}
        {failed && (
          <div role="alert" className="absolute inset-0 flex items-center justify-center px-4 text-center">
            <p className="text-sm text-white">{failed}</p>
          </div>
        )}
      </div>
      <div className="flex items-center justify-center gap-3 bg-background py-4">
        <Button
          variant="secondary"
          size="icon"
          aria-label={muted ? "Unmute microphone" : "Mute microphone"}
          onClick={() => {
            const next = !muted;
            streamRef.current?.getAudioTracks().forEach((track) => (track.enabled = !next));
            setMuted(next);
          }}
        >
          {muted ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
        </Button>
        {type === "video" && (
          <Button
            variant="secondary"
            size="icon"
            aria-label={cameraOff ? "Turn camera on" : "Turn camera off"}
            onClick={() => {
              const next = !cameraOff;
              streamRef.current?.getVideoTracks().forEach((track) => (track.enabled = !next));
              setCameraOff(next);
            }}
          >
            {cameraOff ? <VideoOff className="h-5 w-5" /> : <Video className="h-5 w-5" />}
          </Button>
        )}
        <Button
          variant="secondary"
          size="icon"
          aria-label={speakerOn ? "Mute speaker" : "Unmute speaker"}
          onClick={() => {
            const next = !speakerOn;
            if (remoteAudioRef.current) remoteAudioRef.current.volume = next ? 1 : 0;
            if (remoteVideoRef.current) remoteVideoRef.current.volume = next ? 1 : 0;
            setSpeakerOn(next);
          }}
        >
          {speakerOn ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
        </Button>
        {friendId && (
          <BlockReportMenu
            meId={user.id}
            otherId={friendId}
            otherName="NO QUIT AI member"
            context="call"
            variant="secondary"
            onBlocked={() => void endCall()}
          />
        )}
        <Button
          variant="destructive"
          onClick={() => void endCall()}
          className="flex items-center gap-2 rounded-full bg-destructive px-6 py-3 text-sm font-semibold text-destructive-foreground transition-transform hover:scale-105"
        >
          <PhoneOff className="h-5 w-5" /> End Call
        </Button>
      </div>
    </main>
  );
}
