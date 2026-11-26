import javax.swing.*;
import java.awt.*;
import java.awt.event.MouseAdapter;
import java.awt.event.MouseEvent;
import java.awt.geom.QuadCurve2D;
import java.util.*;
import java.util.List;

/**
 * Custom JPanel rendering the Resource Allocation Graph (RAG) via Graphics2D.
 * Processes appear as circles, Resources as rounded squares, Allocations as solid
 * arrows, Requests as dashed arrows, and deadlocked nodes/edges in red.
 * Supports interactive dragging of all nodes.
 */
public class GraphPanel extends JPanel {
    private static final int PROCESS_RADIUS = 28;
    private static final int RESOURCE_HALF = 28;

    private SimulationModel model;
    private String draggedNodeId = null;
    private boolean draggedIsProcess = false;

    public GraphPanel(SimulationModel model) {
        this.model = model;
        setBackground(new Color(248, 250, 252));

        MouseAdapter dragHandler = new MouseAdapter() {
            @Override
            public void mousePressed(MouseEvent e) {
                Point p = e.getPoint();
                for (SimulationModel.SimProcess proc : GraphPanel.this.model.getProcesses().values()) {
                    if (proc.getPosition().distance(p) <= PROCESS_RADIUS + 6) {
                        draggedNodeId = proc.getId();
                        draggedIsProcess = true;
                        setCursor(Cursor.getPredefinedCursor(Cursor.MOVE_CURSOR));
                        return;
                    }
                }
                for (SimulationModel.SimResource res : GraphPanel.this.model.getResources().values()) {
                    Point rp = res.getPosition();
                    if (Math.abs(p.x - rp.x) <= RESOURCE_HALF + 6 && Math.abs(p.y - rp.y) <= RESOURCE_HALF + 6) {
                        draggedNodeId = res.getId();
                        draggedIsProcess = false;
                        setCursor(Cursor.getPredefinedCursor(Cursor.MOVE_CURSOR));
                        return;
                    }
                }
            }

            @Override
            public void mouseDragged(MouseEvent e) {
                if (draggedNodeId == null) return;
                int x = Math.max(45, Math.min(getWidth() - 45, e.getX()));
                int y = Math.max(45, Math.min(getHeight() - 45, e.getY()));
                if (draggedIsProcess) {
                    SimulationModel.SimProcess proc = GraphPanel.this.model.getProcesses().get(draggedNodeId);
                    if (proc != null) proc.setPosition(new Point(x, y));
                } else {
                    SimulationModel.SimResource res = GraphPanel.this.model.getResources().get(draggedNodeId);
                    if (res != null) res.setPosition(new Point(x, y));
                }
                repaint();
            }

            @Override
            public void mouseReleased(MouseEvent e) {
                draggedNodeId = null;
                setCursor(Cursor.getDefaultCursor());
            }
        };
        addMouseListener(dragHandler);
        addMouseMotionListener(dragHandler);
    }

    public void setModel(SimulationModel model) {
        this.model = model;
        repaint();
    }

    @Override
    protected void paintComponent(Graphics g) {
        super.paintComponent(g);
        Graphics2D g2 = (Graphics2D) g.create();
        g2.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
        g2.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);

        drawDotGrid(g2);

        Map<String, SimulationModel.SimProcess> procs = model.getProcesses();
        Map<String, SimulationModel.SimResource> ress = model.getResources();
        Set<String> deadNodes = model.getDeadlockedNodeIds();
        Set<String> deadEdges = model.getDeadlockedEdges();

