// Chromium's spellchecker downloads its dictionaries from Google's servers (redirector.gvt1.com)
// the first time a window loads, on Linux and Windows. Nobody asked for that request, so the
// local-first promise rules it out; an API client gains little from spellchecking anyway.
// Every session counts: the main window, OAuth windows and webviews each get their own.
// Turning the spellchecker off is not enough: Chromium downloads a dictionary for every language
// in the session's list, so the list is emptied too. macOS uses its own spellchecker, has no such
// download, and does not offer setSpellCheckerLanguages.
const disableSpellcheckInEverySession = (app, platform = process.platform) => {
  app.on('session-created', (session) => {
    session.setSpellCheckerEnabled(false);
    if (platform !== 'darwin') {
      session.setSpellCheckerLanguages([]);
    }
  });
};

module.exports = { disableSpellcheckInEverySession };
