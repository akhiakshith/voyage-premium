import "dotenv/config";
import { connectRedis, redisClient } from "./lib/redis";
import express, { type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import helmet from "helmet";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

type AuthenticatedRequest = Request & {
  voyageUser?: { id: string; email?: string };
  supabase?: SupabaseClient;
};

type TripStatus = "draft" | "planned" | "upcoming" | "completed" | "archived";

const app = express();
const PORT = Number(process.env.PORT) || 4000;
const allowedOrigins = (process.env.FRONTEND_URL || "http://localhost:3000")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.disable("x-powered-by");
app.use(helmet());
app.use(cors({
  origin(origin, callback) {
    if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
    return callback(new Error("Origin is not allowed by CORS."));
  },
  credentials: true,
}));
app.use(express.json({ limit: "1mb" }));

app.set("trust proxy", 1);

const RATE_LIMIT = 100;
const RATE_WINDOW_SECONDS = 60;
const localRateBuckets = new Map<string, { count: number; resetAt: number }>();

const rateLimitScript = `
  local count = redis.call("INCR", KEYS[1])
  if count == 1 then
    redis.call("EXPIRE", KEYS[1], ARGV[1])
  end
  local ttl = redis.call("TTL", KEYS[1])
  return {count, ttl}
`;

function localRateLimit(req: Request, res: Response, next: NextFunction) {
  const now = Date.now();
  const ip = req.ip || req.socket.remoteAddress || "unknown";
  if (localRateBuckets.size > 10000) {
    for (const [key, value] of localRateBuckets) {
      if (value.resetAt <= now) localRateBuckets.delete(key);
    }
  }
  const current = localRateBuckets.get(ip);
  const bucket = !current || current.resetAt <= now
    ? { count: 0, resetAt: now + RATE_WINDOW_SECONDS * 1000 }
    : current;
  bucket.count += 1;
  localRateBuckets.set(ip, bucket);
  const retryAfter = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
  res.setHeader("RateLimit-Limit", RATE_LIMIT);
  res.setHeader("RateLimit-Remaining", Math.max(0, RATE_LIMIT - bucket.count));
  res.setHeader("RateLimit-Reset", retryAfter);
  if (bucket.count > RATE_LIMIT) {
    res.setHeader("Retry-After", retryAfter);
    return res.status(429).json({ error: "Too many requests. Please try again later." });
  }
  return next();
}

async function redisRateLimit(req: Request, res: Response, next: NextFunction) {
  if (!redisClient?.isReady) return localRateLimit(req, res, next);

  try {
    const ip = req.ip || req.socket.remoteAddress || "unknown";
    const key = `voyage:ratelimit:${ip}`;
    const result = await redisClient.eval(rateLimitScript, {
      keys: [key],
      arguments: [String(RATE_WINDOW_SECONDS)]
    }) as number[];
    const count = Number(result[0]);
    const ttl = Math.max(0, Number(result[1]));
    res.setHeader("RateLimit-Limit", RATE_LIMIT);
    res.setHeader("RateLimit-Remaining", Math.max(0, RATE_LIMIT - count));
    res.setHeader("RateLimit-Reset", ttl);
    if (count > RATE_LIMIT) {
      res.setHeader("Retry-After", ttl);
      return res.status(429).json({ error: "Too many requests. Please try again later." });
    }
    return next();
  } catch (error) {
    console.error("Redis rate limiter unavailable; using instance-local protection:", error);
    return localRateLimit(req, res, next);
  }
}

app.use("/api/v1", redisRateLimit);


function getSupabaseConfig() {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  return { url, key };
}

async function requireUser(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authorization = req.header("authorization");
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) {
    res.status(401).json({ error: "A valid bearer token is required." });
    return;
  }

  const config = getSupabaseConfig();
  if (!config) {
    res.status(503).json({ error: "The database service is not configured." });
    return;
  }

  const supabase = createClient(config.url, config.key, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) {
    res.status(401).json({ error: "Your session is invalid or has expired. Please sign in again." });
    return;
  }

  req.voyageUser = { id: data.user.id, email: data.user.email };
  req.supabase = supabase;
  next();
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cleanText(value: unknown, maxLength: number): string | null {
  if (typeof value !== "string") return null;
  const clean = value.trim();
  return clean ? clean.slice(0, maxLength) : null;
}

const statuses: TripStatus[] = ["draft", "planned", "upcoming", "completed", "archived"];

function validateTripInput(value: unknown, partial = false): { error?: string; data?: Record<string, unknown> } {
  if (!isObject(value)) return { error: "The request body must be a JSON object." };
  const result: Record<string, unknown> = {};

  const textFields: Record<string, number> = {
    title: 160,
    destination: 160,
    duration: 80,
    budget: 80,
    currency: 8,
  };

  for (const [field, maxLength] of Object.entries(textFields)) {
    if (!(field in value)) {
      if (!partial && ["title", "destination"].includes(field)) {
        return { error: `The ${field} field is required.` };
      }
      continue;
    }
    const text = cleanText(value[field], maxLength);
    if (!text) return { error: `The ${field} field must be a non-empty string.` };
    result[field] = text;
  }

  if ("status" in value) {
    if (typeof value.status !== "string" || !statuses.includes(value.status as TripStatus)) {
      return { error: "Status must be draft, planned, upcoming, completed, or archived." };
    }
    result.status = value.status;
  } else if (!partial) {
    result.status = "draft";
  }

  if ("travellers" in value) {
    const travellers = Number(value.travellers);
    if (!Number.isInteger(travellers) || travellers < 1 || travellers > 50) {
      return { error: "Travellers must be a whole number between 1 and 50." };
    }
    result.travellers = travellers;
  }

  if ("itinerary" in value) {
    if (!isObject(value.itinerary) && !Array.isArray(value.itinerary)) {
      return { error: "Itinerary must be a JSON object or array." };
    }
    if (JSON.stringify(value.itinerary).length > 500_000) {
      return { error: "The itinerary is too large to save." };
    }
    result.itinerary = value.itinerary;
  }

  if (partial && Object.keys(result).length === 0) {
    return { error: "Provide at least one supported field to update." };
  }

  return { data: result };
}


async function getRedisCache<T>(key: string): Promise<T | null> {
  if (!redisClient?.isReady) return null;

  try {
    const cached = await redisClient.get(key);
    return cached ? JSON.parse(cached) as T : null;
  } catch (error) {
    console.error("Redis cache read failed:", error);
    return null;
  }
}

async function setRedisCache(key: string, value: unknown): Promise<void> {
  if (!redisClient?.isReady) return;

  try {
    await redisClient.set(key, JSON.stringify(value), { EX: 30 });
  } catch (error) {
    console.error("Redis cache write failed:", error);
  }
}

async function deleteRedisCache(...keys: string[]): Promise<void> {
  if (!redisClient?.isReady || keys.length === 0) return;

  try {
    await redisClient.del(keys);
  } catch (error) {
    console.error("Redis cache invalidation failed:", error);
  }
}

function isUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function validateProfileInput(value: unknown) {
  if (!isObject(value)) return { error: "The request body must be a JSON object." };
  const data: Record<string, unknown> = {};
  const fields: Record<string, number> = { full_name: 120, home_city: 120, preferred_language: 40 };
  for (const [field, maxLength] of Object.entries(fields)) {
    if (!(field in value)) continue;
    if (value[field] !== null && typeof value[field] !== "string") {
      return { error: `${field} must be a string.` };
    }
    const clean = typeof value[field] === "string" ? value[field].trim() : "";
    if (clean.length > maxLength) return { error: `${field} is too long.` };
    data[field] = clean || null;
  }
  if ("travel_preferences" in value) {
    if (!isObject(value.travel_preferences)) return { error: "travel_preferences must be a JSON object." };
    if (JSON.stringify(value.travel_preferences).length > 10_000) {
      return { error: "Travel preferences are too large." };
    }
    data.travel_preferences = value.travel_preferences;
  }
  if (Object.keys(data).length === 0) return { error: "Provide at least one profile field to update." };
  return { data };
}

function validateSavedItem(value: unknown) {
  if (!isObject(value)) return { error: "The request body must be a JSON object." };
  const itemType = value.item_type;
  if (!["destination", "stay", "plan"].includes(String(itemType))) {
    return { error: "item_type must be destination, stay, or plan." };
  }
  const itemKey = cleanText(value.item_key, 180);
  const title = cleanText(value.title, 160);
  const subtitle = value.subtitle === undefined || value.subtitle === null
    ? null : cleanText(value.subtitle, 240);
  if (!itemKey || !title) return { error: "item_key and title are required." };
  if (value.subtitle !== undefined && value.subtitle !== null && subtitle === null) {
    return { error: "subtitle must be a non-empty string when provided." };
  }
  const metadata = value.metadata === undefined ? {} : value.metadata;
  if (!isObject(metadata) || JSON.stringify(metadata).length > 20_000) {
    return { error: "metadata must be a JSON object under 20 KB." };
  }
  return { data: { item_type: itemType, item_key: itemKey, title, subtitle, metadata } };
}

app.get("/health", (_req, res) => {
  res.status(200).json({
    status: "healthy",
    service: "voyage-api",
    timestamp: new Date().toISOString(),
  });
});

app.get("/api/v1/health", (_req, res) => {
  res.status(200).json({ status: "healthy", service: "voyage-api" });
});


app.get("/api/v1/profile", requireUser, async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.voyageUser!.id;
  const cacheKey = `voyage:user:${userId}:profile`;

  const cached = await getRedisCache<{ profile: unknown }>(cacheKey);
  if (cached) {
    res.setHeader("X-Cache", "HIT");
    res.json(cached);
    return;
  }

  const { data, error } = await req.supabase!
    .from("profiles")
    .select("id,full_name,home_city,preferred_language,travel_preferences,created_at,updated_at")
    .eq("id", userId)
    .maybeSingle();

  if (error) {
    console.error("Get profile failed:", error.message);
    res.status(500).json({ error: "Your profile could not be loaded." });
    return;
  }

  const response = { profile: data };
  await setRedisCache(cacheKey, response);
  res.setHeader("X-Cache", "MISS");
  res.json(response);
});

