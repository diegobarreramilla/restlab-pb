import React, { useEffect, useCallback, useMemo, useRef } from 'react';
import { useFormik } from 'formik';
import { useSelector, useDispatch } from 'react-redux';
import { savePreferences, updateActivePreferencesTab } from 'providers/ReduxStore/slices/app';
import StyledWrapper from './StyledWrapper';
import * as Yup from 'yup';
import debounce from 'lodash/debounce';
import toast from 'react-hot-toast';
import get from 'lodash/get';
// Commented out while there are no active beta features. Re-enable this import when
// adding a beta feature its keys are then referenced as BETA_FEATURE_IDS.MY_FEATURE in the BETA_FEATURES array.
import { IconArrowRight } from '@tabler/icons';
import ToggleSwitch from 'components/ToggleSwitch';
import ConfirmRequestClose from 'components/RequestTabs/RequestTab/ConfirmRequestClose';
import useMockServerBetaToggle from './useMockServerBetaToggle';

import { BETA_FEATURES as BETA_FEATURE_IDS } from 'utils/beta-features';
import { useTranslation } from 'react-i18next';

/**
 * UI metadata for the Beta Features section in Preferences — one entry per toggle.
 * The whole tab is data-driven from this array: the form fields, validation schema,
 * initial values and the rendered checkboxes are all generated from it.
 *
 * Each entry has the shape { id, labelKey, descriptionKey }, translation keys in every language:
 *   - id          (required) the feature key. MUST be a value from BETA_FEATURES in
 *                 utils/beta-features.js (imported here as BETA_FEATURE_IDS). It is
 *                 used as the preference key (preferences.beta[id]), the form field
 *                 name and the checkbox id, so it must be stable and unique.
 *   - labelKey       (required) key of the short name shown next to the checkbox.
 *   - descriptionKey (required) key of the one-line explanation shown under the label.
 *   - defaultEnabled (optional) value used when the preference has never been saved. Must match the
 *                 default in the electron preferences store, otherwise the toggle lies about the state.
 *   - action      (optional) object with { labelKey, tab } to render a button that navigates to a specific preferences tab. labelKey is the key of the button text, and the tab is the tab key (e.g. 'ai', 'cache').
 *
 * To add a beta feature:
 *   1. Add its key to BETA_FEATURES in utils/beta-features.js (e.g. MY_FEATURE: 'my-feature').
 *   2. Add an entry to the array below using BETA_FEATURE_IDS.MY_FEATURE.
 *   3. Gate the feature in code with useBetaFeature(BETA_FEATURES.MY_FEATURE).
 *
 * Only features the user can switch on belong here. A feature that is always available but not finished
 * carries a Beta badge where it is used (an auth mode, a request pane) instead of an entry on this page.
 * Preferences leaves the Beta tab out while nothing here is visible.
 */
const ALL_BETA_FEATURES = [
  {
    id: BETA_FEATURE_IDS.MOCK_SERVER,
    labelKey: 'PREFERENCES.MOCK_SERVER',
    descriptionKey: 'PREFERENCES.RUN_A_LOCAL_MOCK_SERVER_USING',
    toggle: true,
    defaultEnabled: true
  }
];

// Bruno features RestLab does not offer yet are listed by the main process (store/hidden-features.js),
// which also reads their preference as off.
export const visibleBetaFeatures = () => {
  const hidden = window.hiddenBetaFeatures || [];
  return ALL_BETA_FEATURES.filter((feature) => !hidden.includes(feature.id));
};

