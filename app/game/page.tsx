"use client";

import { useEffect, useState, useRef } from "react";
import { getSocket } from "@/libs/socket";
import { useSearchParams } from "next/navigation";



export default function GamePage() {
  const params = useSearchParams();
  const code = params.get("code");

  const [role, setRole] = useState<string>("");
  const [word, setWord] = useState<string | null>(null);
  const [currentTurn, setCurrentTurn] = useState<string>("");


  const [phase, setPhase] = useState<"speaking" | "voting">("speaking");
const [players, setPlayers] = useState<any[]>([]);
const [hasVoted, setHasVoted] = useState(false);
const [isEliminated, setIsEliminated] = useState(false);


useEffect(() => {
  const socket = getSocket();

socket.emit("requestRole", { code });
   socket.emit("requestWord", { code });


  socket.on("yourRole", (r) => {
    setRole(r);
  });

  socket.on("yourWord", (w) => {
    setWord(w);
  });

  socket.on("turnStarted", (data) => {
    setCurrentTurn(data.name);
  });

  socket.on("turnEnded", () => {
    setCurrentTurn("");
  });

  socket.on("gameOver", (result) => {
    alert(`Game Over! Winner: ${result.winner}`);
  });

  socket.on("votingStarted", ({ players }) => {
  setPhase("voting");
   setPlayers(players.filter((p: any) => p.alive !== false));

  setHasVoted(false);
});

socket.on("playerEliminated", (player) => {
  if (player && player.id === socket.id) {
    setIsEliminated(true);
  }
  setPhase("speaking");
});


const vote = (playerId: string) => {
  if (hasVoted) return;

  socket.emit("vote", { code, targetId: playerId });
  setHasVoted(true);
};


  return () => {
    socket.off("yourRole");
    socket.off("yourWord");
    socket.off("turnStarted");
    socket.off("turnEnded");
    socket.off("gameOver");
  };
}, []);


const vote = (playerId: string) => {
  if (hasVoted) return;

  const socket = getSocket();
  socket.emit("vote", { code, targetId: playerId });
  setHasVoted(true);
};


 


  return (
  <main className="relative min-h-screen bg-gradient-to-b from-black to-zinc-900 p-6 text-green-300">

{isEliminated && (
  <div className="absolute inset-0 z-50 flex items-center justify-center bg-white/10 ">
    <div className="border-4 border-red-500 bg-black px-10 py-6 text-center text-red-500 shadow-[0_0_30px_red]">
      <h2 className="text-xl mb-3">☠ YOU ARE ELIMINATED ☠</h2>
      <p className="text-sm text-red-400">
        SPECTATING THE GAME
      </p>
    </div>
  </div>
)}


  {/* Header */}
  <div className="border-4 border-green-400 p-4 mb-6 flex justify-between">
    <div>
      ROLE: <span className="text-purple-400">{role.toUpperCase()}</span>
    </div>
    <div>
      WORD:{" "}
      <span className="text-green-400">
        {word ?? "NO WORD"}
      </span>
    </div>
  </div>

  {/* Speaking */}
  {phase === "speaking" && (
    <div className="border-4 border-green-400 p-6 text-center shadow-[0_0_20px_#00ff99]">
      <p className="mb-4">🗣️ SPEAKING TURN</p>
      <h2 className="text-xl text-green-400 animate-pulse">
        {currentTurn || "WAITING..."}
      </h2>
    </div>
  )}

  {/* Voting */}
  {phase === "voting" && (
    <div className="border-4 border-purple-400 p-6 mt-6">
      <h3 className="text-purple-400 mb-4">🗳️ VOTE</h3>

      <ul className="grid grid-cols-2 gap-4">
        {players.map((p) => (
          <li
            key={p.id}
            className="bg-black border-2 border-purple-400 p-3 flex justify-between items-center"
          >
            👤 {p.name}
         <button
  disabled={hasVoted || isEliminated}
  onClick={() => vote(p.id)}
  className={`px-3 py-1 text-black ${
    isEliminated
      ? "bg-zinc-400 cursor-not-allowed"
      : "bg-purple-400 hover:bg-purple-300"
  } ${hasVoted ? "opacity-40 cursor-not-allowed" : ""}`}
>
  VOTE
</button>

          </li>
        ))}
      </ul>

      {hasVoted && (
        <p className="mt-4 text-green-400">
          ✔ VOTE SUBMITTED
        </p>
      )}
    </div>
  )}

</main>

  );
}
