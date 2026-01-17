"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState, useRef, Suspense } from "react";
import { getSocket } from "@/libs/socket";
import { useSearchParams, useRouter } from "next/navigation";

export default function GamePage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-slate-700">Loading game...</div>}>
      <GamePageContent />
    </Suspense>
  );
}

function GamePageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const code = searchParams.get("code") || "";

  const [role, setRole] = useState<string | null>(null);
  const [word, setWord] = useState<string | null>(null);
  const [players, setPlayers] = useState<any[]>([]);
  const [currentTurn, setCurrentTurn] = useState("");
  const [phase, setPhase] = useState<"speaking" | "voting">("speaking");
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [isEliminated, setIsEliminated] = useState(false);
  const [hasVoted, setHasVoted] = useState(false);
  const [showWinModal, setShowWinModal] = useState(false);
  const [winnerTeam, setWinnerTeam] = useState<string | null>(null);

  const mySocketIdRef = useRef<string>("");
  const localAudioRef = useRef<HTMLAudioElement | null>(null);
  const peersRef = useRef<Record<string, RTCPeerConnection>>({});
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);

  const vote = (playerId: string) => {
    if (hasVoted) return;

    const socket = getSocket();
    socket.emit("vote", { code, targetId: playerId });
    setHasVoted(true);
  };

  // Main socket listeners
  useEffect(() => {
    const socket = getSocket();

    console.log("📍 Setting up main game effect");
    console.log("  - Socket ID:", socket.id);
    console.log("  - Connected:", socket.connected);

    if (socket.connected) {
      mySocketIdRef.current = socket.id ?? "";
      console.log("My socket id:", socket.id);
    }
    socket.on("connect", () => {
      mySocketIdRef.current = socket.id ?? "";
      console.log("My socket id:", socket.id);
    });

    socket.on("yourRole", (r) => setRole(r));
    socket.on("yourWord", (w) => setWord(w));

    socket.on("turnStarted", (data) => {
      console.log("🎙️📨 TURN STARTED EVENT RECEIVED:", data);
      setCurrentTurn(data.name);
      if (Array.isArray(data.players)) {
        setPlayers(data.players.filter((p: any) => p.alive !== false));
      }

      if (data.playerId === mySocketIdRef.current && !isEliminated) {
        (async () => {
          if (!voiceEnabled) {
            console.log("🎙️ Mic not enabled yet; enabling now...");
            try {
              await ensureMicStream();
            } catch (err) {
              console.error("❌ Could not enable mic:", err);
              return;
            }
          }
          console.log("🎙️✅ MY TURN TO SPEAK - Starting speaker mode");
          try {
            await startSpeakingToAll(data.players || []);
          } catch (err) {
            console.error("Error starting to speak:", err);
          }
        })();
      } else {
        console.log("🎙️❌ NOT MY TURN - I'm listening");
      }
    });

    socket.on("turnEnded", () => {
      setCurrentTurn("");
      stopSpeaking();
    });

    socket.on("gameOver", (result) => {
      setWinnerTeam(result.winner);
      setShowWinModal(true);
      setTimeout(() => router.push('/'), 5000);
    });

    socket.on("votingStarted", ({ players }) => {
      setPhase("voting");
      setPlayers(players.filter((p: any) => p.alive !== false));
      setHasVoted(false);
    });

    socket.on("playerEliminated", (player) => {
      if (player && player.id === socket.id) setIsEliminated(true);
      setPhase("speaking");
    });

    socket.on("gameStarted", () => {
      console.log("📨 Game started event received!");
      setTimeout(() => {
        if (!word) socket.emit("requestWord", { code });
        if (!role) socket.emit("requestRole", { code });
      }, 1000);
    });

    return () => {
      socket.off("yourRole");
      socket.off("yourWord");
      socket.off("turnStarted");
      socket.off("turnEnded");
      socket.off("gameOver");
      socket.off("votingStarted");
      socket.off("playerEliminated");
      socket.off("gameStarted");
    };
  }, [voiceEnabled, isEliminated, router, code]);

  // Ensure we have a mic stream (reused across turns)
  const ensureMicStream = async () => {
    if (localStreamRef.current) {
      return localStreamRef.current;
    }

    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    localStreamRef.current = stream;
    setVoiceEnabled(true);

    // Optionally preview locally (muted)
    if (localAudioRef.current) {
      localAudioRef.current.srcObject = stream;
      localAudioRef.current.muted = true;
      await localAudioRef.current.play().catch(() => {});
    }

    return stream;
  };

  useEffect(() => {
    const socket = getSocket();

    const onOffer = async ({ from, offer }: any) => {
      console.log("📨 Received offer from:", from);
      console.log("📊 Offer SDP:", offer.type, offer.sdp?.slice(0, 100));
      
      // Create listener peer and set up connection
      const peer = createPeer(from, "listener");
      peersRef.current[from] = peer;

      console.log("✅ Listener peer created");

      try {
        await peer.setRemoteDescription(offer);
        console.log("🎯 Remote description set");

        const answer = await peer.createAnswer();
        console.log("📝 Answer created");
        
        await peer.setLocalDescription(answer);
        console.log("🎯 Local description set");

        socket.emit("webrtc-answer", {
          to: from,
          answer
        });
        console.log("📤 Answer sent back to speaker");
      } catch (err) {
        console.error("❌ Error in onOffer:", err);
      }
    };

    const onAnswer = async ({ from, answer }: any) => {
      console.log("📩 Received answer from:", from);
      const peer = peersRef.current[from];
      if (!peer) {
        console.error("❌ No peer found for:", from);
        return;
      }

      if (peer.signalingState !== "have-local-offer") {
        console.warn("⚠️ Ignoring duplicate answer from", from, "state:", peer.signalingState);
        return;
      }

      try {
        await peer.setRemoteDescription(answer);
        console.log("✅ Answer remote description set from:", from);
      } catch (err) {
        console.error("❌ Error in onAnswer:", err);
      }
    };

    const onIce = async ({ from, candidate }: any) => {
      console.log("🧊 Received ICE candidate from:", from);
      const peer = peersRef.current[from];
      if (peer && candidate) {
        try {
          await peer.addIceCandidate(candidate);
          console.log("✅ ICE candidate added");
        } catch (err) {
          console.error("❌ Error adding ICE candidate:", err);
        }
      } else {
        console.warn("⚠️ No peer for ICE candidate from:", from);
      }
    };

    socket.on("webrtc-offer", onOffer);
    socket.on("webrtc-answer", onAnswer);
    socket.on("webrtc-ice", onIce);

    return () => {
      socket.off("webrtc-offer", onOffer);
      socket.off("webrtc-answer", onAnswer);
      socket.off("webrtc-ice", onIce);
    };
  }, []);

  // Request role and word on mount if not yet received
  useEffect(() => {
    if (!role || !word) {
      const socket = getSocket();
      console.log("📨 Requesting role and word...");
      socket.emit("requestWord", { code });
      socket.emit("requestRole", { code });
    }
  }, [code]);

  const startSpeakingToAll = async (allPlayers: any[] = []) => {
    console.log("🎤 START SPEAKING - cleanup old peers");
    cleanupPeer();

    const socket = getSocket();
    
    try {
      console.log("🎤 Ensuring microphone access...");
      const stream = await ensureMicStream();
      console.log("✅ Microphone ready");
      // Verify we got audio tracks
      const audioTracks = stream.getAudioTracks();
    console.log("🎤 Audio tracks obtained:", audioTracks.length);
    audioTracks.forEach(track => {
      console.log(`  - Track: ${track.kind}, enabled: ${track.enabled}, state: ${track.readyState}`);
    });

    if (audioTracks.length === 0) {
      console.error("❌ No audio tracks available!");
      return;
    }

    // Use passed players or fallback to component state
    const playersToConnectTo = allPlayers.length > 0 
      ? allPlayers.filter(p => p.id !== mySocketIdRef.current && p.alive !== false)
      : players.filter(p => p.id !== mySocketIdRef.current && p.alive !== false);

    console.log("📞 Creating connections to", playersToConnectTo.length, "players:", playersToConnectTo.map(p => p.name));

    // Create and send offers to ALL players sequentially
    for (const player of playersToConnectTo) {
      try {
        console.log(`\n🎤 === Processing speaker connection to ${player.name} ===`);
        
        const peer = createPeer(player.id, "speaker");
        peersRef.current[player.id] = peer;
        console.log(`✅ Speaker peer created for ${player.name}`);

        // Add audio tracks to peer connection
        const tracksAdded = [];
        stream.getTracks().forEach(track => {
          console.log(`➕ Adding track to peer: kind=${track.kind}, enabled=${track.enabled}`);
          const sender = peer.addTrack(track, stream);
          tracksAdded.push(sender);
          console.log(`✅ Track added, sender:`, sender);
        });
        
        console.log(`📊 Total senders after adding tracks:`, peer.getSenders().length);

        // Create offer after tracks are added
        const offer = await peer.createOffer();
        console.log("📝 Offer created for", player.name);
        console.log("📊 Offer type:", offer.type);
        console.log("📊 Offer SDP length:", offer.sdp?.length);
        
        await peer.setLocalDescription(offer);
        console.log("📌 Local description set for", player.name);

        socket.emit("webrtc-offer", {
          to: player.id,
          offer
        });
        console.log(`✅ Offer sent to ${player.name}`);
      } catch (err) {
        console.error("❌ Error with player", player.name, ":", err);
        if (err instanceof Error) {
          console.error("Stack:", err.stack);
        }
      }
    }

    console.log("\n✅ 🎙️ Speaking to all players - COMPLETE");
  } catch (err) {
    console.error("❌ Error getting microphone:", err);
    alert("Microphone access denied!");
  }
  };


