import { getClientSubscriptionToken } from "inngest/react";
import { inngest } from "../../../../inngest/client";
import { factoryChannel } from "../../../../inngest/factory-progress";
import { isSessionId, localOnly } from "../control";

export async function GET(request: Request) {
    const forbidden = localOnly();
    if (forbidden) return forbidden;

    const sessionId = new URL(request.url).searchParams.get("sessionId");
    if (!isSessionId(sessionId)) {
        return Response.json({ error: "Invalid session ID." }, { status: 400 });
    }

    try {
        const token = await getClientSubscriptionToken(inngest, {
            channel: factoryChannel({ sessionId }),
            topics: ["status"]
        });
        return Response.json(token, { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
        console.error("Unable to create subscription token", error);
        return Response.json({ error: "Unable to connect to Inngest Realtime." }, { status: 502 });
    }
}
