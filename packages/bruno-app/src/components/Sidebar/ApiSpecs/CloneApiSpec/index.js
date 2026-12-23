import React from 'react';
import { useFormik } from 'formik';
import * as Yup from 'yup';
import toast from 'react-hot-toast';
import { useDispatch } from 'react-redux';
import Modal from 'components/Modal';
import SpecLocationField from 'components/Sidebar/ApiSpecs/SpecLocationField';
import ApiSpecWarnings from 'components/Sidebar/ApiSpecs/ApiSpecWarnings';
import { cloneApiSpec } from 'providers/ReduxStore/slices/apiSpec';
import { browseDirectory } from 'providers/ReduxStore/slices/collections/actions';
import useDefaultApiSpecLocation from 'hooks/useDefaultApiSpecLocation';
import { formatIpcError } from 'utils/common/error';
import path from 'utils/common/path';
import { getApiSpecPathKey, hasUnsavedApiSpecChanges } from 'utils/api-specs';
import { sanitizeName, validateName, validateNameError } from 'utils/common/regex';
import { useTranslation } from 'react-i18next';

const MAX_FILENAME_LENGTH = 255;

const CloneApiSpec = ({ apiSpec, onClose }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const workspaceLocation = useDefaultApiSpecLocation();
  const sourceFolder = path.dirname(apiSpec.pathname);
  const usesOtherFiles = Boolean(apiSpec.resolvedJson);
  const defaultLocation = usesOtherFiles ? sourceFolder : workspaceLocation;
  const maxNameLength = MAX_FILENAME_LENGTH - path.extname(apiSpec.pathname).length;

  const formik = useFormik({
    initialValues: {
      name: sanitizeName(`${apiSpec.name} copy`),
      location: ''
    },
    validationSchema: Yup.object({
      name: Yup.string()
        .trim()
        .max(maxNameLength, t('SIDEBAR.MUST_BE_CHARACTERS_OR_LESS', { maxNameLength }))
        .test('is-valid-filename', function (value) {
          return validateName(value) ? true : this.createError({ message: validateNameError(value) });
        })
        .required(t('COMMON.NAME_IS_REQUIRED_LOWER')),
      location: Yup.string().test('has-location', t('SIDEBAR.LOCATION_IS_REQUIRED'), (value) => Boolean(value || defaultLocation))
    }),
    onSubmit: (values) =>
      dispatch(cloneApiSpec({ uid: apiSpec.uid, name: values.name.trim(), location: values.location || defaultLocation }))
        .then(() => {
          toast.success(t('SIDEBAR.API_SPEC_CLONED'));
          onClose();
        })
        .catch((err) => toast.error(formatIpcError(err) || t('SIDEBAR.AN_ERROR_OCCURRED_WHILE_CLONING_THE')))
  });

  const browse = () => {
    dispatch(browseDirectory())
      .then((dirPath) => {
        if (typeof dirPath === 'string') {
          formik.setFieldValue('location', dirPath);
        }
      })
      .catch((error) => console.error(error));
  };

  const location = formik.values.location || defaultLocation;
  const warnings = [
    ...(usesOtherFiles && getApiSpecPathKey(location) !== getApiSpecPathKey(sourceFolder)
      ? [{
          testId: 'api-spec-relative-refs-warning',
          message: t('SIDEBAR.THIS_SPEC_USES_OTHER_FILES_THROUGH')
        }]
      : []),
    ...(hasUnsavedApiSpecChanges(apiSpec)
      ? [{
          testId: 'api-spec-unsaved-warning',
          message: t('SIDEBAR.YOU_HAVE_UNSAVED_CHANGES_IN_THIS')
        }]
      : [])
  ];

  return (
    <Modal
      size="md"
      title={t('SIDEBAR.CLONE_API_SPEC')}
      confirmText={t('SIDEBAR.CLONE')}
      confirmDisabled={formik.isSubmitting}
      handleConfirm={formik.handleSubmit}
      handleCancel={onClose}
      dataTestId="clone-api-spec-modal"
    >
      <form className="bruno-form" onSubmit={(e) => e.preventDefault()}>
        <label htmlFor="api-spec-clone-name" className="block font-semibold">
          {t('COMMON.NAME')}
        </label>
        <input
          id="api-spec-clone-name"
          type="text"
          name="name"
          data-testid="clone-api-spec-name"
          className="block textbox mt-2 w-full"
          autoFocus
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck="false"
          onChange={formik.handleChange}
          value={formik.values.name}
        />
        {formik.touched.name && formik.errors.name ? (
          <div className="text-red-500" data-testid="clone-api-spec-name-error">{formik.errors.name}</div>
        ) : null}

        <SpecLocationField
          location={location}
          error={formik.touched.location ? formik.errors.location : ''}
          onBrowse={browse}
        />
        <ApiSpecWarnings warnings={warnings} />
      </form>
    </Modal>
  );
};

export default CloneApiSpec;
