import express from "express";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { authRouter } from "./routes/auth.js";
import { briefsRouter } from "./routes/briefs.js";
import { geoRouter, siteRouter, stylesRouter } from "./routes/sites.js";
import { planRouter } from "./routes/plan.js";
import { plantsRouter } from "./routes/plants.js";

// Never run without sign-in on a real server.
if (process.env.NODE_ENV === "production" && process.env.SKIP_AUTH === "true") {
  console.error("SKIP_AUTH=true is not allowed in production. Turn sign-in back on first.");
  process.exit(1);
}

const app = express();
app.use(express.json({ limit: "100kb" }));

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.use("/api/auth", authRouter);
// The site routes come before the brief routes, so they are matched first.
app.use("/api/briefs/:briefId/site", siteRouter);
app.use("/api/briefs/:briefId/styles", stylesRouter);
app.use("/api/briefs/:briefId/plan", planRouter);
app.use("/api/briefs/:briefId/plants", plantsRouter);
app.use("/api/briefs", briefsRouter);
app.use("/api/geo", geoRouter);

// In production the API also serves the built web app (apps/web/dist), so one
// address covers both. Any other path gets index.html, for the browser to handle.
const webDist = fileURLToPath(new URL("../../web/dist/", import.meta.url));
if (existsSync(webDist)) {
  app.use(express.static(webDist));
  app.get(/^\/(?!api\/|health).*/, (_req, res) => {
    res.sendFile(path.join(webDist, "index.html"));
  });
}

// Malformed JSON from the client is a 400, not a server error.
app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
  if (err instanceof SyntaxError && "body" in err) {
    res.status(400).json({ error: "Request body is not valid JSON." });
    return;
  }
  next(err);
});

// Last resort: log the detail. Outside production, also send the database or code
// message back, so a failed save shows its real cause (for example, a missing migration).
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  const detail = process.env.NODE_ENV === "production" || !(err instanceof Error) ? undefined : err.message;
  res.status(500).json({
    error: "Something went wrong. Please try again.",
    ...(detail ? { detail } : {}),
  });
});

const port = Number(process.env.PORT ?? 3001);
app.listen(port, () => {
  console.log(`API listening on http://localhost:${port}`);
});
