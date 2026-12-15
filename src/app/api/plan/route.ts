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
    activities: {
      period: "morning" | "afternoon" | "evening" | "flexible";
      time: string;
      title: string;
      description: string;
      duration: string;
      estimatedCost: string;
      localTip: string;
    }[];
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
          activities: {
            type: "array",
            items: {
              type: "object",
              properties: {
                period: {
                  type: "string",
                  enum: ["morning", "afternoon", "evening", "flexible"],
                },
                time: { type: "string" },
                title: { type: "string" },
                description: { type: "string" },
                duration: { type: "string" },
                estimatedCost: { type: "string" },
                localTip: { type: "string" },
              },
              required: [
                "period",
                "time",
                "title",
                "description",
                "duration",
                "estimatedCost",
                "localTip",
              ],
            },
          },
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

const destinationSchema = {
  type: "object",
  properties: {
    destinations: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          country: { type: "string" },
          tagline: { type: "string" },
          description: { type: "string" },
          whyItFits: { type: "string" },
          estimatedBudget: { type: "string" },
          currency: { type: "string" },
          bestFor: { type: "array", items: { type: "string" } },
          highlights: { type: "array", items: { type: "string" } },
          latitude: { type: "number" },
          longitude: { type: "number" },
        },
        required: [
          "name", "country", "tagline", "description", "whyItFits",
          "estimatedBudget", "currency", "bestFor", "highlights",
          "latitude", "longitude",
        ],
      },
    },
  },
  required: ["destinations"],
};

type Destination = {
  name: string;
  country: string;
  tagline: string;
  description: string;
  whyItFits: string;
  estimatedBudget: string;
  currency: string;
  bestFor: string[];
  highlights: string[];
  latitude: number;
  longitude: number;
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
      Array.isArray(day.activities) &&
      day.activities.every((activity) => {
        const item = asRecord(activity);
        return (
          !!item &&
          ["morning", "afternoon", "evening", "flexible"].includes(String(item.period)) &&
          ["time", "title", "description", "duration", "estimatedCost", "localTip"]
            .every((key) => isString(item[key]))
        );
      })
    );
  });

  return citiesValid && daysValid;
}

