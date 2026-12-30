// Windows looks for a program in the current folder before the PATH, and Routejay runs git and npm
// with the project as the current folder: a cloned repository with a `git.exe` in it would have it
// run as soon as it is opened. Windows, and the library Node starts programs with, skip the current
// folder when this variable is set. Children inherit it.
const VARIABLE = 'NoDefaultCurrentDirectoryInExePath';

const neverRunProgramsOfCurrentFolder = (env = process.env, platform = process.platform) => {
  if (platform === 'win32') env[VARIABLE] = '1';
};

/** The environment for the user's own terminal, which works as it does outside Routejay. */
const terminalEnv = (env = process.env) => {
  const { [VARIABLE]: _omitted, ...rest } = env;
  return rest;
};

module.exports = { neverRunProgramsOfCurrentFolder, terminalEnv };
