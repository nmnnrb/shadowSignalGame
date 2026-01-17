"use client";

export const dynamic = "force-dynamic";

import { useEffect, useRef, useState, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { getSocket } from "@/libs/socket";

export default function LobbyPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-slate-700">Loading lobby...</div>}>
      <LobbyPageContent />
    </Suspense>
  );
}

function LobbyPageContent() {
  const params = useSearchParams();
  const router = useRouter();
  const audioRef = useRef<HTMLAudioElement>(null);

  const code = params.get("code")!;
  const name = params.get("name")!;
  const isHost = params.get("host") === "true";

  const [players, setPlayers] = useState<any[]>([]);
  const [mode, setMode] = useState<"spy" | "infiltrator">("spy");
  const singleRef = useRef(false);

  useEffect(() => {
    const handleInteraction = () => {
      if (audioRef.current) {
        audioRef.current.play().catch(() => {});
      }
    };
    document.addEventListener('click', handleInteraction, { once: true });
    return () => document.removeEventListener('click', handleInteraction);
  }, []);

  useEffect(() => {
    const socket = getSocket();
  
    socket.emit("joinRoom", { code, name });
    singleRef.current = true;

    socket.on("roomUpdated", (room) => {
      setPlayers(room.players);
    });
  
    socket.on("gameStarted", () => {
      router.push(`/game?code=${code}`);
    });
  
    return () => {
      socket.off("roomUpdated");
      socket.off("gameStarted");
    };
  }, []);
  

  const startGame = () => {
    const socket = getSocket();
    socket.emit("setMode", { code, mode });
    socket.emit("startGame", { code });

    
  };

  return (
    <main className="min-h-screen relative overflow-hidden bg-gradient-to-br from-slate-50 via-indigo-50 to-purple-50 text-slate-800 p-6">
      <audio ref={audioRef} autoPlay loop>
        <source src="https://assets.mixkit.co/music/32/32.mp3" type="audio/mpeg" />
      </audio>
      <div className="absolute inset-0 opacity-20">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,_rgba(99,102,241,0.2),_transparent_50%)] animate-pulse" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_70%_60%,_rgba(168,85,247,0.2),_transparent_50%)] animate-pulse" style={{animationDelay: '1.5s'}} />
      </div>
      <div className="absolute inset-0 bg-[url('https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&w=1600&q=80')] bg-cover bg-center opacity-5 animate-[pan_50s_linear_infinite]" />

      <div className="relative max-w-5xl mx-auto">
        <button
          onClick={() => router.push('/')}
          className="mb-4 px-4 py-2 rounded-xl border-2 border-slate-200 bg-white/80 backdrop-blur-xl shadow-lg hover:shadow-xl hover:-translate-y-0.5 transition-all text-slate-700 font-semibold flex items-center gap-2"
        >
          ← Back to Home
        </button>
        <header className="flex items-center justify-between mb-6 rounded-2xl border-2 border-slate-200/60 bg-white/80 backdrop-blur-xl shadow-lg p-5">
          <div>
            <p className="text-xs tracking-[0.3em] text-slate-500 font-medium">ROOM CODE</p>
            <h2 className="text-3xl font-bold text-slate-800 mt-1 tracking-wider">{code}</h2>
          </div>
          <span className="px-4 py-2 rounded-full border-2 border-blue-200 bg-blue-50 text-sm font-semibold text-blue-700">
            {isHost ? "👑 HOST" : "👤 PLAYER"} • {name}
          </span>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <section className="lg:col-span-2 rounded-2xl border-2 border-slate-200/60 bg-white/80 p-5 shadow-xl backdrop-blur-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-slate-700 tracking-wide font-semibold text-lg">👥 PLAYERS</h3>
              <span className="text-xs px-3 py-1.5 rounded-full bg-blue-100 border-2 border-blue-200 text-blue-700 font-semibold">
                {players.length} joined
              </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {players.map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl border-2 border-slate-200 bg-gradient-to-br from-slate-50 to-blue-50/30 px-4 py-3 flex items-center gap-3 hover:shadow-md transition-shadow"
                >
                  <div className="h-12 w-12 flex items-center justify-center rounded-full bg-gradient-to-br from-blue-400 to-purple-400 text-white font-bold text-lg shadow-lg">
                    {p.name?.slice(0, 2)?.toUpperCase() || "P"}
                  </div>
                  <div>
                    <p className="text-slate-800 font-semibold">{p.name}</p>
                    <p className="text-xs text-slate-500 flex items-center gap-1">
                      <span className="inline-block w-2 h-2 rounded-full bg-green-400 animate-pulse"></span>
                      Ready
                    </p>
                  </div>
                </div>
              ))}
              {players.length === 0 && (
                <p className="text-slate-400">Waiting for players…</p>
              )}
            </div>
          </section>

          <section className="rounded-2xl border-2 border-purple-200/60 bg-white/80 p-5 shadow-xl backdrop-blur-xl">
            <h3 className="text-slate-700 tracking-wide mb-3 font-semibold text-lg">🎯 GAME MODE</h3>
            <select
              disabled={!isHost}
              value={mode}
              onChange={(e) => setMode(e.target.value as any)}
              className="w-full mb-4 rounded-xl border-2 border-slate-200 bg-slate-50 px-4 py-3 text-slate-800 font-medium outline-none focus:border-purple-400 focus:bg-white transition"
            >
              <option value="spy">🕵️ Spy Mode</option>
              <option value="infiltrator">🎭 Infiltrator Mode</option>
            </select>
            {isHost ? (
              <button
                onClick={startGame}
                className="w-full rounded-xl bg-gradient-to-r from-purple-500 to-blue-500 px-4 py-3.5 text-white font-bold shadow-lg shadow-purple-500/30 hover:shadow-xl hover:shadow-purple-500/40 hover:-translate-y-0.5 transition-all"
              >
                🚀 START GAME
              </button>
            ) : (
              <p className="text-sm text-slate-500 text-center py-3">Waiting for host to start…</p>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
