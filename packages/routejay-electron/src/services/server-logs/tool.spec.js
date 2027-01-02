jest.mock('../../store/shell-env-state', () => ({ waitForShellEnv: jest.fn().mockResolvedValue(undefined) }));

const { runTool, splitTimestamp } = require('./tool');

const runNode = (script, options) => runTool(process.execPath, ['-e', script], options);

describe('runTool', () => {
  it('gives what the command wrote on each output', async () => {
    const { stdout, stderr } = await runNode('process.stdout.write("out"); process.stderr.write("err")');
    expect([stdout, stderr]).toEqual(['out', 'err']);
  });

  it('rejects with the error output when the command fails', async () => {
    await expect(runNode('process.stderr.write("no such container"); process.exitCode = 1')).rejects.toMatchObject({ code: 1, stderr: 'no such container' });
    await expect(runTool('routejay-command-that-does-not-exist', [])).rejects.toMatchObject({ code: 'ENOENT' });
  });

  it('stops a command that takes too long', async () => {
    await expect(runNode('setInterval(() => {}, 1000)', { timeout: 300 })).rejects.toMatchObject({ killed: true });
  });

  it('keeps the start of an output past the limit and says it was cut', async () => {
    const { stdout, truncated } = await runNode('process.stdout.write("x".repeat(9 * 1024 * 1024))');
    expect(truncated).toBe(true);
    expect(stdout.length).toBe(8 * 1024 * 1024);
  });
});

describe('splitTimestamp', () => {
  it('separates the time of a line from its text', () => {
    const time = Date.parse('2026-12-17T10:00:00.123Z');
    expect(splitTimestamp('2026-12-17T10:00:00.123456789Z GET /')).toEqual({ time, exact: time + 0.456789, text: 'GET /' });
    const whole = Date.parse('2026-12-17T08:00:00Z');
    expect(splitTimestamp('2026-12-17T10:00:00+02:00 GET /')).toEqual({ time: whole, exact: whole, text: 'GET /' });
  });

  it('gives nothing for a line without a time', () => {
    expect(splitTimestamp('GET /')).toBeNull();
  });
});
