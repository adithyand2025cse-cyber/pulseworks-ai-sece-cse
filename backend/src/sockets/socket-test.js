import http from "http";
import { Server } from "socket.io";

const server = http.createServer();

const io = new Server(server);

io.on("connection", (socket) => {
   console.log("A User Connected with id " + socket.id);
   
   socket.on("send_message", (data) => {
    console.log("Received message:",data);

    socket.broadcast.emit("receive_message", {
      response: "Message received successfully",
      data,
    });
  });

   socket.on("disconnect", () => {
    console.log("A User Disconnected");
   });

});

// server.listen(3000, () => {
//   console.log("Socket server is running on port 3000");
// });sss