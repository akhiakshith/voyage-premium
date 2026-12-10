import assert from "node:assert/strict";
import { spawn } from "node:child_process";

const port = 4179;
const baseUrl = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ["dist/server.js"], {
  cwd: process.cwd(),
  env: {
    ...process.env,
    PORT: String(port),
    FRONTEND_URL: "http://localhost:3000",
  },
  stdio: ["ignore", "pipe", "pipe"],
});

let serverOutput = "";
server.stdout.setEncoding("utf8").on("data", (chunk) => { serverOutput += chunk; });
server.stderr.setEncoding("utf8").on("data", (chunk) => { serverOutput += chunk; });

async function waitForServer() {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) {
      throw new Error(`API process exited early.\n${serverOutput}`);
    }
    try {
      const response = await fetch(`${baseUrl}/health`);
      if (response.ok) return;
    } catch {
      // The listener may not be ready yet.
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`API did not become ready within 10 seconds.\n${serverOutput}`);
}

try {
  await waitForServer();

  const healthResponse = await fetch(`${baseUrl}/health`);
  assert.equal(healthResponse.status, 200, "health endpoint should return HTTP 200");
  const health = await healthResponse.json();
  assert.equal(health.status, "healthy");
  assert.equal(health.service, "voyage-api");
  assert.ok(typeof health.timestamp === "string", "health response should include a timestamp");
  assert.equal(healthResponse.headers.get("x-powered-by"), null, "Express signature should be disabled");
  assert.equal(healthResponse.headers.get("x-content-type-options"), "nosniff", "Helmet security headers should be active");

  const protectedResponse = await fetch(`${baseUrl}/api/v1/trips`);
  assert.equal(protectedResponse.status, 401, "protected routes should reject requests without a bearer token");
  const protectedBody = await protectedResponse.json();
  assert.match(protectedBody.error, /bearer token/i);

  const malformedResponse = await fetch(`${baseUrl}/api/v1/trips`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{",
  });
  assert.equal(malformedResponse.status, 400, "malformed JSON should return HTTP 400");
  const malformedBody = await malformedResponse.json();
  assert.match(malformedBody.error, /valid JSON/i);

  console.log("Backend smoke tests passed: health, security headers, auth guard, malformed JSON.");
} finally {
  server.kill("SIGTERM");
}
