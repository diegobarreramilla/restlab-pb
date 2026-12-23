import React, { useEffect, useRef } from 'react';
import { useDispatch, useSelector, shallowEqual } from 'react-redux';
import { useFormik } from 'formik';
import * as Yup from 'yup';
import toast from 'react-hot-toast';
import Portal from 'components/Portal';
import Modal from 'components/Modal';
import { loadMockResponses } from 'providers/ReduxStore/slices/mock-server/index';
import {
  cloneMockServerInstancePayload,
  checkMockServerPortAvailable,
  DEFAULT_MOCK_SERVER_PORT,
  getMockServerInstances,
  getMockServerNameError,
  getMockServerPortError,
  getMockServerPortRangeError,
  isMockServerNameTaken,
  isMockServerPortTaken,
  openMockServerDashboard,
  resolveTabCollectionUid,
  saveMockServerInstance,
  suggestAvailableMockServerPort
} from 'utils/mock-server/mock-server-instances';
import { useTranslation } from 'react-i18next';

const CloneMockServerModal = ({
  instance,
  workspacePath,
  workspaceCollections,
  activeWorkspace,
  onClose
}) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const inputRef = useRef();
  const activeWorkspaceUid = useSelector((state) => state.workspaces.activeWorkspaceUid);
  const configuredInstances = useSelector((state) => getMockServerInstances(state), shallowEqual);
  const existingInstances = useSelector((state) => getMockServerInstances(state, activeWorkspaceUid));

  const formik = useFormik({
    enableReinitialize: true,
    initialValues: {
      name: `${instance.name} copy`,
      port: DEFAULT_MOCK_SERVER_PORT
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
          !isMockServerNameTaken(existingInstances, value)
        )),
      port: Yup.mixed()
        .test('port-range', function (value) {
          const error = getMockServerPortRangeError(value);
          return error ? this.createError({ message: error }) : true;
        })
        .test('duplicate-port', t('MOCK_SERVER.THIS_PORT_IS_ALREADY_USED_BY'), (value) => {
          const normalizedPort = Number(value);
          if (!normalizedPort) {
            return true;
          }

          return !isMockServerPortTaken(configuredInstances, normalizedPort);
        })
    }),
    onSubmit: async (values, { setFieldError }) => {
      if (!workspacePath) {
        toast.error(t('MOCK_SERVER.WORKSPACE_PATH_IS_REQUIRED_TO_CLONE'));
        return;
      }

      const resolvedPort = Number(values.port);
      try {
        const portCheck = await checkMockServerPortAvailable(resolvedPort, configuredInstances);
        const availabilityError = getMockServerPortError(portCheck, resolvedPort);
        if (availabilityError) {
          setFieldError('port', availabilityError);
          return;
        }
      } catch (err) {
        setFieldError('port', err.message || 'Failed to validate port');
        return;
      }

      const newInstance = cloneMockServerInstancePayload(instance, {
        name: values.name.trim(),
        port: resolvedPort,
        workspaceUid: activeWorkspaceUid
      });

      try {
        const savedInstance = await dispatch(saveMockServerInstance(newInstance));

        const result = await window.ipcRenderer.invoke('renderer:mock-server-clone-responses', {
          workspacePath,
          sourceMockServerUid: instance.uid,
          targetMockServerUid: savedInstance.uid
        });

        if (!result.success) {
          throw new Error(result.error);
        }

        await dispatch(loadMockResponses({
          mockServerUid: savedInstance.uid,
          workspacePath
        }));

        const tabCollectionUid = resolveTabCollectionUid({
          sourceType: savedInstance.sourceType,
          collectionUid: savedInstance.collectionUid,
          activeWorkspace,
          workspaceCollections
        });

        dispatch(openMockServerDashboard(savedInstance, tabCollectionUid));
        toast.success(t('MOCK_SERVER.MOCK_SERVER_CLONED'));
        onClose();
      } catch (err) {
        toast.error(err.message || t('MOCK_SERVER.FAILED_TO_CLONE_MOCK_SERVER'));
      }
    }
  });

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    suggestAvailableMockServerPort(configuredInstances).then((port) => {
      if (!cancelled) {
        formik.setFieldValue('port', port);
      }
    }).catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [configuredInstances]);

  return (
    <Portal>
      <Modal
        size="md"
        title={t('MOCK_SERVER.CLONE_MOCK_SERVER')}
        confirmText={t('MOCK_SERVER.CLONE')}
        handleConfirm={async () => {
          const errors = await formik.validateForm();
          if (Object.keys(errors).length > 0) {
            formik.setTouched(Object.keys(errors).reduce((touched, key) => ({
              ...touched,
              [key]: true
            }), formik.touched));
            return;
          }

          formik.handleSubmit();
        }}
        handleCancel={onClose}
        dataTestId="mock-server-clone-modal"
      >
        <form className="bruno-form" onSubmit={(event) => event.preventDefault()}>
          <div>
            <label htmlFor="mock-server-clone-name" className="block font-medium">
              {t('COMMON.NAME')}
            </label>
            <input
              id="mock-server-clone-name"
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
              data-testid="mock-server-clone-name-input"
            />
            {formik.touched.name && formik.errors.name ? (
              <div className="text-red-500 mt-1">{formik.errors.name}</div>
            ) : null}
          </div>

          <div className="mt-4">
            <label htmlFor="mock-server-clone-port" className="block font-medium">
              {t('COMMON.PORT')}
            </label>
            <input
              id="mock-server-clone-port"
              type="number"
              name="port"
              className="block textbox w-full mt-2"
              min={1}
              max={65535}
              value={formik.values.port || ''}
              onChange={(event) => {
                formik.setFieldValue('port', event.target.value ? Number(event.target.value) : '');
                if (formik.errors.port) {
                  formik.setFieldError('port', undefined);
                }
              }}
              onBlur={formik.handleBlur}
              data-testid="mock-server-clone-port-input"
            />
            {formik.touched.port && formik.errors.port ? (
              <div className="text-red-500 mt-1">{formik.errors.port}</div>
            ) : null}
          </div>

          <p className="text-xs opacity-70 mt-4">
            {t('MOCK_SERVER.CLONES_MOCK_RESPONSES_AND_SERVER_SETTINGS')}
          </p>
        </form>
      </Modal>
    </Portal>
  );
};

export default CloneMockServerModal;
