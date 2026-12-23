import { sendFactoryEvent } from "../control";

export async function POST(request: Request) {
    return sendFactoryEvent(request, "approve");
}
