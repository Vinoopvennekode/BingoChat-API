const { randomUUID } = require("crypto");
const MAX_MESSAGES_PER_ROOM = 200;
const rooms = new Map();
const clean = (value, max) => String(value ?? "").trim().slice(0, max);
const roomKey = (value) => clean(value, 40).toLowerCase();

function getRoom(id) {
  if (!rooms.has(id)) rooms.set(id, { messages: [], members: new Map() });
  return rooms.get(id);
}
const publicMembers = (room) => [...room.members.values()].map(({ id, name }) => ({ id, name }));

function leaveRoom(socket, chat, notify) {
  const { name, room: roomId } = socket.data;
  if (!roomId) return;
  const room = rooms.get(roomId);
  socket.leave(roomId);
  socket.data = {};
  if (!room) return;
  room.members.delete(socket.id);
  if (notify) socket.to(roomId).emit("chat:system", { id: randomUUID(), text: `${name} left`, createdAt: new Date().toISOString() });
  chat.to(roomId).emit("chat:presence", publicMembers(room));
  if (!room.members.size && !room.messages.length) rooms.delete(roomId);
}

function registerChat(chat) {
  chat.on("connection", (socket) => {
    socket.on("chat:join", (payload = {}, acknowledge = () => {}) => {
      const name = clean(payload.name, 30);
      const roomId = roomKey(payload.room);
      if (!name || !roomId) return acknowledge({ ok: false, error: "Name and room are required." });
      if (socket.data.room) leaveRoom(socket, chat, false);
      const room = getRoom(roomId);
      socket.data = { name, room: roomId };
      socket.join(roomId);
      room.members.set(socket.id, { id: socket.id, name });
      acknowledge({ ok: true, room: roomId, messages: room.messages, members: publicMembers(room) });
      socket.to(roomId).emit("chat:system", { id: randomUUID(), text: `${name} joined`, createdAt: new Date().toISOString() });
      chat.to(roomId).emit("chat:presence", publicMembers(room));
    });

    socket.on("chat:message", (payload = {}, acknowledge = () => {}) => {
      const { name, room: roomId } = socket.data;
      const text = clean(payload.text, 1000);
      if (!name || !roomId) return acknowledge({ ok: false, error: "Join a room first." });
      if (!text) return acknowledge({ ok: false, error: "Message cannot be empty." });
      const room = getRoom(roomId);
      const message = { id: randomUUID(), senderId: socket.id, sender: name, text, createdAt: new Date().toISOString() };
      room.messages.push(message);
      if (room.messages.length > MAX_MESSAGES_PER_ROOM) room.messages.splice(0, room.messages.length - MAX_MESSAGES_PER_ROOM);
      chat.to(roomId).emit("chat:message", message);
      acknowledge({ ok: true, id: message.id });
    });

    socket.on("chat:typing", (typing) => {
      const { name, room: roomId } = socket.data;
      if (name && roomId) socket.to(roomId).emit("chat:typing", { id: socket.id, name, typing: Boolean(typing) });
    });
    socket.on("chat:leave", () => leaveRoom(socket, chat, true));
    socket.on("disconnect", () => leaveRoom(socket, chat, true));
  });
}
module.exports = { registerChat };
