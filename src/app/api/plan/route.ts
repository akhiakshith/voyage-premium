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
const DEFAULT_MODELS = ["gemini-3.8-flash", "gemini-3.5-flash-lite"];
const CONFIGURED_MODELS = (process.env.GEMINI_MODELS ?? "")
  .split(",")
  .map((model) => model.trim())
  .filter(Boolean);
const PLANNER_MODELS = CONFIGURED_MODELS.length > 0 ? CONFIGURED_MODELS : DEFAULT_MODELS;

const REQUEST_TIMEOUT_MS = 25_000;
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
function isTrip(value: unknown): value is Trip {
  const trip = asRecord(value);
  if (!trip) return false;

  const textFields = ["title", "destination", "overview", "duration", "estimatedBudget", "currency"];
  if (!textFields.every((key) => isString(trip[key]))) return false;
  if (!isStringArray(trip.practicalNotes)) return false;

  const cities: unknown = trip.cities;
  const days: unknown = trip.dailyItinerary;
  if (!Array.isArray(cities) || cities.length === 0) return false;
  if (!Array.isArray(days) || days.length === 0) return false;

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

// An explicit duration in the traveller's message takes precedence over the
// UI's default duration, preventing a "4-day" request from being sent as 7 days.
function resolveDuration(prompt: string, selectedDuration: string) {
  const dayMatch = prompt.match(/\b(\d{1,2})\s*[- ]?days?\b/i);
  if (dayMatch) return `${Number(dayMatch[1])} days`;

  const weekMatch = prompt.match(/\b(\d{1,2})\s*[- ]?weeks?\b/i);
  if (weekMatch) return `${Number(weekMatch[1]) * 7} days`;

  return selectedDuration;
}

function buildPrompt(args: {
  prompt: string;
  duration: string;
  travellers: string;
  budget: string;
  startDate: string;
  endDate: string;
  ageGroup: string;
  conversation: string;
}) {
  return `
You are VOYAGE, a thoughtful, premium travel-planning assistant.

Create and update practical travel itineraries based on the traveller's request.

IMPORTANT RULES:
- Follow the latest traveller request.
- Use the conversation history to understand follow-up requests.
- If the traveller asks to make changes, return the complete updated itinerary.
- Never assume a destination if the traveller has not provided one. Ask for clarification in the overview and create a useful starting response.
- Respect the selected duration, number of travellers and budget.
- Provide realistic travel suggestions.
- Do not invent confirmed flight prices, hotel availability, bookings or live schedules.
- Treat budget figures as estimates, not confirmed quotes.
- Use the currency appropriate to the destination or the currency requested by the traveller.
- Keep the itinerary useful, clear and day-by-day.
- Keep the number of itinerary days consistent with the requested duration.
- Do not include markdown or code fences. Return only JSON matching the supplied schema.

CURRENT TRIP DETAILS:
Duration: ${args.duration}
Travellers: ${args.travellers}
Budget: ${args.budget}
Travel dates: ${args.startDate !== "To confirm" && args.endDate !== "To confirm" ? `${args.startDate} to ${args.endDate}` : "To confirm"}
Traveller age group: ${args.ageGroup}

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
              ? "The planner's AI provider is not configured for this deployment. Add the required server-side provider environment variable in your hosting platform and redeploy."
              : "Gemini API key is missing. Add GEMINI_API_KEY to your .env.local file and restart the development server.",
        },
        { status: 503 },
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

    const startDate = isString(input.startDate) ? input.startDate.trim() : "";
    const endDate = isString(input.endDate) ? input.endDate.trim() : "";
    const datePattern = /^\d{4}-\d{2}-\d{2}$/;
    if ((startDate && !datePattern.test(startDate)) || (endDate && !datePattern.test(endDate))) {
      return NextResponse.json({ error: "Please enter travel dates in the calendar fields." }, { status: 400 });
    }
    if (Boolean(startDate) !== Boolean(endDate)) {
      return NextResponse.json({ error: "Please provide both a start date and an end date, or leave both blank." }, { status: 400 });
    }
    if (startDate && endDate && endDate < startDate) {
      return NextResponse.json({ error: "Your return date must be on or after your departure date." }, { status: 400 });
    }

    const history = parseHistory(input.messages);
    const conversation = history
      .map((message) => `${message.role === "user" ? "TRAVELLER" : "VOYAGE AI"}: ${message.content}`)
      .join("\n\n");

    const planningPrompt = buildPrompt({
      prompt,
      duration: resolveDuration(prompt, trimmedField(input.duration)),
      travellers: trimmedField(input.travellers),
      budget: trimmedField(input.budget),
      startDate: startDate || "To confirm",
      endDate: endDate || "To confirm",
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

        if (!isTrip(parsed)) {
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
