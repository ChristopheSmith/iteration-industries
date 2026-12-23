import { randomUUID } from "node:crypto";
import FactoryConsole from "./FactoryConsole";
import { publicDemoConfig, issueCapability } from "../server/public-demo";

export const dynamic = "force-dynamic";

export default function Home() {
    const sessionId = randomUUID();
    if (process.env.NODE_ENV === "development") {
        return <FactoryConsole sessionId={sessionId} />;
    }
    try {
        const config = publicDemoConfig();
        if (config) {
            return <FactoryConsole sessionId={sessionId}
                capability={issueCapability(sessionId, config.secret)} />;
        }
    } catch {
        // A misconfigured deployment is closed, not permissive.
    }
    return <main style={{ fontFamily: "system-ui", padding: "3rem" }}>
        <h1>Iteration Industries</h1>
        <p>The factory is temporarily closed for commissioning.</p>
    </main>;
}
