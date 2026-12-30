import React, { useRef, useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useFormik } from 'formik';
import * as Yup from 'yup';
import get from 'lodash/get';
import { DEFAULT_AUTH_PLACEMENT, DEFAULT_REQUEST_NAME_SOURCE } from '@routejay/common';
import path from 'utils/common/path';
import { browseDirectory } from 'providers/ReduxStore/slices/collections/actions';
import { postmanToRoutejay } from 'utils/importers/postman-collection';
import { convertInsomniaToRoutejayWithReport } from 'utils/importers/insomnia-collection';
import { convertOpenapiToRoutejayWithReport, isSwagger2Spec, buildOpenApiSyncRoutejayConfig } from 'utils/importers/openapi-collection';
import { processRoutejayCollection } from 'utils/importers/routejay-collection';
import { processOpenCollection } from 'utils/importers/opencollection';
import { convertHarToRoutejayWithReport, getHarCollectionName } from 'utils/importers/har-collection';
import { convertWsdlToRoutejay } from 'utils/importers/wsdl-collection';
import { toastError } from 'utils/common/error';
import { addLog } from 'providers/ReduxStore/slices/logs';
import Portal from 'components/Portal';
import Modal from 'components/Modal';
import Help from 'components/Help';
import ToggleSwitch from 'components/ToggleSwitch';
import ImportSettingRow from 'components/Sidebar/ImportSettings/ImportSettingRow';
import FolderArrangementOption from 'components/Sidebar/ImportSettings/FolderArrangementOption';
import CheckForSpecUpdatesOption from 'components/Sidebar/ImportSettings/CheckForSpecUpdatesOption';
import ImportAdvancedSection from 'components/Sidebar/ImportSettings/ImportAdvancedSection';
import AuthPlacementOption from 'components/Sidebar/ImportSettings/AuthPlacementOption';
import RequestNameSourceOption from 'components/Sidebar/ImportSettings/RequestNameSourceOption';
import ImportOptionsMenu from 'components/Sidebar/ImportSettings/ImportOptionsMenu';
import { showImportIssuesToast } from 'components/Toast/ImportIssuesToast';
import { DEFAULT_COLLECTION_FORMAT } from 'utils/common/constants';
import { APP_NAME } from 'utils/branding';
import { useTranslation } from 'react-i18next';
import i18n from 'src/i18n';

// Extract collection name from raw data
const getCollectionName = (format, rawData) => {
  if (!rawData) return 'Collection';

  switch (format) {
    case 'openapi':
      return rawData.info?.title || 'OpenAPI Collection';
    case 'postman':
      return rawData.info?.name || rawData.collection?.info?.name || rawData.name || 'Postman Collection';
    case 'insomnia':
      // For Insomnia v4 format, name is in the workspace resource
      if (rawData.resources && Array.isArray(rawData.resources)) {
        const workspace = rawData.resources.find((r) => r._type === 'workspace');
        if (workspace?.name) {
          return workspace.name;
        }
      }
      // Fallback to root name property
      return rawData.name || 'Insomnia Collection';
    case 'routejay':
      return rawData.name || 'Routejay Collection';
    case 'opencollection':
      return rawData.info?.name || 'OpenCollection';
    case 'wsdl':
      return 'WSDL Collection';
    case 'har':
      return getHarCollectionName(rawData) || 'HAR';
    case 'routejay-zip':
      return rawData.collectionName || 'Routejay Collection';
    default:
      return 'Collection';
  }
};

const pickImportReport = ({ totalItems, importedItems, importedBreakdown }) => ({ totalItems, importedItems, importedBreakdown });

