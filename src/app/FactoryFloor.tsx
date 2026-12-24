import type { FactoryState, ModuleKind } from "../factory";
import styles from "./factory.module.css";

const modules: ModuleKind[] = ["CPU", "RAM", "BUS"];
const moduleNames = {
    CPU: "Computational systems",
    RAM: "Memory systems",
    BUS: "Transport infrastructure"
};

export default function FactoryFloor({ state, complete }: { state: FactoryState; complete: boolean }) {
    const source = complete ? state.index - 1 : state.index;
    return (
        <div className={styles.floor} aria-label="Factory assembly floor">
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
                            <div className={styles.rail} />
                            <div className={styles.destination} />
                            {module && (
                                <div className={`${styles.machine} ${styles[id]} ${moved ? styles.moved : ""}`}
                                    data-module={id} data-location={module.location}>
                                    <div className={styles.machineName}><i /> {id}</div>
                                    <small>{moduleNames[id]}</small>
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
