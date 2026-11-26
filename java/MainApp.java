import javax.swing.*;
import javax.swing.border.EmptyBorder;
import javax.swing.border.TitledBorder;
import java.awt.*;
import java.io.File;
import java.text.SimpleDateFormat;
import java.util.Date;

/**
 * DeadlockCrate - OS Deadlock Simulator (Swing BorderLayout Dashboard).
 * Compile & run: javac *.java && java MainApp
 */
public class MainApp extends JFrame {
    private SimulationModel model = new SimulationModel();
    private final GraphPanel graphPanel = new GraphPanel(model);
    private ThreadSimulator threadSim;

    private final JTextField procIdField = new JTextField("P3", 5);
    private final JSpinner procPrioSpinner = new JSpinner(new SpinnerNumberModel(5, 1, 10, 1));
    private final JTextField resIdField = new JTextField("R3", 5);
    private final JSpinner resInstSpinner = new JSpinner(new SpinnerNumberModel(1, 1, 10, 1));

    private final JComboBox<String> procCombo = new JComboBox<>();
    private final JComboBox<String> resCombo = new JComboBox<>();
    private final JButton threadSimBtn = new JButton("Run Thread Simulation");
    private final JTextArea logArea = new JTextArea(7, 80);

    public MainApp() {
        super("DeadlockCrate - OS Deadlock Simulator");
        setDefaultCloseOperation(JFrame.EXIT_ON_CLOSE);
        setSize(1120, 740);
        setLocationRelativeTo(null);
        setLayout(new BorderLayout(10, 10));

        threadSim = new ThreadSimulator(model, this::appendLog, this::refreshUI);

        add(buildWestControlPanel(), BorderLayout.WEST);
        add(graphPanel, BorderLayout.CENTER);
        add(buildSouthLogPanel(), BorderLayout.SOUTH);

        model.loadDeadlockPreset();
        appendLog("Initialized DeadlockCrate with classic circular-wait preset (P1 <-> P2).");
        refreshUI();
    }

