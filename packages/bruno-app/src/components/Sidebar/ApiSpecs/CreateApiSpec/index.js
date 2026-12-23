import React, { useRef, useEffect, useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useFormik } from 'formik';
import * as Yup from 'yup';
import toast from 'react-hot-toast';
import Modal from 'components/Modal';
import Portal from 'components/Portal';
import { browseDirectory } from 'providers/ReduxStore/slices/collections/actions';
import { createApiSpecFile, openApiSpecTab } from 'providers/ReduxStore/slices/apiSpec';
import { exportApiSpec } from 'utils/exporters/openapi-spec';
import path from 'utils/common/path';
import { validateName, validateNameError } from 'utils/common/regex';
import { buildSkippedFilesMessage, buildExportWarningsMessage, buildSpecVariables } from 'utils/common/apiSpec';
import { getWorkspaceCollections } from 'utils/collections';
import { isHttpUrl } from 'utils/url/index';
import useDefaultApiSpecLocation from 'hooks/useDefaultApiSpecLocation';
import SpecLocationField from 'components/Sidebar/ApiSpecs/SpecLocationField';
import { isIpcErrorOfKind } from 'utils/common/error';
import StyledWrapper from './StyledWrapper';
import CollectionSourceFields from './CollectionSourceFields';
import UrlSourceField from './UrlSourceField';
import useApiSpecUrlSource from './useApiSpecUrlSource';
import useCollectionSource from './useCollectionSource';
import {
  apiSpecNameTakenError,
  invalidHttpUrlError,
  API_SPEC_SOURCE,
  COLLECTION_SOURCE,
  DEFAULT_API_SPEC_EXTENSION,
  isApiSpecNameTaken
} from './apiSpecSources';
import { useTranslation } from 'react-i18next';

