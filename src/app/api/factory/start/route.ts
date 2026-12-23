import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";

import {
    inngest
} from "../../../../inngest/client";

export async function POST() {

    const sessionId = randomUUID();

    await inngest.send({
        name: "factory/start",
        data: {
            sessionId
        }
    });

    return NextResponse.json({
        success: true,
        sessionId
    }, {
        status: 202
    });
}