function isDestinationList(value: unknown): value is Destination[] {
  if (!Array.isArray(value) || value.length < 3 || value.length > 5) {
    return false;
  }

  return value.every((item) => {
    const destination = asRecord(item);
    if (!destination) return false;

    const textFields = [
      "name", "country", "tagline", "description", "whyItFits",
      "estimatedBudget", "currency",
    ];

    return (
      textFields.every((key) => isString(destination[key]) && destination[key].trim().length > 0) &&
      isStringArray(destination.bestFor) &&
      isStringArray(destination.highlights) &&
      typeof destination.latitude === "number" &&
      Number.isFinite(destination.latitude) &&
      destination.latitude >= -90 &&
      destination.latitude <= 90 &&
      typeof destination.longitude === "number" &&
      Number.isFinite(destination.longitude) &&
      destination.longitude >= -180 &&
      destination.longitude <= 180
    );
  });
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
You are VOYAGE, an expert travel designer and immersive local travel guide.

Create a premium, practical itinerary that makes travellers understand
exactly what they will see, experience, eat, explore and do.

The itinerary must feel like a knowledgeable human travel expert planned it,
not a generic list of tourist attractions.

TRIP PLANNING RULES:
- Follow the latest traveller request and conversation history.
- Respect duration, traveller count and budget.
- Create exactly the requested number of itinerary days.
- Group nearby attractions to avoid unnecessary travel.
- Plan realistic mornings, afternoons and evenings.
- Include meal breaks, rest and flexible time.
- Never schedule impossible journeys or excessive activities.
- Explain unfamiliar local experiences in simple English.
- Include famous attractions and worthwhile local experiences.
- Do not invent confirmed bookings, live prices or availability.
- Treat all costs as estimates, not confirmed quotations.
- Never invent opening hours or transport schedules.
- Use the requested or appropriate currency.
- Return only valid JSON matching the supplied schema.
- Do not use Markdown or code fences.

DESTINATION EXPERIENCE:
- Write an engaging destination overview.
- Explain what makes the destination special.
- Describe the atmosphere and character of each city.
- Include landmarks, culture, local food, markets and evening experiences.
- Include lesser-known experiences where appropriate.

CITY DETAILS:
- Explain what travellers can experience in each city.
- Describe its character and important highlights.
- Explain why it belongs in the journey.

DAY-BY-DAY EXPERIENCE:
- Give every day a descriptive, engaging title.
- Identify the city or area being explored.
- Organise activities in a sensible sequence.
- Include morning, afternoon and evening experiences where appropriate.
- Include suggested time ranges and approximate activity durations.
- Explain what travellers will actually see or experience.
- Include local food and meal suggestions.
- Include breaks and flexible time.

ACTIVITY WRITING:
Return activities as structured objects, never plain strings.

Every activity must contain:
- period: morning, afternoon, evening or flexible.
- time: a realistic suggested time range.
- title: a concise, engaging experience name.
- description: explain what travellers will see, do and experience,
  and why the activity is worth including.
- duration: approximate time needed.
- estimatedCost: a realistic estimate with currency, or "Not available".
- localTip: one useful practical tip, or "No special tip".

Organise activities chronologically.
Include morning, afternoon and evening experiences when appropriate.
Allow enough time for meals, transfers and rest.
Do not invent confirmed prices, opening hours or bookings.
Do not simply list attraction names.

TRANSPORT:
- Explain how to travel between attractions.
- Mention suitable transport options.
- Include approximate travel duration where reasonably known.
- Identify long-distance transfers between cities.
- Avoid unrealistic route sequences.

ACCOMMODATION:
- Suggest suitable neighbourhoods or areas to stay.
- Explain why each area is convenient.
- Never claim a hotel is booked or available.

BUDGET:
- Respect the traveller's budget.
- Provide realistic estimates.
- Distinguish estimates from confirmed prices.
- Do not pretend estimates are live quotations.

PRACTICAL NOTES:
Include useful information about local transport, weather, clothing,
customs, etiquette, connectivity, safety, reservations and travel tips.

WRITING QUALITY:
- Use clear, simple English.
- Avoid vague phrases such as "explore the city".
- Avoid repetitive attractions and descriptions.
- Make every day feel different and memorable.
- Keep the itinerary detailed but easy to scan.
- Do not fabricate specific facts or costs.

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
function buildDiscoveryPrompt(args: {
  prompt: string;
  duration: string;
  travellers: string;
  budget: string;
  currency: string;
  startDate: string;
  endDate: string;
  ageGroups: string;
  conversation: string;
}) {
  return `
You are VOYAGE, a knowledgeable travel discovery expert.

Recommend 3 to 5 genuinely suitable destination options for the traveller.
These are recommendations for the traveller to compare, not confirmed bookings.

TRAVELLER DETAILS
Latest request: ${args.prompt}
Duration: ${args.duration}
Number of travellers: ${args.travellers}
Total budget: ${args.budget} ${args.currency}
Travel dates: ${args.startDate} to ${args.endDate}
Age groups: ${args.ageGroups}

PREVIOUS CONVERSATION
${args.conversation || "This is the beginning of the conversation."}

DISCOVERY RULES
- Follow the latest request and relevant conversation history.
- Recommend 3 to 5 distinct destinations.
- Respect the stated total budget, duration, traveller count, dates and age groups.
- If a detail is "To confirm", do not invent it.
- Prefer realistic destinations that fit the budget, including transport and accommodation considerations.
- Offer variety where appropriate, but do not recommend places that clearly fail the traveller's requirements.
- Explain what makes each destination distinctive.
- Describe the actual experiences, atmosphere, local culture, food and worthwhile activities.
- Make "whyItFits" specific to this traveller's request and constraints.
- estimatedBudget must be a clearly labelled approximate total trip estimate for all travellers, in the requested currency. Do not present it as a live quotation.
- Use the requested currency code in currency.
- Provide approximate geographic coordinates for the destination, suitable for displaying it on a map. Coordinates must be within valid latitude and longitude ranges.
- Do not invent live prices, opening hours, bookings or availability.
- Do not include destinations that are unsafe or impractical for the stated trip without clearly explaining the concern.
- Write in clear, useful English.
- Return only valid JSON matching the supplied schema. No Markdown or code fences.

Each destination must contain:
name, country, tagline, description, whyItFits, estimatedBudget, currency,
bestFor (array of short labels), highlights (array of specific experiences),
latitude (number), longitude (number).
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

    const mode = input.mode === "discover" ? "discover" : "itinerary";
    const duration = resolveDuration(prompt, trimmedField(input.duration));
    const travellers = trimmedField(input.travellers);
    const budget = trimmedField(input.budget);
    const currency = trimmedField(input.currency);
    const ageGroups = [trimmedField(input.ageGroup), trimmedField(input.ageGroups)]
      .filter((value) => value !== "To confirm" && value !== "Not specified")
      .join("; ") || "To confirm";

    const planningPrompt = mode === "discover"
      ? buildDiscoveryPrompt({
          prompt,
          duration,
          travellers,
          budget,
          currency,
          startDate,
          endDate,
          ageGroups,
          conversation,
        })
      : buildPrompt({
          prompt,
          duration,
          travellers,
          budget: currency === "To confirm" ? budget : `${budget} ${currency}`,
          startDate: startDate || "To confirm",
          endDate: endDate || "To confirm",
          ageGroup: ageGroups,
          conversation,
        });

    const responseSchema = mode === "discover" ? destinationSchema : tripSchema;

    for (const model of PLANNER_MODELS) {
      let response: Response | null = null;

      for (let attempt = 1; attempt <= 2; attempt++) {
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
                schema: responseSchema,
              },
            }),
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
          });

          const retryable = [408, 425, 429, 500, 502, 503, 504];

          if (
            response.ok ||
            !retryable.includes(response.status) ||
            attempt === 2
          ) {
            break;
          }

          const retryAfter = Number(response.headers.get("retry-after"));
          const delayMs = Number.isFinite(retryAfter) && retryAfter > 0
            ? Math.min(retryAfter * 1000, 2500)
            : 700 * attempt;

          console.warn(
            `Gemini model ${model} returned ${response.status}. Retrying in ${delayMs}ms.`
          );

          await new Promise((resolve) => setTimeout(resolve, delayMs));
        } catch (error) {
          console.warn(
            `Gemini model ${model}, attempt ${attempt} failed.`,
            error
          );

          if (attempt === 2) break;

          await new Promise((resolve) => setTimeout(resolve, 700 * attempt));
        }
      }

      if (!response) {
        console.warn(`Gemini model ${model} could not be reached after retries.`);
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

        if (mode === "discover") {
          const result = asRecord(parsed);
          if (!result || !isDestinationList(result.destinations)) {
            console.warn(`Gemini model ${model} returned invalid destination options.`);
            continue;
          }

          return NextResponse.json({
            destinations: result.destinations,
            model,
          });
        }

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
