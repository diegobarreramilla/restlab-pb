import { useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import { IconFolder, IconChevronDown, IconChevronRight } from '@tabler/icons';
import { browseDirectory } from 'providers/ReduxStore/slices/collections/actions';
import useProjectRoutes, { describeProjectRead, linkProject } from 'hooks/useProjectRoutes';
import ToolHint from 'components/ToolHint';
import { getGlobalEnvironmentVariables } from 'utils/collections';
import { proposeLocalEnvironment } from 'utils/local-environment';
import PrepareEnvironment from './PrepareEnvironment';
import ServerDescription from './ServerDescription';
import StyledWrapper from './StyledWrapper';
import { useTranslation } from 'react-i18next';
import Trans from 'src/i18n/Trans';

const describeSource = ({ source, routeCount, specFile, frameworks }, t) => {
  if (source === 'file') return t('PROJECT_ROUTES.FROM_FILE', { count: routeCount, file: specFile });
  if (source === 'server') return t('PROJECT_ROUTES.FROM_SERVER', { count: routeCount });
  if (source === 'code') return t('PROJECT_ROUTES.FROM_CODE', { count: routeCount, frameworks: frameworks.map((framework) => framework.name).join(', ') });
  return t('PROJECT_ROUTES.NONE');
};

// How the framework itself can give a description that knows bodies and parameters, which the code alone does not show.
const CompleteDescriptionHint = ({ framework }) => {
  const { name, completeDescription } = framework;
  if (completeDescription?.servedAt) {
    return (
      <div className="project-row" data-testid="project-routes-hint">
        <Trans i18nKey="PROJECT_ROUTES.HINT_SERVED" values={{ name, url: completeDescription.servedAt }} components={{ code: <span className="project-code" /> }} />
      </div>
    );
  }
  if (completeDescription?.addPackage) {
    return (
      <div className="project-row" data-testid="project-routes-hint">
        <Trans i18nKey="PROJECT_ROUTES.HINT_ADD_PACKAGE" values={{ name, pkg: completeDescription.addPackage }} components={{ code: <span className="project-code" /> }} />
      </div>
    );
  }
  return null;
};

// Where a collection gets the routes of its backend from: the folder of the project's code.
const ProjectRoutes = ({ collection }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const project = useProjectRoutes(collection);
  const [isOpen, setIsOpen] = useState(false);
  // The proposal under review: a change in the code meanwhile must not move what the user is writing.
  const [reviewed, setReviewed] = useState(null);
  const { globalEnvironments, activeGlobalEnvironmentUid } = useSelector((state) => state.globalEnvironments);
  const proposal = useMemo(
    () => (project?.projectPath ? proposeLocalEnvironment(project, collection, getGlobalEnvironmentVariables({ globalEnvironments, activeGlobalEnvironmentUid })) : null),
    [project, collection, globalEnvironments, activeGlobalEnvironmentUid]
  );

  if (!project || !collection.pathname) {
    return null;
  }

  const chooseFolder = async () => {
    const projectPath = await dispatch(browseDirectory());
    if (!projectPath) return;
    toast(describeProjectRead(await linkProject(collection.pathname, projectPath)));
  };

  const saveDescription = async () => {
    const { filePath } = await window.ipcRenderer.invoke('renderer:project-routes:export', { collectionPath: collection.pathname });
    if (filePath) toast.success(t('PROJECT_ROUTES.SAVED', { file: filePath }));
  };

  if (!project.projectPath) {
    return (
      <StyledWrapper data-testid="project-routes">
        <ToolHint
          text={t('PROJECT_ROUTES.LINK_TOOLTIP')}
          toolhintId={`project-routes-link-${collection.uid}`}
          place="right"
          tooltipStyle={{ maxWidth: '320px', whiteSpace: 'normal' }}
          tooltipTestId="project-routes-link-tooltip"
          className="block"
        >
          <button type="button" className="project-link" onClick={chooseFolder} data-testid="project-routes-link">
            <span>{t('PROJECT_ROUTES.LINK')}</span>
            <span className="project-link-action">{t('PROJECT_ROUTES.LINK_ACTION')}</span>
          </button>
        </ToolHint>
      </StyledWrapper>
    );
  }

  const folder = project.projectPath.split(/[\\/]/).filter(Boolean).pop();

  return (
    <StyledWrapper data-testid="project-routes">
      <button type="button" className="project-summary" onClick={() => setIsOpen(!isOpen)} aria-expanded={isOpen} data-testid="project-routes-toggle">
        <IconFolder size={16} strokeWidth={1.5} className="flex-shrink-0" />
        <span className="flex-1" data-testid="project-routes-summary">
          <span className="project-name">{folder}</span> · {describeSource(project, t)}
        </span>
        {isOpen ? <IconChevronDown size={14} strokeWidth={1.5} /> : <IconChevronRight size={14} strokeWidth={1.5} />}
      </button>

      {proposal && (
        <div className="project-environment">
          <button type="button" className="project-link" onClick={() => setReviewed(proposal)} data-testid="prepare-environment">
            <span>{t('PROJECT_ROUTES.ENVIRONMENT_MISSING', { names: proposal.variables.map(({ name }) => name) })}</span>
            <span className="project-link-action">{t('PROJECT_ROUTES.ENVIRONMENT_PREPARE')}</span>
          </button>
        </div>
      )}
      {reviewed && <PrepareEnvironment collection={collection} proposal={reviewed} onClose={() => setReviewed(null)} />}

      {isOpen && (
        <div className="project-details" data-testid="project-routes-details">
          <div className="project-row">{project.projectPath}</div>
          {project.source === 'code' && (
            <div className="project-row">{t('PROJECT_ROUTES.READ_FROM_CODE')}</div>
          )}
          {project.incompleteCount > 0 && (
            <div className="project-row" data-testid="project-routes-incomplete">
              {t('PROJECT_ROUTES.INCOMPLETE', { count: project.incompleteCount })}
            </div>
          )}
          {project.truncated && <div className="project-row">{t('PROJECT_ROUTES.TRUNCATED')}</div>}
          {['code', 'none'].includes(project.source) && project.frameworks.map((framework) => <CompleteDescriptionHint key={framework.id} framework={framework} />)}
          {project.source !== 'file' && <ServerDescription collection={collection} project={project} />}
          <div className="project-actions">
            <button type="button" onClick={chooseFolder} data-testid="project-routes-change">{t('PROJECT_ROUTES.CHANGE_FOLDER')}</button>
            {['code', 'server'].includes(project.source) && <button type="button" onClick={saveDescription} data-testid="project-routes-save">{t('PROJECT_ROUTES.SAVE')}</button>}
            <button type="button" onClick={() => linkProject(collection.pathname, null)} data-testid="project-routes-unlink">{t('PROJECT_ROUTES.UNLINK')}</button>
          </div>
        </div>
      )}
    </StyledWrapper>
  );
};

export default ProjectRoutes;
