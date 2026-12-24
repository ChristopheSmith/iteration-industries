// Server-only credentials and limits. Never import this module from a
// Client Component. A session capability is NOT an Inngest or Redis key.
import { createHmac, timingSafeEqual } from "node:crypto";

export type DemoAction = "token" | "start" | "approve" | "stop";
export const SESSION_TTL_SECONDS = 15 * 60;

export type DemoConfig = {
    secret: string;
    redisUrl: string;
    redisToken: string;
    maxSessions: number;
    maxStarts: number;
    startsPerMinute: number;
};

function positiveInteger(value: string | undefined, fallback: number, maximum: number) {
    const parsed = value === undefined ? fallback : Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) {
        throw new Error("Invalid demo quota configuration.");
    }
    return parsed;
}

// Fail closed: enabling the flag alone is insufficient.
export function publicDemoConfig(): DemoConfig | undefined {
    if (process.env.FACTORY_PUBLIC_DEMO !== "true") {
        console.warn("Factory commissioning: Demo is disabled.");
        return undefined;
    }

    const secret = process.env.FACTORY_SESSION_SECRET ?? "";
    const redisUrl = process.env.UPSTASH_REDIS_REST_URL ?? "";
    const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN ?? "";

    const checks = {
        FACTORY_SESSION_SECRET: secret.length >= 32,
        UPSTASH_REDIS_REST_URL: Boolean(redisUrl),
        UPSTASH_REDIS_REST_TOKEN: Boolean(redisToken),

        FACTORY_INNGEST_EVENT_KEY: Boolean(
            process.env.FACTORY_INNGEST_EVENT_KEY ||
            process.env.INNGEST_EVENT_KEY
        ),

        FACTORY_INNGEST_SIGNING_KEY: Boolean(
            process.env.FACTORY_INNGEST_SIGNING_KEY ||
            process.env.INNGEST_SIGNING_KEY
        ),

        "INNGEST_DEV must be unset": !process.env.INNGEST_DEV
    };

    const invalid = Object.entries(checks)
        .filter(([, valid]) => !valid)
        .map(([name]) => name);

    if (invalid.length > 0) {
        console.error(
            "Factory commissioning: Missing or invalid configuration:",
            invalid
        );

        throw new Error("Public demo configuration is incomplete.");
    }

    try {
        const url = new URL(redisUrl);

        if (url.protocol !== "https:") {
            throw new Error("Redis REST must use HTTPS.");
        }

        return {
            secret,
            redisUrl,
            redisToken,
            maxSessions: positiveInteger(
                process.env.FACTORY_MAX_ADMISSIONS, 150, 10000
            ),
            maxStarts: positiveInteger(
                process.env.FACTORY_MAX_STARTS, 50, 10000
            ),
            startsPerMinute: positiveInteger(
                process.env.FACTORY_STARTS_PER_MINUTE, 2, 60
            )
        };
    } catch (error) {
        console.error(
            "Factory commissioning: Invalid Redis URL or quota configuration."
        );
        throw error;
    }
}

function signature(sessionId: string, expires: number, secret: string) {
    return createHmac("sha256", secret)
        .update(`iteration-industries:v1:${sessionId}:${expires}`)
        .digest("base64url");
}

export function issueCapability(sessionId: string, secret: string, now = Date.now()) {
    const expires = Math.floor(now / 1000) + SESSION_TTL_SECONDS;
    return `${expires}.${signature(sessionId, expires, secret)}`;
}

export function verifyCapability(value: string | null, sessionId: string, secret: string, now = Date.now()) {
    const match = /^Bearer (\d{1,12})\.([A-Za-z0-9_-]{43})$/.exec(value ?? "");
    if (!match) return false;
    const expires = Number(match[1]);
    const seconds = Math.floor(now / 1000);
    if (expires <= seconds || expires > seconds + SESSION_TTL_SECONDS) return false;
    const supplied = Buffer.from(match[2]);
    return timingSafeEqual(supplied, Buffer.from(signature(sessionId, expires, secret)));
}

