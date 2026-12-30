/**
 * Importing a description resolves everything it declares, so one operation of an API with a thousand schemas
 * would pay for all of them. These helpers leave in the description only what that operation can reach.
 */

// Where the parts that operations share are kept: in `components` for OpenAPI 3, at the root for Swagger 2.
const SHARED_IN_COMPONENTS = ['schemas', 'responses', 'parameters', 'requestBodies', 'headers'];
const SHARED_IN_ROOT = ['definitions', 'responses', 'parameters'];

const isObject = (value) => Boolean(value) && typeof value === 'object';

// Any text with the form of a reference counts, not only `$ref`: a discriminator names its schemas in `mapping`.
const collectReferences = (value, found = new Set()) => {
  if (typeof value === 'string') {
    if (value.startsWith('#/')) found.add(value);
  } else if (isObject(value)) {
    Object.values(value).forEach((child) => collectReferences(child, found));
  }
  return found;
};

// `#/components/schemas/User/properties/id` -> `schemas/User`, the shared part that holds it.
const partOf = (reference, root) => (reference.startsWith(root) ? reference.slice(root.length).split('/').slice(0, 2).join('/') : null);

const indexParts = (spec) => {
  const root = spec.swagger ? '#/' : '#/components/';
  const holder = (spec.swagger ? spec : spec.components) || {};
  const sections = (spec.swagger ? SHARED_IN_ROOT : SHARED_IN_COMPONENTS).filter((section) => isObject(holder[section]));
  const parts = new Map(sections.flatMap((section) => Object.entries(holder[section]).map(([name, value]) => [`${section}/${name}`, value])));

  // A schema that is only a reference to another gives it one more name, which can be the one a discriminator uses.
  const aliases = new Map();
  parts.forEach((value, id) => {
    const target = typeof value?.$ref === 'string' && partOf(value.$ref, root);
    if (target) aliases.set(target, [...(aliases.get(target) || []), id]);
  });

  const { paths, ...rest } = spec;
  const always = { ...rest, ...(rest.components && { components: { ...rest.components } }) };
  sections.forEach((section) => delete (spec.swagger ? always : always.components)[section]);
  const positions = new Map([...parts.keys()].map((id, position) => [id, position]));
  return { root, sections, parts, positions, aliases, always: collectReferences(always), linked: new Map() };
};

const indexBySpec = new WeakMap();

/** `spec` with `paths` as its only paths, and without the shared parts that nothing in them uses. */
export const withOnlyPaths = (spec, paths) => {
  if (!indexBySpec.has(spec)) indexBySpec.set(spec, indexParts(spec));
  const { root, sections, parts, positions, aliases, always, linked } = indexBySpec.get(spec);

  const used = new Set();
  const pending = [...always, ...collectReferences(paths)].map((reference) => partOf(reference, root));
  while (pending.length) {
    const id = pending.pop();
    if (used.has(id) || !parts.has(id)) continue;
    used.add(id);
    if (!linked.has(id)) {
      linked.set(id, [...[...collectReferences(parts.get(id))].map((reference) => partOf(reference, root)), ...(aliases.get(id) || [])]);
    }
    pending.push(...linked.get(id));
  }

  // In the order of the description, which decides where a schema that contains itself is cut.
  const kept = Object.fromEntries(sections.map((section) => [section, {}]));
  [...used].sort((a, b) => positions.get(a) - positions.get(b)).forEach((id) => {
    const at = id.indexOf('/');
    kept[id.slice(0, at)][id.slice(at + 1)] = parts.get(id);
  });
  return spec.swagger ? { ...spec, ...kept, paths } : { ...spec, ...(spec.components && { components: { ...spec.components, ...kept } }), paths };
};
