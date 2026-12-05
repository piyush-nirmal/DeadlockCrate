import java.io.*;
import java.util.*;

/**
 * Stores Processes, Resources, and Graph Edges.
 * Handles DFS deadlock detection, recovery, and File Handling (Serialization).
 */
public class SimulationModel implements Serializable {

    public static class SimProcess implements Serializable {
        public String id;
        public int priority; // 1 (lowest) to 10 (highest)
        public boolean alive = true;
        public int x, y;

        public SimProcess(String id, int priority, int x, int y) {
            this.id = id;
            this.priority = Math.max(1, Math.min(10, priority));
            this.x = x;
            this.y = y;
        }
    }

    public static class SimResource implements Serializable {
        public String id;
        public int total, available;
        public int x, y;

        public SimResource(String id, int total, int x, int y) {
            this.id = id;
            this.total = Math.max(1, total);
            this.available = this.total;
            this.x = x;
            this.y = y;
        }
    }

    public List<SimProcess> processes = new ArrayList<>();
    public List<SimResource> resources = new ArrayList<>();
    public Map<String, List<String>> allocations = new HashMap<>(); // Resource -> Processes
    public Map<String, List<String>> requests = new HashMap<>();    // Process  -> Resources
    public Set<String> deadlockedNodes = new HashSet<>();
    public Set<String> deadlockedEdges = new HashSet<>();

    public synchronized SimProcess findProcess(String id) {
        for (SimProcess p : processes) {
            if (p.id.equals(id)) return p;
        }
        return null;
    }

    public synchronized SimResource findResource(String id) {
        for (SimResource r : resources) {
            if (r.id.equals(id)) return r;
        }
        return null;
    }

    // Method Overloading: default priority = 5
    public synchronized void addProcess(String id) {
        addProcess(id, 5);
    }

    public synchronized void addProcess(String id, int priority) {
        String cleanId = id.trim().toUpperCase();
        if (cleanId.isEmpty() || findProcess(cleanId) != null) {
            throw new IllegalArgumentException("Process ID must be unique and non-empty.");
        }
        processes.add(new SimProcess(cleanId, priority, 160, 90 + processes.size() * 90));
        requests.put(cleanId, new ArrayList<>());
        clearHighlights();
    }

    public void removeProcess(String processId) {
        List<SimResource> freed = new ArrayList<>();
        synchronized (this) {
            SimProcess p = findProcess(processId);
            if (p == null) return;
            p.alive = false;
            processes.remove(p);
            requests.remove(processId);

            // Release all resource instances held by this process
            for (SimResource r : resources) {
                List<String> holders = allocations.get(r.id);
                while (holders != null && holders.remove(processId)) {
                    r.available = Math.min(r.total, r.available + 1);
                    freed.add(r);
                }
            }
            clearHighlights();
        }
        // Notify waiting threads that resources are now free
        for (SimResource r : freed) {
            synchronized (r) {
                r.notifyAll();
            }
        }
    }

    // Method Overloading: default instances = 1
    public synchronized void addResource(String id) {
        addResource(id, 1);
    }

    public synchronized void addResource(String id, int instances) {
        String cleanId = id.trim().toUpperCase();
        if (cleanId.isEmpty() || findResource(cleanId) != null) {
            throw new IllegalArgumentException("Resource ID must be unique and non-empty.");
        }
        resources.add(new SimResource(cleanId, instances, 480, 90 + resources.size() * 90));
        allocations.put(cleanId, new ArrayList<>());
        clearHighlights();
    }

    public synchronized void removeResource(String resourceId) {
        SimResource r = findResource(resourceId);
        if (r == null) return;
        resources.remove(r);
        allocations.remove(resourceId);
        for (List<String> reqList : requests.values()) {
            reqList.remove(resourceId);
        }
        clearHighlights();
    }

    public synchronized boolean allocate(String resourceId, String processId) {
        SimResource r = findResource(resourceId);
        SimProcess p = findProcess(processId);
        if (r == null || p == null || r.available <= 0) return false;

        r.available--;
        allocations.get(resourceId).add(processId);
        requests.get(processId).remove(resourceId);
        clearHighlights();
        return true;
    }

    public synchronized void request(String processId, String resourceId) {
        if (findProcess(processId) == null || findResource(resourceId) == null) return;
        List<String> reqs = requests.get(processId);
        if (!reqs.contains(resourceId)) {
            reqs.add(resourceId);
        }
        clearHighlights();
    }

