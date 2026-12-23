import { useState, useRef } from 'react';
import { useDispatch } from 'react-redux';
import { saveWorkspaceDocs } from 'providers/ReduxStore/slices/workspaces/actions';
import StyledWrapper from './StyledWrapper';
import { IconFileText, IconEdit, IconX, IconPlus } from '@tabler/icons';
import Button from 'ui/Button';
import toast from 'react-hot-toast';
import ActionIcon from 'ui/ActionIcon/index';
import { usePersistedState } from 'hooks/usePersistedState';
import { useTrackScroll } from 'hooks/useTrackScroll';
import DocsEditor from 'components/Documentation/DocsEditor';
import { useTranslation } from 'react-i18next';

const WorkspaceDocs = ({ workspace }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const [isEditing, setIsEditing] = useState(false);
  const [localDocs, setLocalDocs] = useState(workspace?.docs || '');

  const wrapperRef = useRef(null);
  const [scroll, setScroll] = usePersistedState({ key: `workspace-docs-scroll-${workspace?.uid}`, default: 0 });
  useTrackScroll({
    ref: wrapperRef,
    selector: '.rich-text-editor-content',
    onChange: setScroll,
    enabled: !isEditing,
    initialValue: scroll
  });

  // `workspace` is keyed by uid at the call site, so switching workspaces
  // remounts this component and re-initializes localDocs/isEditing fresh
  // instead of needing an effect to reset them. localDocs is only seeded
  // from workspace.docs on mount and when edit mode is (re-)entered, so an
  // external update to workspace.docs while the user is mid-edit doesn't
  // silently overwrite their in-progress changes.
  const toggleViewMode = () => {
    setIsEditing((prev) => {
      const next = !prev;
      if (next) {
        setLocalDocs(workspace?.docs || '');
      }
      return next;
    });
  };

  const onEdit = (value) => {
    setLocalDocs(value);
  };

  const handleDiscardChanges = () => {
    setLocalDocs(workspace?.docs || '');
    toggleViewMode();
  };

  const onSave = async () => {
    if (!workspace) {
      toast.error(t('WORKSPACE_HOME.WORKSPACE_NOT_FOUND'));
      return;
    }

    try {
      await dispatch(saveWorkspaceDocs(workspace.uid, localDocs));
      toast.success(t('WORKSPACE_HOME.DOCUMENTATION_SAVED_SUCCESSFULLY'));
      toggleViewMode();
    } catch (error) {
      console.error('Error saving workspace docs:', error);
      toast.error(t('WORKSPACE_HOME.FAILED_TO_SAVE_DOCUMENTATION'));
    }
  };

  const handleAddDocumentation = () => {
    setIsEditing(true);
  };

  const hasDocs = localDocs && localDocs.trim().length > 0;

  return (
    <StyledWrapper className="h-full w-full flex flex-col">
      <div className="docs-header">
        <div className="docs-title">
          <IconFileText size={16} strokeWidth={1.5} />
          <span>{t('COMMON.DOCUMENTATION')}</span>
        </div>
        {hasDocs && !isEditing && (
          <ActionIcon className="edit-btn" onClick={toggleViewMode}>
            <IconEdit size={16} strokeWidth={1.5} />
          </ActionIcon>
        )}
        {isEditing && (
          <ActionIcon className="edit-btn" onClick={handleDiscardChanges}>
            <IconX size={16} strokeWidth={1.5} />
          </ActionIcon>
        )}
      </div>

      <div className="docs-content" ref={wrapperRef}>
        {hasDocs || isEditing ? (
          <div className="editor-container">
            <div className="flex-1 min-h-0 flex flex-col">
              <DocsEditor
                docs={localDocs}
                onEdit={onEdit}
                onSave={onSave}
                isEditing={isEditing}
                collectionPath={workspace?.pathname || ''}
                onRequestEdit={toggleViewMode}
              />
            </div>
            {isEditing && (
              <div className="editor-actions">
                <Button onClick={onSave}>
                  {t('COMMON.SAVE')}
                </Button>
              </div>
            )}
          </div>
        ) : (
          <div className="empty-state">
            <div className="empty-icon-wrapper">
              <IconFileText size={52} strokeWidth={1} />
            </div>
            <p className="empty-text">
              {t('WORKSPACE_HOME.ADD_DOCUMENTATION_TO_HELP_YOUR_TEAM')}
            </p>
            <p className="empty-subtext">{t('WORKSPACE_HOME.YOU_CAN_INCLUDE')}</p>
            <ul className="suggestions-list">
              <li>{t('WORKSPACE_HOME.PROJECT_OVERVIEW')}</li>
              <li>{t('WORKSPACE_HOME.SETUP_INSTRUCTIONS')}</li>
              <li>{t('WORKSPACE_HOME.KEY_WORKFLOWS')}</li>
              <li>{t('WORKSPACE_HOME.RESOURCES_FAQS')}</li>
            </ul>
            <Button color="light" size="sm" icon={<IconPlus size={14} strokeWidth={1.5} />} onClick={handleAddDocumentation}>
              {t('WORKSPACE_HOME.ADD_DOCUMENTATION')}
            </Button>
          </div>
        )}
      </div>
    </StyledWrapper>
  );
};

export default WorkspaceDocs;
