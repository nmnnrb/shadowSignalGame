"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { getSocket } from "@/libs/socket";


export default function LobbyPage() {
  const params = useSearchParams();
  const router = useRouter();

  const code = params.get("code")!;
  const name = params.get("name")!;
  const isHost = params.get("host") === "true";

  const [players, setPlayers] = useState<any[]>([]);
  const [mode, setMode] = useState<"spy" | "infiltrator">("spy");
  const singleRef = useRef(false);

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
<main className="min-h-screen bg-black text-green-300 p-6">
  <h2 className="text-green-400 text-xl mb-4">
    ROOM: {code}
  </h2>

  <div className="grid grid-cols-2 gap-6">
    
    {/* Player List */}
    <div className="border-4 border-green-400 p-4">
      <h3 className="mb-3 text-green-400">PLAYERS</h3>
      <ul className="space-y-2">
        {players.map((p) => (
          <li
            key={p.id}
            className="flex items-center gap-2 bg-zinc-900 p-2 border border-green-400"
          >
            🕹️ {p.name}
          </li>
        ))}
      </ul>
    </div>

    {/* Host Controls */}
    {isHost && (
      <div className="border-4 border-purple-400 p-4">
        <h3 className="mb-3 text-purple-400">GAME MODE</h3>

        <select
          value={mode}
          onChange={(e) => setMode(e.target.value as any)}
          className="w-full bg-black border-2 border-purple-400 p-3 mb-4"
        >
          <option value="spy">SPY MODE</option>
          <option value="infiltrator">INFILTRATOR MODE</option>
        </select>

        <button
          onClick={startGame}
          className="w-full bg-purple-400 text-black py-3 hover:bg-purple-300"
        >
          START GAME
        </button>
      </div>
    )}

  </div>
</main>

  );
}
