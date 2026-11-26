import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * Custom checked exception thrown when Depth-First Search (DFS)
 * detects a cycle in the Resource Allocation Graph (RAG).
 */
public class DeadlockDetectedException extends Exception {
    private final List<SimulationModel.SimProcess> deadlockedProcesses;
    private final List<String> cycleNodeIds;

    public DeadlockDetectedException(
            String message,
            List<SimulationModel.SimProcess> deadlockedProcesses,
            List<String> cycleNodeIds) {
        super(message);
        this.deadlockedProcesses = new ArrayList<>(deadlockedProcesses);
        this.cycleNodeIds = new ArrayList<>(cycleNodeIds);
    }

    public List<SimulationModel.SimProcess> getDeadlockedProcesses() {
        return Collections.unmodifiableList(deadlockedProcesses);
    }

    public List<String> getCycleNodeIds() {
        return Collections.unmodifiableList(cycleNodeIds);
    }
}
