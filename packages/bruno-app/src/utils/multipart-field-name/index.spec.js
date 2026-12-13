import { suggestFileFieldName } from './index';

const fileField = (name) => ({ uid: name, name, type: 'file', value: ['a.png'], enabled: true });
const request = (uid, multipartForm, extra = {}) => ({
  uid,
  type: 'http-request',
  name: uid,
  request: { url: '/x', method: 'POST', body: { mode: 'multipartForm', multipartForm } },
  ...extra
});

describe('suggestFileFieldName', () => {
  const routeRequest = { body: { multipartForm: [{ name: 'note', type: 'text' }, fileField('avatar'), fileField('cover')] } };

  it('uses the file field the API description declares for the route', () => {
    const name = suggestFileFieldName({ routeRequest, formFields: [], collectionItems: [request('other', [fileField('upload')])], itemUid: 'me', filePath: '/tmp/photo.png' });
    expect(name).toBe('avatar');
  });

  it('skips a declared field the form already has', () => {
    const name = suggestFileFieldName({ routeRequest, formFields: [fileField('avatar')], collectionItems: [], itemUid: 'me', filePath: 'photo.png' });
    expect(name).toBe('cover');
  });

  it('without a description, uses the key the collection sends files under most, leaving out the request edited', () => {
    const collectionItems = [
      request('me', [fileField('mine')]),
      request('a', [fileField('document')]),
      { type: 'folder', uid: 'f', items: [request('b', [fileField('upload')]), request('c', [fileField('upload')])] },
      // An unsaved change counts, not the saved request beneath it.
      request('d', [fileField('old')], { draft: { request: { body: { multipartForm: [fileField('upload')] } } } })
    ];
    const name = suggestFileFieldName({ routeRequest: null, formFields: [], collectionItems, itemUid: 'me', filePath: 'photo.png' });
    expect(name).toBe('upload');
  });

  it('falls back to the file name without its extension', () => {
    expect(suggestFileFieldName({ routeRequest: null, formFields: [], collectionItems: [], itemUid: 'me', filePath: '/home/me/My Invoice.pdf' })).toBe('My Invoice');
    expect(suggestFileFieldName({ routeRequest: null, formFields: [], collectionItems: [], itemUid: 'me', filePath: 'C:\\files\\.env' })).toBe('.env');
    expect(suggestFileFieldName({ routeRequest: null, formFields: [], collectionItems: [], itemUid: 'me', filePath: '' })).toBe('file');
  });
});
