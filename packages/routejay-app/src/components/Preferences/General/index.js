import React, { useRef, useEffect, useCallback, useState } from 'react';
import get from 'lodash/get';
import debounce from 'lodash/debounce';
import isEqual from 'lodash/isEqual';
import { useFormik } from 'formik';
import { useSelector, useDispatch } from 'react-redux';
import { useTranslation } from 'react-i18next';
import Trans from 'src/i18n/Trans';
import { savePreferences } from 'providers/ReduxStore/slices/app';
import { browseDirectory, showInFolder } from 'providers/ReduxStore/slices/collections/actions';
import StyledWrapper from './StyledWrapper';
import * as Yup from 'yup';
import toast from 'react-hot-toast';
import { IconTrash, IconUpload, IconCopy } from '@tabler/icons';
import path from 'utils/common/path';
import { getRevealInFolderLabel } from 'utils/common/platform';
import { REPOSITORY_URL } from 'utils/branding';
import { SettingsGroup, CheckboxSetting, SettingsField } from '../SettingsLayout';
import StrictNetworkStatus from './StrictNetworkStatus';
import useAgentServerStatus from 'hooks/useAgentServerStatus';

const General = () => {
  const { t } = useTranslation();
  const preferences = useSelector((state) => state.app.preferences);
  const collections = useSelector((state) => state.collections.collections);
  const dispatch = useDispatch();
  // The file input is hidden; the visible button forwards its click here.
  const inputFileCaCertificateRef = useRef();
  // The main process owns the app data folder; the renderer only reads its path.
  const [userDataPath, setUserDataPath] = useState('');
  const revealInFolderLabel = getRevealInFolderLabel();

  useEffect(() => {
    let isSubscribed = true;
    window?.ipcRenderer
      ?.invoke('renderer:get-user-data-path')
      .then((dataPath) => {
        if (isSubscribed && typeof dataPath === 'string') setUserDataPath(dataPath);
      })
      .catch((error) => console.error('Could not read the app data folder path', error));
    return () => {
      isSubscribed = false;
    };
  }, []);

  const preferencesSchema = Yup.object().shape({
    sslVerification: Yup.boolean(),
    customCaCertificate: Yup.object({
      enabled: Yup.boolean(),
      filePath: Yup.string().nullable()
    }),
    keepDefaultCaCertificates: Yup.object({
      enabled: Yup.boolean()
    }),
    storeCookies: Yup.boolean(),
    sendCookies: Yup.boolean(),
    timeout: Yup.mixed()
      .transform((value, originalValue) => {
        return originalValue === '' ? undefined : value;
      })
      .nullable()
      .test('isNumber', t('PREFERENCES.REQUEST_TIMEOUT_MUST_BE_A_NUMBER'), (value) => {
        return value === undefined || !isNaN(value);
      })
      .test('isValidTimeout', t('PREFERENCES.REQUEST_TIMEOUT_MUST_BE_GREATER_THAN'), (value) => {
        return value === undefined || Number(value) >= 0;
      }),
    autoSave: Yup.object({
      enabled: Yup.boolean(),
      interval: Yup.mixed()
        .transform((value, originalValue) => {
          return originalValue === '' ? undefined : value;
        })
        .test('isNumber', t('PREFERENCES.SAVE_DELAY_MUST_BE_A_NUMBER'), (value) => {
          return value === undefined || !isNaN(value);
        })
        .test('isValidInterval', t('PREFERENCES.SAVE_DELAY_MUST_BE_AT_LEAST'), (value) => {
          return value === undefined || Number(value) >= 500;
        })
        .test('intervalRequired', t('PREFERENCES.SAVE_DELAY_IS_REQUIRED_WHEN_AUTO'), function (value) {
          return !(this.parent.enabled && (value === undefined || value === ''));
        })
    }),
    oauth2: Yup.object({
      useSystemBrowser: Yup.boolean()
    }),
    defaultLocation: Yup.string().max(1024),
    strictNetwork: Yup.boolean(),
    migrationBackupRetentionDays: Yup.number()
      .typeError(t('MIGRATION_BACKUPS.ERROR_NUMBER'))
      .integer(t('MIGRATION_BACKUPS.ERROR_WHOLE'))
      .min(1, t('MIGRATION_BACKUPS.ERROR_MIN'))
      .max(365, t('MIGRATION_BACKUPS.ERROR_MAX'))
      .required(t('MIGRATION_BACKUPS.ERROR_NUMBER'))
  });

  const formik = useFormik({
    initialValues: {
      sslVerification: preferences.request.sslVerification,
      customCaCertificate: {
        enabled: get(preferences, 'request.customCaCertificate.enabled', false),
        filePath: get(preferences, 'request.customCaCertificate.filePath', null)
      },
      keepDefaultCaCertificates: {
        enabled: get(preferences, 'request.keepDefaultCaCertificates.enabled', true)
      },
      timeout: preferences.request.timeout,
      storeCookies: get(preferences, 'request.storeCookies', true),
      sendCookies: get(preferences, 'request.sendCookies', true),
      autoSave: {
        enabled: get(preferences, 'autoSave.enabled', false),
        interval: get(preferences, 'autoSave.interval', 1000)
      },
      oauth2: {
        useSystemBrowser: get(preferences, 'request.oauth2.useSystemBrowser', false)
      },
      defaultLocation: get(preferences, 'general.defaultLocation', ''),
      strictNetwork: get(preferences, 'general.strictNetwork', false),
      migrationBackupRetentionDays: get(preferences, 'general.migrationBackupRetentionDays', 30)
    },
    validationSchema: preferencesSchema,
    onSubmit: async (values) => {
      try {
        const newPreferences = await preferencesSchema.validate(values, { abortEarly: true });
        handleSave(newPreferences);
      } catch (error) {
        console.error('Preferences validation error:', error.message);
      }
    }
  });

  const handleSave = useCallback((newPreferences) => {
    dispatch(
      savePreferences({
        ...preferences,
        request: {
          ...preferences.request,
          sslVerification: newPreferences.sslVerification,
          customCaCertificate: {
            enabled: newPreferences.customCaCertificate.enabled,
            filePath: newPreferences.customCaCertificate.filePath
          },
          keepDefaultCaCertificates: {
            enabled: newPreferences.keepDefaultCaCertificates.enabled
          },
          timeout: newPreferences.timeout,
          storeCookies: newPreferences.storeCookies,
          sendCookies: newPreferences.sendCookies,
          oauth2: {
            useSystemBrowser: newPreferences.oauth2.useSystemBrowser
          }
        },
        autoSave: {
          enabled: newPreferences.autoSave.enabled,
          interval: newPreferences.autoSave.interval
        },
        general: {
          ...preferences.general,
          defaultLocation: newPreferences.defaultLocation,
          strictNetwork: newPreferences.strictNetwork,
          migrationBackupRetentionDays: Number(newPreferences.migrationBackupRetentionDays)
        }
      }))
      .catch((err) => console.log(err) && toast.error(t('PREFERENCES.FAILED_TO_UPDATE_PREFERENCES')));
  }, [dispatch, preferences, t]);

  const handleSaveRef = useRef(handleSave);
  handleSaveRef.current = handleSave;

  const debouncedSave = useCallback(
    debounce((values) => {
      preferencesSchema.validate(values, { abortEarly: true })
        .then((validatedValues) => {
          handleSaveRef.current(validatedValues);
        })
        .catch((error) => {
        });
    }, 500),
    []
  );

  // Compared with what was last sent to be saved, not with the values the form opened with: a setting
  // switched on and back off again equals its opening value and still has to be saved.
  const lastSubmittedValuesRef = useRef(formik.initialValues);

  useEffect(() => {
    if (formik.isValid && !isEqual(formik.values, lastSubmittedValuesRef.current)) {
      lastSubmittedValuesRef.current = formik.values;
      debouncedSave(formik.values);
    }
    return () => {
      debouncedSave.flush();
    };
  }, [formik.values, formik.isValid, debouncedSave]);

  const addCaCertificate = (e) => {
    const filePath = window?.ipcRenderer?.getFilePath(e?.target?.files?.[0]);
    if (filePath) {
      formik.setFieldValue('customCaCertificate.filePath', filePath);
    }
  };

  const deleteCaCertificate = () => {
    formik.setFieldValue('customCaCertificate.filePath', null);
  };

  const browseDefaultLocation = () => {
    dispatch(browseDirectory())
      .then((dirPath) => {
        if (typeof dirPath === 'string') {
          formik.setFieldValue('defaultLocation', dirPath);
        }
      })
      .catch((error) => {
        // cancelling resolves false, so this is a real failure: keep the existing value
        console.error(error);
        toast.error(t('PREFERENCES.FAILED_TO_BROWSE_FOR_A_DEFAULT'));
      });
  };

  const copyPathToClipboard = (value) => {
    navigator.clipboard
      .writeText(value)
      .then(() => toast.success(t('PRIVACY.COPIED')))
      .catch(() => toast.error(t('PRIVACY.COPY_FAILED')));
  };

  const revealPathInFolder = (pathname) => {
    dispatch(showInFolder(pathname)).catch(() => {
      toast.error(t('PRIVACY.OPEN_FOLDER_FAILED'));
    });
  };

  const customCaCertificateEnabled = formik.values.customCaCertificate.enabled;
  const customCaCertificatePath = formik.values.customCaCertificate.filePath;
  const keepDefaultCaCertificatesDisabled = !(customCaCertificateEnabled && customCaCertificatePath);
  const autoSaveEnabled = formik.values.autoSave.enabled;

  // Privacy: where collections live on this machine, deduped, in the order they were loaded.
  const openCollectionFolders = [];
  const seenCollectionPaths = new Set();
  collections.forEach((collection) => {
    if (!collection?.pathname || seenCollectionPaths.has(collection.pathname)) return;
    seenCollectionPaths.add(collection.pathname);
    openCollectionFolders.push({ name: collection.name, pathname: collection.pathname });
  });
  const aiEnabled = get(preferences, 'ai.enabled', false);
  const updatesState = get(preferences, 'general.strictNetwork', false)
    ? t('PRIVACY.STATE_OFF')
    : get(preferences, 'updates.automatic', true) ? t('PRIVACY.UPDATES_ALL') : t('PRIVACY.UPDATES_SECURITY_ONLY');
  const { status: agentServer } = useAgentServerStatus();

  // gate typed field errors on touched so they are not flashed on every keystroke
  const autoSaveIntervalTouched = get(formik.touched, 'autoSave.interval', false);
  const autoSaveError = autoSaveIntervalTouched ? formik.errors.autoSave?.interval : undefined;
  const timeoutError = formik.touched.timeout ? formik.errors.timeout : undefined;
  const retentionError = formik.touched.migrationBackupRetentionDays ? formik.errors.migrationBackupRetentionDays : undefined;

  return (
    <StyledWrapper className="w-full">
      <div className="section-header">{t('PREFERENCES.GENERAL_SETTINGS')}</div>
      <form className="routejay-form settings-form" onSubmit={formik.handleSubmit}>
        <SettingsGroup title={t('PREFERENCES.CERTIFICATES')}>
          <CheckboxSetting
            id="sslVerification"
            name="sslVerification"
            label={t('PREFERENCES.SSL_TLS_CERTIFICATE_VERIFICATION')}
            checked={formik.values.sslVerification}
            onChange={formik.handleChange}
          />
          <CheckboxSetting
            id="customCaCertificateEnabled"
            name="customCaCertificate.enabled"
            label={t('PREFERENCES.USE_CUSTOM_CA_CERTIFICATE')}
            checked={customCaCertificateEnabled}
            onChange={formik.handleChange}
          >
            <div className={`ca-certificate-picker ${customCaCertificateEnabled ? '' : 'is-disabled'}`}>
              {customCaCertificatePath ? (
                <span className="ca-certificate-file">
                  {path.basename(customCaCertificatePath)}
                  <button
                    type="button"
                    className="ca-certificate-remove"
                    aria-label={t('PREFERENCES.REMOVE_CUSTOM_CA_CERTIFICATE')}
                    data-testid="general-remove-ca-certificate"
                    disabled={!customCaCertificateEnabled}
                    onClick={deleteCaCertificate}
                  >
                    <IconTrash strokeWidth={1.5} size={14} />
                  </button>
                </span>
              ) : (
                <>
                  <button
                    type="button"
                    className="ca-certificate-select"
                    data-testid="general-select-ca-certificate"
                    disabled={!customCaCertificateEnabled}
                    onClick={() => inputFileCaCertificateRef.current.click()}
                  >
                    <IconUpload strokeWidth={1.5} size={14} aria-hidden="true" />
                    {t('COMMON.SELECT_FILE')}
                  </button>
                  <input
                    id="caCertFilePath"
                    type="file"
                    name="customCaCertificate.filePath"
                    className="hidden"
                    ref={inputFileCaCertificateRef}
                    disabled={!customCaCertificateEnabled}
                    onChange={addCaCertificate}
                  />
                </>
              )}
            </div>
            <CheckboxSetting
              id="keepDefaultCaCertificatesEnabled"
              name="keepDefaultCaCertificates.enabled"
              label={t('PREFERENCES.KEEP_DEFAULT_CA_CERTIFICATES')}
              checked={formik.values.keepDefaultCaCertificates.enabled}
              onChange={formik.handleChange}
              disabled={keepDefaultCaCertificatesDisabled}
            />
          </CheckboxSetting>
        </SettingsGroup>

        <SettingsGroup
          title={t('PRIVACY.TITLE')}
          description={t('PRIVACY.DESCRIPTION')}
        >
          <CheckboxSetting
            id="strictNetwork"
            name="strictNetwork"
            label={t('PRIVACY.STRICT_NETWORK_LABEL')}
            description={t('PRIVACY.STRICT_NETWORK_DESCRIPTION')}
            data-testid="general-strict-network"
            checked={formik.values.strictNetwork}
            onChange={formik.handleChange}
          />
          <StrictNetworkStatus enabled={get(preferences, 'general.strictNetwork', false)} />

          <div className="privacy-data-lives" data-testid="privacy-data-lives">
            <div className="privacy-block-title">{t('PRIVACY.DATA_LIVES_TITLE')}</div>
            <div className="privacy-path-row" data-testid="privacy-user-data-path">
              <div className="privacy-path-info">
                <span className="privacy-path-label">{t('PRIVACY.APP_DATA_FOLDER')}</span>
                <span className="privacy-path-hint">{t('PRIVACY.APP_DATA_FOLDER_HINT')}</span>
                <span className="privacy-path" title={userDataPath}>
                  {userDataPath || '…'}
                </span>
              </div>
              <div className="privacy-path-actions">
                <button
                  type="button"
                  className="privacy-path-action"
                  data-testid="privacy-copy-user-data"
                  disabled={!userDataPath}
                  onClick={() => copyPathToClipboard(userDataPath)}
                >
                  <IconCopy strokeWidth={1.5} size={14} aria-hidden="true" />
                  {t('PRIVACY.COPY')}
                </button>
                <button
                  type="button"
                  className="privacy-path-action"
                  data-testid="privacy-reveal-user-data"
                  disabled={!userDataPath}
                  onClick={() => revealPathInFolder(userDataPath)}
                >
                  {revealInFolderLabel}
                </button>
              </div>
            </div>
            {openCollectionFolders.length > 0 ? (
              openCollectionFolders.map((collection) => (
                <div className="privacy-path-row" data-testid="privacy-collection-path" key={collection.pathname}>
                  <div className="privacy-path-info">
                    <span className="privacy-path-label">{collection.name}</span>
                    <span className="privacy-path-hint">{t('PRIVACY.COLLECTION')}</span>
                    <span className="privacy-path" title={collection.pathname}>
                      {collection.pathname}
                    </span>
                  </div>
                  <div className="privacy-path-actions">
                    <button
                      type="button"
                      className="privacy-path-action"
                      data-testid="privacy-copy-collection"
                      onClick={() => copyPathToClipboard(collection.pathname)}
                    >
                      <IconCopy strokeWidth={1.5} size={14} aria-hidden="true" />
                      {t('PRIVACY.COPY')}
                    </button>
                    <button
                      type="button"
                      className="privacy-path-action"
                      onClick={() => revealPathInFolder(collection.pathname)}
                    >
                      {revealInFolderLabel}
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <span className="privacy-path-hint" data-testid="privacy-no-collections">
                {t('PRIVACY.NO_COLLECTIONS')}
              </span>
            )}
          </div>

          <div className="privacy-connects" data-testid="privacy-connects">
            <div className="privacy-block-title">{t('PRIVACY.CONNECTS_TITLE')}</div>
            <ul className="privacy-connect-list">
              <li>{t('PRIVACY.CONNECTS_REQUESTS')}</li>
              <li>{t('PRIVACY.CONNECTS_OAUTH2')}</li>
              <li data-testid="privacy-ai-state">
                {t('PRIVACY.CONNECTS_AI', { state: aiEnabled ? t('PRIVACY.STATE_ON') : t('PRIVACY.STATE_OFF') })}
              </li>
              <li data-testid="privacy-updates-state">{t('PRIVACY.CONNECTS_UPDATES', { state: updatesState })}</li>
              <li data-testid="privacy-agent-server-state">
                {t('PRIVACY.CONNECTS_AGENT_SERVER', { state: agentServer?.enabled ? t('PRIVACY.SERVER_ON') : t('PRIVACY.SERVER_OFF') })}
              </li>
            </ul>
            <p className="privacy-inventory-note" data-testid="privacy-inventory-note">
              {REPOSITORY_URL ? (
                <Trans i18nKey="PRIVACY.INVENTORY_WITH_LINK" components={{ inventory: <a href={`${REPOSITORY_URL}/blob/main/docs/privacy/network-inventory.md`} /> }} />
              ) : (
                <Trans i18nKey="PRIVACY.INVENTORY_IN_REPOSITORY" components={{ code: <code /> }} />
              )}
            </p>
          </div>
        </SettingsGroup>

        <SettingsGroup title={t('PREFERENCES.COOKIES_AUTHORIZATION')}>
          <CheckboxSetting
            id="storeCookies"
            name="storeCookies"
            label={t('PREFERENCES.STORE_COOKIES_AUTOMATICALLY')}
            checked={formik.values.storeCookies}
            onChange={formik.handleChange}
          />
          <CheckboxSetting
            id="sendCookies"
            name="sendCookies"
            label={t('PREFERENCES.SEND_COOKIES_AUTOMATICALLY')}
            checked={formik.values.sendCookies}
            onChange={formik.handleChange}
          />
          <CheckboxSetting
            id="oauth2.useSystemBrowser"
            name="oauth2.useSystemBrowser"
            label={t('PREFERENCES.USE_SYSTEM_BROWSER_FOR_OAUTH2_AUTHORIZATION')}
            checked={formik.values.oauth2.useSystemBrowser}
            onChange={formik.handleChange}
          />
        </SettingsGroup>

        <SettingsGroup title={t('PREFERENCES.AUTO_SAVE')}>
          <CheckboxSetting
            id="autoSaveEnabled"
            name="autoSave.enabled"
            label={t('PREFERENCES.ENABLE_AUTO_SAVE')}
            checked={autoSaveEnabled}
            onChange={formik.handleChange}
          />
          <SettingsField
            label={t('PREFERENCES.AUTO_SAVE_DELAY_MS')}
            htmlFor="autoSaveInterval"
            disabled={!autoSaveEnabled}
            error={autoSaveError}
          >
            <input
              id="autoSaveInterval"
              type="text"
              name="autoSave.interval"
              className="textbox numeric-input"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck="false"
              onChange={formik.handleChange}
              onBlur={formik.handleBlur}
              value={formik.values.autoSave.interval}
              disabled={!autoSaveEnabled}
            />
          </SettingsField>
        </SettingsGroup>

        <SettingsGroup title={t('COMMON.REQUESTS')}>
          <SettingsField label={t('PREFERENCES.REQUEST_TIMEOUT_MS')} htmlFor="timeout" error={timeoutError}>
            <input
              id="timeout"
              type="text"
              name="timeout"
              className="textbox numeric-input"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck="false"
              onChange={formik.handleChange}
              onBlur={formik.handleBlur}
              value={formik.values.timeout}
            />
          </SettingsField>
        </SettingsGroup>

        <SettingsGroup
          title={t('MIGRATION_BACKUPS.TITLE')}
          description={t('MIGRATION_BACKUPS.DESCRIPTION')}
        >
          <SettingsField label={t('MIGRATION_BACKUPS.KEEP_DAYS')} htmlFor="migrationBackupRetentionDays" error={retentionError}>
            <input
              id="migrationBackupRetentionDays"
              type="text"
              inputMode="numeric"
              name="migrationBackupRetentionDays"
              className="textbox numeric-input"
              data-testid="general-migration-backup-retention"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck="false"
              onChange={formik.handleChange}
              onBlur={formik.handleBlur}
              value={formik.values.migrationBackupRetentionDays}
            />
          </SettingsField>
        </SettingsGroup>

        <SettingsGroup
          title={t('PREFERENCES.DEFAULT_LOCATION')}
          description={t('PREFERENCES.USED_AS_THE_DEFAULT_LOCATION_FOR')}
        >
          <SettingsField error={formik.errors.defaultLocation} className="default-location-field">
            <input
              type="text"
              name="defaultLocation"
              id="defaultLocation"
              aria-label={t('PREFERENCES.DEFAULT_LOCATION')}
              data-testid="general-default-location-input"
              className="textbox cursor-pointer default-location-input"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck="false"
              readOnly={true}
              onChange={formik.handleChange}
              value={formik.values.defaultLocation || ''}
              onClick={browseDefaultLocation}
              placeholder={t('PREFERENCES.CLICK_TO_BROWSE_FOR_DEFAULT_LOCATION')}
            />
            <button
              type="button"
              className="default-location-browse"
              data-testid="general-browse-default-location"
              onClick={browseDefaultLocation}
            >
              {t('COMMON.BROWSE')}
            </button>
          </SettingsField>
        </SettingsGroup>
      </form>
    </StyledWrapper>
  );
};

export default General;
