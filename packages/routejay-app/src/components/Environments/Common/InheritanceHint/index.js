import { IconBinaryTree2 } from '@tabler/icons';
import StyledWrapper from './StyledWrapper';
import { useTranslation } from 'react-i18next';

// A quiet marker for an environment that inherits variables from another one. It sits next to the name in
// the environment lists and says nothing unless the user hovers it.
const InheritanceHint = ({ environment }) => {
  const { t } = useTranslation();
  if (typeof environment?.extends !== 'string' || !environment.extends) {
    return null;
  }

  return (
    <StyledWrapper title={t('ENVIRONMENTS.INHERITS_FROM', { name: environment.extends })} data-testid="env-inheritance-hint">
      <IconBinaryTree2 size={12} strokeWidth={1.5} />
    </StyledWrapper>
  );
};

export default InheritanceHint;
