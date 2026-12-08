import jwt from "jsonwebtoken";
import jwtSecret from "../config/jwt.js";

const socketAuth = (socket, next) => {
  const token = socket.handshake.auth?.token;

  if (!token) {
    return next(new Error("Not Authenticated"));
  }

  try {
    socket.user = jwt.verify(token, jwtSecret);
    next();
  } catch {
    next(new Error("Invalid or expired token"));
  }
};

export default socketAuth;