// One atomic decision across instances. Never use a module-level counter:
// serverless instances do not share memory. The lifetime counters do not expire.
export const ADMISSION_SCRIPT = `
local action = ARGV[1]
local maxAdmissions = tonumber(ARGV[2])
local maxStarts = tonumber(ARGV[3])
local maxPerMinute = tonumber(ARGV[4])
local ttl = tonumber(ARGV[5])
local perAction = tonumber(ARGV[6])
local admitted = redis.call('EXISTS', KEYS[1]) == 1

if not admitted then
    if action ~= 'token' then return -1 end
    if tonumber(redis.call('GET', KEYS[2]) or '0') >= maxAdmissions then return 0 end
    redis.call('INCR', KEYS[2])
    redis.call('HSET', KEYS[1], 'admitted', 1)
    redis.call('EXPIRE', KEYS[1], ttl)
end

local used = tonumber(redis.call('HGET', KEYS[1], action) or '0')
if action == 'start' then
    if used > 0 then return -3 end
    if tonumber(redis.call('GET', KEYS[3]) or '0') >= maxStarts then return 0 end
    if tonumber(redis.call('GET', KEYS[4]) or '0') >= maxPerMinute then return -4 end
    redis.call('INCR', KEYS[3])
    redis.call('INCR', KEYS[4])
    redis.call('EXPIRE', KEYS[4], 120)
elseif action ~= 'token' and tonumber(redis.call('HGET', KEYS[1], 'start') or '0') == 0 then
    return -1
end

if used >= perAction then return -2 end
redis.call('HINCRBY', KEYS[1], action, 1)
return 1
`;

const actionLimits: Record<DemoAction, number> = {
    token: 8, start: 1, approve: 6, stop: 2
};

export async function reserveAction(config: DemoConfig, sessionId: string, action: DemoAction) {
    const prefix = "iteration-industries:public:v1";
    const response = await fetch(config.redisUrl, {
        method: "POST",
        headers: {
            "Authorization": `Bearer ${config.redisToken}`,
            "Content-Type": "application/json"
        },
        body: JSON.stringify([
            "EVAL", ADMISSION_SCRIPT, 4,
            `${prefix}:session:${sessionId}`,
            `${prefix}:admissions`,
            `${prefix}:starts`,
            `${prefix}:minute:${Math.floor(Date.now() / 60000)}`,
            action, config.maxSessions, config.maxStarts, config.startsPerMinute,
            SESSION_TTL_SECONDS + 60, actionLimits[action]
        ]),
        cache: "no-store",
        signal: AbortSignal.timeout(5000)
    });
    if (!response.ok) throw new Error("Quota store unavailable.");
    const body: unknown = await response.json();
    if (typeof body !== "object" || body === null || !("result" in body) ||
        typeof body.result !== "number" || ![1, 0, -1, -2, -3, -4].includes(body.result)) {
        throw new Error("Unexpected quota response.");
    }
    return body.result;
}

function denied(error: string, status: number) {
    return Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function authorizeDemoAction(request: Request, sessionId: string, action: DemoAction) {
    if (process.env.NODE_ENV === "development") return undefined;
    try {
        const config = publicDemoConfig();
        if (!config) return denied("Public demo is disabled.", 403);
        if (!verifyCapability(request.headers.get("Authorization"), sessionId, config.secret)) {
            return denied("Session expired or invalid. Reload the factory.", 401);
        }
        const decision = await reserveAction(config, sessionId, action);
        switch (decision) {
            case 1: return undefined;
            case 0: return denied("Demo capacity exhausted. Please contact the operator.", 429);
            case -1: return denied("Session not admitted or not started.", 409);
            case -2: return denied("Session action limit reached.", 429);
            case -3: return denied("Factory already started. Open a new session to try again.", 409);
            case -4: return denied("Factory is busy. Try again in a minute.", 429);
            default: return denied("Quota store unavailable.", 503);
        }
    } catch {
        // Never proceed to Inngest if admission cannot be verified.
        // Do not log secret values or raw upstream error bodies.
        return denied("Public demo temporarily unavailable.", 503);
    }
}
