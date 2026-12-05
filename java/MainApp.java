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

    private JTextField procIdField = new JTextField("P3", 5);
    private JTextField procPrioField = new JTextField("5", 3);
    private JTextField resIdField = new JTextField("R3", 5);
    private JTextField resInstField = new JTextField("1", 3);

    private JComboBox<String> procCombo = new JComboBox<>();
    private JComboBox<String> resCombo = new JComboBox<>();
    private JButton threadBtn = new JButton("Run Thread Simulation");
    private JTextArea logArea = new JTextArea(6, 70);

    public MainApp() {
        super("DeadlockCrate - OS Deadlock Simulator");
        setDefaultCloseOperation(JFrame.EXIT_ON_CLOSE);
        setSize(1020, 680);
        setLocationRelativeTo(null);
        setLayout(new BorderLayout(8, 8));

        add(buildWestPanel(), BorderLayout.WEST);
        add(graphPanel, BorderLayout.CENTER);
        add(buildSouthPanel(), BorderLayout.SOUTH);

        model.loadDeadlockPreset();
        log("Loaded deadlock preset (P1 holds R1 & requests R2; P2 holds R2 & requests R1).");
        refreshUI();
    }

    private JPanel buildWestPanel() {
        JPanel west = new JPanel();
        west.setLayout(new BoxLayout(west, BoxLayout.Y_AXIS));
        west.setPreferredSize(new Dimension(265, 0));

        // 1. Processes
        JPanel procPanel = new JPanel(new GridLayout(0, 2, 5, 5));
        procPanel.setBorder(new TitledBorder("Processes"));
        procPanel.add(new JLabel("ID:"));
        procPanel.add(procIdField);
        procPanel.add(new JLabel("Priority (1-10):"));
        procPanel.add(procPrioField);

        JButton addProcBtn = new JButton("Add Process");
        addProcBtn.addActionListener(e -> addProcess());
        JButton remProcBtn = new JButton("Remove Process");
        remProcBtn.addActionListener(e -> removeProcess());
        procPanel.add(addProcBtn);
        procPanel.add(remProcBtn);

        // 2. Resources
        JPanel resPanel = new JPanel(new GridLayout(0, 2, 5, 5));
        resPanel.setBorder(new TitledBorder("Resources"));
        resPanel.add(new JLabel("ID:"));
        resPanel.add(resIdField);
        resPanel.add(new JLabel("Instances:"));
        resPanel.add(resInstField);

        JButton addResBtn = new JButton("Add Resource");
        addResBtn.addActionListener(e -> addResource());
        JButton remResBtn = new JButton("Remove Resource");
        remResBtn.addActionListener(e -> removeResource());
        resPanel.add(addResBtn);
        resPanel.add(remResBtn);

        // 3. Allocate & Request
        JPanel edgePanel = new JPanel(new GridLayout(0, 2, 5, 5));
        edgePanel.setBorder(new TitledBorder("Edges"));
        edgePanel.add(new JLabel("Process:"));
        edgePanel.add(procCombo);
        edgePanel.add(new JLabel("Resource:"));
        edgePanel.add(resCombo);

        JButton allocBtn = new JButton("Allocate (R->P)");
        allocBtn.addActionListener(e -> allocateEdge());
        JButton reqBtn = new JButton("Request (P->R)");
        reqBtn.addActionListener(e -> requestEdge());
        edgePanel.add(allocBtn);
        edgePanel.add(reqBtn);

        // 4. Simulation & File Actions
        JPanel actionPanel = new JPanel(new GridLayout(0, 1, 5, 5));
        actionPanel.setBorder(new TitledBorder("Actions"));

        JButton presetBtn = new JButton("Load Deadlock Preset");
        presetBtn.addActionListener(e -> loadPreset());

        JButton detectBtn = new JButton("Detect Deadlock (DFS)");
        detectBtn.addActionListener(e -> detectDeadlock());

        JButton resolveBtn = new JButton("Resolve Deadlock");
        resolveBtn.addActionListener(e -> resolveDeadlock());

        threadBtn.addActionListener(e -> toggleThreads());

        JButton layoutBtn = new JButton("Reset Layout");
        layoutBtn.addActionListener(e -> {
            model.resetBipartiteLayout(graphPanel.getWidth(), graphPanel.getHeight());
            graphPanel.repaint();
        });

        JButton saveBtn = new JButton("Save Snapshot");
        saveBtn.addActionListener(e -> saveSnapshot());

        JButton loadBtn = new JButton("Load Snapshot");
        loadBtn.addActionListener(e -> loadSnapshot());

        actionPanel.add(presetBtn);
        actionPanel.add(detectBtn);
        actionPanel.add(resolveBtn);
        actionPanel.add(threadBtn);
        actionPanel.add(layoutBtn);
        actionPanel.add(saveBtn);
        actionPanel.add(loadBtn);

        west.add(procPanel);
        west.add(resPanel);
        west.add(edgePanel);
        west.add(actionPanel);
        return west;
    }

    private JScrollPane buildSouthPanel() {
        logArea.setEditable(false);
        logArea.setFont(new Font(Font.MONOSPACED, Font.PLAIN, 12));
        JScrollPane scroll = new JScrollPane(logArea);
        scroll.setBorder(new TitledBorder("Event Log"));
        return scroll;
    }

    private void addProcess() {
        try {
            String text = procPrioField.getText().trim();
            if (text.isEmpty()) model.addProcess(procIdField.getText()); // Overloaded method
            else model.addProcess(procIdField.getText(), Integer.parseInt(text));
            log("Added Process " + procIdField.getText().trim().toUpperCase());
            refreshUI();
        } catch (Exception ex) {
            JOptionPane.showMessageDialog(this, "Error: " + ex.getMessage());
        }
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
            String text = resInstField.getText().trim();
            if (text.isEmpty()) model.addResource(resIdField.getText()); // Overloaded method
            else model.addResource(resIdField.getText(), Integer.parseInt(text));
            log("Added Resource " + resIdField.getText().trim().toUpperCase());
            refreshUI();
        } catch (Exception ex) {
            JOptionPane.showMessageDialog(this, "Error: " + ex.getMessage());
        }
    }

    private void removeResource() {
        String rId = (String) resCombo.getSelectedItem();
        if (rId == null) return;
        model.removeResource(rId);
        log("Removed Resource " + rId);
        refreshUI();
    }

    private void allocateEdge() {
        String pId = (String) procCombo.getSelectedItem();
        String rId = (String) resCombo.getSelectedItem();
        if (pId == null || rId == null) return;
        boolean ok = model.allocate(rId, pId);
        log(ok ? "Allocated " + rId + " -> " + pId : "No free instances of " + rId);
        refreshUI();
    }

    private void requestEdge() {
        String pId = (String) procCombo.getSelectedItem();
        String rId = (String) resCombo.getSelectedItem();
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
            JOptionPane.showMessageDialog(this, ex.getMessage() + "\nProcesses: " + ex.getDeadlockedProcesses(), "Deadlock", JOptionPane.ERROR_MESSAGE);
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
        JFileChooser chooser = new JFileChooser();
        chooser.setSelectedFile(new File("snapshot.ser"));
        if (chooser.showSaveDialog(this) == JFileChooser.APPROVE_OPTION) {
            try {
                model.saveSnapshot(chooser.getSelectedFile());
                log("Saved snapshot: " + chooser.getSelectedFile().getName());
            } catch (Exception ex) {
                JOptionPane.showMessageDialog(this, "Save failed: " + ex.getMessage());
            }
        }
    }

    private void loadSnapshot() {
        JFileChooser chooser = new JFileChooser();
        if (chooser.showOpenDialog(this) == JFileChooser.APPROVE_OPTION) {
            try {
                threadSim.stop();
                threadBtn.setText("Run Thread Simulation");
                model = SimulationModel.loadSnapshot(chooser.getSelectedFile());
                graphPanel.setModel(model);
                threadSim = new ThreadSimulator(model, this);
                log("Loaded snapshot: " + chooser.getSelectedFile().getName());
                refreshUI();
            } catch (Exception ex) {
                JOptionPane.showMessageDialog(this, "Load failed: " + ex.getMessage());
            }
        }
    }

    public void refreshUI() {
        Object selP = procCombo.getSelectedItem();
        Object selR = resCombo.getSelectedItem();
        procCombo.removeAllItems();
        resCombo.removeAllItems();
        for (SimulationModel.SimProcess p : model.processes) procCombo.addItem(p.id);
        for (SimulationModel.SimResource r : model.resources) resCombo.addItem(r.id);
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
