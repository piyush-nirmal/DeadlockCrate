import javax.swing.*;
import javax.swing.border.TitledBorder;
import java.awt.*;
import java.io.File;

/**
 * DeadlockCrate - OS Deadlock Simulator (Swing BorderLayout).
 * Compile & Run: javac *.java && java MainApp
 */
public class MainApp extends JFrame {
    private SimulationModel model = new SimulationModel();
    private GraphPanel graphPanel = new GraphPanel(model);
    private ThreadSimulator threadSim = new ThreadSimulator(model, this);

    private JTextField procIdField = new JTextField("P3", 5), procPrioField = new JTextField("5", 3);
    private JTextField resIdField = new JTextField("R3", 5), resInstField = new JTextField("1", 3);
    private JComboBox<String> procCombo = new JComboBox<>(), resCombo = new JComboBox<>();
    private JButton threadBtn = new JButton("Run Thread Simulation");
    private JTextArea logArea = new JTextArea(6, 70);

    public MainApp() {
        super("DeadlockCrate - OS Deadlock Simulator");
        setDefaultCloseOperation(EXIT_ON_CLOSE);
        setSize(1020, 680);
        setLocationRelativeTo(null);
        setLayout(new BorderLayout(8, 8));

        add(buildWestPanel(), BorderLayout.WEST);
        add(graphPanel, BorderLayout.CENTER);

        logArea.setEditable(false);
        logArea.setFont(new Font(Font.MONOSPACED, Font.PLAIN, 12));
        JScrollPane scroll = new JScrollPane(logArea);
        scroll.setBorder(new TitledBorder("Event Log"));
        add(scroll, BorderLayout.SOUTH);

        model.loadDeadlockPreset();
        log("Loaded deadlock preset (P1 holds R1 & requests R2; P2 holds R2 & requests R1).");
        refreshUI();
    }

    private JPanel buildWestPanel() {
        JPanel west = new JPanel();
        west.setLayout(new BoxLayout(west, BoxLayout.Y_AXIS));
        west.setPreferredSize(new Dimension(265, 0));

        JPanel procPanel = gridSection("Processes", 2);
        procPanel.add(new JLabel("ID:")); procPanel.add(procIdField);
        procPanel.add(new JLabel("Priority (1-10):")); procPanel.add(procPrioField);
        addBtn(procPanel, "Add Process", this::addProcess);
        addBtn(procPanel, "Remove Process", this::removeProcess);

        JPanel resPanel = gridSection("Resources", 2);
        resPanel.add(new JLabel("ID:")); resPanel.add(resIdField);
        resPanel.add(new JLabel("Instances:")); resPanel.add(resInstField);
        addBtn(resPanel, "Add Resource", this::addResource);
        addBtn(resPanel, "Remove Resource", this::removeResource);

        JPanel edgePanel = gridSection("Edges", 2);
        edgePanel.add(new JLabel("Process:")); edgePanel.add(procCombo);
        edgePanel.add(new JLabel("Resource:")); edgePanel.add(resCombo);
        addBtn(edgePanel, "Allocate (R->P)", this::allocateEdge);
        addBtn(edgePanel, "Request (P->R)", this::requestEdge);

        JPanel actionPanel = gridSection("Actions", 1);
        addBtn(actionPanel, "Load Deadlock Preset", this::loadPreset);
        addBtn(actionPanel, "Detect Deadlock (DFS)", this::detectDeadlock);
        addBtn(actionPanel, "Resolve Deadlock", this::resolveDeadlock);
        threadBtn.addActionListener(e -> toggleThreads());
        actionPanel.add(threadBtn);
        addBtn(actionPanel, "Reset Layout", () -> {
            model.resetBipartiteLayout(graphPanel.getWidth(), graphPanel.getHeight());
            graphPanel.repaint();
        });
        addBtn(actionPanel, "Save Snapshot", this::saveSnapshot);
        addBtn(actionPanel, "Load Snapshot", this::loadSnapshot);

        west.add(procPanel); west.add(resPanel); west.add(edgePanel); west.add(actionPanel);
        return west;
    }

    private JPanel gridSection(String title, int cols) {
        JPanel p = new JPanel(new GridLayout(0, cols, 5, 5));
        p.setBorder(new TitledBorder(title));
        return p;
    }

    private void addBtn(JPanel parent, String text, Runnable action) {
        JButton btn = new JButton(text);
        btn.addActionListener(e -> action.run());
        parent.add(btn);
    }

    private void addProcess() {
        try {
            String prio = procPrioField.getText().trim();
            if (prio.isEmpty()) model.addProcess(procIdField.getText());
            else model.addProcess(procIdField.getText(), Integer.parseInt(prio));
            log("Added Process " + procIdField.getText().trim().toUpperCase());
            refreshUI();
        } catch (Exception ex) { JOptionPane.showMessageDialog(this, "Error: " + ex.getMessage()); }
    }

