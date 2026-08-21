const express = require("express");
const http = require("http");
const cors = require("cors");
const { Server } = require("socket.io");
const { registerChat } = require("./src/chat");
const { registerBingo } = require("./src/bingo");

require("dotenv").config();

const app = express();
const server = http.createServer(app);
const allowedOrigin = process.env.CLIENT_URL || true;
const io = new Server(server, {
  cors: { origin: allowedOrigin, methods: ["GET", "POST"] },
});

app.use(cors({ origin: allowedOrigin }));
app.use(express.json());
app.get("/health", (_request, response) => response.json({ ok: true, services: ["chat", "bingo"] }));

registerChat(io.of("/chat"));
registerBingo(io.of("/bingo"));

const port = Number(process.env.PORT) || 4000;
server.listen(port, () => console.log(`BingoChat server listening on port ${port}`));