        // Draw Allocation Edges (Resource -> Process, solid)
        for (Map.Entry<String, List<String>> entry : model.getAllocations().entrySet()) {
            SimulationModel.SimResource res = ress.get(entry.getKey());
            if (res == null) continue;
            Map<String, Integer> counts = new LinkedHashMap<>();
            for (String pId : entry.getValue()) {
                counts.put(pId, counts.getOrDefault(pId, 0) + 1);
            }
            for (Map.Entry<String, Integer> countEntry : counts.entrySet()) {
                SimulationModel.SimProcess proc = procs.get(countEntry.getKey());
                if (proc == null) continue;
                boolean isDead = deadEdges.contains(res.getId() + "->" + proc.getId());
                Color color = isDead ? new Color(220, 38, 38) : new Color(2, 132, 199);
                String label = countEntry.getValue() > 1 ? "ALLOC x" + countEntry.getValue() : "ALLOC";
                drawDirectedEdge(g2, res.getPosition(), proc.getPosition(), RESOURCE_HALF, PROCESS_RADIUS, color, false, label, -16);
            }
        }

        // Draw Request Edges (Process -> Resource, dashed)
        for (Map.Entry<String, Set<String>> entry : model.getRequests().entrySet()) {
            SimulationModel.SimProcess proc = procs.get(entry.getKey());
            if (proc == null) continue;
            for (String rId : entry.getValue()) {
                SimulationModel.SimResource res = ress.get(rId);
                if (res == null) continue;
                boolean isDead = deadEdges.contains(proc.getId() + "->" + res.getId());
                Color color = isDead ? new Color(220, 38, 38) : new Color(217, 119, 6);
                drawDirectedEdge(g2, proc.getPosition(), res.getPosition(), PROCESS_RADIUS, RESOURCE_HALF, color, true, "REQ", 16);
            }
        }

        // Draw Processes as Circles
        for (SimulationModel.SimProcess proc : procs.values()) {
            drawProcessNode(g2, proc, deadNodes.contains(proc.getId()));
        }

        // Draw Resources as Squares
        for (SimulationModel.SimResource res : ress.values()) {
            drawResourceNode(g2, res, deadNodes.contains(res.getId()));
        }

