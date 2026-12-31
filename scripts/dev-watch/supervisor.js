/**
 * Runs the app and restarts it when what it runs has changed and can be run.
 */

class Supervisor {
  /**
   * @param {() => import('child_process').ChildProcess} spawnApp
   * @param {() => (string|null)} blockedBy why the app cannot start now, or null when it can
   * @param {() => string} fingerprint identifies the contents the app would run
   * @param {number} quietMs groups the events of one change; it does not decide whether a build has finished
   */
  constructor({ spawnApp, blockedBy, fingerprint, log = () => {}, quietMs = 300, killAfterMs = 5000 }) {
    Object.assign(this, { spawnApp, blockedBy, fingerprint, log, quietMs, killAfterMs });
    this.app = null;
    this.running = null;
    this.crashed = false;
    this.timer = null;
    this.restarting = false;
    this.closed = false;
    this.lastReason = null;
  }

  /** Something the app runs may have changed. */
  changed() {
    if (this.closed) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.check(), this.quietMs);
  }

  isBlocked() {
    const reason = this.blockedBy();
    if (reason && reason !== this.lastReason) this.log(`${this.app ? 'Restart' : 'Start'} on hold: ${reason}`);
    this.lastReason = reason;
    // Looked at again in a while: what holds it may end without any event
    if (reason) this.changed();
    return Boolean(reason);
  }

  async check() {
    if (this.closed || this.restarting) return;
    this.restarting = true;
    try {
      if (this.isBlocked()) return;

      const next = this.fingerprint();
      if (next === this.running && !this.crashed) return;

      if (this.app) {
        this.log('Restarting the app: its code has changed');
        await this.stop();
        // A build may have started while the app was closing
        if (this.closed || this.isBlocked()) return;
      }
      this.start();
    } catch (error) {
      // A file went away between being listed and being read
      if (error.code !== 'ENOENT') throw error;
      this.changed();
    } finally {
      this.restarting = false;
    }
  }

  start() {
    this.running = this.fingerprint();
    this.crashed = false;
    const app = this.spawnApp();
    this.app = app;
    this.log('App started');
    const ended = (code, signal) => {
      if (this.app !== app) return;
      this.app = null;
      if (app.stopping || this.closed) return;
      this.crashed = code !== 0;
      this.log(this.crashed ? `The app failed (${signal || code}). It starts again after the next change` : 'The app was closed. It starts again after the next change');
    };
    app.once('exit', ended);
    app.once('error', (error) => ended(error.message));
  }

  async stop() {
    const { app } = this;
    if (!app) return;
    app.stopping = true;
    const exited = new Promise((resolve) => app.once('exit', resolve));
    // Ends it at once, without the questions the app asks when it is closed
    app.kill(process.platform === 'win32' ? 'SIGTERM' : 'SIGUSR2');
    const timer = setTimeout(() => app.kill('SIGKILL'), this.killAfterMs);
    await exited;
    clearTimeout(timer);
  }

  async close() {
    this.closed = true;
    clearTimeout(this.timer);
    await this.stop();
  }
}

module.exports = { Supervisor };
