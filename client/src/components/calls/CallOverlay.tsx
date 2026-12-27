import React, { useEffect, useRef, useState } from 'react';
import {
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  MonitorUp,
  Phone,
  PhoneOff,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useAppStore } from '@/stores/useAppStore';
import { useAuthStore } from '@/stores/useAuthStore';
import { getSocket } from '@/lib/socket';
import { AvatarBadge } from '@/components/ui/AvatarBadge';
import type { User } from '@/types';

const ICE_SERVERS: RTCConfiguration = {
  iceServers: (
    import.meta.env.VITE_STUN_SERVERS ||
    'stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302'
  )
    .split(',')
    .map((u: string) => ({ urls: u.trim() })),
};

export const CallOverlay: React.FC<{ peers?: User[]; onCallEnded?: () => void }> = ({
  peers = [],
  onCallEnded,
}) => {
  const { user } = useAuthStore();
  const { incomingCall, setIncomingCall, activeCall, setActiveCall, activeCallAutoAccept, toast } =
    useAppStore();

  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [screenOn, setScreenOn] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [mediaStatus, setMediaStatus] = useState<'idle' | 'ready' | 'denied' | 'connecting'>('idle');
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [peerIds, setPeerIds] = useState<string[]>([]);
  const [minimized, setMinimized] = useState(false);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const pcsRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());

  const findPeer = (id?: string) => (id ? peers.find((p) => p.id === id) : undefined);

  const getCallTitle = () => {
    if (!activeCall) return '';
    const others = (activeCall.participantIds || []).filter((id) => id !== user?.id);
    if (others.length === 0) return activeCall.isGroup ? 'Group Call' : 'Call';
    return others.map((id) => findPeer(id)?.displayName || 'Contact').join(', ');
  };

  const cleanupMedia = () => {
    pcsRef.current.forEach((pc) => pc.close());
    pcsRef.current.clear();
    pendingIceRef.current.clear();
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    screenStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    screenStreamRef.current = null;
    setRemoteStreams({});
    setPeerIds([]);
    setScreenOn(false);
    setElapsed(0);
    setMinimized(false);
    setMediaStatus('idle');
  };

  const flushPendingIce = async (peerId: string, pc: RTCPeerConnection) => {
    const queued = pendingIceRef.current.get(peerId) || [];
    pendingIceRef.current.delete(peerId);
    for (const cand of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch {
        // Ignore stale candidate
      }
    }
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
        'Mic/Camera blocked',
        'Allow microphone/camera permission to talk or show video.',
        'warning'
      );
    }
  };

  // Re-attach local video stream after un-minimizing
  useEffect(() => {
    if (!minimized && localVideoRef.current) {
      localVideoRef.current.srcObject = screenStreamRef.current || localStreamRef.current;
    }
  }, [minimized, camOn, screenOn]);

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
    };

    const onOffer = async ({ callId: cid, fromUserId, sdp }: any) => {
      if (cid !== callId) return;
      const pc = createPeerConnection(callId, fromUserId);
      await pc.setRemoteDescription(new RTCSessionDescription(sdp));
      await flushPendingIce(fromUserId, pc);
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket.emit('call:answer', { callId, targetUserId: fromUserId, sdp: answer });
    };

    const onAnswer = async ({ callId: cid, fromUserId, sdp }: any) => {
      if (cid !== callId) return;
      const pc = pcsRef.current.get(fromUserId);
      if (pc) {
        await pc.setRemoteDescription(new RTCSessionDescription(sdp));
        await flushPendingIce(fromUserId, pc);
      }
    };

    const onIce = async ({ callId: cid, fromUserId, candidate }: any) => {
      if (cid !== callId || !candidate) return;
      const pc = pcsRef.current.get(fromUserId);
      if (pc && pc.remoteDescription) {
        try {
          await pc.addIceCandidate(new RTCIceCandidate(candidate));
        } catch {
          // Ignore stale candidate
        }
      } else {
        const list = pendingIceRef.current.get(fromUserId) || [];
        list.push(candidate);
        pendingIceRef.current.set(fromUserId, list);
      }
    };

    const onPeerLeft = ({ callId: cid, userId: pid }: { callId: string; userId: string }) => {
      if (cid !== callId) return;
      pcsRef.current.get(pid)?.close();
      pcsRef.current.delete(pid);
      pendingIceRef.current.delete(pid);
      setPeerIds(Array.from(pcsRef.current.keys()));
      setRemoteStreams((prev) => {
        const next = { ...prev };
        delete next[pid];
        return next;
      });
    };

    const onRejected = ({ callId: cid }: { callId: string }) => {
      if (cid !== callId) return;
      toast('Call declined', undefined, 'info');
      if (!activeCall.isGroup) {
        cleanupMedia();
        setActiveCall(null);
        onCallEnded?.();
      }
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
    localStreamRef.current?.getAudioTracks().forEach((t) => {
      t.enabled = next;
    });
    if (activeCall) {
      getSocket()?.emit('call:media_state', {
        callId: activeCall.id,
        audio: next,
        video: camOn,
        screen: screenOn,
      });
    }
  };

  const toggleCam = async () => {
    const next = !camOn;
    if (next && (!localStreamRef.current || localStreamRef.current.getVideoTracks().length === 0)) {
      try {
        const videoStream = await navigator.mediaDevices.getUserMedia({ video: true });
        const track = videoStream.getVideoTracks()[0];
        if (!localStreamRef.current) localStreamRef.current = new MediaStream();
        localStreamRef.current.addTrack(track);
        pcsRef.current.forEach((pc) => pc.addTrack(track, localStreamRef.current!));
        if (localVideoRef.current) localVideoRef.current.srcObject = localStreamRef.current;
        setCamOn(true);
        return;
      } catch {
        toast('Camera blocked', 'Allow camera permission to turn on video.', 'warning');
        return;
      }
    }
    setCamOn(next);
    localStreamRef.current?.getVideoTracks().forEach((t) => {
      t.enabled = next;
    });
    if (activeCall) {
      getSocket()?.emit('call:media_state', {
        callId: activeCall.id,
        audio: micOn,
        video: next,
        screen: screenOn,
      });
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
        if (localVideoRef.current && localStreamRef.current) {
          localVideoRef.current.srcObject = localStreamRef.current;
        }
      };
    } catch {
      toast('Screen share cancelled', undefined, 'info');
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

  // Incoming Call Screen (clean WhatsApp style)
  if (incomingCall && !activeCall) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-[#0b141a]/95 p-8 text-white backdrop-blur-md">
        <div className="mt-10 flex flex-col items-center text-center">
          <p className="text-sm text-[#aebac1]">
            Incoming {incomingCall.call.mode === 'video' ? 'video' : 'voice'} call
          </p>
          <h2 className="mt-2 text-3xl font-semibold">{incomingCall.from.displayName}</h2>
          <p className="mt-1 text-sm text-[#8696a0]">@{incomingCall.from.username}</p>
          <div className="mt-8 rounded-full p-2 ring-4 ring-[#00a884]/30">
            <AvatarBadge user={incomingCall.from} size="xl" />
          </div>
        </div>

        <div className="mb-10 flex items-center gap-16">
          <button
            onClick={() => {
              getSocket()?.emit('call:reject', { callId: incomingCall.call.id });
              setIncomingCall(null);
            }}
            className="flex flex-col items-center gap-2"
          >
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#f15c6d] text-white shadow-lg">
              <PhoneOff className="h-7 w-7" />
            </span>
            <span className="text-xs text-[#aebac1]">Decline</span>
          </button>
          <button
            onClick={() => {
              const call = incomingCall.call;
              setIncomingCall(null);
              setActiveCall(call, true);
            }}
            className="flex flex-col items-center gap-2"
          >
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-[#00a884] text-white shadow-lg">
              {incomingCall.call.mode === 'video' ? (
                <Video className="h-7 w-7" />
              ) : (
                <Phone className="h-7 w-7" />
              )}
            </span>
            <span className="text-xs text-[#aebac1]">Accept</span>
          </button>
        </div>
      </div>
    );
  }

  if (!activeCall) return null;

  const remoteEntries = Object.entries(remoteStreams);
  const statusText =
    remoteEntries.length > 0
      ? formatTimer(elapsed)
      : peerIds.length > 0
        ? 'Connecting…'
        : mediaStatus === 'denied'
          ? 'No mic/cam access'
          : `Ringing… ${formatTimer(elapsed)}`;

  return (
    <div
      className={`fixed z-50 bg-[#0b141a] text-white shadow-2xl ${
        minimized
          ? 'bottom-20 right-4 w-72 overflow-hidden rounded-2xl border border-white/15 md:bottom-5'
          : 'inset-0 flex flex-col'
      }`}
    >
      {/* Call Header */}
      <div className="flex items-center justify-between bg-[#111b21] px-4 py-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold">{getCallTitle()}</p>
          <p className="text-xs text-[#8696a0]">{statusText}</p>
        </div>
        <button
          onClick={() => setMinimized((v) => !v)}
          className="rounded-full p-2 text-[#aebac1] hover:bg-white/10"
          title={minimized ? 'Expand' : 'Minimize'}
        >
          {minimized ? <Maximize2 className="h-4 w-4" /> : <Minimize2 className="h-4 w-4" />}
        </button>
      </div>

      {/* Stage */}
      {!minimized && (
        <div className="relative flex flex-1 flex-col items-center justify-center gap-4 overflow-hidden p-4 sm:flex-row">
          {remoteEntries.length === 0 ? (
            <div className="flex flex-col items-center text-center">
              <AvatarBadge
                user={findPeer((activeCall.participantIds || []).find((id) => id !== user?.id))}
                name={getCallTitle()}
                size="xl"
              />
              <h3 className="mt-4 text-xl font-semibold">{getCallTitle()}</h3>
              <p className="mt-1 text-sm text-[#8696a0]">
                {peerIds.length > 0 ? 'Connecting audio & video…' : 'Waiting for answer…'}
              </p>
            </div>
          ) : (
            <div
              className={`grid h-full w-full gap-3 ${
                remoteEntries.length === 1 ? 'grid-cols-1' : 'grid-cols-1 sm:grid-cols-2'
              }`}
            >
              {remoteEntries.map(([pid, stream]) => (
                <RemoteVideoTile
                  key={pid}
                  label={findPeer(pid)?.displayName || 'Contact'}
                  stream={stream}
                  muted={!speakerOn}
                />
              ))}
            </div>
          )}

          {/* Local Self-View PiP */}
          {(camOn || screenOn) && (
            <div className="absolute bottom-4 right-4 h-36 w-28 overflow-hidden rounded-xl border border-white/20 bg-black shadow-lg sm:h-40 sm:w-52">
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className="h-full w-full object-cover"
              />
            </div>
          )}
        </div>
      )}

      {/* Controls */}
      <div className="pb-safe flex items-center justify-center gap-3 bg-[#111b21] px-4 py-4">
        <button
          onClick={toggleMic}
          className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
            micOn ? 'bg-[#2a3942] text-white' : 'bg-white text-[#111b21]'
          }`}
          title={micOn ? 'Mute' : 'Unmute'}
        >
          {micOn ? <Mic className="h-5 w-5" /> : <MicOff className="h-5 w-5" />}
        </button>
        <button
          onClick={() => void toggleCam()}
          className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
            camOn ? 'bg-[#2a3942] text-white' : 'bg-white text-[#111b21]'
          }`}
          title={camOn ? 'Camera off' : 'Camera on'}
        >
          {camOn ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
        </button>
        <button
          onClick={() => setSpeakerOn((v) => !v)}
          className={`flex h-12 w-12 items-center justify-center rounded-full transition ${
            speakerOn ? 'bg-[#2a3942] text-white' : 'bg-white text-[#111b21]'
          }`}
          title={speakerOn ? 'Mute speaker' : 'Unmute speaker'}
        >
          {speakerOn ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
        </button>
        {!minimized && (
          <button
            onClick={() => void toggleScreenShare()}
            className={`hidden h-12 w-12 items-center justify-center rounded-full transition sm:flex ${
              screenOn ? 'bg-[#00a884] text-white' : 'bg-[#2a3942] text-white'
            }`}
            title="Share screen"
          >
            <MonitorUp className="h-5 w-5" />
          </button>
        )}
        <button
          onClick={handleLeave}
          className="flex h-12 w-14 items-center justify-center rounded-full bg-[#f15c6d] text-white transition hover:brightness-110"
          title="End call"
        >
          <PhoneOff className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
};

const RemoteVideoTile: React.FC<{ label: string; stream: MediaStream; muted: boolean }> = ({
  label,
  stream,
  muted,
}) => {
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream;
  }, [stream]);
  return (
    <div className="relative flex h-full min-h-[240px] w-full items-center justify-center overflow-hidden rounded-2xl bg-[#111b21]">
      <video ref={ref} autoPlay muted={muted} playsInline className="h-full w-full object-cover" />
      <div className="absolute bottom-3 left-3 rounded-full bg-black/60 px-3 py-1 text-xs font-medium">
        {label}
      </div>
    </div>
  );
};
