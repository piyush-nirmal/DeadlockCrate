import javax.swing.*;
import java.awt.*;
import java.awt.event.MouseAdapter;
import java.awt.event.MouseEvent;
import java.util.List;

/**
 * Draws the Resource Allocation Graph on a Swing JPanel.
 * Processes = Circles, Resources = Squares, Solid = Allocated, Dashed = Request.
 */
public class GraphPanel extends JPanel {
    private static final int SIZE = 28;
    private SimulationModel model;
    private SimulationModel.SimProcess draggedProc = null;
    private SimulationModel.SimResource draggedRes = null;

    public GraphPanel(SimulationModel model) {
        this.model = model;
        setBackground(Color.WHITE);

        // Allow dragging nodes with the mouse
        MouseAdapter mouse = new MouseAdapter() {
            public void mousePressed(MouseEvent e) {
                for (SimulationModel.SimProcess p : GraphPanel.this.model.processes) {
                    if (Math.abs(e.getX() - p.x) <= SIZE && Math.abs(e.getY() - p.y) <= SIZE) {
                        draggedProc = p;
                        return;
                    }
                }
                for (SimulationModel.SimResource r : GraphPanel.this.model.resources) {
                    if (Math.abs(e.getX() - r.x) <= SIZE && Math.abs(e.getY() - r.y) <= SIZE) {
                        draggedRes = r;
                        return;
                    }
                }
            }

            public void mouseDragged(MouseEvent e) {
                int x = Math.max(40, Math.min(getWidth() - 40, e.getX()));
                int y = Math.max(40, Math.min(getHeight() - 40, e.getY()));
                if (draggedProc != null) { draggedProc.x = x; draggedProc.y = y; }
                if (draggedRes != null) { draggedRes.x = x; draggedRes.y = y; }
                repaint();
            }

            public void mouseReleased(MouseEvent e) {
                draggedProc = null;
                draggedRes = null;
            }
        };
        addMouseListener(mouse);
        addMouseMotionListener(mouse);
    }

    public void setModel(SimulationModel model) {
        this.model = model;
        repaint();
    }

    @Override
    protected void paintComponent(Graphics g) {
        super.paintComponent(g);
        Graphics2D g2 = (Graphics2D) g;
        g2.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);

        synchronized (model) {
            // 1. Draw Allocation Arrows first (Resource -> Process, solid blue)
            for (SimulationModel.SimResource r : model.resources) {
                List<String> holders = model.allocations.get(r.id);
                if (holders == null) continue;
                for (String pId : holders) {
                    SimulationModel.SimProcess p = model.findProcess(pId);
                    if (p == null) continue;
                    Color c = model.deadlockedEdges.contains(r.id + "->" + p.id) ? Color.RED : Color.BLUE;
                    drawArrow(g2, r.x, r.y - 8, p.x, p.y - 8, c, false);
                }
            }

            // 2. Draw Request Arrows (Process -> Resource, dashed orange)
            for (SimulationModel.SimProcess p : model.processes) {
                List<String> reqs = model.requests.get(p.id);
                if (reqs == null) continue;
                for (String rId : reqs) {
                    SimulationModel.SimResource r = model.findResource(rId);
                    if (r == null) continue;
                    Color c = model.deadlockedEdges.contains(p.id + "->" + r.id) ? Color.RED : Color.ORANGE.darker();
                    drawArrow(g2, p.x, p.y + 8, r.x, r.y + 8, c, true);
                }
            }

            // 3. Draw Processes as Circles (drawn on top of line ends)
            for (SimulationModel.SimProcess p : model.processes) {
                boolean dead = model.deadlockedNodes.contains(p.id);
                g2.setColor(dead ? new Color(255, 220, 220) : Color.WHITE);
                g2.fillOval(p.x - SIZE, p.y - SIZE, SIZE * 2, SIZE * 2);
                g2.setColor(dead ? Color.RED : Color.BLACK);
                g2.setStroke(new BasicStroke(2f));
                g2.drawOval(p.x - SIZE, p.y - SIZE, SIZE * 2, SIZE * 2);
                drawCentered(g2, p.id, p.x, p.y - 2);
                drawCentered(g2, "P" + p.priority, p.x, p.y + 14);
            }

            // 4. Draw Resources as Squares
            for (SimulationModel.SimResource r : model.resources) {
                boolean dead = model.deadlockedNodes.contains(r.id);
                g2.setColor(dead ? new Color(255, 220, 220) : new Color(235, 245, 255));
                g2.fillRect(r.x - SIZE, r.y - SIZE, SIZE * 2, SIZE * 2);
                g2.setColor(dead ? Color.RED : Color.BLUE);
                g2.setStroke(new BasicStroke(2f));
                g2.drawRect(r.x - SIZE, r.y - SIZE, SIZE * 2, SIZE * 2);
                g2.setColor(dead ? Color.RED : Color.BLACK);
                drawCentered(g2, r.id, r.x, r.y - 2);
                drawCentered(g2, r.available + "/" + r.total, r.x, r.y + 14);
            }
        }

        g2.setColor(Color.DARK_GRAY);
        g2.drawString("Circle = Process | Square = Resource | Solid = Allocated | Dashed = Request | Red = Deadlock", 12, 20);
    }

    private void drawCentered(Graphics2D g2, String text, int x, int y) {
        int w = g2.getFontMetrics().stringWidth(text);
        g2.drawString(text, x - w / 2, y);
    }

    // Draws a line and puts an arrowhead near the midpoint so nodes never hide it
    private void drawArrow(Graphics2D g2, int x1, int y1, int x2, int y2, Color color, boolean dashed) {
        g2.setColor(color);
        if (dashed) {
            g2.setStroke(new BasicStroke(2f, BasicStroke.CAP_BUTT, BasicStroke.JOIN_BEVEL, 0, new float[]{6}, 0));
        } else {
            g2.setStroke(new BasicStroke(2f));
        }
        g2.drawLine(x1, y1, x2, y2);
        g2.setStroke(new BasicStroke(1f));

        // Draw small arrowhead at the midpoint pointing from (x1,y1) -> (x2,y2)
        int mx = (x1 + x2) / 2;
        int my = (y1 + y2) / 2;
        double angle = Math.atan2(y2 - y1, x2 - x1);
        int arrowSize = 10;
        int ax1 = (int) (mx - arrowSize * Math.cos(angle - 0.5));
        int ay1 = (int) (my - arrowSize * Math.sin(angle - 0.5));
        int ax2 = (int) (mx - arrowSize * Math.cos(angle + 0.5));
        int ay2 = (int) (my - arrowSize * Math.sin(angle + 0.5));
        g2.fillPolygon(new int[]{mx, ax1, ax2}, new int[]{my, ay1, ay2}, 3);
    }
}
