import "dotenv/config";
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

app.get("/api/v1/trips", requireUser, async (req: AuthenticatedRequest, res: Response) => {
  const { data, error } = await req.supabase!
    .from("trips")
    .select("id,title,destination,duration,travellers,budget,currency,status,itinerary,created_at,updated_at")
    .order("updated_at", { ascending: false });

  if (error) {
    console.error("List trips failed:", error.message);
    res.status(500).json({ error: "Your trips could not be loaded." });
    return;
  }
  res.json({ trips: data ?? [] });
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
  res.status(201).json({ trip: data });
});

app.get("/api/v1/trips/:id", requireUser, async (req: AuthenticatedRequest, res: Response) => {\n  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(req.params.id)) {\n    res.status(400).json({ error: "Trip id must be a valid UUID." });\n    return;\n  }
  const { data, error } = await req.supabase!
    .from("trips")
    .select("id,title,destination,duration,travellers,budget,currency,status,itinerary,created_at,updated_at")
    .eq("id", req.params.id)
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
  res.json({ trip: data });
});

app.patch("/api/v1/trips/:id", requireUser, async (req: AuthenticatedRequest, res: Response) => {\n  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(req.params.id)) {\n    res.status(400).json({ error: "Trip id must be a valid UUID." });\n    return;\n  }
  const validation = validateTripInput(req.body, true);
  if (validation.error || !validation.data) {
    res.status(400).json({ error: validation.error });
    return;
  }

  const { data, error } = await req.supabase!
    .from("trips")
    .update(validation.data)
    .eq("id", req.params.id)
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
  res.json({ trip: data });
});

app.delete("/api/v1/trips/:id", requireUser, async (req: AuthenticatedRequest, res: Response) => {\n  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(req.params.id)) {\n    res.status(400).json({ error: "Trip id must be a valid UUID." });\n    return;\n  }
  const { data, error } = await req.supabase!
    .from("trips")
    .delete()
    .eq("id", req.params.id)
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

app.listen(PORT, "0.0.0.0", () => {
  console.log(`VOYAGE API running on port ${PORT}`);
});
