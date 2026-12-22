import React from 'react';
import { useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { selectActiveTab } from 'src/selectors/tab';
import useProjectRoutes from 'hooks/useProjectRoutes';
import { isScratchCollection } from 'utils/collections';
import StyledWrapper from './StyledWrapper';

const folderName = (folderPath) => folderPath.split(/[\\/]/).filter(Boolean).pop();

// Where the open collection's routes come from: the project's code and its OpenAPI description.
// Says nothing, and takes no room, when the collection has neither.
const CollectionSources = ({ collection }) => {
  const { t } = useTranslation();
  const project = useProjectRoutes(collection);
  const openApi = useSelector((state) => state.openapiSync.collectionUpdates[collection.uid]);

  const lines = [];
  if (project?.projectPath) {
    lines.push({
      id: 'routes',
      text: t('SIDEBAR_FOOTER.PROJECT_ROUTES', { count: project.routeCount || 0, folder: folderName(project.projectPath) })
    });
  }
  if (openApi) {
    const state = openApi.error ? 'OPENAPI_ERROR' : openApi.hasUpdates ? 'OPENAPI_CHANGED' : 'OPENAPI_UP_TO_DATE';
    lines.push({ id: 'openapi', text: t(`SIDEBAR_FOOTER.${state}`) });
  }

  if (!lines.length) {
    return null;
  }

  return (
    <StyledWrapper data-testid="sidebar-footer">
      {lines.map((line) => (
        <span key={line.id} className="sidebar-footer-line" data-testid={`sidebar-footer-${line.id}`}>{line.text}</span>
      ))}
    </StyledWrapper>
  );
};

const SidebarFooter = () => {
  const activeTab = useSelector(selectActiveTab);
  const workspaces = useSelector((state) => state.workspaces.workspaces);
  const collection = useSelector((state) => state.collections.collections.find((one) => one.uid === activeTab?.collectionUid));

  if (!collection?.pathname || isScratchCollection(collection, workspaces)) {
    return null;
  }
  return <CollectionSources key={collection.uid} collection={collection} />;
};

export default SidebarFooter;
