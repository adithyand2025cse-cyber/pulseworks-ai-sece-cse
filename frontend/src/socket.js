import { io } from "socket.io-client";

const configuredUrl =
  import.meta.env.VITE_SOCKET_URL ||
  new URL(import.meta.env.VITE_API_URL || "http://localhost:3001").origin;

export const createSocket = () => {
  const token = localStorage.getItem("token");

  return io(configuredUrl, {
    auth: { token },
    transports: ["websocket"],
  });
};
