import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import Modal from 'components/Modal';
import Checkbox from 'ui/Checkbox';
import MethodBadge from 'ui/MethodBadge';
import TextInput from 'ui/TextInput';
import { createRequestsFromCode } from 'providers/ReduxStore/slices/collections/actions';
import { proposeRequests } from 'utils/requests-from-code';
import StyledWrapper from './StyledWrapper';

const groupByFolder = (requests) => {
  const groups = new Map();
  requests.forEach((request) => groups.set(request.folder, [...(groups.get(request.folder) || []), request]));
  return [...groups].sort(([a], [b]) => a.localeCompare(b));
};

/**
 * The requests that would call the routes of the project that no request calls yet, to choose which ones to create.
 * The proposal is made once, when it opens: a change in the code meanwhile must not move what the user is choosing.
 */
const CreateRequestsModal = ({ collection, project, findings, onClose }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const [proposal] = useState(() => proposeRequests(project, findings, collection));
  const [server, setServer] = useState(proposal.server);
  const [chosen, setChosen] = useState(() => new Set(proposal.requests.filter(({ isPathUnsure }) => !isPathUnsure).map(({ id }) => id)));

  const { requests } = proposal;
  const choose = (ids, isChosen) => {
    const next = new Set(chosen);
    ids.forEach((id) => (isChosen ? next.add(id) : next.delete(id)));
    setChosen(next);
  };
  const selectorOf = (group) => {
    const ids = group.map(({ id }) => id);
    const count = ids.filter((id) => chosen.has(id)).length;
    return { checked: count === ids.length, indeterminate: count > 0 && count < ids.length, onChange: () => choose(ids, count < ids.length) };
  };

  const create = async () => {
    onClose();
    try {
      const { created, failed } = await dispatch(createRequestsFromCode(collection.uid, server.trim().replace(/\/+$/, ''), requests.filter(({ id }) => chosen.has(id))));
      if (created) toast.success(t('CODE_DRIFT.CREATED', { count: created }));
      if (failed.length) toast.error(t('CODE_DRIFT.CREATE_FAILED', { count: failed.length, names: failed }));
    } catch (error) {
      toast.error(error.message);
    }
  };

  return (
    <Modal
      size="lg"
      title={t('CODE_DRIFT.CREATE_TITLE')}
      confirmText={t('CODE_DRIFT.CREATE_CONFIRM', { count: chosen.size })}
      confirmDisabled={!chosen.size || !server.trim()}
      dataTestId="create-requests-modal"
      handleConfirm={create}
      handleCancel={onClose}
    >
      <StyledWrapper>
        <p className="hint mb-3">{t('CODE_DRIFT.CREATE_HINT')}</p>
        <TextInput
          id="create-requests-server"
          label={t('CODE_DRIFT.CREATE_SERVER')}
          description={t('CODE_DRIFT.CREATE_SERVER_HINT')}
          value={server}
          onChange={(event) => setServer(event.target.value)}
          data-testid="create-requests-server"
        />
        <div className="mt-4 mb-2">
          <Checkbox {...selectorOf(requests)} label={t('UI.SELECT_ALL')} data-testid="create-requests-all" />
        </div>
        <div className="request-list">
          {groupByFolder(requests).map(([folder, group]) => (
            <div key={folder} className="mb-2" data-testid="create-requests-group">
              {folder && <Checkbox {...selectorOf(group)} label={folder} data-testid="create-requests-folder" />}
              {group.map(({ id, name, location, isPathUnsure, request }) => (
                <div key={id} className={`request-row flex items-center gap-2 ${folder ? 'pl-6' : ''}`} data-testid="create-requests-row">
                  <Checkbox checked={chosen.has(id)} onChange={() => choose([id], !chosen.has(id))} ariaLabel={`${request.method} ${request.path}`} data-testid="create-requests-choice" />
                  <MethodBadge method={request.method} size="sm" />
                  <span className="request-path">{request.path || '/'}</span>
                  {name !== `${request.method} ${request.path || '/'}` && <span className="hint">{name}</span>}
                  {location && <span className="hint request-location">{location}</span>}
                  {isPathUnsure && <span className="unsure">{t('CODE_DRIFT.CREATE_PATH_UNSURE')}</span>}
                </div>
              ))}
            </div>
          ))}
        </div>
      </StyledWrapper>
    </Modal>
  );
};

export default CreateRequestsModal;
