import { createClient } from "redis";

let redisClient: any = null;

/**
 * Connects to the Redis Cloud or local Redis instance.
 * Configuration variables are loaded from the environment:
 * - REDIS_HOST (or redis_host)
 * - REDIS_PORT (defaults to 16042)
 * - REDIS_USERNAME (or redis_username)
 * - REDIS_PASSWORD (or redis_password)
 */
export async function getRedisClient() {
  if (redisClient && redisClient.isOpen) {
    return redisClient;
  }

  const host = process.env.REDIS_HOST || process.env.redis_host;
  const port = process.env.REDIS_PORT ? Number(process.env.REDIS_PORT) : 16042;
  const username = process.env.REDIS_USERNAME || process.env.redis_username;
  const password = process.env.REDIS_PASSWORD || process.env.redis_password;

  if (!host) {
    console.warn("Redis host is not configured in .env. Redis memory features will be bypassed.");
    return null;
  }

  try {
    // Build connection URL
    // Format: redis://[username:password@]host:port
    const credentials = username
      ? `${username}:${password || ""}`
      : password
        ? `default:${password}`
        : "";

    const url = `redis://${credentials ? `${credentials}@` : ""}${host}:${port}`;
    
    console.log(`Connecting to Redis at ${host}:${port}...`);
    
    const client = createClient({ 
      url,
      socket: {
        reconnectStrategy: (retries) => {
          if (retries > 3) {
            console.warn("Redis connection retry limit reached. Bypassing client.");
            return false;
          }
          return Math.min(retries * 100, 1000);
        }
      }
    });

    client.on("error", (err) => {
      console.warn("Redis client connection warning:", err.message);
    });

    await client.connect();
    redisClient = client;
    console.log("Connected to Redis server successfully.");
    return client;
  } catch (error) {
    console.error("Failed to initialize Redis client:", error);
    return null;
  }
}