const stopSpeaking = () => {
  cleanupPeer();
};


const startLocalAudio = async () => {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: true
    });

    if (localAudioRef.current) {
      localAudioRef.current.srcObject = stream;
      localAudioRef.current.muted = true; // avoid echo
      localAudioRef.current.play();
    }

    console.log("🎙️ Microphone access granted");
  } catch (err) {
    alert("Microphone permission denied");
  }
};

const createPeer = (
  targetId: string,
  role: "speaker" | "listener"
) => {
  console.log(`🔧 Creating ${role} peer for ${targetId}`);
  
  const peer = new RTCPeerConnection({
    iceServers: [{ urls: "stun:stun.l.google.com:19302" }]
  });

  // Log connection state changes
  peer.onconnectionstatechange = () => {
    console.log(`🔗 Connection state (${role}):`, peer.connectionState);
  };

  peer.oniceconnectionstatechange = () => {
    console.log(`❄️ ICE connection state (${role}):`, peer.iceConnectionState);
  };

  const socket = getSocket();

  // 🔥 ONLY listener declares recvonly
  if (role === "listener") {
    console.log("📡 Setting up listener - adding recvonly transceiver");
    peer.addTransceiver("audio", { direction: "recvonly" });
  }

  peer.onicecandidate = (event) => {
    if (event.candidate) {
      console.log(`🧊 ICE candidate from ${role}:`, event.candidate.candidate);
      socket.emit("webrtc-ice", {
        to: targetId,
        candidate: event.candidate
      });
    }
  };

  peer.ontrack = (event) => {
    console.log("🎧 ontrack event fired! Receiving audio stream:", event.streams);
    console.log("🎧 Remote tracks:", event.track);

    if (remoteAudioRef.current) {
      console.log("📢 Setting audio element srcObject");
      if (remoteAudioRef.current.srcObject !== event.streams[0]) {
        remoteAudioRef.current.srcObject = event.streams[0];
        remoteAudioRef.current.play().catch(err => {
          console.error("❌ Error playing audio:", err);
        });
      }
    } else {
      console.error("❌ remoteAudioRef not found!");
    }
  };

  return peer;
};


