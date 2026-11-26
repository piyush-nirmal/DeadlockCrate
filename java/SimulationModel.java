import java.awt.Point;
import java.io.*;
import java.util.*;

/**
 * Core Resource Allocation Graph (RAG) model supporting process/resource management,
 * DFS cycle detection, lowest-priority deadlock recovery, and binary snapshot persistence.
 */
public class SimulationModel implements Serializable {
    private static final long serialVersionUID = 1L;

    public static class SimProcess implements Serializable {
        private static final long serialVersionUID = 1L;
        private final String id;
        private int priority; // 1 (lowest) to 10 (highest)
        private boolean alive = true;
        private Point position;

        public SimProcess(String id, int priority, Point position) {
            this.id = id;
            this.priority = Math.max(1, Math.min(10, priority));
            this.position = position;
        }

        public String getId() { return id; }
        public int getPriority() { return priority; }
        public void setPriority(int priority) { this.priority = Math.max(1, Math.min(10, priority)); }
        public boolean isAlive() { return alive; }
        public void setAlive(boolean alive) { this.alive = alive; }
        public Point getPosition() { return position; }
        public void setPosition(Point position) { this.position = position; }

        @Override
        public String toString() { return id + " (Prio " + priority + ")"; }
    }

    public static class SimResource implements Serializable {
        private static final long serialVersionUID = 1L;
        private final String id;
        private int totalInstances;
        private int availableInstances;
        private Point position;
        private transient Object monitor = new Object();

        public SimResource(String id, int totalInstances, Point position) {
            this.id = id;
            this.totalInstances = Math.max(1, totalInstances);
            this.availableInstances = this.totalInstances;
            this.position = position;
        }

        public Object getMonitor() {
            if (monitor == null) monitor = new Object();
            return monitor;
        }

        public String getId() { return id; }
        public int getTotalInstances() { return totalInstances; }
        public int getAvailableInstances() { return availableInstances; }
        public void setAvailableInstances(int available) {
            this.availableInstances = Math.max(0, Math.min(totalInstances, available));
        }
        public Point getPosition() { return position; }
        public void setPosition(Point position) { this.position = position; }

        @Override
        public String toString() { return id + " (" + availableInstances + "/" + totalInstances + ")"; }
    }

    private final Map<String, SimProcess> processes = new LinkedHashMap<>();
    private final Map<String, SimResource> resources = new LinkedHashMap<>();
    // Allocation edges: ResourceId -> List of ProcessIds (one entry per held instance)
    private final Map<String, List<String>> allocations = new LinkedHashMap<>();
    // Request edges: ProcessId -> Set of requested ResourceIds
    private final Map<String, Set<String>> requests = new LinkedHashMap<>();

    private final Set<String> deadlockedNodeIds = new LinkedHashSet<>();
    private final Set<String> deadlockedEdges = new LinkedHashSet<>();

    public synchronized void addProcess(String id, int priority) {
        String cleanId = id.trim().toUpperCase();
        if (cleanId.isEmpty() || processes.containsKey(cleanId)) {
            throw new IllegalArgumentException("Process ID must be unique and non-empty.");
        }
        int index = processes.size();
        processes.put(cleanId, new SimProcess(cleanId, priority, new Point(150, 80 + index * 95)));
        requests.putIfAbsent(cleanId, new LinkedHashSet<>());
        clearDeadlockHighlights();
    }

    public void removeProcess(String processId) {
        List<SimResource> freedResources = new ArrayList<>();
        synchronized (this) {
            SimProcess proc = processes.remove(processId);
            if (proc == null) return;
            proc.setAlive(false);
            requests.remove(processId);
            for (Map.Entry<String, List<String>> entry : allocations.entrySet()) {
                SimResource res = resources.get(entry.getKey());
                Iterator<String> it = entry.getValue().iterator();
                while (it.hasNext()) {
                    if (it.next().equals(processId)) {
                        it.remove();
                        if (res != null) {
                            res.setAvailableInstances(res.getAvailableInstances() + 1);
                            freedResources.add(res);
                        }
                    }
                }
            }
            clearDeadlockHighlights();
        }
        for (SimResource res : freedResources) {
            synchronized (res.getMonitor()) {
                res.getMonitor().notifyAll();
            }
        }
    }

