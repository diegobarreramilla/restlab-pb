import { useState } from 'react';
import { IconPlus } from '@tabler/icons';
import SidebarSection from 'components/Sidebar/SidebarSection';
import MockServers from 'components/MockServer/Sidebar/MockServers';
import CreateMockServerModal from 'components/MockServer/CreateMockServerModal';
import ActionIcon from 'ui/ActionIcon';
import { useTranslation } from 'react-i18next';

const MockServersSection = () => {
  const { t } = useTranslation();
  const [createModalOpen, setCreateModalOpen] = useState(false);

  const sectionActions = (
    <ActionIcon
      label={t('SIDEBAR.CREATE_MOCK_SERVER_2')}
      onClick={() => setCreateModalOpen(true)}
      data-testid="mock-servers-create-btn"
    >
      <IconPlus size={14} stroke={1.5} aria-hidden="true" />
    </ActionIcon>
  );

  return (
    <>
      {createModalOpen && (
        <CreateMockServerModal onClose={() => setCreateModalOpen(false)} />
      )}
      <SidebarSection
        id="mock-servers"
        title={t('SIDEBAR.MOCK_SERVERS')}
        actions={sectionActions}
        className="mock-servers-section"
      >
        <MockServers />
      </SidebarSection>
    </>
  );
};

export default MockServersSection;
