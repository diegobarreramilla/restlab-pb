import { useState } from 'react';
import toast from 'react-hot-toast';
import { buildClientSchema, buildSchema, validateSchema } from 'graphql';
import { fetchGqlSchema } from 'utils/network';
import { simpleHash, safeParseJSON } from 'utils/common';
import { setLocalStorageValue } from 'utils/common/localStorage';
import { useTranslation } from 'react-i18next';

const buildAndValidateSchema = (data) => {
  let schema;
  if (typeof data === 'object') {
    schema = buildClientSchema(data);
  } else {
    schema = buildSchema(data);
  }

  // Validate the schema to catch issues like empty object types
  // The GraphQL spec requires object types to have at least one field
  const validationErrors = validateSchema(schema);
  if (validationErrors.length > 0) {
    const errorMessages = validationErrors.map((e) => e.message).join('; ');
    console.warn('GraphQL schema has validation issues:', errorMessages);
  }

  return { schema, validationErrors };
};

const schemaHashPrefix = 'routejay.graphqlSchema';

const useGraphqlSchema = (endpoint, environment, request, collection) => {
  const { t } = useTranslation();
  const { ipcRenderer } = window;
  const localStorageKey = `${schemaHashPrefix}.${simpleHash(endpoint)}`;
  const [error, setError] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [schemaSource, setSchemaSource] = useState('');
  const [schema, setSchema] = useState(() => {
    try {
      const saved = localStorage.getItem(localStorageKey);
      if (!saved) {
        return null;
      }
      let parsedData = safeParseJSON(saved);
      const { schema } = buildAndValidateSchema(parsedData);
      return schema;
    } catch (err) {
      localStorage.removeItem(localStorageKey);
      console.warn('Failed to load cached GraphQL schema:', err.message);
      return null;
    }
  });

  const loadSchemaFromIntrospection = async () => {
    const response = await fetchGqlSchema(endpoint, environment, request, collection);
    if (!response) {
      throw new Error(t('ERRORS.INTROSPECTION_QUERY_FAILED'));
    }
    if (response.status !== 200) {
      throw new Error(response.statusText);
    }
    const data = response.data?.data;
    if (!data) {
      throw new Error(t('ERRORS.NO_DATA_RETURNED_FROM_INTROSPECTION_QUERY'));
    }
    setSchemaSource('introspection');
    return data;
  };

  const loadSchemaFromFile = async () => {
    const schemaContent = await ipcRenderer.invoke('renderer:load-gql-schema-file');
    if (!schemaContent) {
      setIsLoading(false);
      return;
    }
    setSchemaSource('file');
    return schemaContent?.data || schemaContent;
  };

  const loadSchema = async (schemaSource) => {
    if (isLoading) {
      return;
    }

    setIsLoading(true);

    try {
      let data;
      if (schemaSource === 'file') {
        data = await loadSchemaFromFile();
      } else {
        // fallback to introspection if source is unknown
        data = await loadSchemaFromIntrospection();
      }
      if (data) {
        const { schema, validationErrors } = buildAndValidateSchema(data);
        setSchema(schema);
        setLocalStorageValue(localStorageKey, JSON.stringify(data));

        if (validationErrors.length > 0) {
          const errorMessages = validationErrors.map((e) => e.message).join('; ');
          toast(t('REQUEST_PANE.SCHEMA_VALIDATION_ISSUES', { errorMessages }), {
            icon: '⚠️',
            duration: 5000
          });
        } else {
          toast.success(t('REQUEST_PANE.GRAPHQL_SCHEMA_LOADED_SUCCESSFULLY'));
        }
      }
    } catch (err) {
      setError(err);
      console.error(err);
      toast.error(t('REQUEST_PANE.ERROR_OCCURRED_WHILE_LOADING_GRAPHQL_SCHEMA', { message: err.message }));
    }

    setIsLoading(false);
  };

  return {
    isLoading,
    schema,
    schemaSource,
    loadSchema,
    error
  };
};

export default useGraphqlSchema;
