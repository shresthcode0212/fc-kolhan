import "reflect-metadata";
import dotenv from "dotenv";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import connectPgSimple from "connect-pg-simple";
import type { NextFunction, Request, Response } from "express";
import { rateLimit } from "express-rate-limit";
import session from "express-session";
import helmet from "helmet";
import { z } from "zod";
import { AppModule } from "./app.module.js";
import { SessionPoolService } from "./session-pool.service.js";

dotenv.config();

const environmentSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
  FRONTEND_ORIGIN: z.string().url(),
  MANAGEMENT_ORIGIN: z.string().url().optional(),
  DATABASE_URL: z.string().url(),
  SESSION_SECRET: z.string().min(32),
  APPLICATION_DATA_ENCRYPTION_KEY: z.string().regex(/^[a-f\d]{64}$/i)
});

async function bootstrap(): Promise<void> {
  const environment = environmentSchema.parse(process.env);
  const production = environment.NODE_ENV === "production";
  const app = await NestFactory.create(AppModule);
  const expressApp = app.getHttpAdapter().getInstance();
  const pool = app.get(SessionPoolService).pool;
  const PgSessionStore = connectPgSimple(session);
  const cookieName = production ? "__Host-fc_kolhan.sid" : "fc_kolhan.sid";

  app.setGlobalPrefix("api");
  const allowedOrigins = [
    environment.FRONTEND_ORIGIN,
    ...(environment.MANAGEMENT_ORIGIN ? [environment.MANAGEMENT_ORIGIN] : []),
    ...(!production
      ? ["http://localhost:4173", "http://localhost:4174"]
      : [])
  ];

  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
    methods: ["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "X-CSRF-Token"]
  });
  expressApp.set("trust proxy", production ? 1 : false);
  app.use(helmet());
  app.use(session({
    name: cookieName,
    secret: environment.SESSION_SECRET,
    store: new PgSessionStore({
      pool,
      tableName: "fc_kolhan_sessions",
      createTableIfMissing: true
    }),
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
      httpOnly: true,
      secure: production,
      sameSite: production ? "none" : "lax",
      path: "/",
      maxAge: 8 * 60 * 60 * 1000
    }
  }));
  app.use("/api/auth/login", rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    skipSuccessfulRequests: true,
    message: { message: "Too many sign-in attempts. Try again later." }
  }));
  app.use("/api/auth/register", rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: "Too many account registration attempts. Try again later." }
  }));
  app.use("/api/academy-applications", rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (request) => request.method !== "POST",
    message: { message: "Too many application submissions. Try again later." }
  }));
  app.use("/api/coach-applications", rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 10,
    standardHeaders: true,
    legacyHeaders: false,
    skip: (request) => request.method !== "POST",
    message: { message: "Too many application submissions. Try again later." }
  }));
  app.use("/api", (request: Request, response: Response, next: NextFunction) => {
    if (!["POST", "PATCH", "PUT", "DELETE"].includes(request.method)) {
      next();
      return;
    }

    const provided = request.get("x-csrf-token");
    const expected = request.session.csrfToken;
    if (
      !provided ||
      !expected ||
      provided.length !== expected.length ||
      !timingSafeEqual(Buffer.from(provided), Buffer.from(expected))
    ) {
      response.status(403).json({ message: "A valid CSRF token is required." });
      return;
    }
    next();
  });

  const swaggerConfig = new DocumentBuilder()
    .setTitle("FC Kolhan API")
    .setDescription("Authenticated club management REST API")
    .setVersion("1.0")
    .addCookieAuth(cookieName)
    .build();
  SwaggerModule.setup("docs", app, SwaggerModule.createDocument(app, swaggerConfig), {
    useGlobalPrefix: true
  });
  app.enableShutdownHooks();
  await app.listen(environment.PORT, "0.0.0.0");
}

void bootstrap();
