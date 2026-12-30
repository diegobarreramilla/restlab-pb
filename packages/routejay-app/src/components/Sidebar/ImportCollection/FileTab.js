import React, { useState, useRef } from 'react';
import { IconFileImport } from '@tabler/icons';
import { toastError } from 'utils/common/error';
import { isPostmanCollection } from 'utils/importers/postman-collection';
import { isInsomniaCollection } from 'utils/importers/insomnia-collection';
import { isOpenApiSpec, isSwagger2Spec } from 'utils/importers/openapi-collection';
import { isHar } from 'utils/importers/har-collection';
import { isWSDLCollection } from 'utils/importers/wsdl-collection';
import { isRoutejayCollection } from 'utils/importers/routejay-collection';
import { isOpenCollection } from 'utils/importers/opencollection';
import { parseFileText } from 'utils/importers/file-reader';
import { useTheme } from 'providers/Theme';
import { useTranslation } from 'react-i18next';

const convertFileToObject = async (file) => parseFileText(await file.text(), file);

const FileTab = ({
  setIsLoading,
  handleSubmit,
  setErrorMessage
}) => {
  const { t } = useTranslation();
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef(null);
  const { theme } = useTheme();

  const acceptedFileTypes = [
    '.json',
    '.yaml',
    '.yml',
    '.wsdl',
    '.har',
    '.zip',
    'application/json',
    'application/yaml',
    'application/x-yaml',
    'application/zip',
    'application/x-zip-compressed',
    'text/xml',
    'application/xml'
  ];

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();

    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'copy';
    }

    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const processZipFile = async (zipFile) => {
    setIsLoading(true);
    try {
      const filePath = window.ipcRenderer.getFilePath(zipFile);
      const isRoutejayZip = await window.ipcRenderer.invoke('renderer:is-routejay-collection-zip', filePath);

      if (isRoutejayZip) {
        const collectionName = zipFile.name.replace(/\.zip$/i, '');
        await handleSubmit({ rawData: { zipFilePath: filePath, collectionName }, type: 'routejay-zip' });
        return;
      }

      toastError(new Error(t('ERRORS.THE_ZIP_FILE_IS_NOT_A_VALID_ROUTEJAY')));
    } catch (err) {
      toastError(err, t('MESSAGES.IMPORT_ZIP_FAILED'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleMultipleFiles = async (fileArray) => {
    setIsLoading(true);
    try {
      const filesData = [];

      // Parse all files
      for (const file of fileArray) {
        try {
          const text = await file.text();
          const data = parseFileText(text, file);

          // Determine type for each file
          let type = null;
          if (isOpenApiSpec(data)) {
            type = 'openapi';
          } else if (isHar(data)) {
            type = 'har';
          } else if (isWSDLCollection(data)) {
            type = 'wsdl';
          } else if (isPostmanCollection(data)) {
            type = 'postman';
          } else if (isInsomniaCollection(data)) {
            type = 'insomnia';
          } else if (isOpenCollection(data)) {
            type = 'opencollection';
          } else if (isRoutejayCollection(data)) {
            type = 'routejay';
          }

          if (type) {
            filesData.push({
              file,
              data,
              type,
              filePath: window.ipcRenderer.getFilePath(file),
              rawContent: type === 'openapi' && !isSwagger2Spec(data) ? text : undefined
            });
          }
        } catch (err) {
          console.warn(`Failed to process file ${file.name}:`, err);
        }
      }

      if (filesData.length > 0) {
        // Pass raw filesData to be processed in BulkImportCollectionLocation
        handleSubmit({ filesData, type: 'multiple' });
      } else {
        throw new Error(t('ERRORS.NO_VALID_COLLECTIONS_FOUND_IN_THE_SELECTED_FILES'));
      }
    } catch (err) {
      toastError(err, t('MESSAGES.IMPORT_FILES_FAILED'));
    } finally {
      setIsLoading(false);
    }
  };

  const processFile = async (file) => {
    setIsLoading(true);
    try {
      const data = await convertFileToObject(file);

      if (!data) {
        throw new Error(t('ERRORS.FAILED_TO_PARSE_FILE_CONTENT'));
      }

      let type = null;

      if (isOpenApiSpec(data)) {
        type = 'openapi';
      } else if (isHar(data)) {
        type = 'har';
      } else if (isWSDLCollection(data)) {
        type = 'wsdl';
      } else if (isPostmanCollection(data)) {
        type = 'postman';
      } else if (isInsomniaCollection(data)) {
        type = 'insomnia';
      } else if (isOpenCollection(data)) {
        type = 'opencollection';
      } else if (isRoutejayCollection(data)) {
        type = 'routejay';
      } else {
        throw new Error(t('ERRORS.UNSUPPORTED_COLLECTION_FORMAT'));
      }

      if (type === 'openapi') {
        const filePath = window.ipcRenderer.getFilePath(file);
        const rawContent = await file.text();
        await handleSubmit({ rawData: data, type, filePath, rawContent });
      } else if (type === 'wsdl') {
        const filePath = window.ipcRenderer.getFilePath(file);
        await handleSubmit({ rawData: data, type, filePath });
      } else {
        await handleSubmit({ rawData: data, type });
      }
    } catch (err) {
      toastError(err, t('ERRORS.IMPORT_COLLECTION_FAILED'));
    } finally {
      setIsLoading(false);
    }
  };

  const processFiles = async (files) => {
    setErrorMessage('');

    const fileArray = Array.from(files);
    const zipFiles = fileArray.filter((file) => file.name.endsWith('.zip'));

    // If both ZIP and non-ZIP files are selected, show error
    if (zipFiles.length && (fileArray.length - zipFiles.length > 0)) {
      setErrorMessage(t('MESSAGES.ZIP_MIXED'));
      return;
    }

    if (zipFiles.length > 1) {
      setErrorMessage(t('MESSAGES.ZIP_SEVERAL'));
      return;
    }

    if (zipFiles.length) {
      await processZipFile(zipFiles[0]);
      return;
    }

    if (fileArray.length > 1) {
      // Process multiple non-ZIP files normally
      await handleMultipleFiles(fileArray);
    } else if (fileArray.length === 1) {
      await processFile(fileArray[0]);
    }
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await processFiles(e.dataTransfer.files);
    }
  };

  const handleBrowseFiles = () => {
    setErrorMessage('');
    fileInputRef.current.click();
  };

  const handleFileInputChange = async (e) => {
    if (e.target.files && e.target.files.length > 0) {
      await processFiles(e.target.files);
      e.target.value = '';
    }
  };

  return (
    <div className="mb-4">
      <div
        onDragEnter={handleDrag}
        onDragOver={handleDrag}
        onDragLeave={handleDrag}
        onDrop={handleDrop}
        className={`
          border-2 border-dashed rounded-lg p-6 transition-colors duration-200
          ${dragActive
      ? 'border-blue-500 bg-blue-50 dark:border-blue-400 dark:bg-blue-900/20'
      : 'border-gray-200 dark:border-gray-700'
    }
        `}
      >
        <div className="flex flex-col items-center justify-center">
          <IconFileImport
            size={28}
            className="text-gray-400 dark:text-gray-500 mb-3"
          />
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            multiple
            onChange={handleFileInputChange}
            accept={acceptedFileTypes.join(',')}
          />
          <p className="text-sm text-gray-600 dark:text-gray-300 mb-2">
            {t('SIDEBAR.DROP_FILE_S_TO_IMPORT_OR')}{' '}
            <button
              className="underline cursor-pointer"
              data-testid="choose-files-button"
              onClick={handleBrowseFiles}
              style={{ color: theme.textLink }}
            >
              {t('SIDEBAR.CHOOSE_FILE_S')}
            </button>
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-400 text-center">
            {t('SIDEBAR.SUPPORTS_ROUTEJAY_OPENCOLLECTION_POSTMAN_INSOMNIA_OPENAPI')}
          </p>
        </div>
      </div>
    </div>
  );
};

export default FileTab;
