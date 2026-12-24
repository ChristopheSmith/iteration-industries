import { inngest } from "../../../inngest/client";
import { authorizeDemoAction } from "../../../server/public-demo";

type Action = "start" | "approve" | "stop";

export function isSessionId(value: unknown): value is string {
    return typeof value === "string" &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

// Application controls only carry a UUID and an optional boolean. Bound
// the stream as well as the declared length before parsing attacker input.
async function readSmallJson(request: Request): Promise<unknown> {
    const maximum = 1024;
    if (Number(request.headers.get("content-length")) > maximum) {
        throw new RangeError("Request too large.");
    }
    const reader = request.body?.getReader();
    if (!reader) return null;
    const decoder = new TextDecoder();
    let size = 0;
    let text = "";
    try {
        while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            size += value.byteLength;
            if (size > maximum) {
                await reader.cancel().catch(() => undefined);
                throw new RangeError("Request too large.");
            }
            text += decoder.decode(value, { stream: true });
        }
        text += decoder.decode();
        return JSON.parse(text);
    } finally {
        reader.releaseLock();
    }
}

export async function sendFactoryEvent(request: Request, action: Action) {
    if (!request.headers.get("content-type")?.includes("application/json")) {
        return Response.json({ error: "Expected JSON." }, { status: 415 });
    }

    let body: unknown;
    try {
        body = await readSmallJson(request);
    } catch (error) {
        if (error instanceof RangeError) {
            return Response.json({ error: "Request too large." }, { status: 413 });
        }
        return Response.json({ error: "Invalid JSON." }, { status: 400 });
    }
    if (typeof body !== "object" || body === null || !("sessionId" in body) ||
        !isSessionId(body.sessionId)) {
        return Response.json({ error: "Invalid session ID." }, { status: 400 });
    }

    const sessionId = body.sessionId;
    if (action === "approve" &&
        (!("approved" in body) || typeof body.approved !== "boolean")) {
        return Response.json({ error: "Expected a boolean approval." }, { status: 400 });
    }
    const continuation = action === "approve" && "intent" in body && body.intent === "continue";
    if (action === "approve" && "intent" in body &&
        (!continuation || !("approved" in body) || body.approved !== true)) {
        return Response.json({ error: "Invalid continuation authorization." }, { status: 400 });
    }

    const forbidden = await authorizeDemoAction(request, sessionId, action);
    if (forbidden) return forbidden;

    try {
        switch (action) {
            case "start":
                await inngest.send({
                    id: `factory-start-${sessionId}`,
                    name: "factory/start",
                    data: { sessionId }
                });
                break;
            case "approve":
                await inngest.send({
                    name: continuation ? "factory/continue" : "factory/approved",
                    data: { sessionId, approved: "approved" in body && body.approved }
                });
                break;
            case "stop":
                await inngest.send({
                    name: "factory/stop",
                    data: { sessionId }
                });
                break;
        }

        return Response.json({ success: true, sessionId }, { status: 202 });
    } catch (error) {
        if (process.env.NODE_ENV === "development") console.error("Unable to send factory event", error);
        else console.error("Unable to send factory event");
        return Response.json({ error: "Unable to contact Inngest." }, { status: 502 });
    }
}
