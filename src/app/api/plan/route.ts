// FILE: src/app/api/plan/route.ts

import { NextResponse } from "next/server";

type ChatMessage = { role: "user" | "assistant"; content: string };

type Trip = {
  title: string;
  destination: string;
  overview: string;
  duration: string;
  estimatedBudget: string;
  currency: string;
  cities: {
    name: string;
    days: string;
    description: string;
    highlights: string[];
  }[];
  dailyItinerary: {
    day: string;
    location: string;
    title: string;
    activities: string[];
    transport: string;
    stay: string;
  }[];
  practicalNotes: string[];
};

type GeminiResponse = {
  output_text?: string;
  steps?: {
    type?: string;
    content?: { type?: string; text?: string }[];
  }[];
  error?: { message?: string };
};

const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/interactions";

// Model IDs can be overridden without a code change, e.g. GEMINI_MODELS="model-a,model-b".
const DEFAULT_MODELS = ["gemini-3.5-flash-lite", "gemini-3.8-flash"];
const CONFIGURED_MODELS = (process.env.GEMINI_MODELS ?? "")
  .split(",")
  .map((model) => model.trim())
  .filter(Boolean);
const PLANNER_MODELS = CONFIGURED_MODELS.length > 0 ? CONFIGURED_MODELS : DEFAULT_MODELS;

const REQUEST_TIMEOUT_MS = 30_000;
const MAX_PROMPT_LENGTH = 4000;
const MAX_HISTORY_MESSAGES = 12;
const MAX_HISTORY_MESSAGE_LENGTH = 4000;
const MAX_TRIP_FIELD_LENGTH = 60;

// Best-effort, per-instance rate limit. Use a shared store (e.g. Redis) in production.
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_LIMIT = 20;
const rateBuckets = new Map<string, number[]>();

function isRateLimited(key: string) {
  const now = Date.now();
  if (rateBuckets.size > 5000) rateBuckets.clear();

  const recent = (rateBuckets.get(key) ?? []).filter(
    (timestamp) => now - timestamp < RATE_WINDOW_MS,
  );

  if (recent.length >= RATE_LIMIT) {
    rateBuckets.set(key, recent);
    return true;
  }

  recent.push(now);
  rateBuckets.set(key, recent);
  return false;
}

function clientKey(request: Request) {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "anonymous";
}

const tripSchema = {
  type: "object",
  properties: {
    title: { type: "string" },
    destination: { type: "string" },
    overview: { type: "string" },
    duration: { type: "string" },
    estimatedBudget: { type: "string" },
    currency: { type: "string" },
    cities: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          days: { type: "string" },
          description: { type: "string" },
          highlights: { type: "array", items: { type: "string" } },
        },
        required: ["name", "days", "description", "highlights"],
      },
    },
    dailyItinerary: {
      type: "array",
      items: {
        type: "object",
        properties: {
          day: { type: "string" },
          location: { type: "string" },
          title: { type: "string" },
          activities: { type: "array", items: { type: "string" } },
          transport: { type: "string" },
          stay: { type: "string" },
        },
        required: ["day", "location", "title", "activities", "transport", "stay"],
      },
    },
    practicalNotes: { type: "array", items: { type: "string" } },
  },
  required: [
    "title",
    "destination",
    "overview",
    "duration",
    "estimatedBudget",
    "currency",
    "cities",
    "dailyItinerary",
    "practicalNotes",
  ],
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every(isString);
}

