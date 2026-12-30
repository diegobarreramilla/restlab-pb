import { describe, it, expect } from '@jest/globals';
import openApiToRoutejay from '../../../src/openapi/openapi-to-routejay';
import { findRequestByName, findFolderByName } from '../../common/find-items';

const buildSpec = (overrides = {}) => ({
  openapi: '3.0.0',
  info: {
    title: 'Petstore',
    description: '# Pet Store API\n\nThis is the **collection-level** description.',
    ...overrides.info
  },
  tags: overrides.tags ?? [
    { name: 'pets', description: 'Everything about your _Pets_.' },
    { name: 'store', description: '## Store\n\nAccess to Petstore **orders**.' }
  ],
  servers: [{ url: 'https://api.example.com' }],
  paths: {
    '/pets': {
      get: {
        tags: ['pets'],
        summary: 'List pets',
        description: 'Returns all pets.',
        responses: { 200: { description: 'OK' } }
      }
    },
    '/store/orders': {
      post: {
        tags: ['store'],
        summary: 'Place order',
        responses: { 201: { description: 'Created' } }
      }
    }
  }
});

describe('OpenAPI Import - Docs (collection & folder descriptions)', () => {
  it('populates collection Docs from info.description', () => {
    const result = openApiToRoutejay(buildSpec());
    expect(result.root.docs).toBe('# Pet Store API\n\nThis is the **collection-level** description.');
  });

  it('populates each folder Docs from the matching top-level tags[] description', () => {
    const result = openApiToRoutejay(buildSpec());

    const petsFolder = findFolderByName(result.items, 'pets');
    expect(petsFolder.root.docs).toBe('Everything about your _Pets_.');

    const storeFolder = findFolderByName(result.items, 'store');
    expect(storeFolder.root.docs).toBe('## Store\n\nAccess to Petstore **orders**.');
  });

  it('preserves markdown formatting verbatim', () => {
    const md = '# Title\n\n- one\n- two\n\n`code` and **bold**';
    const result = openApiToRoutejay(buildSpec({ info: { description: md } }));
    expect(result.root.docs).toBe(md);
  });

  it('matches folder docs after tag-name sanitization (spaces -> underscores)', () => {
    const spec = buildSpec({ tags: [{ name: 'Pet Store', description: 'Pet store docs.' }] });
    spec.paths = {
      '/pets': {
        get: { tags: ['Pet Store'], summary: 'List pets', responses: { 200: { description: 'OK' } } }
      }
    };
    const result = openApiToRoutejay(spec);

    const folder = findFolderByName(result.items, 'Pet_Store');
    expect(folder).toBeDefined();
    expect(folder.root.docs).toBe('Pet store docs.');
  });

  it('does not regress request-level Docs', () => {
    const result = openApiToRoutejay(buildSpec());
    const request = findRequestByName(result.items, 'List pets');
    expect(request.request.docs).toBe('Returns all pets.');
  });

  it('leaves docs unset when the spec has no info.description or tag descriptions', () => {
    const result = openApiToRoutejay(
      buildSpec({ info: { title: 'No Docs', description: undefined }, tags: [{ name: 'pets' }] })
    );
    expect(result.root.docs == null || result.root.docs === '').toBe(true);
    const petsFolder = findFolderByName(result.items, 'pets');
    expect(petsFolder.root.docs).toBeUndefined();
  });

  it('imports the spec and skips docs when info.description is not a string', () => {
    [{ en: 'A mapping, not a string' }, 42, ['a', 'b'], true].forEach((badDescription) => {
      const result = openApiToRoutejay(buildSpec({ info: { description: badDescription } }));
      expect(result.root.docs).toBe('');
      expect(findRequestByName(result.items, 'List pets')).toBeDefined();
    });
  });

  it('imports the spec and skips docs when a tag description is not a string', () => {
    const result = openApiToRoutejay(
      buildSpec({
        tags: [
          { name: 'pets', description: { en: 'A mapping, not a string' } },
          { name: 'store', description: 'Access to Petstore orders.' }
        ]
      })
    );

    expect(findFolderByName(result.items, 'pets').root.docs).toBeUndefined();
    expect(findFolderByName(result.items, 'store').root.docs).toBe('Access to Petstore orders.');
  });

  it('imports the request and skips docs when an operation description is not a string', () => {
    const spec = buildSpec();
    spec.paths['/pets'].get.description = { en: 'A mapping, not a string' };
    const result = openApiToRoutejay(spec);

    const request = findRequestByName(result.items, 'List pets');
    expect(request).toBeDefined();
    expect(request.request.docs).toBe('');
  });

  it('falls back to method and path when a non-string description is the only name source', () => {
    const spec = buildSpec();
    spec.paths['/pets'].get = {
      tags: ['pets'],
      description: { en: 'A mapping, not a string' },
      responses: { 200: { description: 'OK' } }
    };
    const result = openApiToRoutejay(spec);

    const request = findRequestByName(result.items, 'GET /pets');
    expect(request).toBeDefined();
    expect(request.request.docs).toBe('');
  });

  it('still sets collection docs under path-based grouping (no tag folders to describe)', () => {
    const result = openApiToRoutejay(buildSpec(), { groupBy: 'path' });
    expect(result.root.docs).toBe('# Pet Store API\n\nThis is the **collection-level** description.');
  });
});
