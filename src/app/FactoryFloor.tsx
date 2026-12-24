import type { FactoryState, ModuleKind } from "../factory";
import type { FactoryProgress } from "../inngest/factory-progress";
import styles from "./factory.module.css";

const modules: ModuleKind[] = ["CPU", "RAM", "BUS"];
const moduleNames = {
    CPU: "Computational systems",
    RAM: "Memory systems",
    BUS: "Transport infrastructure"
};

export default function FactoryFloor({ state, complete, active = false, phase }: {
    state: FactoryState; complete: boolean; active?: boolean; phase?: FactoryProgress["phase"]
}) {
    const source = complete ? state.index - 1 : state.index;
    const moving = active && (phase === "preparing" || phase === "transferred");
    return (
        <div className={styles.floor} aria-label="Factory assembly floor" data-moving={moving}>
            <div className={styles.bayLabels}>
                <div>Plot {String(source).padStart(6, "0")} <span>{complete ? "DECOMMISSIONED" : "DISPATCH"}</span></div>
                <div>Plot {String(source + 1).padStart(6, "0")} <span>{complete ? "OPERATIONAL" : "RECEIVING"}</span></div>
            </div>
            <div className={styles.tracks}>
                {modules.map(id => {
                    const module = state.modules.find(item => item.id === id);
                    const moved = module?.location === source + 1;
                    return (
                        <div className={styles.track} key={id}>
                            <div className={styles.rail} aria-hidden="true" />
                            <div className={styles.sourceBay} aria-hidden="true" />
                            <div className={styles.destination} aria-hidden="true" />
                            <span className={styles.trackArrow} aria-hidden="true">»</span>
                            {module && (
                                <div className={`${styles.machine} ${styles[id]} ${moved ? styles.moved : ""}`}
                                    data-module={id} data-location={module.location}>
                                    <div className={styles.machineHardware} aria-hidden="true"><i /><i /><i /><i /></div>
                                    <div className={styles.machineName}><i /> {id}</div>
                                    <small>{moduleNames[id]}</small>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
            <div className={styles.floorFooter}><span>{moving ? "● CONVEYORS ENABLED" : complete ? "● RECEIVING SITE ONLINE" : "CONVEYORS LOCKED"}</span><span>3 MODULES · CONSERVED INVENTORY</span></div>
        </div>
    );
}
