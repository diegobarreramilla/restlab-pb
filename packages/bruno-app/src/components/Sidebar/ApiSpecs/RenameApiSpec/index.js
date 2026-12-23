import React from 'react';
import { useFormik } from 'formik';
import * as Yup from 'yup';
import toast from 'react-hot-toast';
import { useDispatch } from 'react-redux';
import Modal from 'components/Modal';
import { renameApiSpec } from 'providers/ReduxStore/slices/apiSpec';
import { formatIpcError } from 'utils/common/error';
import { useTranslation } from 'react-i18next';

const RenameApiSpec = ({ apiSpec, onClose }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();

  const formik = useFormik({
    initialValues: {
      name: apiSpec.name || ''
    },
    validationSchema: Yup.object({
      name: Yup.string().trim().required(t('COMMON.NAME_IS_REQUIRED_LOWER'))
    }),
    onSubmit: (values) =>
      dispatch(renameApiSpec({ uid: apiSpec.uid, newName: values.name.trim() }))
        .then(() => {
          toast.success(t('SIDEBAR.API_SPEC_RENAMED'));
          onClose();
        })
        .catch((err) => toast.error(formatIpcError(err) || t('SIDEBAR.AN_ERROR_OCCURRED_WHILE_RENAMING_THE')))
  });

  return (
    <Modal
      size="sm"
      title={t('SIDEBAR.RENAME_API_SPEC')}
      confirmText={t('COMMON.RENAME')}
      confirmDisabled={formik.isSubmitting}
      handleConfirm={formik.handleSubmit}
      handleCancel={onClose}
      dataTestId="rename-api-spec-modal"
    >
      <form className="bruno-form" onSubmit={(e) => e.preventDefault()}>
        <label htmlFor="api-spec-name" className="block font-semibold">
          {t('COMMON.NAME')}
        </label>
        <input
          id="api-spec-name"
          type="text"
          name="name"
          data-testid="rename-api-spec-name"
          className="block textbox mt-2 w-full"
          autoFocus
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck="false"
          onChange={formik.handleChange}
          value={formik.values.name}
        />
        {formik.touched.name && formik.errors.name ? <div className="text-red-500">{formik.errors.name}</div> : null}
      </form>
    </Modal>
  );
};

export default RenameApiSpec;
