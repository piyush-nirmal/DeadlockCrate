import javax.swing.SwingUtilities;
import java.util.*;

/**
 * Multithreaded simulation: each process runs in its own Thread
 * and competes for synchronized resource locks using wait() and notifyAll().
 */
public class ThreadSimulator {
    private SimulationModel model;
    private MainApp app;
    private List<ProcessThread> threads = new ArrayList<>();
    private boolean running = false;

    public ThreadSimulator(SimulationModel model, MainApp app) {
        this.model = model;
        this.app = app;
    }

    public synchronized boolean isRunning() {
        return running;
    }

    public synchronized void start() {
        if (running || model.processes.isEmpty() || model.resources.isEmpty()) return;
        running = true;
        threads.clear();
        app.log("[THREADS] Started " + model.processes.size() + " process threads.");

        for (SimulationModel.SimProcess p : new ArrayList<>(model.processes)) {
            ProcessThread t = new ProcessThread(p);
            t.setPriority(p.priority);
            t.start();
            threads.add(t);
        }
    }

    public synchronized void stop() {
        if (!running) return;
        running = false;
        for (SimulationModel.SimResource r : model.resources) {
            synchronized (r) {
                r.notifyAll();
            }
        }
        for (ProcessThread t : threads) {
            t.interrupt();
        }
        threads.clear();
        app.log("[THREADS] Stopped thread simulation.");
    }

    // Textbook Thread subclass: easier to read and explain in viva
    private class ProcessThread extends Thread {
        private SimulationModel.SimProcess process;
        private Random rand = new Random();

        ProcessThread(SimulationModel.SimProcess process) {
            this.process = process;
        }

        @Override
        public void run() {
            while (isRunning() && process.alive) {
                SimulationModel.SimResource r;
                synchronized (model) {
                    if (model.resources.isEmpty()) break;
                    r = model.resources.get(rand.nextInt(model.resources.size()));
                }

                synchronized (r) {
                    if (!isRunning() || !process.alive) break;
                    if (r.available == 0) {
                        model.request(process.id, r.id);
                        updateUI("[THREAD " + process.id + "] Waiting on " + r.id + " using wait()");
                        try {
                            r.wait(1400);
                        } catch (InterruptedException e) {
                            break;
                        }
                    }
                    if (isRunning() && process.alive && model.allocate(r.id, process.id)) {
                        updateUI("[THREAD " + process.id + "] Acquired " + r.id);
                    }
                }

                try {
                    Thread.sleep(1000);
                } catch (InterruptedException e) {
                    break;
                }
            }
        }
    }

    private void updateUI(String msg) {
        SwingUtilities.invokeLater(() -> {
            app.log(msg);
            app.refreshUI();
        });
    }
}