useEffect(() => {
  const unlock = () => {
    if (remoteAudioRef.current) {
      remoteAudioRef.current.muted = false;
    }
  };

  document.addEventListener("click", unlock, { once: true });

  return () => document.removeEventListener("click", unlock);
}, []);



// const startSpeakingTo = async (targetSocketId: string) => {
//   // 🔥 VERY IMPORTANT
//   cleanupPeer();

//   const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
// localStreamRef.current = stream;

// const peer = createPeer(targetSocketId, "speaker");
// peerRef.current = peer;


//   // ✅ Add track ONLY here
//   stream.getTracks().forEach(track => {
//     peer.addTrack(track, stream);
//   });

//   const offer = await peer.createOffer();
//   await peer.setLocalDescription(offer);
//   const socket = getSocket();
//   socket.emit("webrtc-offer", {
//     to: targetSocketId,
//     offer
//   });

//   console.log("📤 Offer sent with fresh audio track");
// };





const cleanupPeer = () => {
  Object.values(peersRef.current).forEach(peer => peer.close());
  peersRef.current = {};

  if (localStreamRef.current) {
    localStreamRef.current.getTracks().forEach(t => t.stop());
    localStreamRef.current = null;
  }
};

  return (
    <main className="relative min-h-screen overflow-hidden bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-50 text-slate-800">
      <div className="absolute inset-0 opacity-30">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,_rgba(59,130,246,0.15),_transparent_60%)] animate-pulse" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_80%_20%,_rgba(139,92,246,0.15),_transparent_60%)] animate-pulse" style={{animationDelay: '2s'}} />
      </div>
      <div className="absolute inset-0 bg-[url('https://images.unsplash.com/photo-1557672172-298e090bd0f1?auto=format&fit=crop&w=1600&q=80')] bg-cover bg-center opacity-10 animate-[pan_80s_ease-in-out_infinite]" />

      {/* Winner Modal */}
      {showWinModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
          <div className="relative bg-gradient-to-br from-white via-blue-50 to-purple-50 rounded-3xl border-4 border-yellow-400 shadow-2xl p-12 max-w-2xl mx-4 text-center animate-[bounce_1s_ease-in-out_3]">
            {/* Confetti Effect */}
            <div className="absolute inset-0 overflow-hidden rounded-3xl">
              <div className="absolute top-0 left-1/4 w-3 h-3 bg-yellow-400 rounded-full animate-[fall_3s_linear_infinite]" style={{animationDelay: '0s'}} />
              <div className="absolute top-0 left-1/2 w-3 h-3 bg-blue-400 rounded-full animate-[fall_3s_linear_infinite]" style={{animationDelay: '0.5s'}} />
              <div className="absolute top-0 left-3/4 w-3 h-3 bg-purple-400 rounded-full animate-[fall_3s_linear_infinite]" style={{animationDelay: '1s'}} />
              <div className="absolute top-0 left-1/3 w-2 h-2 bg-green-400 rounded-full animate-[fall_2.5s_linear_infinite]" style={{animationDelay: '0.3s'}} />
              <div className="absolute top-0 left-2/3 w-2 h-2 bg-red-400 rounded-full animate-[fall_2.8s_linear_infinite]" style={{animationDelay: '0.7s'}} />
            </div>
            
            <div className="relative z-10">
              <div className="text-8xl mb-6 animate-bounce">🏆</div>
              <h1 className="text-5xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-yellow-500 via-orange-500 to-yellow-600 mb-4">
                VICTORY!
              </h1>
              <p className="text-3xl font-bold text-slate-800 mb-6">
                {winnerTeam === "Civilians" ? "🎉 Civilians Win!" : "🕵️ Spy Wins!"}
              </p>
              <p className="text-lg text-slate-600 mb-4">
                {winnerTeam === "Civilians" 
                  ? "The spy has been caught!" 
                  : "The spy remained undetected!"}
              </p>
              <div className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-blue-500 to-purple-500 text-white rounded-full font-semibold shadow-lg">
                <span className="animate-pulse">Returning to home...</span>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="relative max-w-7xl mx-auto p-6 space-y-6">
        {/* Back Button */}
        <button
          onClick={() => window.history.back()}
          className="px-4 py-2 rounded-xl border-2 border-slate-200 bg-white/80 backdrop-blur-xl shadow-lg hover:shadow-xl hover:-translate-y-0.5 transition-all text-slate-700 font-semibold flex items-center gap-2"
        >
          ← Back
        </button>
        
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-slate-200/60 bg-white/90 px-6 py-4 shadow-xl backdrop-blur-xl">
          <div>
            <p className="text-xs tracking-[0.25em] text-slate-500 font-medium">ROOM CODE</p>
            <h2 className="text-2xl font-bold text-slate-800">{code}</h2>
          </div>
          <div className="flex flex-wrap gap-3 items-center">
            <span className="px-4 py-2 rounded-xl border-2 border-green-200 bg-gradient-to-br from-green-50 to-green-100 text-green-700 text-sm font-semibold animate-pulse">
              🎙️ {currentTurn || "—"}
            </span>
          </div>
        </div>

        {/* Main Game Area with Circular Player Layout */}
        <div className="relative">
          {phase === "speaking" ? (
            <div className="space-y-6">
              {/* Circular Player Layout */}
              <div className="relative mx-auto" style={{width: '650px', height: '650px', maxWidth: '90vw', maxHeight: '90vw'}}>
                {/* Center - Role and Word */}
                <div className="absolute inset-0 flex items-center justify-center z-10">
                  <div className="text-center bg-white/95 backdrop-blur-xl rounded-3xl border-2 border-slate-200 shadow-2xl px-8 py-6">
                    <div className="text-6xl mb-4 animate-float">🕵️‍♂️</div>
                    <div className="space-y-3">
                      <div className="px-5 py-2.5 rounded-xl border-2 border-purple-200 bg-gradient-to-br from-purple-50 to-purple-100">
                        <p className="text-xs text-purple-600 font-medium mb-1">YOUR ROLE</p>
                        <p className="text-xl font-bold text-purple-700">{role === "spy" ? "🕵️ SPY" : role === "normal" ? "👤 CIVILIAN" : "—"}</p>
                      </div>
                      <div className="px-5 py-2.5 rounded-xl border-2 border-blue-200 bg-gradient-to-br from-blue-50 to-blue-100">
                        <p className="text-xs text-blue-600 font-medium mb-1">YOUR WORD</p>
                        <p className="text-xl font-bold text-blue-700">{word ?? "WAITING..."}</p>
                      </div>
                    </div>
                  </div>
                </div>
                {players.map((p, index) => {
                  const angle = (index * 360) / players.length - 90;
                  const radius = 42;
                  const x = 50 + radius * Math.cos((angle * Math.PI) / 180);
                  const y = 50 + radius * Math.sin((angle * Math.PI) / 180);
                  const isSpeaking = currentTurn === p.name;
                  
                  return (
                    <div
                      key={p.id}
                      className="absolute transform -translate-x-1/2 -translate-y-1/2 transition-all duration-500 z-20"
                      style={{ left: `${x}%`, top: `${y}%` }}
                    >
                      <div className={`relative ${
                        isSpeaking ? 'animate-pulse' : ''
                      }`}>
                        {isSpeaking && (
                          <div className="absolute inset-0 rounded-full bg-green-400 animate-ping opacity-75" style={{width: '100px', height: '100px', margin: '-10px'}} />
                        )}
                        <div className={`relative w-20 h-20 rounded-full flex items-center justify-center text-2xl font-bold text-white shadow-2xl ${
                          p.alive === false 
                            ? 'bg-gray-400 opacity-50' 
                            : isSpeaking
                            ? 'bg-gradient-to-br from-green-400 to-emerald-500 ring-4 ring-green-300'
                            : 'bg-gradient-to-br from-blue-400 to-purple-500'
                        }`}>
                          {p.name?.slice(0, 2)?.toUpperCase() || "P"}
                        </div>
                        {isSpeaking && (
                          <div className="absolute -top-2 -right-2 w-8 h-8 bg-green-500 rounded-full flex items-center justify-center shadow-lg animate-pulse">
                            <span className="text-white text-lg">🔊</span>
                          </div>
                        )}
                        <div className={`mt-2 text-center px-3 py-1.5 rounded-lg text-base font-semibold ${
                          isSpeaking 
                            ? 'bg-green-100 text-green-700' 
                            : 'bg-white/90 text-slate-700'
                        } shadow-md whitespace-nowrap`}>
                          {p.name}
                        </div>
                        {p.alive === false && (
                          <div className="absolute top-0 right-0 text-2xl">❌</div>
                        )}
                      </div>
                    </div>
                  );
                })}
                
                {/* Bottom - Waiting Status */}
                <div className="absolute bottom-0 left-1/2 transform -translate-x-1/2 text-center">
                  {!currentTurn ? (
                    <div className="bg-slate-100/95 backdrop-blur-xl rounded-2xl border-2 border-slate-200 shadow-xl px-6 py-3">
                      <p className="text-slate-600 font-semibold flex items-center gap-2">
                        <span className="text-2xl animate-pulse">⏳</span>
                        Waiting for turn...
                      </p>
                    </div>
                  ) : !voiceEnabled && !isEliminated && (
                    <button
                      onClick={async () => {
                        await ensureMicStream();
                      }}
                      className="rounded-xl bg-gradient-to-r from-blue-500 to-blue-600 px-6 py-3 text-white font-bold shadow-lg shadow-blue-500/30 hover:shadow-xl hover:-translate-y-0.5 transition-all"
                    >
                      🎤 Enable Microphone
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border-2 border-purple-200/60 bg-white/90 backdrop-blur-xl shadow-xl p-6">
              <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
                <div>
                  <h3 className="text-slate-800 font-bold text-2xl">🗳️ Voting Phase</h3>
                  <p className="text-slate-500 mt-1">Choose who you think is the spy</p>
                </div>
                <div className="flex gap-2">
                  <span className="px-4 py-2 rounded-xl border-2 border-purple-200 bg-gradient-to-br from-purple-50 to-purple-100 text-purple-700 text-sm font-semibold">
                    {role === "spy" ? "🕵️" : "👤"} {role ? role.toUpperCase() : "—"}
                  </span>
                  <span className="px-4 py-2 rounded-xl border-2 border-blue-200 bg-gradient-to-br from-blue-50 to-blue-100 text-blue-700 text-sm font-semibold">
                    💬 {word ?? "WAITING"}
                  </span>
                </div>
              </div>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {players.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-xl border-2 border-slate-200 bg-gradient-to-br from-slate-50 to-purple-50/30 px-4 py-4 flex flex-col gap-3 hover:shadow-lg transition-all"
                  >
                    <div className="flex items-center gap-3">
                      <div className="h-12 w-12 flex items-center justify-center rounded-full bg-gradient-to-br from-purple-400 to-blue-400 text-white font-bold text-lg shadow-lg">
                        {p.name?.slice(0, 2)?.toUpperCase() || "P"}
                      </div>
                      <div>
                        <p className="text-slate-800 font-semibold">{p.name}</p>
                        <p className="text-xs text-slate-500 flex items-center gap-1">
                          <span className="inline-block w-2 h-2 rounded-full bg-green-400"></span>
                          Alive
                        </p>
                      </div>
                    </div>
                    <button
                      disabled={hasVoted || isEliminated}
                      onClick={() => vote(p.id)}
                      className={`w-full px-4 py-2.5 rounded-lg font-semibold transition-all ${
                        isEliminated
                          ? "bg-gray-300 text-gray-500 cursor-not-allowed"
                          : hasVoted
                          ? "bg-gray-200 text-gray-400 cursor-not-allowed"
                          : "bg-gradient-to-r from-purple-500 to-blue-500 text-white shadow-lg shadow-purple-500/30 hover:shadow-xl hover:-translate-y-0.5"
                      }`}
                    >
                      {hasVoted ? "✓ Voted" : "Vote Out"}
                    </button>
                  </div>
                ))}
              </div>
              {hasVoted && (
                <div className="mt-5 text-center p-4 rounded-xl bg-green-100 border-2 border-green-200">
                  <p className="text-green-700 font-semibold">✔ Your vote has been submitted!</p>
                </div>
              )}
            </div>
          )}

          <audio ref={remoteAudioRef} autoPlay className="hidden" />
          <audio ref={localAudioRef} className="hidden" />
        </div>

        {isEliminated && (
          <div className="mt-6 rounded-2xl border-2 border-red-200 bg-red-50/80 backdrop-blur-xl px-6 py-5 text-center shadow-xl">
            <div className="text-4xl mb-2">👻</div>
            <p className="text-red-700 font-bold text-lg">You have been eliminated</p>
            <p className="text-red-600 text-sm mt-1">Now spectating the game...</p>
          </div>
        )}
      </div>
    </main>
  );
}
