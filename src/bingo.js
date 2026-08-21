const rooms = new Map();
const clean = (value, max) => String(value ?? "").trim().slice(0, max);

function generateCard() {
  const numbers = Array.from({ length: 25 }, (_, index) => index + 1);
  for (let index = numbers.length - 1; index > 0; index--) {
    const swap = Math.floor(Math.random() * (index + 1));
    [numbers[index], numbers[swap]] = [numbers[swap], numbers[index]];
  }
  return Array.from({ length: 5 }, (_, row) => numbers.slice(row * 5, row * 5 + 5));
}
function countLines(card, marked) {
  const lines = [...card, ...card[0].map((_, column) => card.map((row) => row[column]))];
  lines.push(card.map((row, index) => row[index]), card.map((row, index) => row[4 - index]));
  return lines.filter((line) => line.every((number) => marked.has(number))).length;
}
function roomState(room) {
  return [...room.players.values()].map((player) => ({ id: player.id, name: player.name, card: player.card, marked: [...room.marked], bingos: countLines(player.card, room.marked) }));
}

function registerBingo(bingo) {
  bingo.on("connection", (socket) => {
    socket.on("bingo:join", (payload = {}, acknowledge = () => {}) => {
      const name = clean(payload.name, 30);
      const roomId = clean(payload.room, 40).toLowerCase();
      if (!name || !roomId) return acknowledge({ ok: false, error: "Name and room are required." });
      const room = rooms.get(roomId) || { players: new Map(), marked: new Set(), winner: null };
      rooms.set(roomId, room);
      socket.data = { room: roomId, name };
      socket.join(roomId);
      room.players.set(socket.id, { id: socket.id, name, card: generateCard() });
      const players = roomState(room);
      acknowledge({ ok: true, room: roomId, players, winner: room.winner });
      bingo.to(roomId).emit("bingo:state", { players, winner: room.winner });
    });
    socket.on("bingo:mark", (payload = {}, acknowledge = () => {}) => {
      const room = rooms.get(socket.data.room);
      const number = Number(payload.number);
      if (!room || !Number.isInteger(number) || number < 1 || number > 25) return acknowledge({ ok: false, error: "Invalid move." });
      room.marked.add(number);
      const players = roomState(room);
      if (!room.winner) room.winner = players.find((player) => player.bingos >= 5)?.name || null;
      bingo.to(socket.data.room).emit("bingo:state", { players, winner: room.winner });
      acknowledge({ ok: true });
    });
    socket.on("disconnect", () => {
      const roomId = socket.data.room;
      const room = rooms.get(roomId);
      if (!room) return;
      room.players.delete(socket.id);
      if (!room.players.size) rooms.delete(roomId);
      else bingo.to(roomId).emit("bingo:state", { players: roomState(room), winner: room.winner });
    });
  });
}
module.exports = { registerBingo };