app.patch("/api/v1/profile", requireUser, async (req: AuthenticatedRequest, res: Response) => {
  const validation = validateProfileInput(req.body);
  if (validation.error || !validation.data) {
    res.status(400).json({ error: validation.error });
    return;
  }
  const { data, error } = await req.supabase!
    .from("profiles")
    .update(validation.data)
    .eq("id", req.voyageUser!.id)
    .select("id,full_name,home_city,preferred_language,travel_preferences,created_at,updated_at")
    .single();
  if (error) {
    console.error("Update profile failed:", error.message);
    res.status(500).json({ error: "Your profile could not be saved." });
    return;
  }
  await deleteRedisCache(`voyage:user:${req.voyageUser!.id}:profile`);
  res.json({ profile: data });
});

app.get("/api/v1/saved-items", requireUser, async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.voyageUser!.id;
  const cacheKey = `voyage:user:${userId}:saved-items`;

  const cached = await getRedisCache<{ items: unknown[] }>(cacheKey);
  if (cached) {
    res.setHeader("X-Cache", "HIT");
    res.json(cached);
    return;
  }

  const { data, error } = await req.supabase!
    .from("saved_items")
    .select("id,item_type,item_key,title,subtitle,metadata,created_at")
    .order("created_at", { ascending: false });

  if (error) {
    console.error("List saved items failed:", error.message);
    res.status(500).json({ error: "Your saved items could not be loaded." });
    return;
  }

  const response = { items: data ?? [] };
  await setRedisCache(cacheKey, response);
  res.setHeader("X-Cache", "MISS");
  res.json(response);
});

