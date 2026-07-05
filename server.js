const express = require("express");
const http = require("http");
const cors = require("cors");
const { Server } = require("socket.io");
const path = require("path");

const app = express();
app.use(cors());
app.use(express.json({ limit: "2mb" }));
app.use(express.static(path.join(__dirname, "public")));

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

const data = {
  settings: {
    liveTitle: "모루라이브 테스트 방송",
    notice: "오늘 12시 전 입금 시 내일 발송 예정입니다.",
    account: "국민 000000-00-000000 마켓오리진"
  },
  products: [
    { id: "P001", name: "폴로 반팔 니트", color: "네이비", option: "M", price: 19900, stock: 3, category: "의류", chest: "53cm", imageUrl: "" },
    { id: "P002", name: "노쇼특가 양말", color: "블랙", option: "FREE", price: 2900, stock: 20, category: "노쇼특가", chest: "", imageUrl: "" },
    { id: "P003", name: "아미 반팔", color: "화이트", option: "L", price: 24900, stock: 2, category: "의류", chest: "56cm", imageUrl: "" }
  ],
  orders: [],
  chats: []
};

let broadcasterSocketId = null;
let liveOnline = false;
let viewerSockets = new Set();

app.get("/api/health", (req, res) => {
  res.json({
    ok: true,
    service: "Moru Live Render Unified",
    version: "0.4.0",
    liveOnline,
    viewerCount: viewerSockets.size
  });
});

app.get("/api/settings", (req, res) => res.json(data.settings));
app.get("/api/products", (req, res) => res.json(data.products));
app.get("/api/orders", (req, res) => res.json(data.orders));

app.post("/api/settings", (req, res) => {
  data.settings = { ...data.settings, ...req.body };
  io.emit("settings:update", data.settings);
  res.json(data.settings);
});

app.post("/api/products", (req, res) => {
  const { id, name, color, option, price, stock, category, chest, imageUrl } = req.body;
  if (!id || !name) return res.status(400).json({ error: "상품코드와 상품명은 필수입니다." });

  const product = {
    id: String(id).trim(),
    name: String(name).trim(),
    color: color || "",
    option: option || "",
    price: Number(price || 0),
    stock: Number(stock || 0),
    category: category || "의류",
    chest: chest || "",
    imageUrl: imageUrl || ""
  };

  const idx = data.products.findIndex(p => p.id === product.id);
  if (idx >= 0) data.products[idx] = product;
  else data.products.push(product);

  io.emit("products:update", data.products);
  res.json(product);
});

app.post("/api/orders", (req, res) => {
  const { handle, items } = req.body;

  if (!handle || !Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: "핸들과 주문상품이 필요합니다." });
  }

  const normalizedItems = [];

  for (const item of items) {
    const product = data.products.find(p => p.id === item.productId);
    const qty = Number(item.qty || 1);

    if (!product) return res.status(404).json({ error: `상품 없음: ${item.productId}` });
    if (qty <= 0) return res.status(400).json({ error: "수량 오류" });
    if (product.stock < qty) return res.status(409).json({ error: `${product.name} ${product.option} 재고 부족` });

    normalizedItems.push({
      productId: product.id,
      name: product.name,
      color: product.color,
      option: product.option,
      chest: product.chest,
      qty,
      unitPrice: product.price,
      subtotal: product.price * qty
    });
  }

  normalizedItems.forEach(item => {
    const product = data.products.find(p => p.id === item.productId);
    product.stock -= item.qty;
  });

  const productCount = normalizedItems.reduce((sum, item) => sum + item.qty, 0);
  const subtotal = normalizedItems.reduce((sum, item) => sum + item.subtotal, 0);
  const shipping = productCount === 1 ? 4000 : 0;
  const giftSocks = Math.floor(subtotal / 200000);

  const order = {
    id: "MO-" + new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14),
    handle: handle.startsWith("@") ? handle : "@" + handle,
    items: normalizedItems,
    productCount,
    subtotal,
    shipping,
    total: subtotal + shipping,
    giftSocks,
    status: "입금전",
    createdAt: new Date().toISOString()
  };

  data.orders.unshift(order);

  io.emit("products:update", data.products);
  io.emit("orders:update", data.orders);
  io.emit("order:new", order);

  res.json(order);
});

io.on("connection", socket => {
  socket.emit("settings:update", data.settings);
  socket.emit("products:update", data.products);
  socket.emit("orders:update", data.orders);
  socket.emit("live:state", { liveOnline, viewerCount: viewerSockets.size });

  socket.on("broadcaster:ready", () => {
    broadcasterSocketId = socket.id;
    liveOnline = true;
    io.emit("live:state", { liveOnline, viewerCount: viewerSockets.size });
    socket.broadcast.emit("broadcast:online");
  });

  socket.on("broadcaster:stop", () => {
    if (socket.id === broadcasterSocketId) {
      broadcasterSocketId = null;
      liveOnline = false;
      socket.broadcast.emit("broadcast:offline");
      io.emit("live:state", { liveOnline, viewerCount: viewerSockets.size });
    }
  });

  socket.on("viewer:join", () => {
    viewerSockets.add(socket.id);
    io.emit("live:state", { liveOnline, viewerCount: viewerSockets.size });

    if (broadcasterSocketId) {
      io.to(broadcasterSocketId).emit("viewer:join", { viewerId: socket.id });
    } else {
      socket.emit("broadcast:offline");
    }
  });

  socket.on("chat:send", msg => {
    const chat = {
      id: "C-" + Date.now() + "-" + Math.random().toString(16).slice(2),
      handle: msg.handle ? (String(msg.handle).startsWith("@") ? String(msg.handle) : "@" + String(msg.handle)) : "@손님",
      text: String(msg.text || "").slice(0, 200),
      createdAt: new Date().toISOString()
    };

    if (!chat.text) return;

    data.chats.push(chat);
    data.chats = data.chats.slice(-100);
    io.emit("chat:new", chat);
  });

  socket.on("webrtc:offer", ({ viewerId, offer }) => {
    io.to(viewerId).emit("webrtc:offer", { broadcasterId: socket.id, offer });
  });

  socket.on("webrtc:answer", ({ broadcasterId, answer }) => {
    io.to(broadcasterId).emit("webrtc:answer", { viewerId: socket.id, answer });
  });

  socket.on("webrtc:candidate", ({ targetId, candidate }) => {
    io.to(targetId).emit("webrtc:candidate", { fromId: socket.id, candidate });
  });

  socket.on("disconnect", () => {
    viewerSockets.delete(socket.id);

    if (socket.id === broadcasterSocketId) {
      broadcasterSocketId = null;
      liveOnline = false;
      socket.broadcast.emit("broadcast:offline");
    }

    io.emit("live:state", { liveOnline, viewerCount: viewerSockets.size });
  });
});

app.get("/", (req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));
app.get("/watch", (req, res) => res.sendFile(path.join(__dirname, "public", "watch.html")));
app.get("/broadcast", (req, res) => res.sendFile(path.join(__dirname, "public", "broadcast.html")));
app.get("/admin", (req, res) => res.sendFile(path.join(__dirname, "public", "admin.html")));

const PORT = process.env.PORT || 10000;
server.listen(PORT, "0.0.0.0", () => {
  console.log(`Moru Live v0.4 running on port ${PORT}`);
});