/** Checks the model output against the shape the client renders. */
function isTrip(value: unknown, expectedDays: number): value is Trip {
  const trip = asRecord(value);
  if (!trip) return false;

  const textFields = ["title", "destination", "overview", "duration", "estimatedBudget", "currency"];
  if (!textFields.every((key) => isString(trip[key]))) return false;
  if (!isStringArray(trip.practicalNotes)) return false;

  const cities: unknown = trip.cities;
  const days: unknown = trip.dailyItinerary;
  if (!Array.isArray(cities) || cities.length === 0) return false;
  if (!Array.isArray(days) || days.length !== expectedDays) return false;

  const citiesValid = cities.every((item) => {
    const city = asRecord(item);
    return (
      !!city &&
      isString(city.name) &&
      isString(city.days) &&
      isString(city.description) &&
      isStringArray(city.highlights)
    );
  });

  const daysValid = days.every((item) => {
    const day = asRecord(item);
    return (
      !!day &&
      ["day", "location", "title", "transport", "stay"].every((key) => isString(day[key])) &&
      isStringArray(day.activities)
    );
  });

  return citiesValid && daysValid;
}

function extractOutputText(data: GeminiResponse): string {
  if (data.output_text) return data.output_text;

  return (
    data.steps
      ?.filter((step) => step.type === "model_output")
      .flatMap((step) => step.content ?? [])
      .filter((part) => part.type === "text")
      .map((part) => part.text ?? "")
      .join("\n") ?? ""
  );
}

function parseTripJson(raw: string): unknown {
  // Tolerate a model that wraps JSON in a fence despite being told not to.
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  return JSON.parse(cleaned);
}

async function readJson(response: Response): Promise<GeminiResponse> {
  const text = await response.text();
  if (!text) return {};

  try {
    return (asRecord(JSON.parse(text)) ?? {}) as GeminiResponse;
  } catch {
    return {};
  }
}

function parseHistory(value: unknown): ChatMessage[] {
  if (!Array.isArray(value)) return [];

  const messages: ChatMessage[] = [];

  for (const item of value) {
    const record = asRecord(item);
    if (!record || !isString(record.content)) continue;

    const role =
      record.role === "assistant" ? "assistant" : record.role === "user" ? "user" : null;
    if (!role) continue;

    messages.push({
      role,
      content: record.content.slice(0, MAX_HISTORY_MESSAGE_LENGTH),
    });
  }

  return messages.slice(-MAX_HISTORY_MESSAGES);
}

function trimmedField(value: unknown) {
  return isString(value) && value.trim()
    ? value.trim().slice(0, MAX_TRIP_FIELD_LENGTH)
    : "To confirm";
}

function buildPrompt(args: {
  prompt: string;
  duration: string;
  travellers: string;
  budget: string;
  departureCity: string;
  startDate: string;
  endDate: string;
  ageGroup: string;
  conversation: string;
}) {
  return `
You are VOYAGE, a thoughtful, premium travel-planning assistant.

Create and update practical travel itineraries based on the traveller's request.

IMPORTANT RULES:
- The latest traveller request and supplied trip details are the source of truth. Never change the requested destination, country, trip style, traveller count or budget to something unrelated.
- Do not choose a destination unless the traveller explicitly asks for destination recommendations. If they ask for recommendations, suggest a short list of suitable, meaningfully different destinations in the overview and make clear that a detailed itinerary should follow their choice.
- If the destination is unclear, do not invent a destination or fabricate city names. Ask one concise clarification question in the overview.
- Respect the selected duration, travel dates, starting city, traveller count, age group and budget. If dates conflict with the selected duration, flag the mismatch rather than silently changing either.
- Make every day specific to the actual destination. Avoid generic or repeated activities and geographically unrealistic routes.
- Do not invent confirmed flight prices, hotel availability, bookings, visa rules or live schedules. Label cost figures as estimates and state the currency.
- Prefer practical pacing, realistic transfer times and age-appropriate activities.
- The dailyItinerary array MUST contain exactly the selected number of days. Number each day sequentially; do not omit or duplicate days.
- Do not include markdown or code fences. Return only JSON matching the supplied schema.

CURRENT TRIP DETAILS:
Duration: ${args.duration}
Travellers: ${args.travellers}
Budget: ${args.budget}
Starting city: ${args.departureCity}
Departure date: ${args.startDate}
Return date: ${args.endDate}
Age group: ${args.ageGroup}

PREVIOUS CONVERSATION:
${args.conversation || "This is the beginning of the conversation."}

LATEST TRAVELLER REQUEST:
${args.prompt}
`;
}