// Convert raw data to Routejay collection format
// Returns { collection, issues, report } where issues tracks items that were skipped or degraded
// and report ({ totalItems, importedItems, importedBreakdown }) is set for Postman, Insomnia and OpenAPI
const convertCollection = async (format, rawData, { groupingType, collectionFormat, authPlacement, requestNameSource, preserveScripts, filePath, sourceUrl } = {}) => {
  try {
    let collection;
    let issues = [];
    let report = null;

    switch (format) {
      case 'openapi': {
        const result = convertOpenapiToRoutejayWithReport(rawData, { groupBy: groupingType, collectionFormat, authPlacement, requestNameSource, sourceUrl });
        collection = result.collection;
        issues = result.issues || [];
        report = pickImportReport(result);
        break;
      }
      case 'wsdl':
        collection = await convertWsdlToRoutejay(rawData, filePath);
        break;
      case 'postman': {
        const result = await postmanToRoutejay(rawData, { preserveScripts });
        collection = result.collection;
        issues = result.issues || [];
        report = pickImportReport(result);
        break;
      }
      case 'har': {
        const result = convertHarToRoutejayWithReport(rawData);
        collection = result.collection;
        issues = result.issues;
        report = pickImportReport(result);
        break;
      }
      case 'insomnia': {
        const result = convertInsomniaToRoutejayWithReport(rawData);
        collection = result.collection;
        issues = result.issues || [];
        report = pickImportReport(result);
        break;
      }
      case 'routejay':
        collection = await processRoutejayCollection(rawData);
        break;
      case 'opencollection':
        collection = await processOpenCollection(rawData);
        break;
      case 'routejay-zip':
        // ZIP doesn't need conversion
        collection = rawData;
        break;
      default:
        throw new Error(i18n.t('ERRORS.UNKNOWN_COLLECTION_FORMAT'));
    }

    return { collection, issues, report };
  } catch (err) {
    console.error('Conversion error:', err);
    toastError(err, i18n.t('MESSAGES.CONVERT_COLLECTION_FAILED'));
    throw err;
  }
};

