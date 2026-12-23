import Modal from 'components/Modal/index';
import Portal from 'components/Portal/index';
import { useFormik } from 'formik';
import { copyGlobalEnvironment } from 'providers/ReduxStore/slices/global-environments';
import { useEffect, useRef } from 'react';
import InheritOption from 'components/Environments/Common/InheritOption';
import toast from 'react-hot-toast';
import { useDispatch } from 'react-redux';
import * as Yup from 'yup';
import { useTranslation } from 'react-i18next';

const CopyEnvironment = ({ environment, onClose }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const inputRef = useRef();
  const formik = useFormik({
    enableReinitialize: true,
    initialValues: {
      name: environment.name + ' - Copy',
      inherit: false
    },
    validationSchema: Yup.object({
      name: Yup.string()
        .min(1, t('COMMON.MIN_1_CHARACTER_LOWER'))
        .max(50, t('WORKSPACE_HOME.MUST_BE_50_CHARACTERS_OR_LESS'))
        .required(t('COMMON.NAME_IS_REQUIRED_LOWER'))
    }),
    onSubmit: (values) => {
      dispatch(copyGlobalEnvironment({ name: values.name, environmentUid: environment.uid, inherit: values.inherit }))
        .then(() => {
          toast.success(t('WORKSPACE_HOME.ENVIRONMENT_CREATED'));
          onClose();
        })
        .catch((error) => {
          toast.error(t('WORKSPACE_HOME.AN_ERROR_OCCURRED_WHILE_CREATING_THE'));
          console.error(error);
        });
    }
  });

  useEffect(() => {
    if (inputRef && inputRef.current) {
      inputRef.current.focus();
    }
  }, [inputRef]);

  const onSubmit = () => {
    formik.handleSubmit();
  };

  return (
    <Portal>
      <Modal
        size="sm"
        title={t('WORKSPACE_HOME.COPY_ENVIRONMENT')}
        confirmText={t('COMMON.COPY')}
        handleConfirm={onSubmit}
        handleCancel={onClose}
        dataTestId="copy-environment-modal"
      >
        <form className="bruno-form" onSubmit={(e) => e.preventDefault()}>
          <div>
            <label htmlFor="environment-name" className="block font-semibold">
              {t('WORKSPACE_HOME.NEW_ENVIRONMENT_NAME')}
            </label>
            <input
              id="environment-name"
              data-testid="copy-environment-name-input"
              type="text"
              name="name"
              ref={inputRef}
              className="block textbox mt-2 w-full"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck="false"
              onChange={formik.handleChange}
              value={formik.values.name || ''}
            />
            {formik.touched.name && formik.errors.name ? (
              <div className="text-red-500">{formik.errors.name}</div>
            ) : null}
            <InheritOption
              sourceName={environment.name}
              checked={formik.values.inherit}
              onChange={(checked) => formik.setFieldValue('inherit', checked)}
            />
          </div>
        </form>
      </Modal>
    </Portal>
  );
};

export default CopyEnvironment;
