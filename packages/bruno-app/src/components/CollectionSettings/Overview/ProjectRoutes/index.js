import { useState } from 'react';
import { useDispatch } from 'react-redux';
import toast from 'react-hot-toast';
import { IconFolder, IconChevronDown, IconChevronRight } from '@tabler/icons';
import { browseDirectory } from 'providers/ReduxStore/slices/collections/actions';
import useProjectRoutes, { describeProjectRead, linkProject } from 'hooks/useProjectRoutes';
import StyledWrapper from './StyledWrapper';

const plural = (count, word) => (count === 1 ? `1 ${word}` : `${count} ${word}s`);

const describeSource = ({ source, routeCount, specFile, frameworks }) => {
  if (source === 'file') return `${plural(routeCount, 'route')} from ${specFile}`;
  if (source === 'code') return `${plural(routeCount, 'route')} read from the code (${frameworks.map((framework) => framework.name).join(', ')})`;
  return 'no routes found';
};

// How the framework itself can give a description that knows bodies and parameters, which the code alone does not show.
const CompleteDescriptionHint = ({ framework }) => {
  const { name, completeDescription } = framework;
  if (completeDescription?.servedAt) {
    return (
      <div className="project-row" data-testid="project-routes-hint">
        {name} publishes a complete description at <span className="project-code">{completeDescription.servedAt}</span> while it runs.
        Type the server's address in a request and choose "Look for routes on …" to use it.
      </div>
    );
  }
  if (completeDescription?.addPackage) {
    return (
      <div className="project-row" data-testid="project-routes-hint">
        Adding <span className="project-code">{completeDescription.addPackage}</span> to the project makes {name} publish a complete description, with bodies and parameters.
      </div>
    );
  }
  return null;
};

// Where a collection gets the routes of its backend from: the folder of the project's code.
const ProjectRoutes = ({ collection }) => {
  const dispatch = useDispatch();
  const project = useProjectRoutes(collection);
  const [isOpen, setIsOpen] = useState(false);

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
    if (filePath) toast.success(`Saved ${filePath}`);
  };

  if (!project.projectPath) {
    return (
      <StyledWrapper data-testid="project-routes">
        <button type="button" className="project-summary" onClick={chooseFolder} data-testid="project-routes-link">
          <IconFolder size={16} strokeWidth={1.5} className="flex-shrink-0" />
          <span className="flex-1">Suggest routes from your project's code</span>
        </button>
      </StyledWrapper>
    );
  }

  const folder = project.projectPath.split(/[\\/]/).filter(Boolean).pop();

  return (
    <StyledWrapper data-testid="project-routes">
      <button type="button" className="project-summary" onClick={() => setIsOpen(!isOpen)} aria-expanded={isOpen} data-testid="project-routes-toggle">
        <IconFolder size={16} strokeWidth={1.5} className="flex-shrink-0" />
        <span className="flex-1" data-testid="project-routes-summary">
          <span className="project-name">{folder}</span> · {describeSource(project)}
        </span>
        {isOpen ? <IconChevronDown size={14} strokeWidth={1.5} /> : <IconChevronRight size={14} strokeWidth={1.5} />}
      </button>

      {isOpen && (
        <div className="project-details" data-testid="project-routes-details">
          <div className="project-row">{project.projectPath}</div>
          {project.source === 'code' && (
            <div className="project-row">Read from the code: methods, paths and path parameters. Bodies, query parameters and headers are not known.</div>
          )}
          {project.incompleteCount > 0 && (
            <div className="project-row" data-testid="project-routes-incomplete">
              {plural(project.incompleteCount, 'route')} may be missing the start of {project.incompleteCount === 1 ? 'its' : 'their'} path, because where the router is mounted could not be found.
            </div>
          )}
          {project.truncated && <div className="project-row">The folder is too large to read whole, so some routes may be missing. A folder closer to the backend code works better.</div>}
          {project.source !== 'file' && project.frameworks.map((framework) => <CompleteDescriptionHint key={framework.id} framework={framework} />)}
          <div className="project-actions">
            <button type="button" onClick={chooseFolder} data-testid="project-routes-change">Change folder</button>
            {project.source === 'code' && <button type="button" onClick={saveDescription} data-testid="project-routes-save">Save as OpenAPI file</button>}
            <button type="button" onClick={() => linkProject(collection.pathname, null)} data-testid="project-routes-unlink">Unlink</button>
          </div>
        </div>
      )}
    </StyledWrapper>
  );
};

export default ProjectRoutes;