    public synchronized void addResource(String id, int instances) {
        String cleanId = id.trim().toUpperCase();
        if (cleanId.isEmpty() || resources.containsKey(cleanId)) {
            throw new IllegalArgumentException("Resource ID must be unique and non-empty.");
        }
        int index = resources.size();
        resources.put(cleanId, new SimResource(cleanId, instances, new Point(470, 80 + index * 95)));
        allocations.putIfAbsent(cleanId, new ArrayList<>());
        clearDeadlockHighlights();
    }

    public synchronized void removeResource(String resourceId) {
        resources.remove(resourceId);
        allocations.remove(resourceId);
        for (Set<String> reqs : requests.values()) {
            reqs.remove(resourceId);
        }
        clearDeadlockHighlights();
    }

    public synchronized boolean allocateResource(String resourceId, String processId) {
        SimResource res = resources.get(resourceId);
        SimProcess proc = processes.get(processId);
        if (res == null || proc == null || res.getAvailableInstances() <= 0) {
            return false;
        }
        res.setAvailableInstances(res.getAvailableInstances() - 1);
        allocations.computeIfAbsent(resourceId, k -> new ArrayList<>()).add(processId);
        Set<String> procReqs = requests.get(processId);
        if (procReqs != null) procReqs.remove(resourceId);
        clearDeadlockHighlights();
        return true;
    }

    public synchronized void requestResource(String processId, String resourceId) {
        if (!processes.containsKey(processId) || !resources.containsKey(resourceId)) {
            throw new IllegalArgumentException("Invalid process or resource.");
        }
        requests.computeIfAbsent(processId, k -> new LinkedHashSet<>()).add(resourceId);
        clearDeadlockHighlights();
    }

    public synchronized void loadDeadlockPreset() {
        clearAll();
        addProcess("P1", 6);
        addProcess("P2", 3);
        addResource("R1", 1);
        addResource("R2", 1);
        allocateResource("R1", "P1");
        allocateResource("R2", "P2");
        requestResource("P1", "R2");
        requestResource("P2", "R1");
    }

    public synchronized void clearAll() {
        processes.clear();
        resources.clear();
        allocations.clear();
        requests.clear();
        clearDeadlockHighlights();
    }

    public synchronized void resetBipartiteLayout(int panelWidth, int panelHeight) {
        int leftX = Math.max(120, panelWidth / 4);
        int rightX = Math.min(panelWidth - 120, (panelWidth * 3) / 4);

        List<SimProcess> procList = new ArrayList<>(processes.values());
        for (int i = 0; i < procList.size(); i++) {
            int y = (int) ((i + 1.0) / (procList.size() + 1.0) * Math.max(260, panelHeight));
            procList.get(i).setPosition(new Point(leftX, y));
        }
        List<SimResource> resList = new ArrayList<>(resources.values());
        for (int i = 0; i < resList.size(); i++) {
            int y = (int) ((i + 1.0) / (resList.size() + 1.0) * Math.max(260, panelHeight));
            resList.get(i).setPosition(new Point(rightX, y));
        }
    }

