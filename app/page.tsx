"use client";

import { useState, useRef, useEffect } from "react";
import axios from "axios";
import { getSocket } from "@/libs/socket";
import { useRouter } from "next/navigation";

export default function HomePage() {
  const [name, setName] = useState("");
  const [roomCode, setRoomCode] = useState("");
  const [isCreating, setIsCreating] = useState(false);
  const [isJoining, setIsJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [backendReady, setBackendReady] = useState(false);
  const [backendError, setBackendError] = useState(false);
  const router = useRouter();
  const audioRef = useRef<HTMLAudioElement>(null);
  const backendTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Health check on mount
  useEffect(() => {
    const checkBackend = async () => {
      try {
        const BACKEND_URL = process.env.NEXT_PUBLIC_BACKEND_URL || "http://localhost:4000";
        
        // Using axios for health check
        const response = await axios.get(`${BACKEND_URL}/`, {
          timeout: 150000, 
        });

        if (response.status === 200) {
          setBackendReady(true);
          setBackendError(false);
        } else {
          setBackendError(true);
        }
      } catch (err) {
        console.error("Backend health check failed:", err);
        setBackendError(true);
      }
    };

    checkBackend();

    // Set timeout for 1.5 minutes
    backendTimeoutRef.current = setTimeout(() => {
      if (!backendReady) {
        setBackendError(true);
      }
    }, 90000); // 1.5 minutes

    return () => {
      if (backendTimeoutRef.current) {
        clearTimeout(backendTimeoutRef.current);
      }
    };
  }, []);

  const handleReload = () => {
    setBackendReady(false);
    setBackendError(false);
    window.location.reload();
  };

  useEffect(() => {
    const handleInteraction = () => {
      if (audioRef.current) {
        audioRef.current.play().catch(() => {});
      }
    };
    document.addEventListener('click', handleInteraction, { once: true });
    return () => document.removeEventListener('click', handleInteraction);
  }, []);

  const createRoom = () => {
    if (!name) {
      setError("Enter your name");
      return;
    }

    setError(null);
    setIsCreating(true);

    const socket = getSocket();
    const onError = (msg: string) => {
      setError(msg);
      setIsCreating(false);
    };

    socket.once("error", onError);
    socket.emit("createRoom");

    socket.once("roomCreated", (room) => {
      socket.emit("joinRoom", {
        code: room.code,
        name
      });

      setIsCreating(false);
      router.push(`/lobby?code=${room.code}&name=${name}&host=true`);
    });
  };

  const joinRoom = () => {
    if (!name || !roomCode) {
      setError("Fill all fields");
      return;
    }

    setError(null);
    setIsJoining(true);

    const socket = getSocket();
    const onError = (msg: string) => {
      setError(msg);
      setIsJoining(false);
    };

    socket.once("error", onError);
    socket.emit("joinRoom", {
      code: roomCode,
      name
    });

    socket.once("roomUpdated", () => {
      setIsJoining(false);
      router.push(`/lobby?code=${roomCode}&name=${name}&host=false`);
    });
  };

  return (
    <main className="min-h-screen relative flex items-center justify-center overflow-hidden bg-gradient-to-br from-slate-50 via-blue-50 to-purple-50 text-slate-800">
      <audio ref={audioRef} autoPlay loop>
        <source src="https://assets.mixkit.co/music/32/32.mp3" type="audio/mpeg" />
      </audio>
      <div className="absolute inset-0 opacity-30">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_30%,_rgba(59,130,246,0.15),_transparent_50%)] animate-pulse" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_80%_20%,_rgba(147,51,234,0.15),_transparent_50%)] animate-pulse" style={{animationDelay: '1s'}} />
      </div>
      <div className="absolute inset-0 bg-[url('https://images.unsplash.com/photo-1550745165-9bc0b252726f?auto=format&fit=crop&w=1600&q=80')] bg-cover bg-center opacity-5 animate-[pan_60s_ease-in-out_infinite]" />

      {!backendReady && !backendError && (
        <div className="relative w-[420px] max-w-full rounded-3xl border-2 border-slate-200/60 bg-white/80 px-7 py-8 shadow-[0_8px_32px_rgba(0,0,0,0.12)] backdrop-blur-xl flex flex-col items-center justify-center min-h-[300px]">
          <div className="text-center">
            <div className="inline-block mb-4">
              <div className="w-16 h-16 rounded-full border-4 border-blue-200 border-t-blue-500 animate-spin" />
            </div>
            <p className="text-slate-600 font-semibold">Connecting to backend...</p>
            <p className="text-xs text-slate-500 mt-2">Please wait</p>
          </div>
        </div>
      )}

      {backendError && (
        <div className="relative w-[420px] max-w-full rounded-3xl border-2 border-red-200 bg-red-50/80 px-7 py-8 shadow-[0_8px_32px_rgba(0,0,0,0.12)] backdrop-blur-xl flex flex-col items-center justify-center min-h-[300px]">
          <div className="text-center">
            <div className="text-6xl mb-4">⚠️</div>
            <p className="text-red-700 font-bold text-lg mb-2">Backend Offline</p>
            <p className="text-red-600 text-sm mb-6">Unable to connect to the backend server. Please try again.</p>
            <button
              onClick={handleReload}
              className="w-full rounded-xl bg-gradient-to-r from-red-500 to-red-600 px-4 py-3.5 text-white font-semibold shadow-lg shadow-red-500/30 hover:shadow-xl hover:shadow-red-500/40 hover:-translate-y-0.5 transition-all"
            >
              🔄 Reload
            </button>
          </div>
        </div>
      )}

      {backendReady && !backendError && (
        <div className="relative w-[420px] max-w-full rounded-3xl border-2 border-slate-200/60 bg-white/80 px-7 py-8 shadow-[0_8px_32px_rgba(0,0,0,0.12)] backdrop-blur-xl">
          <div className="text-center mb-6">
            <div className="inline-block mb-2 text-4xl">🕵️</div>
            <p className="text-xs tracking-[0.35em] text-slate-500 font-medium">SHADOW SIGNAL</p>
            <h1 className="text-2xl font-semibold text-slate-800 mt-2">Multiplayer Social Deduction</h1>
          </div>

          <label className="text-xs text-slate-600 font-medium">PLAYER NAME</label>
          <input
            className="mt-1 mb-4 w-full rounded-xl border-2 border-slate-200 bg-slate-50/50 px-4 py-3 text-slate-800 placeholder-slate-400 outline-none focus:border-blue-400 focus:bg-white transition"
            placeholder="Enter codename"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />

          {error && (
            <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-700 shadow-inner">
              {error}
            </div>
          )}

          <button
            onClick={createRoom}
            disabled={isCreating}
            className={`w-full mb-4 rounded-xl px-4 py-3.5 text-white font-semibold shadow-lg transition-all ${
              isCreating
                ? "bg-blue-400 cursor-not-allowed shadow-blue-400/30"
                : "bg-gradient-to-r from-blue-500 to-blue-600 shadow-blue-500/30 hover:shadow-xl hover:shadow-blue-500/40 hover:-translate-y-0.5"
            }`}
          >
            {isCreating ? "⏳ Creating..." : "🎮 CREATE ROOM"}
          </button>

          <div className="h-px w-full bg-gradient-to-r from-transparent via-slate-300 to-transparent my-4" />

          <label className="text-xs text-slate-600 font-medium">ROOM CODE</label>
          <input
            className="mt-1 mb-3 w-full rounded-xl border-2 border-slate-200 bg-slate-50/50 px-4 py-3 text-slate-800 placeholder-slate-400 outline-none focus:border-purple-400 focus:bg-white transition uppercase"
            placeholder="E.g. ABCD"
            value={roomCode}
            onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
          />

          <button
            onClick={joinRoom}
            disabled={isJoining}
            className={`w-full rounded-xl px-4 py-3.5 text-white font-semibold shadow-lg transition-all ${
              isJoining
                ? "bg-purple-400 cursor-not-allowed shadow-purple-400/30"
                : "bg-gradient-to-r from-purple-500 to-purple-600 shadow-purple-500/30 hover:shadow-xl hover:shadow-purple-500/40 hover:-translate-y-0.5"
            }`}
          >
            {isJoining ? "⏳ Joining..." : "🔑 JOIN ROOM"}
          </button>
        </div>
      )}
    </main>
  );
}
