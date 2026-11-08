import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const output = mkdtempSync(join(tmpdir(), 'medication-clock-test-'));
const folder = join(root, 'modules/medication-reminders/android/src');
try {
  for (const [command, args] of [
    [
      'javac',
      [
        '--release',
        '17',
        '-d',
        output,
        join(folder, 'main/java/dev/smart/medication/reminders/ReminderClock.java'),
        join(folder, 'test/java/dev/smart/medication/reminders/ReminderClockTest.java'),
      ],
    ],
    ['java', ['-cp', output, 'dev.smart.medication.reminders.ReminderClockTest']],
  ]) {
    const program = process.env.JAVA_HOME ? join(process.env.JAVA_HOME, 'bin', command) : command;
    const result = spawnSync(program, args, { stdio: 'inherit' });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error(command + ' failed');
  }
} finally {
  rmSync(output, { recursive: true, force: true });
}