app.post("/api/v1/saved-items", requireUser, async (req: AuthenticatedRequest, res: Response) => {
  const validation = validateSavedItem(req.body);
  if (validation.error || !validation.data) {
    res.status(400).json({ error: validation.error });
    return;
  }
  const { data, error } = await req.supabase!
    .from("saved_items")
    .upsert({ ...validation.data, user_id: req.voyageUser!.id }, { onConflict: "user_id,item_type,item_key" })
    .select("id,item_type,item_key,title,subtitle,metadata,created_at")
    .single();
  if (error) {
    console.error("Save item failed:", error.message);
    res.status(500).json({ error: "This item could not be saved." });
    return;
  }
  await deleteRedisCache(`voyage:user:${req.voyageUser!.id}:saved-items`);
  res.status(201).json({ item: data });
});

app.delete("/api/v1/saved-items/:id", requireUser, async (req: AuthenticatedRequest, res: Response) => {
  const tripId = typeof req.params.id === "string" ? req.params.id : "";
  if (!isUuid(tripId)) {
    res.status(400).json({ error: "Saved item id must be a valid UUID." });
    return;
  }
  const { data, error } = await req.supabase!
    .from("saved_items")
    .delete()
    .eq("id", tripId)
    .select("id")
    .maybeSingle();
  if (error) {
    console.error("Delete saved item failed:", error.message);
    res.status(500).json({ error: "This saved item could not be removed." });
    return;
  }
  if (!data) {
    res.status(404).json({ error: "Saved item not found." });
    return;
  }
  await deleteRedisCache(`voyage:user:${req.voyageUser!.id}:saved-items`);
  res.status(204).send();
});

