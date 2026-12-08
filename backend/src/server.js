import http from "node:http";
import express from "express";
import { Server } from "socket.io";
import taskRouter from "./routes/tasks.js";
import userRouter from "./routes/users.js";
import authRouter from "./routes/auth.js";
import cors from "cors";
import mongoose from "mongoose";
import requireAuth from "./middlewares/auth.js";
import aiRouter from "./routes/ai.js";
import workspaceRouter from "./routes/Workspace.js";
import socketAuth from "./sockets/socketAuth.js";
import socketHandler from "./sockets/socketHandler.js";
import workspaceHandler from "./sockets/workspaceHandler.js";

const app = express();
const server = http.createServer(app);
const port = Number(process.env.PORT) || 3001;
const io = new Server(server);

io.use(socketAuth);
socketHandler(io);
app.set("io", io);
app.set("workspaceHandler", workspaceHandler(io));
app.use(express.json()); // Builtin middle to parse the JSON to JS objects to process the data
app.use(cors());

// Middleware
app.use((req, res, next) => {
  console.log("Recieved Request:", req.method, req.path);
  next(); // if we dont add next() then the request is always in pending status,it must be present inside a middleware
});

app.get("/api/health", (req, res) => {
  res.json({
    application: "PulseWorks AI",
    status: "running",
  });
});

app.use("/api/tasks", requireAuth, taskRouter);
app.use("/api/users", userRouter);
app.use("/api/auth", authRouter);
app.use("/api/ai", requireAuth,aiRouter);
app.use("/api/workspaces", requireAuth, workspaceRouter);

app.get("/", (req, res) => {
  res.json({
    Name: "ADHI",
  });
});

mongoose
  .connect(process.env.MONGO_URL)
  .then(() => {
    console.log("MongoDB connected");
    server.listen(port, () => {
      console.log(`API and Socket.IO running at http://localhost:${port}`);
    });
  })
  .catch((error) => {
    console.error("Could not start the application:", error.message);
    process.exit(1);
  });