    private void removeProcess() {
        String pId = (String) procCombo.getSelectedItem();
        if (pId == null) return;
        model.removeProcess(pId);
        log("Removed Process " + pId + " and released its resources.");
        refreshUI();
    }

    private void addResource() {
        try {
            String inst = resInstField.getText().trim();
            if (inst.isEmpty()) model.addResource(resIdField.getText());
            else model.addResource(resIdField.getText(), Integer.parseInt(inst));
            log("Added Resource " + resIdField.getText().trim().toUpperCase());
            refreshUI();
        } catch (Exception ex) { JOptionPane.showMessageDialog(this, "Error: " + ex.getMessage()); }
    }

    private void removeResource() {
        String rId = (String) resCombo.getSelectedItem();
        if (rId == null) return;
        model.removeResource(rId);
        log("Removed Resource " + rId);
        refreshUI();
    }

    private void allocateEdge() {
        String pId = (String) procCombo.getSelectedItem(), rId = (String) resCombo.getSelectedItem();
        if (pId == null || rId == null) return;
        log(model.allocate(rId, pId) ? "Allocated " + rId + " -> " + pId : "No free instances of " + rId);
        refreshUI();
    }

    private void requestEdge() {
        String pId = (String) procCombo.getSelectedItem(), rId = (String) resCombo.getSelectedItem();
        if (pId == null || rId == null) return;
        model.request(pId, rId);
        log(pId + " requested " + rId);
        refreshUI();
    }

    private void loadPreset() {
        threadSim.stop();
        threadBtn.setText("Run Thread Simulation");
        model.loadDeadlockPreset();
        log("Loaded classic deadlock preset.");
        refreshUI();
    }

    private void detectDeadlock() {
        try {
            model.detectDeadlock();
            log("[DFS] System is deadlock-free.");
            JOptionPane.showMessageDialog(this, "No deadlock detected.");
        } catch (DeadlockDetectedException ex) {
            log("[ALERT] " + ex.getMessage() + " Processes: " + ex.getDeadlockedProcesses());
            JOptionPane.showMessageDialog(this, ex.getMessage() + "\nProcesses: " + ex.getDeadlockedProcesses(),
                "Deadlock", JOptionPane.ERROR_MESSAGE);
        }
        graphPanel.repaint();
    }

    private void resolveDeadlock() {
        String victim = model.resolveDeadlock();
        log(victim == null ? "No deadlock found." : "Resolved: terminated " + victim);
        refreshUI();
    }

    private void toggleThreads() {
        if (threadSim.isRunning()) {
            threadSim.stop();
            threadBtn.setText("Run Thread Simulation");
        } else {
            threadSim.start();
            threadBtn.setText("Stop Thread Simulation");
        }
    }

    private void saveSnapshot() {
        JFileChooser c = new JFileChooser();
        c.setSelectedFile(new File("snapshot.ser"));
        if (c.showSaveDialog(this) == JFileChooser.APPROVE_OPTION) {
            try { model.saveSnapshot(c.getSelectedFile()); log("Saved snapshot: " + c.getSelectedFile().getName()); }
            catch (Exception ex) { JOptionPane.showMessageDialog(this, "Save failed: " + ex.getMessage()); }
        }
    }

    private void loadSnapshot() {
        JFileChooser c = new JFileChooser();
        if (c.showOpenDialog(this) == JFileChooser.APPROVE_OPTION) {
            try {
                threadSim.stop();
                threadBtn.setText("Run Thread Simulation");
                model = SimulationModel.loadSnapshot(c.getSelectedFile());
                graphPanel.setModel(model);
                threadSim = new ThreadSimulator(model, this);
                log("Loaded snapshot: " + c.getSelectedFile().getName());
                refreshUI();
            } catch (Exception ex) { JOptionPane.showMessageDialog(this, "Load failed: " + ex.getMessage()); }
        }
    }

    public void refreshUI() {
        Object selP = procCombo.getSelectedItem(), selR = resCombo.getSelectedItem();
        procCombo.removeAllItems(); resCombo.removeAllItems();
        model.processes.forEach(p -> procCombo.addItem(p.id));
        model.resources.forEach(r -> resCombo.addItem(r.id));
        if (selP != null) procCombo.setSelectedItem(selP);
        if (selR != null) resCombo.setSelectedItem(selR);
        graphPanel.repaint();
    }

    public void log(String msg) {
        logArea.append(msg + "\n");
        logArea.setCaretPosition(logArea.getDocument().getLength());
    }

    public static void main(String[] args) {
        SwingUtilities.invokeLater(() -> new MainApp().setVisible(true));
    }
}
