import mongoose from "mongoose";
import Map from "../models/wsUserMap.js";

const workspaceHandler = (io) => ({
  async joinRoom(userId, workspaceId) {
    if (!mongoose.isValidObjectId(userId) || !mongoose.isValidObjectId(workspaceId)) {
      throw new Error("Invalid user or workspace ID.");
    }

    const isMember = await Map.exists({ userId, workspaceId });
    if (!isMember) {
      throw new Error("Workspace access denied.");
    }

    const room = `workspace:${workspaceId}`;
    const userRoom = `user:${userId}`;
    const sockets = await io.in(userRoom).fetchSockets();

    await Promise.all(
      sockets.map(async (socket) => {
        for (const joinedRoom of socket.rooms) {
          if (joinedRoom.startsWith("workspace:") && joinedRoom !== room) {
            await socket.leave(joinedRoom);
          }
        }
        await socket.join(room);
      })
    );
  },

  async leaveRoom(userId, workspaceId) {
    if (!mongoose.isValidObjectId(userId) || !mongoose.isValidObjectId(workspaceId)) {
      throw new Error("Invalid user or workspace ID.");
    }

    const sockets = await io.in(`user:${userId}`).fetchSockets();
    await Promise.all(sockets.map((socket) => socket.leave(`workspace:${workspaceId}`)));
  },
});

export default workspaceHandler;
