import { useSelector } from 'react-redux';

/** The CodeMirror key map for code editors: Vim when the user turned it on in Preferences › Keybindings. */
export const editorKeyMapFor = (preferences) => (preferences?.editor?.keyMap === 'vim' ? 'vim' : 'sublime');

const useEditorKeyMap = () => useSelector((state) => editorKeyMapFor(state.app.preferences));

export default useEditorKeyMap;