const Beta = ({ close }) => {
  const { t } = useTranslation();
  const betaFeatures = useMemo(visibleBetaFeatures, []);
  const preferences = useSelector((state) => state.app.preferences);
  const dispatch = useDispatch();

  // Generate validation schema dynamically from beta features
  const generateValidationSchema = () => {
    const schemaShape = {};
    betaFeatures.forEach((feature) => {
      schemaShape[feature.id] = Yup.boolean();
    });
    return Yup.object().shape(schemaShape);
  };

  // Generate initial values dynamically from beta features
  const generateInitialValues = () => {
    const initialValues = {};
    betaFeatures.forEach((feature) => {
      initialValues[feature.id] = get(preferences, `beta.${feature.id}`, feature.defaultEnabled ?? false);
    });
    return initialValues;
  };

  // betaFeatures never changes while the window is open, so neither does the schema
  const betaSchema = useMemo(() => generateValidationSchema(), []);

  const formik = useFormik({
    enableReinitialize: true,
    initialValues: generateInitialValues(),
    validationSchema: betaSchema,
    onSubmit: async (values) => {
      try {
        const newPreferences = await betaSchema.validate(values, { abortEarly: true });
        handleSave(newPreferences);
      } catch (error) {
        console.error('Beta preferences validation error:', error.message);
      }
    }
  });

  const {
    toggle: toggleMockServer,
    handleSaved: handleMockServerSaved,
    confirmDisableProps
  } = useMockServerBetaToggle((enabled) => formik.setFieldValue(BETA_FEATURE_IDS.MOCK_SERVER, enabled));

  const handleSave = useCallback((newBetaPreferences) => {
    const wasMockServerEnabled = preferences?.beta?.[BETA_FEATURE_IDS.MOCK_SERVER];
    dispatch(
      savePreferences({
        ...preferences,
        beta: {
          ...preferences.beta,
          ...newBetaPreferences
        }
      })
    )
      .then(() => handleMockServerSaved(wasMockServerEnabled, newBetaPreferences[BETA_FEATURE_IDS.MOCK_SERVER]))
      .catch((err) => {
        console.log(err);
        toast.error(t('PREFERENCES.FAILED_TO_UPDATE_BETA_PREFERENCES'));
      });
  }, [dispatch, preferences, handleMockServerSaved, t]);

  const handleSaveRef = useRef(handleSave);
  handleSaveRef.current = handleSave;

  const debouncedSave = useCallback(
    debounce((values) => {
      betaSchema.validate(values, { abortEarly: true })
        .then((validatedValues) => {
          handleSaveRef.current(validatedValues);
        })
        .catch((error) => {
        });
    }, 500),
    [betaSchema]
  );

  // Auto-save when form values change
  useEffect(() => {
    if (formik.dirty && formik.isValid) {
      debouncedSave(formik.values);
    }
    return () => {
      debouncedSave.flush();
    };
  }, [formik.values, formik.dirty, formik.isValid, debouncedSave]);

  const hasAnyBetaFeatures = betaFeatures.length > 0;

  const handleToggle = (featureId) => {
    const enabled = !formik.values[featureId];
    if (featureId === BETA_FEATURE_IDS.MOCK_SERVER) {
      toggleMockServer(enabled);
      return;
    }
    formik.setFieldValue(featureId, enabled);
  };

  const goToTab = useCallback((tab) => {
    dispatch(updateActivePreferencesTab({ tab }));
  }, [dispatch]);

  return (
    <StyledWrapper>
      {confirmDisableProps ? <ConfirmRequestClose {...confirmDisableProps} /> : null}
      <div className="section-header">{t('PREFERENCES.BETA_FEATURES')}</div>
      <form onSubmit={formik.handleSubmit}>
        <div className="mb-6">
          <p className="text-gray-500 dark:text-gray-400 mb-4 text-wrap">
            {t('PREFERENCES.BETA_FEATURES_ARE_EXPERIMENTAL_PREVIEWS_THAT')}
          </p>
        </div>

        <div className="beta-feature-list">
          {betaFeatures.map((feature) => (
            <div key={feature.id} className="beta-feature-item">
              <div className="beta-feature-header">
                <span className="beta-feature-title select-none font-medium" id={`${feature.id}-label`}>
                  {t(feature.labelKey)}
                </span>
              </div>
              <div className="beta-feature-description text-xs text-gray-500 dark:text-gray-400 flex">
                {t(feature.descriptionKey)}
                {feature.toggle && (
                  <div className="ml-auto">
                    <ToggleSwitch
                      size="xs"
                      isOn={formik.values[feature.id]}
                      handleToggle={() => handleToggle(feature.id)}
                      data-testid="mock-server-beta-toggle"
                    />
                  </div>
                )}
              </div>
              {feature.action && (
                <div className="beta-feature-links">
                  {feature.action && (
                    <button
                      type="button"
                      className="beta-feature-link"
                      onClick={() => goToTab(feature.action.tab)}
                    >
                      <span>{t(feature.action.labelKey)}</span>
                      <IconArrowRight size={14} strokeWidth={1.5} />
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

        {!hasAnyBetaFeatures && (
          <div className="no-features-message">
            <p>{t('PREFERENCES.NO_BETA_FEATURES_ARE_CURRENTLY_AVAILABLE')}</p>
          </div>
        )}
      </form>
    </StyledWrapper>
  );
};

export default Beta;