const CreateApiSpec = ({ onClose }) => {
  const { t } = useTranslation();
  const sourceRadios = [
    { id: 'api-spec-source-blank', value: API_SPEC_SOURCE.BLANK, label: t('SIDEBAR.BLANK_SPEC') },
    { id: 'api-spec-source-collection', value: API_SPEC_SOURCE.COLLECTION, label: t('SIDEBAR.BRUNO_COLLECTION') },
    { id: 'api-spec-source-url', value: API_SPEC_SOURCE.URL, label: t('SIDEBAR.SPEC_URL') }
  ];

  const inputRef = useRef();
  const dispatch = useDispatch();
  const defaultApiSpecLocation = useDefaultApiSpecLocation();

  const apiSpecLocationEditedRef = useRef(false);
  const apiSpecNameEditedRef = useRef(false);

  const sourceMemoryRef = useRef({});

  const collections = useSelector((state) => state.collections.collections);
  const apiSpecs = useSelector((state) => state.apiSpec.apiSpecs);
  const workspaces = useSelector((state) => state.workspaces.workspaces);
  const activeWorkspaceUid = useSelector((state) => state.workspaces.activeWorkspaceUid);
  const activeWorkspace = workspaces.find((workspace) => workspace.uid === activeWorkspaceUid);

  const workspaceCollections = useMemo(() => (
    getWorkspaceCollections({ collections, workspaces, activeWorkspace })
  ), [collections, workspaces, activeWorkspace]);

  const urlSource = useApiSpecUrlSource();

  const formik = useFormik({
    initialValues: {
      importFrom: API_SPEC_SOURCE.BLANK,
      specUrl: '',
      collectionSource: COLLECTION_SOURCE.WORKSPACE,
      collectionUid: '',
      collectionLocation: '',
      environment: '',
      apiSpecName: '',
      apiSpecLocation: ''
    },
    validationSchema: Yup.object({
      importFrom: Yup.string().oneOf(Object.values(API_SPEC_SOURCE)),
      specUrl: Yup.string().when('importFrom', {
        is: API_SPEC_SOURCE.URL,
        then: Yup.string()
          .required(t('SIDEBAR.SPEC_URL_IS_REQUIRED'))
          .test('is-valid-url', invalidHttpUrlError(), (value) => isHttpUrl(String(value || '').trim())),
        otherwise: Yup.string()
      }),
      collectionSource: Yup.string().oneOf(Object.values(COLLECTION_SOURCE)),

      collectionUid: Yup.string().when(['importFrom', 'collectionSource'], {
        is: (importFrom, collectionSource) => (
          importFrom === API_SPEC_SOURCE.COLLECTION
          && collectionSource === COLLECTION_SOURCE.WORKSPACE
          && workspaceCollections.length > 0
        ),
        then: Yup.string().required(t('SIDEBAR.COLLECTION_IS_REQUIRED')),
        otherwise: Yup.string()
      }),
      collectionLocation: Yup.string().when(['importFrom', 'collectionSource'], {
        is: (importFrom, collectionSource) => (
          importFrom === API_SPEC_SOURCE.COLLECTION
          && (collectionSource === COLLECTION_SOURCE.FILESYSTEM || workspaceCollections.length === 0)
        ),
        then: Yup.string().required(t('SIDEBAR.COLLECTION_LOCATION_IS_REQUIRED')),
        otherwise: Yup.string()
      }),
      environment: Yup.string(),
      apiSpecName: Yup.string()
        .min(1, t('COMMON.MIN_1_CHARACTER'))
        .max(255, t('COMMON.MAX_255_CHARACTERS'))
        .test('is-valid-filename', function (value) {
          const isValid = validateName(value);
          return isValid ? true : this.createError({ message: validateNameError(value) });
        })
        .test('is-not-taken', apiSpecNameTakenError(), function (value) {
          return !isApiSpecNameTaken({
            apiSpecs,
            apiSpecName: value,
            apiSpecLocation: this.parent.apiSpecLocation
          });
        })
        .required(t('COMMON.NAME_IS_REQUIRED')),
      apiSpecLocation: Yup.string().min(1, t('SIDEBAR.LOCATION_IS_REQUIRED')).required(t('SIDEBAR.LOCATION_IS_REQUIRED'))
    }),
    onSubmit: async (values) => {
      let specContent = '';
      let apiSpecExtension = DEFAULT_API_SPEC_EXTENSION;

      if (values.importFrom === API_SPEC_SOURCE.URL) {
        const apiSpec = await urlSource.resolve(values.specUrl);
        if (!apiSpec) {
          return;
        }
        specContent = apiSpec.rawContent;
        apiSpecExtension = apiSpec.extension;
      }

      let exportWarnings = [];
      if (values.importFrom === API_SPEC_SOURCE.COLLECTION) {
        if (!collectionSource.collectionData?.configFile) {
          toast.error(t('SIDEBAR.COULD_NOT_LOAD_THAT_COLLECTION_PICK'));
          return;
        }

        try {
          const exported = exportCollectionAsApiSpec(values);
          specContent = exported.content;
          exportWarnings = exported.warnings;
        } catch (error) {
          console.error('Failed to build the API spec from the collection:', error);
          toast.error(t('SIDEBAR.COULD_NOT_BUILD_AN_API_SPEC'));
          return;
        }
      }

      const filename = `${values.apiSpecName}${apiSpecExtension}`;

      dispatch(createApiSpecFile(filename, values.apiSpecLocation, specContent))
        .then(() => {
          dispatch(openApiSpecTab({ pathname: path.join(values.apiSpecLocation, filename), filename }));
          toast.success(t('SIDEBAR.APISPEC_CREATED'));
          if (exportWarnings.length) {
            toast(buildExportWarningsMessage(exportWarnings), { icon: '⚠️' });
          }
          onClose();
        })
        .catch((err) => {
          if (isIpcErrorOfKind(err, 'AlreadyExists')) {
            formik.setFieldTouched('apiSpecName', true, false);
            formik.setFieldError('apiSpecName', apiSpecNameTakenError());
            return;
          }
          toast.error(err?.message || t('SIDEBAR.FAILED_TO_CREATE_THE_API_SPEC'));
        });
    }
  });

  const isWorkspaceSource = workspaceCollections.length > 0
    && formik.values.collectionSource === COLLECTION_SOURCE.WORKSPACE;

  const selectedWorkspaceCollection = workspaceCollections.find(
    (collection) => collection.uid === formik.values.collectionUid
  ) || null;

  const collectionPathname = isWorkspaceSource
    ? selectedWorkspaceCollection?.pathname || ''
    : formik.values.collectionLocation || '';

  const collectionSource = useCollectionSource({
    collectionPathname,
    fallbackName: isWorkspaceSource ? selectedWorkspaceCollection?.name : '',
    onEnvironmentsLoaded: (environmentName) => formik.setFieldValue('environment', environmentName),
    onFilesSkipped: (skipped) => toast.error(buildSkippedFilesMessage(skipped))
  });

  useEffect(() => {
    if (inputRef && inputRef.current) {
      inputRef.current.focus();
    }
  }, [inputRef]);

  useEffect(() => {
    if (!defaultApiSpecLocation || apiSpecLocationEditedRef.current) {
      return;
    }
    formik.setFieldValue('apiSpecLocation', defaultApiSpecLocation);
  }, [defaultApiSpecLocation]);

  useEffect(() => {
    if (apiSpecNameEditedRef.current) {
      return;
    }

    const derivedName = {
      [API_SPEC_SOURCE.COLLECTION]: collectionSource.derivedName,
      [API_SPEC_SOURCE.URL]: urlSource.derivedName
    }[formik.values.importFrom] || '';

    formik.setFieldValue('apiSpecName', derivedName);
  }, [
    formik.values.importFrom,
    formik.values.collectionSource,
    collectionSource.derivedName,
    urlSource.derivedName
  ]);

  const getApiSpecExtension = (importFrom) => (
    importFrom === API_SPEC_SOURCE.URL && urlSource.fetchedApiSpec?.extension
      ? urlSource.fetchedApiSpec.extension
      : DEFAULT_API_SPEC_EXTENSION
  );

  const exportCollectionAsApiSpec = (values) => {
    const { requests, envVariables, collectionVariables } = collectionSource.collectionData;

    const variables = buildSpecVariables({
      collectionVariables,
      envVariables,
      environment: values.environment
    });

    const environmentsList = Object.entries(envVariables || {}).map(([name, vars]) => ({
      name,
      variables: vars
    }));

    const exported = exportApiSpec({
      name: values.apiSpecName,
      variables,
      items: requests,
      environments: environmentsList
    });

    return { content: exported?.content || '', warnings: exported?.warnings || [] };
  };

  const getSourceMemoryKey = (importFrom, collectionSource) => (
    importFrom === API_SPEC_SOURCE.COLLECTION ? `${importFrom}:${collectionSource}` : importFrom
  );

  const switchSource = ({ importFrom, collectionSource }) => {
    const currentKey = getSourceMemoryKey(formik.values.importFrom, formik.values.collectionSource);
    const nextKey = getSourceMemoryKey(importFrom, collectionSource);
    if (nextKey === currentKey) {
      return;
    }

    sourceMemoryRef.current = {
      ...sourceMemoryRef.current,
      [currentKey]: {
        apiSpecName: formik.values.apiSpecName,
        nameEdited: apiSpecNameEditedRef.current
      }
    };

    const remembered = sourceMemoryRef.current[nextKey];
    apiSpecNameEditedRef.current = Boolean(remembered?.nameEdited);

    formik.setFieldValue('apiSpecName', remembered?.apiSpecName || '');
    formik.setFieldValue('importFrom', importFrom);
    formik.setFieldValue('collectionSource', collectionSource);

    formik.setTouched({}, false);
  };

  const handleApiSpecNameChange = (e) => {
    apiSpecNameEditedRef.current = Boolean(e.target.value.trim());
    formik.handleChange(e);
  };

  const onBrowse = () => {
    dispatch(browseDirectory())
      .then((dirPath) => {
        if (typeof dirPath === 'string') {
          apiSpecLocationEditedRef.current = true;
          formik.setFieldValue('apiSpecLocation', dirPath);
        }
      })
      .catch((error) => {
        console.error(error);
        formik.setFieldValue('apiSpecLocation', '', false);
        formik.setFieldTouched('apiSpecLocation', true, false);
        formik.setFieldError('apiSpecLocation', 'Could not open the folder picker');
      });
  };

  const browseCollection = () => {
    dispatch(browseDirectory())
      .then((dirPath) => {
        if (typeof dirPath === 'string') {
          formik.setFieldValue('collectionLocation', dirPath);
        }
      })
      .catch((error) => {
        formik.setFieldValue('collectionLocation', '');
        console.error(error);
      });
  };

  return (
    <Portal>
      <StyledWrapper>
        <Modal
          size="md"
          title={t('SIDEBAR.CREATE_API_SPEC')}
          confirmText={t('COMMON.CREATE')}
          confirmDisabled={
            urlSource.isFetching
            || (formik.values.importFrom === API_SPEC_SOURCE.COLLECTION && collectionSource.isLoading)
          }
          handleConfirm={formik.handleSubmit}
          handleCancel={onClose}
        >
          <form className="bruno-form w-[500px] max-w-full" onSubmit={formik.handleSubmit}>
            <label className="block font-semibold mb-2">{t('SIDEBAR.SOURCE')}</label>
            <div className="flex items-center gap-4">
              {sourceRadios.map(({ id, value, label }) => (
                <div key={id} className="flex items-center">
                  <input
                    id={id}
                    className="cursor-pointer"
                    type="radio"
                    name="importFrom"
                    value={value}
                    checked={formik.values.importFrom === value}
                    onChange={(e) => switchSource({ importFrom: e.target.value, collectionSource: formik.values.collectionSource })}
                  />
                  <label htmlFor={id} className="ml-1 cursor-pointer select-none">
                    {label}
                  </label>
                </div>
              ))}
            </div>

            {formik.values.importFrom === API_SPEC_SOURCE.COLLECTION ? (
              <CollectionSourceFields
                collectionUid={formik.values.collectionUid}
                collectionLocation={formik.values.collectionLocation}
                environment={formik.values.environment}
                collectionError={formik.touched.collectionUid ? formik.errors.collectionUid : ''}
                collectionLocationError={formik.touched.collectionLocation ? formik.errors.collectionLocation : ''}
                isWorkspaceSource={isWorkspaceSource}
                workspaceCollections={workspaceCollections}
                selectedWorkspaceCollection={selectedWorkspaceCollection}
                environmentNames={Object.keys(collectionSource.environments || {})}
                loadError={collectionSource.loadError}
                onSelectSource={(nextCollectionSource) => switchSource({ importFrom: formik.values.importFrom, collectionSource: nextCollectionSource })}
                onSelectCollection={(collectionUid) => formik.setFieldValue('collectionUid', collectionUid)}
                onSelectEnvironment={(environmentName) => formik.setFieldValue('environment', environmentName)}
                onBrowseCollection={browseCollection}
              />
            ) : formik.values.importFrom === API_SPEC_SOURCE.URL ? (
              <UrlSourceField
                url={formik.values.specUrl}
                validationError={formik.touched.specUrl ? formik.errors.specUrl : ''}
                onChange={formik.handleChange}
                onBlur={formik.handleBlur}
                isFetching={urlSource.isFetching}
                error={urlSource.error}
                onUrlChanged={urlSource.forget}
                onResolveUrl={urlSource.resolve}
              />
            ) : null}

            <label
              htmlFor="api-spec-name"
              className={`flex items-center font-semibold ${formik.values.importFrom === API_SPEC_SOURCE.BLANK ? 'mt-3' : 'mt-5'}`}
            >
              {t('COMMON.NAME')}
            </label>
            <div className="relative">
              <input
                id="api-spec-name"
                data-testid="api-spec-name-input"
                type="text"
                name="apiSpecName"
                ref={inputRef}
                className="block textbox mt-1 !pr-11 w-full"
                onChange={handleApiSpecNameChange}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck="false"
                value={formik.values.apiSpecName}
              />
              <div className="absolute right-2 top-0 bottom-0 h-full flex items-center api-spec-file-extension">
                {getApiSpecExtension(formik.values.importFrom)}
              </div>
            </div>
            {formik.touched.apiSpecName && formik.errors.apiSpecName ? (
              <div className="text-red-500 break-words">{formik.errors.apiSpecName}</div>
            ) : null}

            <SpecLocationField
              location={formik.values.apiSpecLocation}
              error={formik.touched.apiSpecLocation ? formik.errors.apiSpecLocation : ''}
              onBrowse={onBrowse}
            />
          </form>
        </Modal>
      </StyledWrapper>
    </Portal>
  );
};

export default CreateApiSpec;
