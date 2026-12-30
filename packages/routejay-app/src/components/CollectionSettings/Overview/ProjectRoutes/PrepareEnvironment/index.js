import { useState } from 'react';
import { useDispatch } from 'react-redux';
import { useTranslation } from 'react-i18next';
import toast from 'react-hot-toast';
import Modal from 'components/Modal';
import Checkbox from 'ui/Checkbox';
import TextInput from 'ui/TextInput';
import { importEnvironment } from 'providers/ReduxStore/slices/collections/actions';
import { uuid } from 'utils/common';
import { formatIpcError } from 'utils/common/error';
import { addressFor } from 'utils/local-environment';
import StyledWrapper from './StyledWrapper';

/** Reviews the environment proposed from the project (`proposeLocalEnvironment`) and creates it. */
const PrepareEnvironment = ({ collection, proposal, onClose }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const [name, setName] = useState(proposal.name);
  const [server, setServer] = useState(proposal.servers[0]?.url || '');
  const [variables, setVariables] = useState(proposal.variables.filter(({ address }) => !address));
  const addresses = proposal.variables.filter(({ address }) => address);

  const isTaken = (collection.environments || []).some((environment) => environment.name.toLowerCase() === name.trim().toLowerCase());
  const change = (index, changes) => setVariables(variables.map((variable, each) => (each === index ? { ...variable, ...changes } : variable)));

  const create = async () => {
    const toCreate = [...addresses.map((variable) => ({ ...variable, value: addressFor(variable.address, server) })), ...variables];
    try {
      await dispatch(importEnvironment({
        name: name.trim(),
        variables: toCreate.map(({ name, value, secret }) => ({ uid: uuid(), name, value, secret, type: 'text', enabled: true })),
        collectionUid: collection.uid
      }));
      toast.success(t('PROJECT_ROUTES.ENVIRONMENT_CREATED', { name: name.trim() }));
      onClose();
    } catch (error) {
      toast.error(formatIpcError(error));
    }
  };

  return (
    <Modal
      size="md"
      title={t('PROJECT_ROUTES.ENVIRONMENT_TITLE')}
      confirmText={t('PROJECT_ROUTES.ENVIRONMENT_CONFIRM')}
      confirmDisabled={!name.trim() || isTaken || (addresses.length > 0 && !server.trim())}
      dataTestId="prepare-environment-modal"
      handleConfirm={create}
      handleCancel={onClose}
    >
      <StyledWrapper>
        <TextInput
          id="prepare-environment-name"
          label={t('COMMON.NAME')}
          value={name}
          error={isTaken ? t('PROJECT_ROUTES.ENVIRONMENT_TAKEN') : undefined}
          onChange={(event) => setName(event.target.value)}
          data-testid="prepare-environment-name"
        />
        {addresses.length > 0 && (
          <div className="mt-4">
            <TextInput
              id="prepare-environment-server"
              label={t('PROJECT_ROUTES.SERVER_ADDRESS')}
              description={t('PROJECT_ROUTES.ENVIRONMENT_SERVER_HINT', { names: addresses.map((variable) => `{{${variable.name}}}`) })}
              placeholder="http://localhost:3000"
              value={server}
              onChange={(event) => setServer(event.target.value)}
              data-testid="prepare-environment-server"
            />
            {proposal.servers.map(({ url, location, framework }) => (
              <div key={url} className="flex flex-wrap items-baseline gap-x-2 mt-1" data-testid="prepare-environment-found">
                <button type="button" className="server-choice" onClick={() => setServer(url)}>{url}</button>
                <span className="hint">{location || t('PROJECT_ROUTES.ENVIRONMENT_USUAL_PORT', { framework })}</span>
              </div>
            ))}
          </div>
        )}
        {variables.length > 0 && (
          <div className="mt-4">
            <p className="hint mb-2">{t('PROJECT_ROUTES.ENVIRONMENT_VARIABLES')}</p>
            <div className="variable-list">
              {variables.map((variable, index) => (
                <div key={variable.name} className="mb-3" data-testid="prepare-environment-variable">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label htmlFor={`prepare-environment-value-${index}`} className="variable-name">{variable.name}</label>
                    <Checkbox checked={variable.secret} onChange={() => change(index, { secret: !variable.secret })} label={t('PROJECT_ROUTES.ENVIRONMENT_SECRET')} />
                  </div>
                  <TextInput
                    id={`prepare-environment-value-${index}`}
                    type={variable.secret ? 'password' : 'text'}
                    autoComplete="off"
                    size="sm"
                    placeholder={variable.location ? t('PROJECT_ROUTES.ENVIRONMENT_SEEN_IN', { location: variable.location }) : t('PROJECT_ROUTES.ENVIRONMENT_LATER')}
                    value={variable.value}
                    onChange={(event) => change(index, { value: event.target.value })}
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </StyledWrapper>
    </Modal>
  );
};

export default PrepareEnvironment;
