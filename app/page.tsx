"use client";

import { useState } from "react";
import { getSocket } from "@/libs/socket";

import { useRouter } from "next/navigation";



export default function HomePage() {
  const [name, setName] = useState("");
  const [roomCode, setRoomCode] = useState("");
  const router = useRouter();



  // const createRoom = () => {
  //   if (!name) return alert("Enter your name");

  //   const socket = getSocket();

  //   socket.emit("createRoom");

  //   socket.on("roomCreated", (room) => {
  //     router.push(
  //       `/lobby?code=${room.code}&name=${name}&host=true`
  //     );
  //   });
  // };
  const createRoom = () => {
  if (!name) return alert("Enter your name");

  const socket = getSocket();

  socket.emit("createRoom");

  socket.once("roomCreated", (room) => {
    // 🔥 IMPORTANT: host ALSO joins as player
    socket.emit("joinRoom", {
      code: room.code,
      name
    });

    router.push(
      `/lobby?code=${room.code}&name=${name}&host=true`
    );
  });
};



  const joinRoom = () => {
    if (!name || !roomCode) return alert("Fill all fields");

    const socket = getSocket();

    socket.emit("joinRoom", {
      code: roomCode,
      name
    });

    socket.on("roomUpdated", () => {
      router.push(
        `/lobby?code=${roomCode}&name=${name}&host=false`
      );
    });
  };

  return (
  <main className="min-h-screen flex items-center justify-center bg-gradient-to-br from-black via-zinc-900 to-black">
    <div className="w-[380px] bg-zinc-900 border-4 border-green-400 p-6 shadow-[0_0_25px_#00ff99]">
      
      <h1 className="text-center text-green-400 text-xl mb-6">
        SHADOW SIGNAL
      </h1>

      <input
        className="w-full mb-4 p-3 bg-black border-2 border-green-400 text-green-300 outline-none"
        placeholder="PLAYER NAME"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />

      <button
        onClick={createRoom}
        className="w-full mb-4 bg-green-400 text-black py-3 hover:bg-green-300"
      >
        CREATE ROOM
      </button>

      <input
        className="w-full mb-4 p-3 bg-black border-2 border-purple-400 text-purple-300 outline-none"
        placeholder="ROOM CODE"
        value={roomCode}
        onChange={(e) => setRoomCode(e.target.value)}
      />

      <button
        onClick={joinRoom}
        className="w-full bg-purple-400 text-black py-3 hover:bg-purple-300"
      >
        JOIN ROOM
      </button>

    </div>
  </main>
);

}
