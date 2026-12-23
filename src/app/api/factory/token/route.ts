import { getClientSubscriptionToken } from "inngest/react";
import { inngest } from "../../../../inngest/client";
import { factoryChannel } from "../../../../inngest/factory-progress";
import { isSessionId } from "../control";
import { authorizeDemoAction } from "../../../../server/public-demo";

export async function GET(request: Request) {
    const sessionId = new URL(request.url).searchParams.get("sessionId");
    if (!isSessionId(sessionId)) {
        return Response.json({ error: "Invalid session ID." }, { status: 400 });
    }

    const forbidden = await authorizeDemoAction(request, sessionId, "token");
    if (forbidden) return forbidden;

    try {
        const token = await getClientSubscriptionToken(inngest, {
            channel: factoryChannel({ sessionId }),
            topics: ["status"]
        });
        return Response.json(token, { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
        if (process.env.NODE_ENV === "development") console.error("Unable to create subscription token", error);
        else console.error("Unable to create subscription token");
        return Response.json({ error: "Unable to connect to Inngest Realtime." }, { status: 502 });
    }
}