const ImportCollectionLocation = ({ onClose, handleSubmit, rawData, format, sourceUrl, filePath, rawContent }) => {
  const { t } = useTranslation();
  const inputRef = useRef();
  const dispatch = useDispatch();
  const [groupingType, setGroupingType] = useState('tags');
  const [collectionFormat, setCollectionFormat] = useState(DEFAULT_COLLECTION_FORMAT);
  const [showFileFormat, setShowFileFormat] = useState(false);
  const [enableCheckForSpecUpdates, setEnableCheckForSpecUpdates] = useState(false);
  const [authPlacement, setAuthPlacement] = useState(DEFAULT_AUTH_PLACEMENT);
  const [requestNameSource, setRequestNameSource] = useState(DEFAULT_REQUEST_NAME_SOURCE);
  const [preserveScripts, setPreserveScripts] = useState(false);
  const isOpenApi = format === 'openapi';
  const isPostman = format === 'postman';
  const isZipImport = format === 'routejay-zip';
  const isOpenApiFromUrl = isOpenApi && !!sourceUrl && !filePath;
  const isOpenApiFromFile = isOpenApi && !!filePath && !sourceUrl;
  const isSwagger2 = isOpenApi && isSwagger2Spec(rawData);
  const showCheckForSpecUpdatesOption = isOpenApiFromUrl || isOpenApiFromFile;

  const { workspaces, activeWorkspaceUid } = useSelector((state) => state.workspaces);
  const preferences = useSelector((state) => state.app.preferences);
  const activeWorkspace = workspaces.find((w) => w.uid === activeWorkspaceUid);
  const isDefaultWorkspace = !activeWorkspace || activeWorkspace.type === 'default';

  const defaultLocation = isDefaultWorkspace
    ? get(preferences, 'general.defaultLocation', '')
    : (activeWorkspace?.pathname ? path.join(activeWorkspace.pathname, 'collections') : '');

  const collectionName = getCollectionName(format, rawData);

  const formik = useFormik({
    enableReinitialize: true,
    initialValues: {
      collectionLocation: defaultLocation
    },
    validationSchema: Yup.object({
      collectionLocation: Yup.string()
        .min(1, t('COMMON.MIN_1_CHARACTER_LOWER'))
        .max(500, t('SIDEBAR.MUST_BE_500_CHARACTERS_OR_LESS'))
        .required(t('COMMON.LOCATION_IS_REQUIRED'))
    }),
    onSubmit: async (values) => {
      const { collection: convertedCollection, issues, report } = await convertCollection(format, rawData, { groupingType, collectionFormat, authPlacement, requestNameSource, preserveScripts, filePath, sourceUrl });
      const options = { format: collectionFormat };

      if (showCheckForSpecUpdatesOption && enableCheckForSpecUpdates) {
        const syncSourceUrl = sourceUrl || filePath; // URL or absolute path (backend converts to relative)
        convertedCollection.routejayConfig = buildOpenApiSyncRoutejayConfig(convertedCollection, { sourceUrl: syncSourceUrl, groupBy: groupingType, authPlacement, requestNameSource });
        options.rawOpenAPISpecs = { [convertedCollection.uid]: rawContent || rawData };
      }

      handleSubmit(convertedCollection, values.collectionLocation, options);

      if (issues && issues.length > 0) {
        // Show toast with copy/report actions
        showImportIssuesToast(issues, report && { ...report, collectionName, format });

        // Log each issue to Routejay's internal console
        const skipped = issues.filter((i) => i.severity === 'error').length;
        const warnings = issues.filter((i) => i.severity === 'warning').length;
        const parts = [];
        if (skipped > 0) parts.push(`skipped ${skipped} item(s)`);
        if (warnings > 0) parts.push(`${warnings} warning(s)`);
        const timestamp = new Date().toISOString();
        dispatch(addLog({ type: 'warn', args: [`Import: ${collectionName} — ${parts.join(', ')}`], timestamp }));
        issues.forEach((issue) => {
          const logType = issue.severity === 'error' ? 'error' : 'warn';
          const logArgs = [`[${issue.path}] ${issue.message}`];
          if (issue.sourceItem) logArgs.push(issue.sourceItem);
          dispatch(addLog({ type: logType, args: logArgs, timestamp }));
        });
      }
    }
  });

  const browse = () => {
    dispatch(browseDirectory())
      .then((dirPath) => {
        if (typeof dirPath === 'string' && dirPath.length > 0) {
          formik.setFieldValue('collectionLocation', dirPath);
        }
      })
      .catch((error) => {
        formik.setFieldValue('collectionLocation', '');
        console.error(error);
      });
  };

  useEffect(() => {
    if (inputRef && inputRef.current) {
      inputRef.current.focus();
    }
  }, [inputRef]);

  const onSubmit = async () => {
    if (isZipImport) {
      const errors = await formik.validateForm();
      if (Object.keys(errors).length > 0) {
        formik.setTouched({ collectionLocation: true });
        return;
      }
      const collectionLocation = formik.values.collectionLocation;
      handleSubmit(rawData, collectionLocation, { format: collectionFormat, isZipImport: true });
    } else {
      formik.handleSubmit();
    }
  };

  return (
    <Portal>
      <Modal
        size="md"
        title={t('COMMON.IMPORT_COLLECTION')}
        confirmText={t('SIDEBAR.IMPORT')}
        handleConfirm={onSubmit}
        handleCancel={onClose}
        dataTestId="import-collection-location-modal"
        footerLeft={
          !isZipImport ? (
            <ImportOptionsMenu showFileFormat={showFileFormat} onToggleFileFormat={() => setShowFileFormat(!showFileFormat)} />
          ) : null
        }
      >
        <form className="routejay-form" onSubmit={(e) => e.preventDefault()}>
          <div>
            <label htmlFor="collectionName" className="block font-medium">
              {t('COMMON.NAME')}
            </label>
            <div className="mt-2">{collectionName}</div>

            <>
              <label htmlFor="collectionLocation" className="font-medium mt-4 flex items-center">
                {t('COMMON.LOCATION')}
                <Help>
                  <p>{APP_NAME} {' '}{t('SIDEBAR.STORES_YOUR_COLLECTIONS_ON_YOUR_COMPUTER')}</p>
                  <p className="mt-2">{t('SIDEBAR.CHOOSE_THE_LOCATION_WHERE_YOU_WANT')}</p>
                </Help>
              </label>
              <input
                id="collection-location"
                type="text"
                name="collectionLocation"
                className="block textbox mt-2 w-full cursor-pointer"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck="false"
                value={formik.values.collectionLocation || ''}
                onClick={browse}
                onChange={(e) => {
                  formik.setFieldValue('collectionLocation', e.target.value);
                }}
              />
            </>
            {formik.touched.collectionLocation && formik.errors.collectionLocation ? (
              <div className="text-red-500">{formik.errors.collectionLocation}</div>
            ) : null}

            <div className="mt-1">
              <span
                data-testid="import-collection-browse-link"
                className="text-link cursor-pointer hover:underline"
                onClick={browse}
              >
                {t('COMMON.BROWSE')}
              </span>
            </div>

            {showFileFormat && !isZipImport && (
              <div className="mt-4">
                <label htmlFor="format" className="flex items-center font-medium">
                  {t('SIDEBAR.FILE_FORMAT')}
                  <Help width="300">
                    <p>{t('SIDEBAR.CHOOSE_THE_FILE_FORMAT_FOR_STORING')}</p>
                    <p className="mt-2">
                      <strong>{t('SIDEBAR.OPENCOLLECTION_YAML')}</strong> {' '}{t('SIDEBAR.INDUSTRY_STANDARD_YAML_FORMAT_YML_FILES')}
                    </p>
                    <p className="mt-1">
                      <strong>BRU:</strong> {' '}{t('SIDEBAR.ROUTEJAY_S_NATIVE_FILE_FORMAT_BRU')}
                    </p>
                  </Help>
                </label>
                <select
                  id="format"
                  name="format"
                  className="block textbox mt-2 w-full"
                  value={collectionFormat}
                  onChange={(e) => setCollectionFormat(e.target.value)}
                >
                  <option value="yml">{t('SIDEBAR.OPENCOLLECTION_YAML_2')}</option>
                  <option value="bru">{t('SIDEBAR.BRU_FORMAT_BRU')}</option>
                </select>
              </div>
            )}
          </div>

          {isOpenApi && <FolderArrangementOption className="mt-4" value={groupingType} onChange={setGroupingType} />}
          {showCheckForSpecUpdatesOption && (
            <CheckForSpecUpdatesOption
              className="mt-4"
              checked={!isSwagger2 && enableCheckForSpecUpdates}
              onChange={setEnableCheckForSpecUpdates}
              disabled={isSwagger2}
              showSwagger2Note={isSwagger2}
              testId="check-for-spec-updates-toggle"
            />
          )}
          {isOpenApi && (
            <ImportAdvancedSection>
              <RequestNameSourceOption value={requestNameSource} onChange={setRequestNameSource} />
              <AuthPlacementOption value={authPlacement} onChange={setAuthPlacement} />
            </ImportAdvancedSection>
          )}
          {isPostman && (
            <ImportAdvancedSection>
              <ImportSettingRow label={t('SIDEBAR.PRESERVE_SCRIPTS')} description={t('SIDEBAR.IMPORT_POSTMAN_SCRIPTS_WITHOUT_TRANSLATING_THEM')} isSwitch>
                <ToggleSwitch
                  isOn={preserveScripts}
                  handleToggle={() => setPreserveScripts(!preserveScripts)}
                  size="2xs"
                  data-testid="preserve-scripts-toggle"
                />
              </ImportSettingRow>
            </ImportAdvancedSection>
          )}
        </form>
      </Modal>
    </Portal>
  );
};

export default ImportCollectionLocation;
