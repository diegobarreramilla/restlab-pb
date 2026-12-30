import { PLACEHOLDER } from 'utils/graphql/queryBuilder';

// Prettier and its GraphQL parser load the first time a query is formatted, not at startup.
let prettier = null;
let loading = null;

export const loadGraphqlFormatter = () => {
  if (!loading) {
    loading = Promise.all([import('prettier/standalone'), import('prettier/parser-graphql')]).then(([standalone, graphql]) => {
      prettier = { format: (standalone.default || standalone).format, graphql: graphql.default || graphql };
    });
  }
  return loading;
};

export const isGraphqlFormatterReady = () => prettier !== null;

/**
 * Formats a GraphQL query once `loadGraphqlFormatter` has resolved; throws when the query does not parse.
 * Empty selection sets and empty input objects are not valid GraphQL, so they are filled for prettier and
 * emptied again afterwards.
 */
export const formatGraphqlQuery = (query) => {
  const sanitized = query
    .replace(/(:\s*)\{\s*\}/g, '$1{ __empty: true }')
    .replace(/\{\s*\}/g, `{ ${PLACEHOLDER} }`);
  return prettier.format(sanitized, { parser: 'graphql', plugins: [prettier.graphql] })
    .replace(new RegExp(`^\\s*${PLACEHOLDER}\\n`, 'gm'), '')
    .replace(/\{\s*__empty:\s*true\s*\}/g, '{}');
};
