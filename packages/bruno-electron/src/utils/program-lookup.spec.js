const { neverRunProgramsOfCurrentFolder, terminalEnv } = require('./program-lookup');

describe('program lookup', () => {
  it('leaves the current folder out on Windows, and only there', () => {
    const windows = {};
    const linux = {};
    neverRunProgramsOfCurrentFolder(windows, 'win32');
    neverRunProgramsOfCurrentFolder(linux, 'linux');

    expect(windows).toEqual({ NoDefaultCurrentDirectoryInExePath: '1' });
    expect(linux).toEqual({});
  });

  it('gives the terminal the environment of the user', () => {
    expect(terminalEnv({ PATH: '/bin', NoDefaultCurrentDirectoryInExePath: '1' })).toEqual({ PATH: '/bin' });
  });
});
