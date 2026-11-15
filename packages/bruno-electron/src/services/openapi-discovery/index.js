const jsyaml = require('js-yaml');

/**
 * Looks for the OpenAPI description a server publishes about itself, at the addresses the common
 * frameworks use. It runs only when the user asks for it from the URL bar, for the server they typed.
 */

// In the order they are tried; the first that holds a description wins.
const CANDIDATE_PATHS = [
  '/openapi.json', // FastAPI and many others
  '/v3/api-docs', // Spring (springdoc)
  '/swagger/v1/swagger.json', // ASP.NET (Swashbuckle)
  '/openapi/v1.json', // ASP.NET (Microsoft.AspNetCore.OpenApi)
  '/swagger.json',
  '/api-json', // NestJS, docs mounted at /api
  '/docs-json', // NestJS, docs mounted at /docs
  '/swagger/doc.json', // Go (swag)
  '/api/schema/', // Django REST (drf-spectacular)
  '/api/openapi.json',
  '/openapi.yaml',
  '/v2/api-docs', // Spring (springfox)
  '/api-docs'
];

const parseDescription = (body) => {
  if (typeof body !== 'string' || !body.trim() || body.trimStart().startsWith('<')) return null;
  let parsed;
  try {
    parsed = JSON.parse(body);
  } catch (error) {
    try {
      parsed = jsyaml.load(body);
    } catch (yamlError) {
      return null;
    }
  }
  const isDescription = parsed && typeof parsed === 'object' && (parsed.openapi || parsed.swagger) && parsed.paths && typeof parsed.paths === 'object';
  return isDescription ? parsed : null;
};

const originOf = (baseUrl) => {
  try {
    const parsed = new URL(baseUrl);
    return ['http:', 'https:'].includes(parsed.protocol) ? parsed.origin : null;
  } catch (error) {
    return null;
  }
};

/**
 * `fetchText(url)` resolves to `{ status, body }`, or rejects when the server gave no answer at all, which
 * ends the search: a server that is down is not asked eleven more times.
 */
const discoverDescription = async ({ baseUrl, fetchText }) => {
  const origin = originOf(baseUrl);
  if (!origin) return { error: 'invalid-url' };

  for (const candidate of CANDIDATE_PATHS) {
    const url = `${origin}${candidate}`;
    let answer;
    try {
      answer = await fetchText(url);
    } catch (error) {
      return { error: 'unreachable' };
    }
    if (answer?.status !== 200) continue;
    const spec = parseDescription(answer.body);
    if (spec) return { spec, url };
  }
  return { error: 'not-found' };
};

module.exports = { discoverDescription, parseDescription, CANDIDATE_PATHS };