    private JPanel buildWestControlPanel() {
        JPanel west = new JPanel();
        west.setLayout(new BoxLayout(west, BoxLayout.Y_AXIS));
        west.setBorder(new EmptyBorder(10, 10, 10, 4));
        west.setPreferredSize(new Dimension(290, 0));

        // 1. Process Management
        JPanel procPanel = new JPanel(new GridLayout(0, 2, 6, 6));
        procPanel.setBorder(new TitledBorder("Process Management"));
        procPanel.add(new JLabel("Process ID:"));
        procPanel.add(procIdField);
        procPanel.add(new JLabel("Priority (1-10):"));
        procPanel.add(procPrioSpinner);

        JButton addProcBtn = new JButton("Add Process");
        addProcBtn.addActionListener(e -> {
            try {
                String id = procIdField.getText();
                int prio = (Integer) procPrioSpinner.getValue();
                model.addProcess(id, prio);
                appendLog("Added Process " + id.trim().toUpperCase() + " (Priority " + prio + ").");
                refreshUI();
            } catch (IllegalArgumentException ex) {
                JOptionPane.showMessageDialog(this, ex.getMessage(), "Input Error", JOptionPane.WARNING_MESSAGE);
            }
        });
        JButton remProcBtn = new JButton("Remove Selected");
        remProcBtn.addActionListener(e -> {
            String pId = (String) procCombo.getSelectedItem();
            if (pId != null) {
                model.removeProcess(pId);
                appendLog("Removed Process " + pId + " and released its resources.");
                refreshUI();
            }
        });
        procPanel.add(addProcBtn);
        procPanel.add(remProcBtn);

        // 2. Resource Management
        JPanel resPanel = new JPanel(new GridLayout(0, 2, 6, 6));
        resPanel.setBorder(new TitledBorder("Resource Management"));
        resPanel.add(new JLabel("Resource ID:"));
        resPanel.add(resIdField);
        resPanel.add(new JLabel("Instances:"));
        resPanel.add(resInstSpinner);

        JButton addResBtn = new JButton("Add Resource");
        addResBtn.addActionListener(e -> {
            try {
                String id = resIdField.getText();
                int inst = (Integer) resInstSpinner.getValue();
                model.addResource(id, inst);
                appendLog("Added Resource " + id.trim().toUpperCase() + " (" + inst + " instance(s)).");
                refreshUI();
            } catch (IllegalArgumentException ex) {
                JOptionPane.showMessageDialog(this, ex.getMessage(), "Input Error", JOptionPane.WARNING_MESSAGE);
            }
        });
        JButton remResBtn = new JButton("Remove Selected");
        remResBtn.addActionListener(e -> {
            String rId = (String) resCombo.getSelectedItem();
            if (rId != null) {
                model.removeResource(rId);
                appendLog("Removed Resource " + rId + ".");
                refreshUI();
            }
        });
        resPanel.add(addResBtn);
        resPanel.add(remResBtn);

        // 3. Edges: Allocate & Request
        JPanel edgePanel = new JPanel(new GridLayout(0, 2, 6, 6));
        edgePanel.setBorder(new TitledBorder("Allocation & Request"));
        edgePanel.add(new JLabel("Process:"));
        edgePanel.add(procCombo);
        edgePanel.add(new JLabel("Resource:"));
        edgePanel.add(resCombo);

        JButton allocBtn = new JButton("Allocate (R -> P)");
        allocBtn.addActionListener(e -> {
            String pId = (String) procCombo.getSelectedItem();
            String rId = (String) resCombo.getSelectedItem();
            if (pId != null && rId != null) {
                if (model.allocateResource(rId, pId)) {
                    appendLog("Allocated " + rId + " -> " + pId + ".");
                } else {
                    appendLog("Allocation failed: " + rId + " has 0 available instances.");
                }
                refreshUI();
            }
        });
        JButton reqBtn = new JButton("Request (P -> R)");
        reqBtn.addActionListener(e -> {
            String pId = (String) procCombo.getSelectedItem();
            String rId = (String) resCombo.getSelectedItem();
            if (pId != null && rId != null) {
                model.requestResource(pId, rId);
                appendLog("Process " + pId + " requested Resource " + rId + ".");
                refreshUI();
            }
        });
        edgePanel.add(allocBtn);
        edgePanel.add(reqBtn);

        // 4. Simulation, Detection & Snapshots
        JPanel actionPanel = new JPanel(new GridLayout(0, 1, 6, 6));
        actionPanel.setBorder(new TitledBorder("Detection, Recovery & Snapshots"));

        JButton presetBtn = new JButton("Load Deadlock Preset");
        presetBtn.addActionListener(e -> {
            threadSim.stop();
            model.loadDeadlockPreset();
            appendLog("Loaded classic circular-wait preset (P1 holds R1 & requests R2; P2 holds R2 & requests R1).");
            refreshUI();
        });

        JButton detectBtn = new JButton("Detect Deadlock (DFS)");
        detectBtn.addActionListener(e -> runDeadlockDetection());

        JButton resolveBtn = new JButton("Resolve Deadlock");
        resolveBtn.addActionListener(e -> {
            SimulationModel.SimProcess victim = model.resolveDeadlock();
            if (victim == null) {
                appendLog("No deadlock to resolve.");
            } else {
                appendLog("Resolved deadlock by terminating lowest-priority process " + victim + " and releasing its resources.");
            }
            refreshUI();
        });

        threadSimBtn.addActionListener(e -> {
            if (threadSim.isRunning()) {
                threadSim.stop();
                threadSimBtn.setText("Run Thread Simulation");
            } else {
                threadSim.start();
                threadSimBtn.setText("Stop Thread Simulation");
            }
        });

        JButton layoutBtn = new JButton("Reset Bipartite Layout");
        layoutBtn.addActionListener(e -> {
            model.resetBipartiteLayout(graphPanel.getWidth(), graphPanel.getHeight());
            graphPanel.repaint();
        });

        JButton saveBtn = new JButton("Save Snapshot...");
        saveBtn.addActionListener(e -> saveSnapshotDialog());

        JButton loadBtn = new JButton("Load Snapshot...");
        loadBtn.addActionListener(e -> loadSnapshotDialog());

        actionPanel.add(presetBtn);
        actionPanel.add(detectBtn);
        actionPanel.add(resolveBtn);
        actionPanel.add(threadSimBtn);
        actionPanel.add(layoutBtn);
        actionPanel.add(saveBtn);
        actionPanel.add(loadBtn);

        west.add(procPanel);
        west.add(Box.createVerticalStrut(6));
        west.add(resPanel);
        west.add(Box.createVerticalStrut(6));
        west.add(edgePanel);
        west.add(Box.createVerticalStrut(6));
        west.add(actionPanel);
        return west;
    }

