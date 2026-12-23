import React, { useEffect, useRef } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useFormik } from 'formik';
import * as Yup from 'yup';
import toast from 'react-hot-toast';
import Portal from 'components/Portal';
import Modal from 'components/Modal';
import {
  findMockServerInstance,
  getMockServerInstances,
  getMockServerNameError,
  isMockServerNameTaken,
  saveMockServerInstance,
  updateMockServerTabName
} from 'utils/mock-server/mock-server-instances';
import { useTranslation } from 'react-i18next';

const RenameMockServerModal = ({ instance, onClose }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const inputRef = useRef();
  const activeWorkspaceUid = useSelector((state) => state.workspaces.activeWorkspaceUid);
  const storedInstance = useSelector((state) => (
    findMockServerInstance(state, instance.uid) || instance
  ));
  const existingInstances = useSelector((state) => getMockServerInstances(state, activeWorkspaceUid));

  const formik = useFormik({
    enableReinitialize: true,
    initialValues: {
      name: storedInstance.name
    },
    validationSchema: Yup.object({
      name: Yup.string()
        .trim()
        .min(1, t('COMMON.MIN_1_CHARACTER'))
        .max(255, t('COMMON.MAX_255_CHARACTERS'))
        .test('is-valid-name', function (value) {
          const error = getMockServerNameError(value);
          return error ? this.createError({ message: error }) : true;
        })
        .required(t('COMMON.NAME_IS_REQUIRED'))
        .test('duplicate-name', t('MOCK_SERVER.A_MOCK_SERVER_WITH_THIS_NAME'), (value) => (
          !isMockServerNameTaken(existingInstances, value, storedInstance.uid)
        ))
    }),
    onSubmit: async (values) => {
      const nextInstance = {
        ...storedInstance,
        name: values.name.trim()
      };

      try {
        await dispatch(saveMockServerInstance(nextInstance));
        dispatch(updateMockServerTabName(nextInstance));
        toast.success(t('MOCK_SERVER.MOCK_SERVER_RENAMED'));
        onClose();
      } catch (err) {
        toast.error(err?.message || t('MOCK_SERVER.FAILED_TO_RENAME_MOCK_SERVER'));
      }
    }
  });

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, []);

  const handleCancel = () => {
    formik.resetForm({ values: formik.values });
    onClose();
  };

  return (
    <Portal>
      <Modal
        size="md"
        title={t('MOCK_SERVER.RENAME_MOCK_SERVER')}
        confirmText={t('COMMON.RENAME')}
        handleConfirm={() => formik.handleSubmit()}
        handleCancel={handleCancel}
        dataTestId="mock-server-rename-modal"
      >
        <form className="bruno-form" onSubmit={(event) => event.preventDefault()}>
          <div>
            <label htmlFor="mock-server-rename-name" className="block font-medium">
              {t('COMMON.NAME')}
            </label>
            <input
              id="mock-server-rename-name"
              type="text"
              name="name"
              ref={inputRef}
              className="block textbox w-full mt-2"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck="false"
              value={formik.values.name}
              onChange={formik.handleChange}
              onBlur={formik.handleBlur}
              data-testid="mock-server-rename-name-input"
            />
            {formik.touched.name && formik.errors.name ? (
              <div className="text-red-500 mt-1">{formik.errors.name}</div>
            ) : null}
          </div>
        </form>
      </Modal>
    </Portal>
  );
};

export default RenameMockServerModal;
