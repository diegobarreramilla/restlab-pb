import { IconShield, IconShieldLock } from '@tabler/icons';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import { useTheme } from 'providers/Theme';
import ActionIcon from 'ui/ActionIcon';
import useIsProduction from 'hooks/useIsProduction';
import { callIpc } from 'utils/common/ipc';

/** Marks an environment as production: Routejay then asks before sending anything that can change data. */
const ProductionToggle = ({ environment, environments, collectionPath }) => {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const { isProduction, isMarked } = useIsProduction({ environment, environments, collectionPath });

  const toggle = () => {
    const target = collectionPath ? { collectionPath, name: environment.name } : { globalEnvironmentUid: environment.uid };
    callIpc('renderer:set-production-environment', { ...target, marked: !isMarked })
      .catch(() => toast.error(t('COMMON.SOMETHING_WENT_WRONG')));
  };

  const label = () => {
    if (isMarked) return t('ENVIRONMENTS.UNMARK_PRODUCTION');
    return t(isProduction ? 'ENVIRONMENTS.INHERITED_PRODUCTION' : 'ENVIRONMENTS.MARK_PRODUCTION');
  };

  const Icon = isProduction ? IconShieldLock : IconShield;
  return (
    <ActionIcon
      label={label()}
      aria-label={label()}
      aria-pressed={isMarked}
      onClick={toggle}
      color={isProduction ? theme.colors.text.danger : undefined}
      data-testid="env-production-toggle"
    >
      <Icon size={15} strokeWidth={1.5} />
    </ActionIcon>
  );
};

export default ProductionToggle;