export async function POST(request: Request) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;

    if (!apiKey) {
      console.error("GEMINI_API_KEY is not set.");
      return NextResponse.json(
        {
          error:
            process.env.NODE_ENV === "production"
              ? "The planner is not configured yet."
              : "Gemini API key is missing. Add GEMINI_API_KEY to your .env.local file and restart the development server.",
        },
        { status: 500 },
      );
    }

    if (isRateLimited(clientKey(request))) {
      return NextResponse.json(
        { error: "You've sent a lot of plans in a short time. Please wait a few minutes and try again." },
        { status: 429 },
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { error: "We couldn't read your request. Please try again." },
        { status: 400 },
      );
    }

    const input = asRecord(body) ?? {};
    const prompt = isString(input.prompt) ? input.prompt.trim() : "";

    if (!prompt) {
      return NextResponse.json({ error: "Please enter a travel request." }, { status: 400 });
    }

    if (prompt.length > MAX_PROMPT_LENGTH) {
      return NextResponse.json(
        { error: "Please keep your message under 4,000 characters." },
        { status: 400 },
      );
    }

    const history = parseHistory(input.messages);
    const conversation = history
      .map((message) => `${message.role === "user" ? "TRAVELLER" : "VOYAGE AI"}: ${message.content}`)
      .join("\n\n");

    const planningPrompt = buildPrompt({
      prompt,
      duration: trimmedField(input.duration),
      travellers: trimmedField(input.travellers),
      budget: trimmedField(input.budget),
      departureCity: trimmedField(input.departureCity),
      startDate: trimmedField(input.startDate),
      endDate: trimmedField(input.endDate),
      ageGroup: trimmedField(input.ageGroup),
      conversation,
    });

    for (const model of PLANNER_MODELS) {
      let response: Response;

      try {
        response = await fetch(GEMINI_URL, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          body: JSON.stringify({
            model,
            input: planningPrompt,
            store: false,
            response_format: {
              type: "text",
              mime_type: "application/json",
              schema: tripSchema,
            },
          }),
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
      } catch (error) {
        // Timeouts and network failures both fall through to the next model.
        if (error instanceof Error && error.name === "TimeoutError") {
          console.warn(`Gemini model ${model} timed out.`);
        } else {
          console.error(`Gemini model ${model} could not be reached.`, error);
        }
        continue;
      }

      const data = await readJson(response);

      if (!response.ok) {
        console.error(`Gemini model ${model} responded with status ${response.status}.`, data.error?.message ?? "");

        // A rejected key affects every model, so stop immediately.
        if (response.status === 401 || response.status === 403) {
          return NextResponse.json(
            { error: "The planner is temporarily unavailable." },
            { status: 500 },
          );
        }

        // Temporary or model-specific failure: try the next model.
        continue;
      }

      const outputText = extractOutputText(data);

      if (!outputText) {
        console.warn(`Gemini model ${model} returned an empty response.`);
        continue;
      }

      try {
        const parsed = parseTripJson(outputText);

        const expectedDays = Number.parseInt(trimmedField(input.duration), 10);
        if (!Number.isFinite(expectedDays) || !isTrip(parsed, expectedDays)) {
          console.warn(`Gemini model ${model} returned an itinerary with an unexpected structure.`);
          continue;
        }

        return NextResponse.json({ trip: parsed as Trip, model });
      } catch {
        console.warn(`Gemini model ${model} returned invalid JSON.`);
      }
    }

    return NextResponse.json(
      { error: "All planners are busy right now. Please wait a little and try again." },
      { status: 503 },
    );
  } catch (error) {
    console.error("VOYAGE planning error:", error);

    if (error instanceof Error && error.name === "TimeoutError") {
      return NextResponse.json({ error: "The request took too long. Please try again." }, { status: 504 });
    }

    return NextResponse.json(
      { error: "Something went wrong while planning your journey. Please try again." },
      { status: 500 },
    );
  }
}
