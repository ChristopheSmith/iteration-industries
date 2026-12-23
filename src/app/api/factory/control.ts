import { inngest } from "../../../inngest/client";

type Action = "start" | "approve" | "stop";

export function localOnly(): Response | undefined {
    if (process.env.NODE_ENV !== "development") {
        return Response.json(
            { error: "Factory controls are enabled only in local development." },
            { status: 403 }
        );
    }
}

export function isSessionId(value: unknown): value is string {
    return typeof value === "string" &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export async function sendFactoryEvent(request: Request, action: Action) {
    const forbidden = localOnly();
    if (forbidden) return forbidden;

    if (!request.headers.get("content-type")?.includes("application/json")) {
        return Response.json({ error: "Expected JSON." }, { status: 415 });
    }

    const body: unknown = await request.json().catch(() => null);
    if (typeof body !== "object" || body === null || !("sessionId" in body) ||
        !isSessionId(body.sessionId)) {
        return Response.json({ error: "Invalid session ID." }, { status: 400 });
    }

    const sessionId = body.sessionId;
    if (action === "approve" &&
        (!("approved" in body) || typeof body.approved !== "boolean")) {
        return Response.json({ error: "Expected a boolean approval." }, { status: 400 });
    }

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
                    name: "factory/approved",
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
        console.error("Unable to send factory event", error);
        return Response.json({ error: "Unable to contact Inngest." }, { status: 502 });
    }
}