        drawLegend(g2, !deadNodes.isEmpty());
        g2.dispose();
    }

    private void drawDotGrid(Graphics2D g2) {
        g2.setColor(new Color(226, 232, 240));
        for (int x = 20; x < getWidth(); x += 24) {
            for (int y = 20; y < getHeight(); y += 24) {
                g2.fillOval(x, y, 2, 2);
            }
        }
    }

    private void drawDirectedEdge(
            Graphics2D g2, Point from, Point to, int startOffset, int endOffset,
            Color color, boolean dashed, String label, int curveOffset) {
        double dx = to.x - from.x;
        double dy = to.y - from.y;
        double dist = Math.hypot(dx, dy);
        if (dist < 1) return;

        double ux = dx / dist;
        double uy = dy / dist;
        double sx = from.x + ux * startOffset;
        double sy = from.y + uy * startOffset;
        double ex = to.x - ux * (endOffset + 6);
        double ey = to.y - uy * (endOffset + 6);

        double mx = (sx + ex) / 2.0 - uy * curveOffset;
        double my = (sy + ey) / 2.0 + ux * curveOffset;

        g2.setColor(color);
        Stroke oldStroke = g2.getStroke();
        if (dashed) {
            g2.setStroke(new BasicStroke(2.2f, BasicStroke.CAP_ROUND, BasicStroke.JOIN_ROUND, 0, new float[]{7f, 5f}, 0));
        } else {
            g2.setStroke(new BasicStroke(2.4f, BasicStroke.CAP_ROUND, BasicStroke.JOIN_ROUND));
        }
        g2.draw(new QuadCurve2D.Double(sx, sy, mx, my, ex, ey));
        g2.setStroke(oldStroke);

        // Arrowhead aligned with curve tangent at endpoint
        double angle = Math.atan2(ey - my, ex - mx);
        int arrowSize = 9;
        Polygon arrow = new Polygon();
        arrow.addPoint((int) ex, (int) ey);
        arrow.addPoint((int) (ex - arrowSize * Math.cos(angle - Math.PI / 6)), (int) (ey - arrowSize * Math.sin(angle - Math.PI / 6)));
        arrow.addPoint((int) (ex - arrowSize * Math.cos(angle + Math.PI / 6)), (int) (ey - arrowSize * Math.sin(angle + Math.PI / 6)));
        g2.fill(arrow);

        g2.setFont(new Font(Font.MONOSPACED, Font.BOLD, 10));
        g2.drawString(label, (int) mx - 14, (int) my - 4);
    }

    private void drawProcessNode(Graphics2D g2, SimulationModel.SimProcess proc, boolean deadlocked) {
        Point p = proc.getPosition();
        int r = PROCESS_RADIUS;

        g2.setColor(deadlocked ? new Color(254, 226, 226) : Color.WHITE);
        g2.fillOval(p.x - r, p.y - r, r * 2, r * 2);

        g2.setColor(deadlocked ? new Color(220, 38, 38) : new Color(15, 23, 42));
        g2.setStroke(new BasicStroke(deadlocked ? 3.0f : 2.0f));
        g2.drawOval(p.x - r, p.y - r, r * 2, r * 2);

        g2.setFont(new Font(Font.SANS_SERIF, Font.BOLD, 13));
        FontMetrics fm = g2.getFontMetrics();
        g2.drawString(proc.getId(), p.x - fm.stringWidth(proc.getId()) / 2, p.y + 2);

        g2.setFont(new Font(Font.MONOSPACED, Font.PLAIN, 10));
        String prio = "P" + proc.getPriority();
        FontMetrics pfm = g2.getFontMetrics();
        g2.setColor(deadlocked ? new Color(185, 28, 28) : new Color(71, 85, 105));
        g2.drawString(prio, p.x - pfm.stringWidth(prio) / 2, p.y + 15);
    }

    private void drawResourceNode(Graphics2D g2, SimulationModel.SimResource res, boolean deadlocked) {
        Point p = res.getPosition();
        int h = RESOURCE_HALF;

        g2.setColor(deadlocked ? new Color(254, 226, 226) : new Color(241, 245, 249));
        g2.fillRoundRect(p.x - h, p.y - h, h * 2, h * 2, 10, 10);

        g2.setColor(deadlocked ? new Color(220, 38, 38) : new Color(2, 132, 199));
        g2.setStroke(new BasicStroke(deadlocked ? 3.0f : 2.0f));
        g2.drawRoundRect(p.x - h, p.y - h, h * 2, h * 2, 10, 10);

        g2.setColor(deadlocked ? new Color(185, 28, 28) : new Color(15, 23, 42));
        g2.setFont(new Font(Font.SANS_SERIF, Font.BOLD, 13));
        FontMetrics fm = g2.getFontMetrics();
        g2.drawString(res.getId(), p.x - fm.stringWidth(res.getId()) / 2, p.y + 2);

        String inst = res.getAvailableInstances() + "/" + res.getTotalInstances();
        g2.setFont(new Font(Font.MONOSPACED, Font.PLAIN, 10));
        FontMetrics ifm = g2.getFontMetrics();
        g2.setColor(deadlocked ? new Color(185, 28, 28) : new Color(71, 85, 105));
        g2.drawString(inst, p.x - ifm.stringWidth(inst) / 2, p.y + 15);
    }

    private void drawLegend(Graphics2D g2, boolean deadlockActive) {
        g2.setFont(new Font(Font.SANS_SERIF, Font.PLAIN, 11));
        g2.setColor(new Color(71, 85, 105));
        g2.drawString("Circle = Process | Square = Resource | Solid = Allocated | Dashed = Request | Drag nodes to move", 16, 22);
        if (deadlockActive) {
            g2.setFont(new Font(Font.SANS_SERIF, Font.BOLD, 12));
            g2.setColor(new Color(220, 38, 38));
            g2.drawString("STATUS: DEADLOCK CYCLE DETECTED (RED)", 16, 40);
        }
    }
}
