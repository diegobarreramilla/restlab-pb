import { editorKeyMapFor } from './index';

describe('editorKeyMapFor', () => {
  it('uses Vim only when the user chose it', () => {
    expect(editorKeyMapFor({ editor: { keyMap: 'vim' } })).toBe('vim');
    expect(editorKeyMapFor({ editor: { keyMap: 'default' } })).toBe('sublime');
    expect(editorKeyMapFor({})).toBe('sublime');
    expect(editorKeyMapFor(undefined)).toBe('sublime');
  });
});
