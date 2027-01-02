import classnames from 'classnames';
import { useTranslation } from 'react-i18next';
import StyledWrapper from './StyledWrapper';

const SIDES = [
  { id: 'ours', label: 'GIT.MIX_MINE' },
  { id: 'theirs', label: 'GIT.MIX_THEIRS' }
];

/** Mine or theirs, for one part or one file. Without a `value` neither is chosen yet. */
const SideChoice = ({ label, value, onChange, testIdPrefix }) => {
  const { t } = useTranslation();
  return (
    <StyledWrapper role="radiogroup" aria-label={label}>
      {SIDES.map((side) => (
        <button
          key={side.id}
          type="button"
          role="radio"
          aria-checked={value === side.id}
          className={classnames('side', { chosen: value === side.id })}
          onClick={() => onChange(side.id)}
          data-testid={`${testIdPrefix}-${side.id}`}
        >
          {t(side.label)}
        </button>
      ))}
    </StyledWrapper>
  );
};

export default SideChoice;
