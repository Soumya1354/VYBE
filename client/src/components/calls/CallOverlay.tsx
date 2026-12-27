import React, { useEffect, useRef, useState } from 'react';
import {
  Maximize2,
  Mic,
  MicOff,
  MonitorUp,
  PhoneIncoming,
  PhoneOff,
  PictureInPicture2,
  Sparkles,
  Users,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { getSocket } from '@/lib/socket';
import { AvatarBadge } from '@/components/ui/AvatarBadge';

const ICE_SERVERS: RTCConfiguration = {
  iceServers: (import.meta.env.VITE_STUN_SERVERS || 'stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302')
    .split(',')
    .map((u: string) => ({ urls: u.trim() })),
};

export const CallOverlay: React.FC<{ onCallEnded?: () => void }> = ({ onCallEnded }) => {
  const { user } = useAuthStore();
  const { incomingCall, setIncomingCall, activeCall, setActiveCall, activeCallAutoAccept, toast } = useAppStore();

  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [screenOn, setScreenOn] = useState(false);
  const [blurBg, setBlurBg] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [mediaStatus, setMediaStatus] = useState<'idle' | 'ready' | 'denied' | 'connecting'>('idle');
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [peerIds, setPeerIds] = useState<string[]>([]);
  const [minimized, setMinimized] = useState(false);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const pcsRef = useRef<Map<string, RTCPeerConnection>>(new Map());

  const cleanupMedia = () => {
    pcsRef.current.forEach((pc) => pc.close());
    pcsRef.current.clear();
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    screenStreamRef.current = null;
    setRemoteStreams({});
    setPeerIds([]);
    setScreenOn(false);
    setElapsed(0);
    setMediaStatus('idle');
  };

  const createPeerConnection = (callId: string, targetUserId: string) => {
    const existing = pcsRef.current.get(targetUserId);
    if (existing) return existing;

    const pc = new RTCPeerConnection(ICE_SERVERS);
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((track) => {
        pc.addTrack(track, localStreamRef.current!);
      });
    }

    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        getSocket()?.emit('call:ice-candidate', {
          callId,
          targetUserId,
          candidate: ev.candidate,
        });
      }
    };

    pc.ontrack = (ev) => {
      const stream = ev.streams[0];
      if (stream) {
        setRemoteStreams((prev) => ({ ...prev, [targetUserId]: stream }));
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'connected') setMediaStatus('ready');
    };

    pcsRef.current.set(targetUserId, pc);
    setPeerIds(Array.from(pcsRef.current.keys()));
    return pc;
  };

  const acquireLocalMedia = async (mode: 'audio' | 'video') => {
    setMediaStatus('connecting');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: mode === 'video',
      });
      localStreamRef.current = stream;
      setCamOn(mode === 'video');
      setMicOn(true);
      setMediaStatus('ready');
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = stream;
      }
    } catch {
      setMediaStatus('denied');
      setCamOn(false);
      toast(
        'Camera/Mic unavailable',
        'Browser denied permission or no device detected. Signaling remains active.',
        'warning'
      );
    }
  };

  useEffect(() => {
    if (!activeCall) {
      cleanupMedia();
      return;
    }
    const socket = getSocket();
    if (!socket) return;

    const callId = activeCall.id;

    const start = async () => {
      await acquireLocalMedia(activeCall.mode);
      if (activeCallAutoAccept || activeCall.hostId !== user?.id) {
        socket.emit('call:accept', { callId }, async (resp: any) => {
          if (resp?.ok && Array.isArray(resp.existingPeers)) {
            for (const pid of resp.existingPeers) {
              const pc = createPeerConnection(callId, pid);
              const offer = await pc.createOffer();
              await pc.setLocalDescription(offer);
              socket.emit('call:offer', { callId, targetUserId: pid, sdp: offer });
            }
          }
        });
      }
    };
    void start();

    const onPeerJoined = ({ callId: cid, userId: pid }: { callId: string; userId: string }) => {
      if (cid !== callId) return;
      createPeerConnection(callId, pid);
      toast('Peer joined call', 'WebRTC connection negotiating…', 'info');
    };

    const onOffer = async ({ callId: cid, fromUserId, sdp }: any) => {
      if (cid !== callId) return;
      const pc = createPeerConnection(callId, fromUserId);
      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket.emit('call:answer', { callId, targetUserId: fromUserId, sdp: answer });
    };

    const onAnswer = async ({ callId: cid, fromUserId, sdp }: any) => {
      if (cid !== callId) return;
      const pc = pcsRef.current.get(fromUserId);
      if (pc) await pc.setRemoteDescription(new RTCSessionDescription(sdp));
    };

    const onIce = async ({ callId: cid, fromUserId, candidate }: any) => {
      if (cid !== callId) return;
      const pc = pcsRef.current.get(fromUserId);
      if (pc && candidate) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch {
          // Ignore stale candidate
        }
      }
    };

    const onPeerLeft = ({ callId: cid, userId: pid }: { callId: string; userId: string }) => {
      if (cid !== callId) return;
      pcsRef.current.get(pid)?.close();
      pcsRef.current.delete(pid);
      setPeerIds(Array.from(pcsRef.current.keys()));
      setRemoteStreams((prev) => {
        const next = { ...prev };
        delete next[pid];
        return next;
      });
    };

    const onRejected = ({ callId: cid }: { callId: string }) => {
      if (cid !== callId) return;
      toast('Call declined', 'The recipient declined your call.', 'info');
    };

    socket.on('call:peer_joined', onPeerJoined);
    socket.on('call:offer', onOffer);
    socket.on('call:answer', onAnswer);
    socket.on('call:ice-candidate', onIce);
    socket.on('call:peer_left', onPeerLeft);
    socket.on('call:rejected', onRejected);

    const timer = setInterval(() => setElapsed((e) => e + 1), 1000);

    return () => {
      clearInterval(timer);
      socket.off('call:peer_joined', onPeerJoined);
      socket.off('call:offer', onOffer);
      socket.off('call:answer', onAnswer);
      socket.off('call:ice-candidate', onIce);
      socket.off('call:peer_left', onPeerLeft);
      socket.off('call:rejected', onRejected);
    };
  }, [activeCall?.id]);

  const toggleMic = () => {
    const next = !micOn;
    setMicOn(next);
    localStreamRef.current?.getAudioTracks().forEach((t) => { t.enabled = next; });
    if (activeCall) {
      getSocket()?.emit('call:media_state', { callId: activeCall.id, audio: next, video: camOn, screen: screenOn });
    }
  };

  const toggleCam = () => {
    const next = !camOn;
    setCamOn(next);
    localStreamRef.current?.getVideoTracks().forEach((t) => { t.enabled = next; });
    if (activeCall) {
      getSocket()?.emit('call:media_state', { callId: activeCall.id, audio: micOn, video: next, screen: screenOn });
    }
  };

  const toggleScreenShare = async () => {
    if (!activeCall) return;
    if (screenOn) {
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
      const camTrack = localStreamRef.current?.getVideoTracks()[0];
      if (camTrack) {
        pcsRef.current.forEach((pc) => {
          const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
          if (sender) void sender.replaceTrack(camTrack);
        });
      }
      if (localVideoRef.current && localStreamRef.current) {
        localVideoRef.current.srcObject = localStreamRef.current;
      }
      setScreenOn(false);
      return;
    }
    try {
      const display = await navigator.mediaDevices.getDisplayMedia({ video: true });
      screenStreamRef.current = display;
      const track = display.getVideoTracks()[0];
      pcsRef.current.forEach((pc) => {
        const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
        if (sender) void sender.replaceTrack(track);
      });
      if (localVideoRef.current) localVideoRef.current.srcObject = display;
      setScreenOn(true);
      track.onended = () => {
        setScreenOn(false);
        if (localVideoRef.current && localStreamRef.current) localVideoRef.current.srcObject = localStreamRef.current;
      };
    } catch {
      toast('Screen share cancelled', undefined, 'info');
    }
  };

  const togglePiP = async () => {
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (localVideoRef.current && document.pictureInPictureEnabled) {
        await localVideoRef.current.requestPictureInPicture();
      }
    } catch {
      toast('PiP unavailable', 'Browser does not support Picture-in-Picture here.', 'info');
    }
  };

  const handleLeave = () => {
    if (activeCall) {
      getSocket()?.emit('call:leave', { callId: activeCall.id });
    }
    cleanupMedia();
    setActiveCall(null);
    onCallEnded?.();
  };

  const formatTimer = (sec: number) =>
    `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(sec % 60).padStart(2, '0')}`;

  // Incoming call modal
  if (incomingCall && !activeCall) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-md">
        <div className="glass-card w-full max-w-sm rounded-3xl p-6 text-center shadow-2xl">
          <div className="mx-auto mb-4 flex h-20 w-20 items-center justify-center rounded-full bg-emerald-500/15 ring-4 ring-emerald-500/20">
            <AvatarBadge user={incomingCall.from} size="xl" />
          </div>
          <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
            Incoming {incomingCall.call.mode} call
          </p>
          <h3 className="mt-1 text-xl font-bold">{incomingCall.from.displayName}</h3>
          <p className="text-xs text-muted">@{incomingCall.from.username}</p>

          <div className="mt-6 flex items-center justify-center gap-4">
            <button
              onClick={() => {
                getSocket()?.emit('call:reject', { callId: incomingCall.call.id });
                setIncomingCall(null);
              }}
              className="flex h-14 w-14 items-center justify-center rounded-full bg-rose-500 text-white shadow-lg transition hover:bg-rose-400"
              title="Decline"
            >
              <PhoneOff className="h-6 w-6" />
            </button>
            <button
              onClick={() => {
                const call = incomingCall.call;
                setIncomingCall(null);
                setActiveCall(call, true);
              }}
              className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500 text-white shadow-lg transition hover:bg-emerald-400"
              title="Accept"
            >
              <PhoneIncoming className="h-6 w-6" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!activeCall) return null;

  return (
    <div
      className={`fixed z-50 transition-all ${
        minimized
          ? 'bottom-5 right-5 w-80 overflow-hidden rounded-2xl shadow-2xl'
          : 'inset-4 flex flex-col rounded-3xl shadow-2xl lg:inset-10'
      } glass-card border border-white/15`}
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-vybe px-5 py-3">
        <div className="flex items-center gap-3">
          <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-400" />
          <div>
            <p className="text-sm font-bold">
              {activeCall.isGroup ? 'Group WebRTC Session' : 'Direct WebRTC Call'}
            </p>
            <p className="text-[11px] text-muted">
              {formatTimer(elapsed)} · {mediaStatus === 'ready' ? 'Media active' : mediaStatus === 'denied' ? 'Signaling only (no cam/mic)' : 'Negotiating…'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1 rounded-full border border-vybe bg-white/5 px-2.5 py-1 text-[11px] text-muted">
            <Users className="h-3.5 w-3.5" /> {1 + peerIds.length}
          </span>
          <button
            onClick={() => setMinimized(!minimized)}
            className="rounded-lg border border-vybe p-1.5 text-muted hover:text-white"
            title="Minimize / Expand"
          >
            <Maximize2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Stage */}
      {!minimized && (
        <div className="grid flex-1 grid-cols-1 gap-4 overflow-y-auto p-5 md:grid-cols-2">
          {/* Local tile */}
          <div className="relative flex min-h-[240px] items-center justify-center overflow-hidden rounded-2xl border border-vybe bg-slate-950/90">
            <video
              ref={localVideoRef}
              autoPlay
              muted
              playsInline
              className={`h-full w-full object-cover ${!camOn && !screenOn ? 'hidden' : ''} ${
                blurBg ? 'scale-105 brightness-95 contrast-105 blur-[1px]' : ''
              }`}
            />
            {(!camOn && !screenOn) && (
              <div className="flex flex-col items-center gap-3">
                <AvatarBadge user={user} size="xl" />
                <p className="text-xs text-muted">
                  {mediaStatus === 'denied' ? 'Camera / mic permission denied' : 'Camera turned off'}
                </p>
              </div>
            )}
            <div className="absolute bottom-3 left-3 flex items-center gap-2 rounded-full bg-black/65 px-3 py-1 text-xs font-medium backdrop-blur-md">
              <span>{user?.displayName} (You)</span>
              {!micOn && <MicOff className="h-3.5 w-3.5 text-rose-400" />}
            </div>
          </div>

          {/* Remote peers or real waiting state */}
          {Object.keys(remoteStreams).length === 0 ? (
            <div className="flex min-h-[240px] flex-col items-center justify-center rounded-2xl border border-dashed border-vybe bg-slate-950/50 p-6 text-center">
              <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-violet-500/15 text-violet-300">
                <Users className="h-7 w-7" />
              </div>
              <p className="text-sm font-semibold">
                {peerIds.length > 0 ? 'Establishing peer-to-peer WebRTC media…' : 'Waiting for participants to join'}
              </p>
              <p className="mt-1 max-w-xs text-xs text-muted">
                Socket.IO signaling is live. Open a second browser tab or invite a friend to connect a real WebRTC audio/video stream.
              </p>
            </div>
          ) : (
            Object.entries(remoteStreams).map(([pid, stream]) => (
              <RemoteVideoTile key={pid} peerId={pid} stream={stream} muted={!speakerOn} />
            ))
          )}
        </div>
      )}

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-center gap-2.5 border-t border-vybe px-4 py-3.5">
        <button
          onClick={toggleMic}
          className={`flex h-11 w-11 items-center justify-center rounded-2xl transition ${
            micOn ? 'bg-white/10 text-white hover:bg-white/20' : 'bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/40'
          }`}
          title={micOn ? 'Mute mic' : 'Unmute mic'}
        >
          {micOn ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
        </button>
        <button
          onClick={toggleCam}
          className={`flex h-11 w-11 items-center justify-center rounded-2xl transition ${
            camOn ? 'bg-white/10 text-white hover:bg-white/20' : 'bg-rose-500/20 text-rose-300 ring-1 ring-rose-500/40'
          }`}
          title={camOn ? 'Turn camera off' : 'Turn camera on'}
        >
          {camOn ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
        </button>
        <button
          onClick={() => void toggleScreenShare()}
          className={`flex h-11 w-11 items-center justify-center rounded-2xl transition ${
            screenOn ? 'bg-cyan-500/25 text-cyan-300 ring-1 ring-cyan-400/50' : 'bg-white/10 text-white hover:bg-white/20'
          }`}
          title="Share screen"
        >
          <MonitorUp className="h-5 w-5" />
        </button>
        <button
          onClick={() => setSpeakerOn(!speakerOn)}
          className={`flex h-11 w-11 items-center justify-center rounded-2xl transition ${
            speakerOn ? 'bg-white/10 text-white hover:bg-white/20' : 'bg-amber-500/20 text-amber-300'
          }`}
          title={speakerOn ? 'Mute speakers' : 'Unmute speakers'}
        >
          {speakerOn ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
        </button>
        <button
          onClick={() => setBlurBg(!blurBg)}
          className={`flex h-11 w-11 items-center justify-center rounded-2xl transition ${
            blurBg ? 'bg-violet-500/25 text-violet-300 ring-1 ring-violet-400/50' : 'bg-white/10 text-white hover:bg-white/20'
          }`}
          title="Soft focus filter"
        >
          <Sparkles className="h-5 w-5" />
        </button>
        <button
          onClick={() => void togglePiP()}
          className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10 text-white transition hover:bg-white/20"
          title="Picture in Picture"
        >
          <PictureInPicture2 className="h-5 w-5" />
        </button>
        <button
          onClick={handleLeave}
          className="flex h-11 items-center gap-2 rounded-2xl bg-rose-500 px-5 text-sm font-semibold text-white transition hover:bg-rose-400"
        >
          <PhoneOff className="h-4 w-4" /> Leave
        </button>
      </div>
    </div>
  );
};

const RemoteVideoTile: React.FC<{ peerId: string; stream: MediaStream; muted: boolean }> = ({
  peerId,
  stream,
  muted,
}) => {
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream;
  }, [stream]);
  return (
    <div className="relative min-h-[240px] overflow-hidden rounded-2xl border border-vybe bg-slate-950/90">
      <video ref={ref} autoPlay muted={muted} playsInline className="h-full w-full object-cover" />
      <div className="absolute bottom-3 left-3 rounded-full bg-black/65 px-3 py-1 text-xs font-medium backdrop-blur-md">
        Peer {peerId.slice(0, 6)}
      </div>
    </div>
  );
};
