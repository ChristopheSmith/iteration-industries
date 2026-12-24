import { getClientSubscriptionToken } from "inngest/react";
import { inngest } from "../../../../inngest/client";
import { activityChannel, factoryChannel } from "../../../../inngest/factory-progress";
import { isSessionId } from "../control";
import { authorizeDemoAction } from "../../../../server/public-demo";

export async function GET(request: Request) {
    const query = new URL(request.url).searchParams;
    const sessionId = query.get("sessionId");
    const stream = query.get("stream") ?? "status";
    if (stream !== "status" && stream !== "activity") {
        return Response.json({ error: "Invalid stream." }, { status: 400 });
    }
    if (!isSessionId(sessionId)) {
        return Response.json({ error: "Invalid session ID." }, { status: 400 });
    }

    const forbidden = await authorizeDemoAction(request, sessionId, "token");
    if (forbidden) return forbidden;

    try {
        const token = stream === "activity"
            ? await getClientSubscriptionToken(inngest, { channel: activityChannel({ sessionId }), topics: ["activity"] })
            : await getClientSubscriptionToken(inngest, { channel: factoryChannel({ sessionId }), topics: ["status"] });
        return Response.json(token, { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
        if (process.env.NODE_ENV === "development") console.error("Unable to create subscription token", error);
        else console.error("Unable to create subscription token");
        return Response.json({ error: "Unable to connect to Inngest Realtime." }, { status: 502 });
    }
}
