import { randomUUID } from "node:crypto";
import FactoryConsole from "./FactoryConsole";

export const dynamic = "force-dynamic";

export default function Home() {
    return <FactoryConsole sessionId={randomUUID()} />;
}
