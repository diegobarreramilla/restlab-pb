const { EventEmitter } = require('events');
const { disableSpellcheckInEverySession } = require('./spellcheck');

const makeSession = () => ({ setSpellCheckerEnabled: jest.fn(), setSpellCheckerLanguages: jest.fn() });

describe('disableSpellcheckInEverySession', () => {
  it('turns the spellchecker off and empties its languages in each session, so no dictionary is downloaded', () => {
    const app = new EventEmitter();
    disableSpellcheckInEverySession(app, 'linux');

    const sessions = [makeSession(), makeSession()];
    sessions.forEach((session) => app.emit('session-created', session));

    sessions.forEach((session) => {
      expect(session.setSpellCheckerEnabled).toHaveBeenCalledWith(false);
      expect(session.setSpellCheckerLanguages).toHaveBeenCalledWith([]);
    });
  });

  it('leaves the languages alone on macOS, which has no such API and no download', () => {
    const app = new EventEmitter();
    disableSpellcheckInEverySession(app, 'darwin');

    const session = makeSession();
    app.emit('session-created', session);

    expect(session.setSpellCheckerEnabled).toHaveBeenCalledWith(false);
    expect(session.setSpellCheckerLanguages).not.toHaveBeenCalled();
  });
});
