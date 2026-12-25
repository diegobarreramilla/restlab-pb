import { IconShieldLock } from '@tabler/icons';
import { useTranslation } from 'react-i18next';
import { useTheme } from 'providers/Theme';
import useIsProduction from 'hooks/useIsProduction';

/** The shield next to the name of an environment marked as production. */
const ProductionMark = ({ environment, environments, collectionPath }) => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { isProduction } = useIsProduction({ environment, environments, collectionPath });
  if (!isProduction) return null;

  return (
    <span className="flex-shrink-0 ml-1" title={t('ENVIRONMENTS.PRODUCTION')} data-testid="env-production-mark">
      <IconShieldLock size={14} strokeWidth={1.5} color={theme.colors.text.danger} aria-hidden="true" />
    </span>
  );
};

export default ProductionMark;
