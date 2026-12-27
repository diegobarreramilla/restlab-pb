import React from 'react';
import toast from 'react-hot-toast';
import { useDispatch, useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { savePreferences } from 'providers/ReduxStore/slices/app';
import SegmentedControl from 'ui/SegmentedControl';
import Toggle from 'ui/Toggle';
import { CLASSIC_PRESET, MOSAICO_PRESET, normalizeAppearance } from 'themes/appearance';
import StyledWrapper from './StyledWrapper';

const RangeSetting = ({ id, label, value, min, max, step = 1, unit, onChange }) => (
  <label className="appearance-row" htmlFor={id}>
    <span className="appearance-label">{label}</span>
    <input
      id={id}
      data-testid={id}
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(event) => onChange(Number(event.target.value))}
    />
    <span className="appearance-value">{`${value}${unit}`}</span>
  </label>
);

// Settings that apply over any theme. Each change is saved and shown at once.
const AppearanceSettings = () => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const preferences = useSelector((state) => state.app.preferences);
  const appearance = normalizeAppearance(preferences.appearance);

  const update = (changes) => {
    dispatch(savePreferences({ ...preferences, appearance: { ...appearance, ...changes } }))
      .catch(() => toast.error(t('APPEARANCE.SAVE_FAILED')));
  };

  const toggleMosaico = (on) => update(on ? MOSAICO_PRESET : CLASSIC_PRESET);

  return (
    <StyledWrapper className="flex flex-col gap-3" data-testid="appearance-settings">
      <div className="appearance-row">
        <span className="appearance-label">{t('APPEARANCE.INTERFACE_FONT')}</span>
        <SegmentedControl
          ariaLabel={t('APPEARANCE.INTERFACE_FONT')}
          name="interfaceFont"
          size="sm"
          value={appearance.interfaceFont}
          onChange={(interfaceFont) => update({ interfaceFont })}
          items={[
            { 'value': 'geist', 'label': 'Geist', 'data-testid': 'appearance-font-geist' },
            { 'value': 'inter', 'label': 'Inter', 'data-testid': 'appearance-font-inter' },
            { 'value': 'plex', 'label': 'IBM Plex Sans', 'data-testid': 'appearance-font-plex' },
            { 'value': 'system', 'label': t('APPEARANCE.FONT_SYSTEM'), 'data-testid': 'appearance-font-system' }
          ]}
        />
      </div>
      <RangeSetting
        id="appearance-font-size"
        label={t('APPEARANCE.TEXT_SIZE')}
        value={appearance.interfaceFontSize}
        min={11}
        max={16}
        unit=" px"
        onChange={(interfaceFontSize) => update({ interfaceFontSize })}
      />
      <div className="appearance-row">
        <span className="appearance-label">{t('APPEARANCE.DENSITY')}</span>
        <SegmentedControl
          ariaLabel={t('APPEARANCE.DENSITY')}
          name="density"
          size="sm"
          value={appearance.density}
          onChange={(density) => update({ density })}
          items={[
            { 'value': 'comfortable', 'label': t('APPEARANCE.DENSITY_COMFORTABLE'), 'data-testid': 'appearance-density-comfortable' },
            { 'value': 'compact', 'label': t('APPEARANCE.DENSITY_COMPACT'), 'data-testid': 'appearance-density-compact' }
          ]}
        />
      </div>
      <RangeSetting
        id="appearance-radius"
        label={t('APPEARANCE.RADIUS')}
        value={appearance.radius}
        min={0}
        max={12}
        unit=" px"
        onChange={(radius) => update({ radius })}
      />
      <RangeSetting
        id="appearance-pane-gap"
        label={t('APPEARANCE.PANE_GAP')}
        value={appearance.paneGap}
        min={0}
        max={12}
        unit=" px"
        onChange={(paneGap) => update({ paneGap })}
      />
      <div className="appearance-row">
        <span className="appearance-label">{t('APPEARANCE.MOSAICO')}</span>
        <Toggle
          checked={appearance.mosaico}
          onChange={() => toggleMosaico(!appearance.mosaico)}
          description={t('APPEARANCE.MOSAICO_HINT')}
          data-testid="appearance-mosaico"
        />
      </div>
      <div className="appearance-row">
        <span className="appearance-label">{t('APPEARANCE.TRANSPARENT_WINDOW')}</span>
        <Toggle
          checked={appearance.transparentWindow}
          onChange={() => update({ transparentWindow: !appearance.transparentWindow })}
          description={t('APPEARANCE.TRANSPARENT_WINDOW_HINT')}
          data-testid="appearance-transparent-window"
        />
      </div>
      {appearance.transparentWindow && (
        <RangeSetting
          id="appearance-window-opacity"
          label={t('APPEARANCE.WINDOW_OPACITY')}
          value={appearance.windowOpacity}
          min={70}
          max={100}
          unit=" %"
          onChange={(windowOpacity) => update({ windowOpacity })}
        />
      )}
    </StyledWrapper>
  );
};

export default AppearanceSettings;