app.get("/api/v1/trips", requireUser, async (req: AuthenticatedRequest, res: Response) => {
  const userId = req.voyageUser!.id;
  const cacheKey = `voyage:user:${userId}:trips:list`;

  const cached = await getRedisCache<{ trips: unknown[] }>(cacheKey);
  if (cached) {
    res.setHeader("X-Cache", "HIT");
    res.json(cached);
    return;
  }

  const { data, error } = await req.supabase!
    .from("trips")
    .select("id,title,destination,duration,travellers,budget,currency,status,itinerary,created_at,updated_at")
    .order("updated_at", { ascending: false });

  if (error) {
    console.error("List trips failed:", error.message);
    res.status(500).json({ error: "Your trips could not be loaded." });
    return;
  }

  const response = { trips: data ?? [] };
  await setRedisCache(cacheKey, response);
  res.setHeader("X-Cache", "MISS");
  res.json(response);
});

app.post("/api/v1/trips", requireUser, async (req: AuthenticatedRequest, res: Response) => {
  const validation = validateTripInput(req.body);
  if (validation.error || !validation.data) {
    res.status(400).json({ error: validation.error });
    return;
  }

  const { data, error } = await req.supabase!
    .from("trips")
    .insert({ ...validation.data, user_id: req.voyageUser!.id })
    .select("id,title,destination,duration,travellers,budget,currency,status,itinerary,created_at,updated_at")
    .single();

  if (error) {
    console.error("Create trip failed:", error.message);
    res.status(500).json({ error: "Your trip could not be saved." });
    return;
  }
  await deleteRedisCache(`voyage:user:${req.voyageUser!.id}:trips:list`);
  res.status(201).json({ trip: data });
});

app.get("/api/v1/trips/:id", requireUser, async (req: AuthenticatedRequest, res: Response) => {
  const tripId = typeof req.params.id === "string" ? req.params.id : "";
  if (!isUuid(tripId)) {
    res.status(400).json({ error: "Trip id must be a valid UUID." });
    return;
  }

  const userId = req.voyageUser!.id;
  const cacheKey = `voyage:user:${userId}:trips:${tripId}`;

  const cached = await getRedisCache<{ trip: unknown }>(cacheKey);
  if (cached) {
    res.setHeader("X-Cache", "HIT");
    res.json(cached);
    return;
  }

  const { data, error } = await req.supabase!
    .from("trips")
    .select("id,title,destination,duration,travellers,budget,currency,status,itinerary,created_at,updated_at")
    .eq("id", tripId)
    .maybeSingle();

  if (error) {
    console.error("Get trip failed:", error.message);
    res.status(500).json({ error: "Your trip could not be loaded." });
    return;
  }
  if (!data) {
    res.status(404).json({ error: "Trip not found." });
    return;
  }

  const response = { trip: data };
  await setRedisCache(cacheKey, response);
  res.setHeader("X-Cache", "MISS");
  res.json(response);
});

