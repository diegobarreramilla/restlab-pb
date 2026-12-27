import { insideBrackets, lineAt, joinPaths, withoutComments } from './shared';

/**
 * ASP.NET Core: controllers (`[Route("api/[controller]")]` on the class, `[HttpGet("{id}")]` on its
 * actions), minimal APIs (`app.MapGet("/x", ...)`, with the prefixes of `MapGroup`) and the endpoint classes of
 * the CleanArchitecture template (`group.MapPut(UpdateItem, "{id}")`, under a prefix taken from the class).
 */

const VERBS = { HttpGet: 'get', HttpPost: 'post', HttpPut: 'put', HttpPatch: 'patch', HttpDelete: 'delete', HttpHead: 'head', HttpOptions: 'options' };
const MAP_VERBS = { MapGet: 'get', MapPost: 'post', MapPut: 'put', MapPatch: 'patch', MapDelete: 'delete' };

// `{id:int}`, `{id?}`, `{id=5}`, `{*rest}` -> `{id}`, `{rest}`
const toOpenApiPath = (path) => path.replace(/\{\*{0,2}(\w+)[^}]*\}/g, '{$1}');

const fillTokens = (template, { controller, action }) =>
  template.replace(/\[controller\]/gi, controller).replace(/\[action\]/gi, action || '');

