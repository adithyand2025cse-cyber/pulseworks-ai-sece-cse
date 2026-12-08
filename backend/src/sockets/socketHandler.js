import createWorkspaceHandler from "./workspaceHandler.js";

const socketHandler = (io) => {
  const workspace = createWorkspaceHandler(io);

  io.on("connection", (socket) => {
    console.log("A user connected with id:", socket.id);

    const userId = socket.user?.userId;
    if (!userId) {
      socket.disconnect(true);
      return;
    }

    socket.join(`user:${userId}`);

    socket.on("workspace:join", async ({ workspaceId } = {}) => {
      try {
        await workspace.joinRoom(userId, workspaceId);
        socket.emit("workspace:joined", { workspaceId });
      } catch (error) {
        socket.emit("workspace:error", { message: error.message });
      }
    });

    socket.on("workspace:leave", async ({ workspaceId } = {}) => {
      try {
        await workspace.leaveRoom(userId, workspaceId);
        socket.emit("workspace:left", { workspaceId });
      } catch (error) {
        socket.emit("workspace:error", { message: error.message });
      }
    });

    socket.on("send_message", (data) => {
      console.log("Recieed meessage:", data);
      socket.emit("recieve_message", {
        response: `Message received: ${data}`,
      });
    });
    socket.on("disconnect", () => {
      console.log("A user disconnected");
    });

  });
};
export default socketHandler;
