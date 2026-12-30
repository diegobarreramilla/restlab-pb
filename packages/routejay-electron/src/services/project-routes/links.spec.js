const fs = require('fs');
const os = require('os');
const path = require('path');
const { createProjectLinksStore } = require('./links');

describe('project links', () => {
  it('remembers the project of each collection and forgets it when unlinked', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'project-links-'));
    const collection = path.join(os.tmpdir(), 'collections', 'shop');
    const project = path.join(os.tmpdir(), 'code', 'shop-api');
    const links = createProjectLinksStore(directory);

    expect(links.get(collection)).toBeNull();
    links.set(collection, project);
    expect(createProjectLinksStore(directory).get(collection)).toBe(project);
    links.set(collection, null);
    expect(links.get(collection)).toBeNull();

    fs.rmSync(directory, { recursive: true, force: true });
  });
});
