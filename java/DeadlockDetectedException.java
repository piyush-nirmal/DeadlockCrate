import java.util.List;

/**
 * Custom checked exception thrown when DFS finds a deadlock cycle.
 */
public class DeadlockDetectedException extends Exception {
    private List<String> deadlockedProcesses;

    public DeadlockDetectedException(String message, List<String> deadlockedProcesses) {
        super(message);
        this.deadlockedProcesses = deadlockedProcesses;
    }

    public List<String> getDeadlockedProcesses() {
        return deadlockedProcesses;
    }
}
