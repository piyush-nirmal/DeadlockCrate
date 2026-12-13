import javax.swing.*;
import java.awt.*;
import java.awt.event.MouseAdapter;
import java.awt.event.MouseEvent;

/**
 * Draws the Resource Allocation Graph on a Swing JPanel.
 * Processes = Circles, Resources = Squares, Solid = Allocated, Dashed = Request.
 */
public class GraphPanel extends JPanel {
    private static final int SIZE = 28;
    private SimulationModel model;
    private SimulationModel.SimProcess draggedProc;
    private SimulationModel.SimResource draggedRes;

    public GraphPanel(SimulationModel model) {
        this.model = model;
        setBackground(Color.WHITE);

        MouseAdapter mouse = new MouseAdapter() {
            public void mousePressed(MouseEvent e) {
                for (var p : GraphPanel.this.model.processes)
                    if (hit(e, p.x, p.y)) { draggedProc = p; return; }
                for (var r : GraphPanel.this.model.resources)
                    if (hit(e, r.x, r.y)) { draggedRes = r; return; }
            }

            public void mouseDragged(MouseEvent e) {
                int x = Math.max(40, Math.min(getWidth() - 40, e.getX()));
                int y = Math.max(40, Math.min(getHeight() - 40, e.getY()));
                if (draggedProc != null) { draggedProc.x = x; draggedProc.y = y; }
                if (draggedRes != null) { draggedRes.x = x; draggedRes.y = y; }
                repaint();
            }

            public void mouseReleased(MouseEvent e) { draggedProc = null; draggedRes = null; }
        };
        addMouseListener(mouse);
        addMouseMotionListener(mouse);
    }

    private boolean hit(MouseEvent e, int nx, int ny) {
        return Math.abs(e.getX() - nx) <= SIZE && Math.abs(e.getY() - ny) <= SIZE;
    }

    public void setModel(SimulationModel model) { this.model = model; repaint(); }

    @Override
    protected void paintComponent(Graphics g) {
        super.paintComponent(g);
        Graphics2D g2 = (Graphics2D) g;
        g2.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);

        synchronized (model) {
            // 1. Allocation Arrows (Resource -> Process, solid blue)
            for (var r : model.resources) {
                for (String pId : model.allocations.getOrDefault(r.id, java.util.Collections.emptyList())) {
                    var p = model.findProcess(pId);
                    if (p == null) continue;
                    Color c = model.deadlockedEdges.contains(r.id + "->" + p.id) ? Color.RED : Color.BLUE;
                    drawArrow(g2, r.x, r.y - 8, p.x, p.y - 8, c, false);
                }
            }

            // 2. Request Arrows (Process -> Resource, dashed orange)
            for (var p : model.processes) {
                for (String rId : model.requests.getOrDefault(p.id, java.util.Collections.emptyList())) {
                    var r = model.findResource(rId);
                    if (r == null) continue;
                    Color c = model.deadlockedEdges.contains(p.id + "->" + r.id) ? Color.RED : Color.ORANGE.darker();
                    drawArrow(g2, p.x, p.y + 8, r.x, r.y + 8, c, true);
                }
            }

            // 3. Processes (Circles) & Resources (Squares)
            for (var p : model.processes) {
                boolean dead = model.deadlockedNodes.contains(p.id);
                drawNode(g2, true, p.x, p.y, p.id, "P" + p.priority, dead);
            }
            for (var r : model.resources) {
                boolean dead = model.deadlockedNodes.contains(r.id);
                drawNode(g2, false, r.x, r.y, r.id, r.available + "/" + r.total, dead);
            }
        }

        g2.setColor(Color.DARK_GRAY);
        g2.drawString("Circle = Process | Square = Resource | Solid = Allocated | Dashed = Request | Red = Deadlock", 12, 20);
    }

    private void drawNode(Graphics2D g2, boolean circle, int x, int y, String title, String sub, boolean dead) {
        g2.setColor(dead ? new Color(255, 220, 220) : (circle ? Color.WHITE : new Color(235, 245, 255)));
        if (circle) g2.fillOval(x - SIZE, y - SIZE, SIZE * 2, SIZE * 2);
        else g2.fillRect(x - SIZE, y - SIZE, SIZE * 2, SIZE * 2);

        g2.setColor(dead ? Color.RED : (circle ? Color.BLACK : Color.BLUE));
        g2.setStroke(new BasicStroke(2f));
        if (circle) g2.drawOval(x - SIZE, y - SIZE, SIZE * 2, SIZE * 2);
        else g2.drawRect(x - SIZE, y - SIZE, SIZE * 2, SIZE * 2);

        g2.setColor(dead ? Color.RED : Color.BLACK);
        drawCentered(g2, title, x, y - 2);
        drawCentered(g2, sub, x, y + 14);
    }

    private void drawCentered(Graphics2D g2, String text, int x, int y) {
        g2.drawString(text, x - g2.getFontMetrics().stringWidth(text) / 2, y);
    }

    private void drawArrow(Graphics2D g2, int x1, int y1, int x2, int y2, Color color, boolean dashed) {
        g2.setColor(color);
        g2.setStroke(dashed
            ? new BasicStroke(2f, BasicStroke.CAP_BUTT, BasicStroke.JOIN_BEVEL, 0, new float[]{6}, 0)
            : new BasicStroke(2f));
        g2.drawLine(x1, y1, x2, y2);
        g2.setStroke(new BasicStroke(1f));

        int mx = (x1 + x2) / 2, my = (y1 + y2) / 2, sz = 10;
        double ang = Math.atan2(y2 - y1, x2 - x1);
        g2.fillPolygon(
            new int[]{mx, (int) (mx - sz * Math.cos(ang - 0.5)), (int) (mx - sz * Math.cos(ang + 0.5))},
            new int[]{my, (int) (my - sz * Math.sin(ang - 0.5)), (int) (my - sz * Math.sin(ang + 0.5))}, 3);
    }
}