    /**
     * Runs DFS cycle detection on the Resource Allocation Graph.
     * Throws DeadlockDetectedException if any directed cycle is discovered.
     */
    public synchronized void detectDeadlock() throws DeadlockDetectedException {
        clearDeadlockHighlights();

        Map<String, List<String>> adj = new LinkedHashMap<>();
        for (String pId : processes.keySet()) adj.put(pId, new ArrayList<>());
        for (String rId : resources.keySet()) adj.put(rId, new ArrayList<>());

        // Request edges: Process -> Resource
        for (Map.Entry<String, Set<String>> entry : requests.entrySet()) {
            for (String rId : entry.getValue()) {
                if (adj.containsKey(entry.getKey()) && adj.containsKey(rId)) {
                    adj.get(entry.getKey()).add(rId);
                }
            }
        }
        // Allocation edges: Resource -> Process
        for (Map.Entry<String, List<String>> entry : allocations.entrySet()) {
            for (String pId : new LinkedHashSet<>(entry.getValue())) {
                if (adj.containsKey(entry.getKey()) && adj.containsKey(pId)) {
                    adj.get(entry.getKey()).add(pId);
                }
            }
        }

        Set<String> visited = new HashSet<>();
        Set<String> onStack = new HashSet<>();
        List<String> path = new ArrayList<>();
        Set<String> cycleNodes = new LinkedHashSet<>();

        for (String node : adj.keySet()) {
            if (!visited.contains(node)) {
                dfs(node, adj, visited, onStack, path, cycleNodes);
            }
        }

        if (!cycleNodes.isEmpty()) {
            deadlockedNodeIds.addAll(cycleNodes);
            // Highlight edges connecting nodes within the cycle
            for (String u : cycleNodes) {
                for (String v : adj.getOrDefault(u, Collections.emptyList())) {
                    if (cycleNodes.contains(v)) {
                        deadlockedEdges.add(u + "->" + v);
                    }
                }
            }
            List<SimProcess> deadlockedProcs = new ArrayList<>();
            for (String id : cycleNodes) {
                if (processes.containsKey(id)) {
                    deadlockedProcs.add(processes.get(id));
                }
            }
            throw new DeadlockDetectedException(
                    "Deadlock cycle detected involving " + deadlockedProcs.size() + " process(es).",
                    deadlockedProcs,
                    new ArrayList<>(cycleNodes));
        }
    }

    private void dfs(
            String current,
            Map<String, List<String>> adj,
            Set<String> visited,
            Set<String> onStack,
            List<String> path,
            Set<String> cycleNodes) {
        visited.add(current);
        onStack.add(current);
        path.add(current);

        for (String next : adj.getOrDefault(current, Collections.emptyList())) {
            if (!visited.contains(next)) {
                dfs(next, adj, visited, onStack, path, cycleNodes);
            } else if (onStack.contains(next)) {
                int startIdx = path.indexOf(next);
                if (startIdx >= 0) {
                    cycleNodes.addAll(path.subList(startIdx, path.size()));
                }
            }
        }

        path.remove(path.size() - 1);
        onStack.remove(current);
    }

    /**
     * Terminates the lowest-priority deadlocked process and releases all its held resources.
     * Returns the terminated process, or null if no deadlock exists.
     */
    public synchronized SimProcess resolveDeadlock() {
        try {
            detectDeadlock();
            return null;
        } catch (DeadlockDetectedException ex) {
            SimProcess victim = null;
            for (SimProcess p : ex.getDeadlockedProcesses()) {
                if (victim == null || p.getPriority() < victim.getPriority()) {
                    victim = p;
                }
            }
            if (victim != null) {
                removeProcess(victim.getId());
            }
            return victim;
        }
    }

    public void clearDeadlockHighlights() {
        deadlockedNodeIds.clear();
        deadlockedEdges.clear();
    }

    public synchronized void saveSnapshot(File file) throws IOException {
        try (ObjectOutputStream oos = new ObjectOutputStream(new FileOutputStream(file))) {
            oos.writeObject(this);
        }
    }

    public static SimulationModel loadSnapshot(File file) throws IOException, ClassNotFoundException {
        try (ObjectInputStream ois = new ObjectInputStream(new FileInputStream(file))) {
            return (SimulationModel) ois.readObject();
        }
    }

    public synchronized Map<String, SimProcess> getProcesses() { return new LinkedHashMap<>(processes); }
    public synchronized Map<String, SimResource> getResources() { return new LinkedHashMap<>(resources); }
    public synchronized Map<String, List<String>> getAllocations() { return allocations; }
    public synchronized Map<String, Set<String>> getRequests() { return requests; }
    public synchronized Set<String> getDeadlockedNodeIds() { return new LinkedHashSet<>(deadlockedNodeIds); }
    public synchronized Set<String> getDeadlockedEdges() { return new LinkedHashSet<>(deadlockedEdges); }
}
