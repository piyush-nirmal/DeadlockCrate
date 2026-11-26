import deadLockedExCode from '../../java/DeadlockDetectedException.java?raw';
import simulationModelCode from '../../java/SimulationModel.java?raw';
import graphPanelCode from '../../java/GraphPanel.java?raw';
import threadSimulatorCode from '../../java/ThreadSimulator.java?raw';
import mainAppCode from '../../java/MainApp.java?raw';

export interface JavaSourceFile {
  filename: string;
  role: string;
  summary: string;
  code: string;
}

export const JAVA_SOURCE_FILES: JavaSourceFile[] = [
  {
    filename: 'MainApp.java',
    role: 'Swing BorderLayout Frame',
    summary: 'Application entry point wiring WEST controls, CENTER GraphPanel, SOUTH scrollable event log, and snapshot dialogs.',
    code: mainAppCode,
  },
  {
    filename: 'SimulationModel.java',
    role: 'RAG Graph, DFS & Snapshots',
    summary: 'Serializable Process/Resource model, DFS deadlock detector, lowest-priority victim recovery, and ObjectInput/OutputStream persistence.',
    code: simulationModelCode,
  },
  {
    filename: 'GraphPanel.java',
    role: 'Graphics2D Interactive Canvas',
    summary: 'Custom JPanel drawing Process circles, Resource squares, solid allocation arrows, dashed request arrows, red deadlock highlights, and drag support.',
    code: graphPanelCode,
  },
  {
    filename: 'ThreadSimulator.java',
    role: 'Multithreaded Contention',
    summary: 'Spawns worker Threads per Process competing on synchronized resource monitors using wait() and notifyAll().',
    code: threadSimulatorCode,
  },
  {
    filename: 'DeadlockDetectedException.java',
    role: 'Checked Deadlock Exception',
    summary: 'Custom checked Exception thrown by DFS cycle detection containing the list of deadlocked SimProcess objects.',
    code: deadLockedExCode,
  },
];