app.patch("/api/v1/trips/:id", requireUser, async (req: AuthenticatedRequest, res: Response) => {
  const tripId = typeof req.params.id === "string" ? req.params.id : "";
  if (!isUuid(tripId)) {
    res.status(400).json({ error: "Trip id must be a valid UUID." });
    return;
  }
  const validation = validateTripInput(req.body, true);
  if (validation.error || !validation.data) {
    res.status(400).json({ error: validation.error });
    return;
  }

  const { data, error } = await req.supabase!
    .from("trips")
    .update(validation.data)
    .eq("id", tripId)
    .select("id,title,destination,duration,travellers,budget,currency,status,itinerary,created_at,updated_at")
    .maybeSingle();

  if (error) {
    console.error("Update trip failed:", error.message);
    res.status(500).json({ error: "Your trip could not be updated." });
    return;
  }
  if (!data) {
    res.status(404).json({ error: "Trip not found." });
    return;
  }
  await deleteRedisCache(
    `voyage:user:${req.voyageUser!.id}:trips:list`,
    `voyage:user:${req.voyageUser!.id}:trips:${tripId}`
  );
  res.json({ trip: data });
});

app.delete("/api/v1/trips/:id", requireUser, async (req: AuthenticatedRequest, res: Response) => {
  const tripId = typeof req.params.id === "string" ? req.params.id : "";
  if (!isUuid(tripId)) {
    res.status(400).json({ error: "Trip id must be a valid UUID." });
    return;
  }
  const { data, error } = await req.supabase!
    .from("trips")
    .delete()
    .eq("id", tripId)
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("Delete trip failed:", error.message);
    res.status(500).json({ error: "Your trip could not be deleted." });
    return;
  }
  if (!data) {
    res.status(404).json({ error: "Trip not found." });
    return;
  }
  await deleteRedisCache(
    `voyage:user:${req.voyageUser!.id}:trips:list`,
    `voyage:user:${req.voyageUser!.id}:trips:${tripId}`
  );
  res.status(204).send();
});

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (error instanceof SyntaxError && "body" in error) {
    res.status(400).json({ error: "Request body must contain valid JSON." });
    return;
  }
  console.error("Unhandled API error:", error);
  res.status(500).json({ error: "An unexpected server error occurred." });
});

let httpServer: ReturnType<typeof app.listen> | null = null;
let shuttingDown = false;

async function startServer() {
  const redisConnected = await connectRedis();

  console.log(
    redisConnected
      ? "VOYAGE Redis: connected"
      : "VOYAGE Redis: unavailable — continuing without Redis"
  );

  httpServer = app.listen(PORT, "0.0.0.0", () => {
    console.log(`VOYAGE API running on port ${PORT}`);
  });
}

startServer().catch((error) => {
  console.error("VOYAGE API startup failed:", error);
  process.exit(1);
});

async function shutdown() {
  if (shuttingDown) return;
  shuttingDown = true;

  console.log("Shutting down VOYAGE API...");

  try {
    if (httpServer) {
      await new Promise<void>((resolve, reject) => {
        httpServer!.close((error) => {
          if (error) reject(error);
          else resolve();
        });
      });
    }

    if (redisClient?.isOpen) {
      await redisClient.quit();
    }

    console.log("VOYAGE API shutdown complete.");
    process.exit(0);
  } catch (error) {
    console.error("VOYAGE API shutdown error:", error);
    process.exit(1);
  }
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