    public synchronized void loadDeadlockPreset() {
        processes.clear();
        resources.clear();
        allocations.clear();
        requests.clear();
        clearHighlights();

        addProcess("P1", 6);
        addProcess("P2", 3);
        addResource("R1", 1);
        addResource("R2", 1);

        allocate("R1", "P1");
        allocate("R2", "P2");
        request("P1", "R2");
        request("P2", "R1");
    }

    public synchronized void resetBipartiteLayout(int width, int height) {
        int leftX = Math.max(120, width / 4);
        int rightX = Math.min(width - 120, (width * 3) / 4);
        int h = Math.max(260, height);

        for (int i = 0; i < processes.size(); i++) {
            processes.get(i).x = leftX;
            processes.get(i).y = (i + 1) * h / (processes.size() + 1);
        }
        for (int i = 0; i < resources.size(); i++) {
            resources.get(i).x = rightX;
            resources.get(i).y = (i + 1) * h / (resources.size() + 1);
        }
    }

    // Run Depth-First Search (DFS) to find cycles in the Resource Allocation Graph
    public synchronized void detectDeadlock() throws DeadlockDetectedException {
        clearHighlights();
        Map<String, List<String>> graph = new HashMap<>();
        for (SimProcess p : processes) graph.put(p.id, new ArrayList<>(requests.get(p.id)));
        for (SimResource r : resources) graph.put(r.id, new ArrayList<>(allocations.get(r.id)));

        Set<String> visited = new HashSet<>();
        Set<String> inStack = new HashSet<>();
        List<String> path = new ArrayList<>();

        for (String node : graph.keySet()) {
            if (!visited.contains(node)) {
                dfs(node, graph, visited, inStack, path);
            }
        }

        if (!deadlockedNodes.isEmpty()) {
            List<String> deadProcs = new ArrayList<>();
            for (SimProcess p : processes) {
                if (deadlockedNodes.contains(p.id)) deadProcs.add(p.id);
            }
            for (String u : deadlockedNodes) {
                for (String v : graph.getOrDefault(u, Collections.emptyList())) {
                    if (deadlockedNodes.contains(v)) {
                        deadlockedEdges.add(u + "->" + v);
                    }
                }
            }
            throw new DeadlockDetectedException("Deadlock cycle detected!", deadProcs);
        }
    }

    private void dfs(String curr, Map<String, List<String>> graph,
                     Set<String> visited, Set<String> inStack, List<String> path) {
        visited.add(curr);
        inStack.add(curr);
        path.add(curr);

        for (String next : graph.getOrDefault(curr, Collections.emptyList())) {
            if (!visited.contains(next)) {
                dfs(next, graph, visited, inStack, path);
            } else if (inStack.contains(next)) {
                // Back-edge found -> extract all nodes inside the cycle
                deadlockedNodes.addAll(path.subList(path.indexOf(next), path.size()));
            }
        }

        path.remove(path.size() - 1);
        inStack.remove(curr);
    }

    // Terminate the lowest-priority deadlocked process to recover
    public synchronized String resolveDeadlock() {
        try {
            detectDeadlock();
            return null;
        } catch (DeadlockDetectedException ex) {
            SimProcess victim = null;
            for (String pId : ex.getDeadlockedProcesses()) {
                SimProcess p = findProcess(pId);
                if (p != null && (victim == null || p.priority < victim.priority)) {
                    victim = p;
                }
            }
            if (victim == null) return null;
            String info = victim.id + " (Priority " + victim.priority + ")";
            removeProcess(victim.id);
            return info;
        }
    }

    public void clearHighlights() {
        deadlockedNodes.clear();
        deadlockedEdges.clear();
    }

    // File Handling: Save & Load snapshot using ObjectOutputStream / ObjectInputStream
    public synchronized void saveSnapshot(File file) throws IOException {
        try (ObjectOutputStream out = new ObjectOutputStream(new FileOutputStream(file))) {
            out.writeObject(this);
        }
    }

    public static SimulationModel loadSnapshot(File file) throws IOException, ClassNotFoundException {
        try (ObjectInputStream in = new ObjectInputStream(new FileInputStream(file))) {
            return (SimulationModel) in.readObject();
        }
    }
}
