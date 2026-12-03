import express from "express";
import cors from "cors";
import morgan from "morgan";
import helmet from "helmet";
import { env } from "./config/env.ts";
import { toNodeHandler } from "better-auth/node";
import { auth } from "./auth.ts";
import { errorHandler } from "./middleware/errorHandler.ts";
import { roomRouter } from "./routes/room.routes.ts";
import { userRouter } from "./routes/user.routes.ts";
import { reservationRouter } from "./routes/reservation.routes.ts";

const app = express();

app.use(helmet());
app.use(cors());
app.use(morgan("dev"));

app.all("/api/auth/*splat", toNodeHandler(auth));

app.use(express.json());

app.get("/health", (req, res) => {
  res.status(200).json({
    status: "ok",
    uptime: process.uptime(),
    timestamp: new Date().toISOString(),
    environment: env.NODE_ENV,
  });
});

app.use("/api/users", userRouter);
app.use("/api/rooms", roomRouter);
app.use("/api/reservations", reservationRouter);

app.use(errorHandler);
export { app };
