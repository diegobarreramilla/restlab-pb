import React, { useRef, useEffect, useState, forwardRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useFormik } from 'formik';
import * as Yup from 'yup';
import path from 'utils/common/path';
import { browseDirectory, createCollection } from 'providers/ReduxStore/slices/collections/actions';
import toast from 'react-hot-toast';
import Portal from 'components/Portal';
import Modal from 'components/Modal';
import { sanitizeName, validateName, validateNameError } from 'utils/common/regex';
import PathDisplay from 'components/PathDisplay/index';
import { IconArrowBackUp, IconEdit, IconCaretDown } from '@tabler/icons';
import Help from 'components/Help';
import Dropdown from 'components/Dropdown';
import { multiLineMsg } from 'utils/common';
import { formatIpcError } from 'utils/common/error';
import { DEFAULT_COLLECTION_FORMAT } from 'utils/common/constants';
import StyledWrapper from './StyledWrapper';
import get from 'lodash/get';
import Button from 'ui/Button';
import { APP_NAME } from 'utils/branding';
import { useTranslation } from 'react-i18next';
import { describeProjectRead, linkProject } from 'hooks/useProjectRoutes';

const CreateCollection = ({ onClose }) => {
  const { t } = useTranslation();
  const inputRef = useRef();
  const dispatch = useDispatch();
  const [projectPath, setProjectPath] = useState('');
  const isNameEdited = useRef(false);
  const workspaces = useSelector((state) => state.workspaces?.workspaces || []);
  const workspaceUid = useSelector((state) => state.workspaces?.activeWorkspaceUid);
  const [isEditing, toggleEditing] = useState(false);
  const [showAdvancedOptions, setShowAdvancedOptions] = useState(false);
  const preferences = useSelector((state) => state.app.preferences);

  const dropdownTippyRef = useRef();
  const onDropdownCreate = (ref) => (dropdownTippyRef.current = ref);
  const activeWorkspace = workspaces.find((w) => w.uid === workspaceUid);
  const isDefaultWorkspace = activeWorkspace?.type === 'default';

  const defaultLocation = isDefaultWorkspace ? get(preferences, 'general.defaultLocation', '') : (activeWorkspace?.pathname ? path.join(activeWorkspace.pathname, 'collections') : '');

  const formik = useFormik({
    enableReinitialize: true,
    initialValues: {
      collectionName: '',
      collectionFolderName: '',
      collectionLocation: defaultLocation || '',
      format: DEFAULT_COLLECTION_FORMAT
    },
    validationSchema: Yup.object({
      collectionName: Yup.string()
        .trim()
        .min(1, t('SIDEBAR.COLLECTION_NAME_CAN_T_BE_EMPTY'))
        .max(255, t('COMMON.MAX_255_CHARACTERS'))
        .required(t('SIDEBAR.COLLECTION_NAME_IS_REQUIRED_2')),
      collectionFolderName: Yup.string()
        .min(1, t('COMMON.MIN_1_CHARACTER'))
        .max(255, t('COMMON.MAX_255_CHARACTERS'))
        .test('is-valid-collection-name', function (value) {
          const isValid = validateName(value);
          return isValid ? true : this.createError({ message: validateNameError(value) });
        })
        .required(t('COMMON.FOLDER_NAME_IS_REQUIRED')),
      collectionLocation: Yup.string().min(1, t('COMMON.LOCATION_IS_REQUIRED')).required(t('COMMON.LOCATION_IS_REQUIRED')),
      format: Yup.string().oneOf(['bru', 'yml'], t('SIDEBAR.INVALID_FORMAT')).required(t('SIDEBAR.FORMAT_IS_REQUIRED'))
    }),
    onSubmit: async (values) => {
      try {
        const created = await dispatch(createCollection(values.collectionName.trim(),
          values.collectionFolderName,
          values.collectionLocation,
          { format: values.format }));

        onClose();
        if (projectPath && created?.pathname) {
          // The collection exists either way; only the link is reported if it fails.
          linkProject(created.pathname, projectPath)
            .then((answer) => toast(describeProjectRead(answer)))
            .catch(() => toast.error(t('PROJECT_ROUTES.LINK_FAILED')));
        }
      } catch (e) {
        toast.error(multiLineMsg(t('MESSAGES.CREATE_COLLECTION_FAILED'), formatIpcError(e)));
      }
    }
  });

  // Both folder fields: a chosen folder replaces the value, a failed picker empties it.
  const pickFolder = (setFolder) => {
    dispatch(browseDirectory())
      .then((dirPath) => {
        if (typeof dirPath === 'string') {
          setFolder(dirPath);
        }
      })
      .catch(() => setFolder(''));
  };
  const browse = () => pickFolder((dirPath) => formik.setFieldValue('collectionLocation', dirPath));
  const browseProject = () => pickFolder(setProjectPath);

  // The dialog offers the first free «Untitled Collection» in the location; a name typed (or cleared) meanwhile
  // is kept. The free name depends on the disk when the dialog opens, so it is fetched then, not by the opener.
  useEffect(() => {
    if (!defaultLocation || !window.ipcRenderer) return;
    let isCurrent = true;
    let selectTimer;
    window.ipcRenderer.invoke('renderer:find-unique-folder-name', t('REQUEST_TABS.UNTITLED_COLLECTION'), defaultLocation)
      .then((name) => {
        if (!isCurrent || isNameEdited.current || typeof name !== 'string') return;
        formik.setValues((values) => ({ ...values, collectionName: name, collectionFolderName: sanitizeName(name) }));
        selectTimer = setTimeout(() => inputRef.current?.select(), 0);
      })
      .catch(() => {});
    return () => {
      isCurrent = false;
      clearTimeout(selectTimer);
    };
    // Asked once, when the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (inputRef && inputRef.current) {
        inputRef.current.focus();
        inputRef.current.select();
      }
    }, 50);
    return () => clearTimeout(timer);
  }, [inputRef]);

  const AdvancedOptions = forwardRef((props, ref) => {
    return (
      <div ref={ref} className="flex mr-2 text-link cursor-pointer items-center">
        <button
          className="btn-advanced"
          type="button"
        >
          {t('SIDEBAR.OPTIONS')}
        </button>
        <IconCaretDown className="caret ml-1" size={14} strokeWidth={2} />
      </div>
    );
  });

  return (
    <Portal>
      <StyledWrapper>
        <Modal size="md" title={t('COMMON.CREATE_COLLECTION')} hideFooter={true} handleCancel={onClose}>
          <form className="routejay-form" onSubmit={formik.handleSubmit}>
            <div>
              <label htmlFor="collection-name" className="flex items-center font-medium">
                {t('COMMON.NAME')}
              </label>
              <input
                id="collection-name"
                type="text"
                name="collectionName"
                ref={inputRef}
                className="block textbox mt-2 w-full"
                onChange={(e) => {
                  isNameEdited.current = true;
                  const collectionName = e.target.value;
                  if (!isEditing) {
                    formik.setValues((values) => ({
                      ...values,
                      collectionName,
                      collectionFolderName: sanitizeName(collectionName)
                    }));
                    return;
                  }

                  formik.handleChange(e);
                }}
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck="false"
                value={formik.values.collectionName || ''}
              />
              {formik.touched.collectionName && formik.errors.collectionName ? (
                <div className="text-red-500">{formik.errors.collectionName}</div>
              ) : null}

              <label htmlFor="collection-location" className="font-medium mt-3 flex items-center">
                {t('COMMON.LOCATION')}
                <Help>
                  <p>
                    {APP_NAME} {' '}{t('SIDEBAR.STORES_YOUR_COLLECTIONS_ON_YOUR_COMPUTER')}
                  </p>
                  <p className="mt-2">
                    {t('SIDEBAR.CHOOSE_THE_LOCATION_WHERE_YOU_WANT')}
                  </p>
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
                readOnly={true}
                value={formik.values.collectionLocation || ''}
                onClick={browse}
                onChange={(e) => {
                  formik.setFieldValue('collectionLocation', e.target.value);
                }}
              />
              {formik.touched.collectionLocation && formik.errors.collectionLocation ? (
                <div className="text-red-500">{formik.errors.collectionLocation}</div>
              ) : null}
              <div className="mt-1">
                <span
                  className="text-link cursor-pointer hover:underline"
                  onClick={browse}
                >
                  {t('COMMON.BROWSE')}
                </span>
              </div>
              {formik.values.collectionName?.trim()?.length > 0 && (
                <div className="mt-4">
                  <div className="flex items-center justify-between">
                    <label htmlFor="filename" className="flex items-center font-medium">
                      {t('COMMON.FOLDER_NAME')}
                      <Help width="300">
                        <p>
                          {t('SIDEBAR.THE_NAME_OF_THE_FOLDER_USED')}
                        </p>
                        <p className="mt-2">
                          {t('SIDEBAR.YOU_CAN_CHOOSE_A_FOLDER_NAME')}
                        </p>
                      </Help>
                    </label>
                    {isEditing ? (
                      <IconArrowBackUp
                        className="cursor-pointer opacity-50 hover:opacity-80"
                        size={16}
                        strokeWidth={1.5}
                        onClick={() => toggleEditing(false)}
                      />
                    ) : (
                      <IconEdit
                        className="cursor-pointer opacity-50 hover:opacity-80"
                        size={16}
                        strokeWidth={1.5}
                        onClick={() => toggleEditing(true)}
                      />
                    )}
                  </div>
                  {isEditing ? (
                    <input
                      id="collection-folder-name"
                      type="text"
                      name="collectionFolderName"
                      className="block textbox mt-2 w-full"
                      onChange={formik.handleChange}
                      autoComplete="off"
                      autoCorrect="off"
                      autoCapitalize="off"
                      spellCheck="false"
                      value={formik.values.collectionFolderName || ''}
                    />
                  ) : (
                    <div className="relative flex flex-row gap-1 items-center justify-between">
                      <PathDisplay
                        baseName={formik.values.collectionFolderName}
                      />
                    </div>
                  )}
                  {formik.touched.collectionFolderName && formik.errors.collectionFolderName ? (
                    <div className="text-red-500">{formik.errors.collectionFolderName}</div>
                  ) : null}
                </div>
              )}

              <div className="mt-4" data-testid="create-collection-project">
                <label htmlFor="collection-project-folder" className="flex items-center font-medium">
                  {t('PROJECT_ROUTES.CREATE_LABEL')}
                  <span className="project-optional">{t('PROJECT_ROUTES.CREATE_OPTIONAL')}</span>
                </label>
                <input
                  id="collection-project-folder"
                  type="text"
                  className="block textbox mt-2 w-full cursor-pointer"
                  readOnly={true}
                  placeholder={t('PROJECT_ROUTES.CREATE_PLACEHOLDER')}
                  value={projectPath}
                  onClick={browseProject}
                  data-testid="create-collection-project-input"
                />
                <div className="mt-1 flex gap-3">
                  <span className="text-link cursor-pointer hover:underline" onClick={browseProject} data-testid="create-collection-project-browse">
                    {t('PROJECT_ROUTES.LINK_ACTION')}
                  </span>
                  {projectPath ? (
                    <span className="text-link cursor-pointer hover:underline" onClick={() => setProjectPath('')} data-testid="create-collection-project-clear">
                      {t('PROJECT_ROUTES.CREATE_CLEAR')}
                    </span>
                  ) : null}
                </div>
                <p className="project-benefits" data-testid="create-collection-project-benefits">{t('PROJECT_ROUTES.BENEFITS')}</p>
              </div>

              {showAdvancedOptions && (
                <div className="mt-4">
                  <label htmlFor="format" className="flex items-center font-medium">
                    {t('SIDEBAR.FILE_FORMAT')}
                    <Help width="300">
                      <p>
                        {t('SIDEBAR.CHOOSE_THE_FILE_FORMAT_FOR_STORING')}
                      </p>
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
                    value={formik.values.format}
                    onChange={formik.handleChange}
                  >
                    <option value="yml">{t('SIDEBAR.OPENCOLLECTION_YAML_2')}</option>
                    <option value="bru">{t('SIDEBAR.BRU_FORMAT_BRU')}</option>
                  </select>
                  {formik.touched.format && formik.errors.format ? (
                    <div className="text-red-500">{formik.errors.format}</div>
                  ) : null}
                </div>
              )}
            </div>
            <div className="flex justify-between items-center mt-8 routejay-modal-footer">
              <div className="flex advanced-options">
                <Dropdown onCreate={onDropdownCreate} icon={<AdvancedOptions />} placement="bottom-start">
                  <div
                    className="dropdown-item"
                    key="show-advanced-options"
                    data-testid="show-advanced-options-toggle"
                    onClick={(e) => {
                      dropdownTippyRef.current.hide();
                      setShowAdvancedOptions(!showAdvancedOptions);
                    }}
                  >
                    {showAdvancedOptions ? t('SIDEBAR.HIDE_ADVANCED_OPTIONS') : t('SIDEBAR.SHOW_ADVANCED_OPTIONS')}
                  </div>
                </Dropdown>
              </div>
              <div className="flex justify-end">
                <Button type="button" color="secondary" variant="ghost" onClick={onClose} className="mr-2">
                  {t('COMMON.CANCEL')}
                </Button>
                <Button type="submit">
                  {t('COMMON.CREATE')}
                </Button>
              </div>
            </div>
          </form>
        </Modal>
      </StyledWrapper>
    </Portal>
  );
};

export default CreateCollection;
