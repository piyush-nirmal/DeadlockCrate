import javax.swing.SwingUtilities;
import java.util.*;
import java.util.function.Consumer;

/**
 * Lightweight multithreaded simulation mode where each process runs on its own
 * Thread competing for synchronized resource objects using wait() and notifyAll().
 */
public class ThreadSimulator {
    private final SimulationModel model;
    private final Consumer<String> logger;
    private final Runnable onUpdate;
    private final List<Thread> workerThreads = new ArrayList<>();
    private volatile boolean running = false;

    public ThreadSimulator(SimulationModel model, Consumer<String> logger, Runnable onUpdate) {
        this.model = model;
        this.logger = logger;
        this.onUpdate = onUpdate;
    }

    public boolean isRunning() {
        return running;
    }

    public synchronized void start() {
        if (running) return;
        List<SimulationModel.SimProcess> procs = new ArrayList<>(model.getProcesses().values());
        List<SimulationModel.SimResource> ress = new ArrayList<>(model.getResources().values());
        if (procs.isEmpty() || ress.isEmpty()) {
            logger.accept("[THREAD-SIM] Add at least 1 process and 1 resource before starting threads.");
            return;
        }

        running = true;
        workerThreads.clear();
        logger.accept("[THREAD-SIM] Starting " + procs.size() + " worker threads competing via wait()/notifyAll()...");

        for (SimulationModel.SimProcess proc : procs) {
            Thread t = new Thread(() -> runProcessThread(proc), "Sim-" + proc.getId());
            t.setPriority(proc.getPriority());
            t.setDaemon(true);
            workerThreads.add(t);
            t.start();
        }
    }

    private void runProcessThread(SimulationModel.SimProcess proc) {
        Random rng = new Random();
        while (running && proc.isAlive() && model.getProcesses().containsKey(proc.getId())) {
            List<SimulationModel.SimResource> ress = new ArrayList<>(model.getResources().values());
            if (ress.isEmpty()) break;
            SimulationModel.SimResource target = ress.get(rng.nextInt(ress.size()));

            synchronized (target.getMonitor()) {
                if (!running || !proc.isAlive()) break;

                if (target.getAvailableInstances() <= 0) {
                    model.requestResource(proc.getId(), target.getId());
                    logAndRefresh("[THREAD " + proc.getId() + "] Waiting on " + target.getId() + " via wait()");
                    try {
                        target.getMonitor().wait(1400);
                    } catch (InterruptedException ex) {
                        Thread.currentThread().interrupt();
                        break;
                    }
                }

                if (!running || !proc.isAlive()) break;
                if (model.allocateResource(target.getId(), proc.getId())) {
                    logAndRefresh("[THREAD " + proc.getId() + "] Acquired " + target.getId());
                }
            }

            try {
                Thread.sleep(900 + rng.nextInt(700));
            } catch (InterruptedException ex) {
                Thread.currentThread().interrupt();
                break;
            }
        }
    }

    public synchronized void stop() {
        if (!running) return;
        running = false;
        for (SimulationModel.SimResource res : model.getResources().values()) {
            synchronized (res.getMonitor()) {
                res.getMonitor().notifyAll();
            }
        }
        for (Thread t : workerThreads) {
            t.interrupt();
        }
        workerThreads.clear();
        logger.accept("[THREAD-SIM] Stopped all process threads.");
    }

    private void logAndRefresh(String msg) {
        SwingUtilities.invokeLater(() -> {
            logger.accept(msg);
            onUpdate.run();
        });
    }
}