    private JScrollPane buildSouthLogPanel() {
        logArea.setEditable(false);
        logArea.setFont(new Font(Font.MONOSPACED, Font.PLAIN, 12));
        logArea.setMargin(new Insets(6, 8, 6, 8));
        JScrollPane scroll = new JScrollPane(logArea);
        scroll.setBorder(new TitledBorder("Simulation & Deadlock Event Log"));
        return scroll;
    }

    private void runDeadlockDetection() {
        try {
            model.detectDeadlock();
            appendLog("[DFS] No cycle found. System is deadlock-free.");
            JOptionPane.showMessageDialog(this, "No deadlock detected in the Resource Allocation Graph.", "System Safe", JOptionPane.INFORMATION_MESSAGE);
        } catch (DeadlockDetectedException ex) {
            appendLog("[ALERT] " + ex.getMessage() + " Deadlocked Processes: " + ex.getDeadlockedProcesses());
            JOptionPane.showMessageDialog(this, ex.getMessage() + "\nProcesses: " + ex.getDeadlockedProcesses(), "Deadlock Detected", JOptionPane.ERROR_MESSAGE);
        }
        graphPanel.repaint();
    }

    private void saveSnapshotDialog() {
        JFileChooser chooser = new JFileChooser();
        chooser.setSelectedFile(new File("deadlockcrate_snapshot.ser"));
        if (chooser.showSaveDialog(this) == JFileChooser.APPROVE_OPTION) {
            try {
                model.saveSnapshot(chooser.getSelectedFile());
                appendLog("Saved snapshot to " + chooser.getSelectedFile().getName());
            } catch (Exception ex) {
                JOptionPane.showMessageDialog(this, "Save failed: " + ex.getMessage(), "Error", JOptionPane.ERROR_MESSAGE);
            }
        }
    }

    private void loadSnapshotDialog() {
        JFileChooser chooser = new JFileChooser();
        if (chooser.showOpenDialog(this) == JFileChooser.APPROVE_OPTION) {
            try {
                threadSim.stop();
                threadSimBtn.setText("Run Thread Simulation");
                model = SimulationModel.loadSnapshot(chooser.getSelectedFile());
                graphPanel.setModel(model);
                threadSim = new ThreadSimulator(model, this::appendLog, this::refreshUI);
                appendLog("Loaded snapshot from " + chooser.getSelectedFile().getName());
                refreshUI();
            } catch (Exception ex) {
                JOptionPane.showMessageDialog(this, "Load failed: " + ex.getMessage(), "Error", JOptionPane.ERROR_MESSAGE);
            }
        }
    }

    private void refreshUI() {
        String selectedProc = (String) procCombo.getSelectedItem();
        String selectedRes = (String) resCombo.getSelectedItem();
        procCombo.removeAllItems();
        resCombo.removeAllItems();
        for (String id : model.getProcesses().keySet()) procCombo.addItem(id);
        for (String id : model.getResources().keySet()) resCombo.addItem(id);
        if (selectedProc != null) procCombo.setSelectedItem(selectedProc);
        if (selectedRes != null) resCombo.setSelectedItem(selectedRes);
        graphPanel.repaint();
    }

    private void appendLog(String msg) {
        String time = new SimpleDateFormat("HH:mm:ss").format(new Date());
        logArea.append("[" + time + "] " + msg + "\n");
        logArea.setCaretPosition(logArea.getDocument().getLength());
    }

    public static void main(String[] args) {
        SwingUtilities.invokeLater(() -> {
            try {
                UIManager.setLookAndFeel(UIManager.getSystemLookAndFeelClassName());
            } catch (Exception ignored) {}
            new MainApp().setVisible(true);
        });
    }
}
