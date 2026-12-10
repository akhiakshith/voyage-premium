
import { createClient } from "redis";

const redisUrl = process.env.REDIS_URL;

export const redisClient = redisUrl
  ? createClient({
      url: redisUrl,
      socket: {
        reconnectStrategy(retries) {
          return Math.min(retries * 500, 5000);
        },
      },
    })
  : null;

if (redisClient) {
  redisClient.on("error", (error) => {
    console.error("VOYAGE Redis connection error:", error.message);
  });

  redisClient.on("connect", () => {
    console.log("VOYAGE Redis connecting...");
  });

  redisClient.on("ready", () => {
    console.log("VOYAGE Redis connected.");
  });
}

export async function connectRedis(): Promise<boolean> {
  if (!redisClient) {
    console.warn("Redis is not configured. Continuing without Redis.");
    return false;
  }

  try {
    if (!redisClient.isOpen) {
      await redisClient.connect();
    }

    return redisClient.isReady;
  } catch (error) {
    console.error("Unable to connect to Redis:", error);
    return false;
  }
}