// A template starting with `/` or `~/` ignores the route of the class.
const combine = (classTemplate, template) => (/^~?\//.test(template) ? template.replace(/^~/, '') : joinPaths(classTemplate, template));

const readControllerRoutes = (file, content, routes) => {
  const classes = [...content.matchAll(/\bclass\s+(\w+)/g)].map((match) => ({ index: match.index, name: match[1] }));
  const attributes = [...content.matchAll(/\[\s*(Route|HttpGet|HttpPost|HttpPut|HttpPatch|HttpDelete|HttpHead|HttpOptions)\s*(?:\(\s*(?:"([^"]*)")?[^)\]]*\))?\s*\]/g)]
    .map((match) => ({ kind: match[1], template: match[2] ?? '', index: match.index, end: match.index + match[0].length }));

  const classRoutes = new Map();
  for (const attribute of attributes) {
    if (attribute.kind !== 'Route') continue;
    const nextClass = classes.find((candidate) => candidate.index > attribute.end);
    if (!nextClass) continue;
    const between = content.slice(attribute.end, nextClass.index).replace(/\[[^\]]*\]/g, '');
    if (/^[\s\w]*$/.test(between)) {
      classRoutes.set(nextClass.index, attribute.template);
      attribute.isClassLevel = true;
    }
  }

  // Braces inside an attribute (`"{id}"`) are not the braces that separate one action from the next.
  let structure = content;
  for (const attribute of attributes) {
    structure = structure.slice(0, attribute.index) + ' '.repeat(attribute.end - attribute.index) + structure.slice(attribute.end);
  }

  // The attributes of one action stand together before its signature.
  const signature = /\b(?:public|internal)\s+(?:(?:async|virtual|override|static|new)\s+)*[\w<>[\],.?\s]+?\s+(\w+)\s*\(/g;
  for (const match of content.matchAll(signature)) {
    const owner = [...classes].reverse().find((candidate) => candidate.index < match.index);
    if (!owner) continue;
    const before = structure.slice(0, match.index);
    const blockStart = Math.max(before.lastIndexOf('}'), before.lastIndexOf(';'), before.lastIndexOf('{'));
    const own = attributes.filter((attribute) => !attribute.isClassLevel && attribute.index > blockStart && attribute.end <= match.index);
    const verbs = own.filter((attribute) => VERBS[attribute.kind]);
    if (!verbs.length) continue;

    const tokens = { controller: owner.name.replace(/Controller$/, ''), action: match[1] };
    const classTemplate = fillTokens(classRoutes.get(owner.index) || '', tokens);
    const methodRoute = own.find((attribute) => attribute.kind === 'Route')?.template || '';

    for (const verb of verbs) {
      const template = fillTokens(verb.template || methodRoute, tokens);
      routes.push({ method: VERBS[verb.kind], path: toOpenApiPath(combine(classTemplate, template)), file: file.path, line: lineAt(content, verb.index), name: match[1] });
    }
  }
};

// `class TodoItems : IEndpointGroup` serves its routes under `/api/TodoItems`, unless it names another prefix.
// Earlier versions of the template call it `EndpointGroupBase`, and name only the last part.
const readEndpointClasses = (content, namedPrefix) =>
  [...content.matchAll(/\bclass\s+(\w+)[^{;]*:[^{;]*\b(?:IEndpointGroup|EndpointGroupBase)\b[^{;]*\{/g)].flatMap((match) => {
    const open = match.index + match[0].length - 1;
    const body = insideBrackets(content, open);
    if (!body) return [];
    const [, property, value] = body.text.match(/\b(RoutePrefix|GroupName)\s*(?:=>|\{\s*get;\s*\}\s*=)\s*"([^"]*)"/) || [];
    return [{ start: open, end: body.end, prefix: property === 'RoutePrefix' ? value : joinPaths(namedPrefix, value || match[1]) }];
  });

const readMinimalApiRoutes = (file, content, routes, namedPrefix) => {
  // name of a route group -> who it was made from and the prefix it adds
  const groups = new Map();
  for (const match of content.matchAll(/\b(?:var|RouteGroupBuilder)\s+(\w+)\s*=\s*(\w+)\s*\.MapGroup\(\s*"([^"]*)"/g)) {
    groups.set(match[1], { parent: match[2], prefix: match[3] });
  }
  const prefixOf = (name, depth = 0) => {
    const group = groups.get(name);
    return group && depth < 8 ? joinPaths(prefixOf(group.parent, depth + 1), group.prefix) : '';
  };

  const endpointClasses = readEndpointClasses(content, namedPrefix);
  const add = (match, verb, receiver, template, name) => {
    const owner = endpointClasses.find(({ start, end }) => match.index > start && match.index < end);
    const path = joinPaths(owner?.prefix, prefixOf(receiver), template);
    routes.push({ method: MAP_VERBS[verb], path: toOpenApiPath(path), file: file.path, line: lineAt(content, match.index), ...(name ? { name } : {}) });
  };

  for (const match of content.matchAll(/\b(\w+)\s*\.(MapGet|MapPost|MapPut|MapPatch|MapDelete)\(\s*"([^"]*)"/g)) {
    add(match, match[2], match[1], match[3]);
  }
  if (!endpointClasses.length) return;
  // The calls may be chained, so what stands before the dot is not always a name.
  for (const match of content.matchAll(/(\w*)\s*\.(MapGet|MapPost|MapPut|MapPatch|MapDelete)\(\s*([A-Za-z_]\w*)\s*(?:,\s*"([^"]*)"\s*)?\)/g)) {
    add(match, match[2], match[1], match[4], match[3]);
  }
};

const readAspNetRoutes = (files) => {
  const routes = [];
  const sources = files.filter((file) => file.path.endsWith('.cs'));
  const [, namedPrefix = '/api/'] = sources.map(({ content }) => content.match(/\$"([^"{}]*)\{groupName\}"/)).find(Boolean) || [];
  for (const file of sources) {
    if (!/\bHttp(Get|Post|Put|Patch|Delete|Head|Options)\b|\.Map(Get|Post|Put|Patch|Delete)\(/.test(file.content)) continue;
    const content = withoutComments(file.content);
    if (/\[\s*Http(Get|Post|Put|Patch|Delete|Head|Options)\b/.test(content)) readControllerRoutes(file, content, routes);
    if (/\.Map(Get|Post|Put|Patch|Delete)\(/.test(content)) readMinimalApiRoutes(file, content, routes, namedPrefix);
  }
  return routes;
};

export { readAspNetRoutes };
