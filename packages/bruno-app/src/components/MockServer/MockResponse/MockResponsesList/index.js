import React, { useEffect, useMemo, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import {
  createMockResponse,
  deleteMockResponse,
  generateMockResponsesFromSpec,
  loadMockResponses,
  loadMockResponsesFromSpec,
  saveMockResponse,
  syncMockResponsesFromExamples
} from 'providers/ReduxStore/slices/mock-server/index';
import { addTab, closeTabs, updateTabMeta } from 'providers/ReduxStore/slices/tabs';
import { removeMockResponseEditor } from 'providers/ReduxStore/slices/collections';
import {
  buildMockServerTryUrl,
  collectCollectionExamples,
  copyExampleToMockResponse,
  resolveMockResponseLocation,
  syncMockResponsesFromExamples as mergeMockResponsesFromExamples,
  syncMockResponsesFromSpec as mergeMockResponsesFromSpec
} from 'utils/mock-server/mock-responses';
import { resolveInstanceSpec } from 'utils/mock-server/mock-server-instances';
import { IconCopy, IconPlus, IconServer2, IconTrash } from '@tabler/icons';
import CreateMockResponseModal from '../CreateMockResponseModal';
import GenerateFromSpecModal from '../GenerateFromSpecModal';
import MockConfirmModal from 'components/MockServer/MockConfirmModal';
import MockSearchInput from 'components/MockServer/MockSearchInput';
import Button from 'ui/Button';
import ActionIcon from 'ui/ActionIcon';
import ListGroup from 'ui/ListGroup';
import StyledWrapper from './StyledWrapper';
import { useTranslation } from 'react-i18next';
import Trans from 'src/i18n/Trans';

const MockResponsesList = ({ instance, collection }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const [isGenerating, setIsGenerating] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showGenerateModal, setShowGenerateModal] = useState(false);
  const [deletingResponse, setDeletingResponse] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showSyncModal, setShowSyncModal] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [showSyncSpecModal, setShowSyncSpecModal] = useState(false);
  const [isSyncingSpec, setIsSyncingSpec] = useState(false);
  const collections = useSelector((state) => state.collections.collections);
  const workspaces = useSelector((state) => state.workspaces.workspaces);
  const activeWorkspaceUid = useSelector((state) => state.workspaces.activeWorkspaceUid);
  const apiSpecs = useSelector((state) => state.apiSpec.apiSpecs);
  const responses = useSelector((state) => state.mockServer.mockResponses[instance.uid] || []);
  const serverState = useSelector((state) => state.mockServer.servers[instance.uid]);
  const mockServerPort = serverState?.port || instance.port;

  const resolvedCollection = useMemo(() => (
    collection || collections.find((item) => item.uid === instance.collectionUid) || null
  ), [collection, collections, instance.collectionUid]);

  const activeWorkspace = useMemo(() => (
    workspaces.find((workspace) => workspace.uid === activeWorkspaceUid) || null
  ), [workspaces, activeWorkspaceUid]);

  const location = useMemo(() => (
    resolveMockResponseLocation(instance, workspaces, activeWorkspace)
  ), [instance, workspaces, activeWorkspace]);

  const spec = useMemo(() => (
    resolveInstanceSpec(instance, apiSpecs)
  ), [instance, apiSpecs]);

  useEffect(() => {
    dispatch(loadMockResponses(location));
  }, [dispatch, location.mockServerUid, location.workspacePath]);

  const openResponseTab = (response) => {
    dispatch(addTab({
      uid: response.uid,
      type: 'mock-response',
      mockServerUid: instance.uid,
      collectionUid: resolvedCollection?.uid || instance.collectionUid,
      responseName: response.name,
      tabName: response.name,
      preview: false
    }));
  };

  const handleCreate = async ({ name, description, statusCode, bodyType, exampleSelection }) => {
    try {
      if (exampleSelection) {
        const response = copyExampleToMockResponse(exampleSelection.example, exampleSelection.item);
        response.name = name;
        response.description = description;

        const result = await dispatch(saveMockResponse({
          ...location,
          response
        })).unwrap();

        openResponseTab(result.response);
        toast.success(t('MOCK_SERVER.MOCK_RESPONSE_CREATED_FROM_EXAMPLE'));
        return;
      }

      const result = await dispatch(createMockResponse({
        ...location,
        name,
        description,
        statusCode,
        bodyType
      })).unwrap();

      openResponseTab(result.response);
    } catch (err) {
      toast.error(err.message || t('MOCK_SERVER.FAILED_TO_CREATE_MOCK_RESPONSE'));
      // rethrow so CreateMockResponseModal keeps itself open with the entered values
      throw err;
    }
  };

  const handleGenerateFromSpec = () => {
    if (!spec?.pathname) {
      toast.error(t('MOCK_SERVER.OPEN_THE_API_SPEC_IN_THIS'));
      return;
    }

    setShowGenerateModal(true);
  };

  const handleConfirmGenerateFromSpec = async ({ generateFromSchema }) => {
    setIsGenerating(true);
    try {
      const result = await dispatch(generateMockResponsesFromSpec({
        ...location,
        specPath: spec.pathname,
        generateFromSchema
      })).unwrap();

      setShowGenerateModal(false);
      toast.success(t('MOCK_SERVER.GENERATED_MOCK_RESPONSE_S_FROM_API', { count: result.createdCount }));
    } catch (err) {
      toast.error(err.message || t('MOCK_SERVER.FAILED_TO_GENERATE_MOCK_RESPONSES_FROM'));
    } finally {
      setIsGenerating(false);
    }
  };

  const isSpecServer = instance.sourceType === 'spec';
  const isCollectionServer = instance.sourceType === 'collection';

  const filteredResponses = useMemo(() => {
    const normalized = searchQuery.trim().toLowerCase();
    if (!normalized) {
      return responses;
    }

    return responses.filter((response) => {
      const name = response.name?.toLowerCase() || '';
      const method = (response.request?.method || 'GET').toLowerCase();
      const url = (response.request?.url || '').toLowerCase();
      return name.includes(normalized) || method.includes(normalized) || url.includes(normalized);
    });
  }, [responses, searchQuery]);

  const handleConfirmSync = async () => {
    if (!resolvedCollection?.items?.length) {
      toast.error(t('MOCK_SERVER.COLLECTION_IS_NOT_LOADED_OPEN_THE'));
      return;
    }

    setIsSyncing(true);
    try {
      const exampleEntries = collectCollectionExamples(resolvedCollection);
      const previousNamesByUid = new Map(responses.map((response) => [response.uid, response.name]));
      const nextResponses = mergeMockResponsesFromExamples(responses, exampleEntries);

      await dispatch(syncMockResponsesFromExamples({
        ...location,
        responses: nextResponses
      })).unwrap();

      for (const response of nextResponses) {
        const previousName = previousNamesByUid.get(response.uid);
        if (previousName !== undefined && previousName !== response.name) {
          dispatch(updateTabMeta({
            uid: response.uid,
            tabName: response.name,
            responseName: response.name
          }));
        }
      }

      setShowSyncModal(false);
      toast.success(t('MOCK_SERVER.MOCK_RESPONSES_SYNCED_WITH_COLLECTION_EXAMPLES'));
    } catch (err) {
      toast.error(err.message || t('MOCK_SERVER.FAILED_TO_SYNC_MOCK_RESPONSES'));
    } finally {
      setIsSyncing(false);
    }
  };

  const handleSyncWithSpec = () => {
    if (!spec?.pathname) {
      toast.error(t('MOCK_SERVER.OPEN_THE_API_SPEC_IN_THIS'));
      return;
    }

    setShowSyncSpecModal(true);
  };

  const handleConfirmSyncWithSpec = async () => {
    setIsSyncingSpec(true);
    try {
      const { responses: specResponses } = await dispatch(loadMockResponsesFromSpec({
        workspacePath: location.workspacePath,
        specPath: spec.pathname
      })).unwrap();

      const nextResponses = mergeMockResponsesFromSpec(responses, specResponses);

      await dispatch(syncMockResponsesFromExamples({
        ...location,
        responses: nextResponses
      })).unwrap();

      setShowSyncSpecModal(false);
      toast.success(t('MOCK_SERVER.MOCK_RESPONSES_SYNCED_WITH_SPEC'));
    } catch (err) {
      toast.error(err.message || t('MOCK_SERVER.FAILED_TO_SYNC_MOCK_RESPONSES_WITH'));
    } finally {
      setIsSyncingSpec(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingResponse) {
      return;
    }

    setIsDeleting(true);
    try {
      await dispatch(deleteMockResponse({
        ...location,
        responseUid: deletingResponse.uid
      })).unwrap();

      dispatch(closeTabs({ tabUids: [deletingResponse.uid] }));
      dispatch(removeMockResponseEditor({ responseUid: deletingResponse.uid }));
      setDeletingResponse(null);
      toast.success(t('MOCK_SERVER.MOCK_RESPONSE_DELETED'));
    } catch (err) {
      toast.error(err.message || t('MOCK_SERVER.FAILED_TO_DELETE_MOCK_RESPONSE'));
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCopyUrl = async (response) => {
    try {
      const url = buildMockServerTryUrl({
        port: mockServerPort,
        requestUrl: response.request?.url,
        params: response.request?.params
      });
      await navigator.clipboard.writeText(url);
      toast.success(t('MOCK_SERVER.URL_COPIED'));
    } catch {
      toast.error(t('COMMON.FAILED_TO_COPY_URL'));
    }
  };

  return (
    <StyledWrapper>
      {deletingResponse ? (
        <MockConfirmModal
          title={t('MOCK_SERVER.DELETE_MOCK_RESPONSE')}
          confirmText={isDeleting ? 'Deleting...' : t('COMMON.DELETE')}
          confirmDisabled={isDeleting}
          confirmButtonColor="danger"
          dataTestId="delete-mock-response-modal"
          onClose={() => {
            if (!isDeleting) {
              setDeletingResponse(null);
            }
          }}
          onConfirm={handleConfirmDelete}
        >
          <Trans i18nKey="MOCK_SERVER.ARE_YOU_SURE_YOU_WANT_TO_2" values={{ name: deletingResponse?.name }} components={{ c0: <span className="font-medium" /> }} />
        </MockConfirmModal>
      ) : null}

      {showGenerateModal ? (
        <GenerateFromSpecModal
          specName={spec?.name || instance.specPath}
          isGenerating={isGenerating}
          onClose={() => {
            if (!isGenerating) {
              setShowGenerateModal(false);
            }
          }}
          onConfirm={handleConfirmGenerateFromSpec}
        />
      ) : null}

      {showSyncModal ? (
        <MockConfirmModal
          title={t('MOCK_SERVER.SYNC_WITH_COLLECTION_EXAMPLES')}
          confirmText={isSyncing ? 'Syncing...' : t('MOCK_SERVER.SYNC')}
          confirmDisabled={isSyncing}
          dataTestId="sync-mock-examples-modal"
          onClose={() => {
            if (!isSyncing) {
              setShowSyncModal(false);
            }
          }}
          onConfirm={handleConfirmSync}
        >
          <p>
            {t('MOCK_SERVER.MOCK_RESPONSES_THAT_MATCH_COLLECTION_EXAMPLES')}
          </p>
          <p className="mt-3 text-sm opacity-80">
            {t('MOCK_SERVER.CUSTOM_MOCK_RESPONSES_WITHOUT_A_MATCHING')}
          </p>
        </MockConfirmModal>
      ) : null}

      {showSyncSpecModal ? (
        <MockConfirmModal
          title={t('MOCK_SERVER.SYNC_WITH_API_SPEC')}
          confirmText={isSyncingSpec ? 'Syncing...' : t('MOCK_SERVER.SYNC')}
          confirmDisabled={isSyncingSpec}
          dataTestId="mock-response-sync-spec-modal"
          onClose={() => {
            if (!isSyncingSpec) {
              setShowSyncSpecModal(false);
            }
          }}
          onConfirm={handleConfirmSyncWithSpec}
        >
          <p>
            <Trans
              i18nKey="MOCK_SERVER.SYNC_WITH_SPEC_OVERWRITES"
              values={{ specName: spec?.name || instance.specPath || t('MOCK_SERVER.THIS_API_SPEC') }}
              components={{ name: <span className="font-medium" /> }}
            />
          </p>
          <p className="mt-3 text-sm opacity-80">
            {t('MOCK_SERVER.CUSTOM_MOCK_RESPONSES_WITHOUT_A_MATCHING_2')}
          </p>
        </MockConfirmModal>
      ) : null}

      {showCreateModal ? (
        <CreateMockResponseModal
          collection={isSpecServer ? null : resolvedCollection}
          existingResponses={responses}
          onCreate={handleCreate}
          onClose={() => setShowCreateModal(false)}
        />
      ) : null}

      <div className="actions">
        <div className="actions-toolbar">
          <Button
            size="sm"
            icon={<IconPlus size={14} stroke={1.75} />}
            onClick={() => setShowCreateModal(true)}
            data-testid="mock-response-create-btn"
          >
            {t('MOCK_SERVER.NEW_MOCK_RESPONSE')}
          </Button>

          {isCollectionServer ? (
            <Button
              color="secondary"
              size="sm"
              onClick={() => setShowSyncModal(true)}
              disabled={!resolvedCollection}
              data-testid="mock-response-sync-examples-btn"
            >
              {t('MOCK_SERVER.SYNC_WITH_EXAMPLES')}
            </Button>
          ) : null}

          {isSpecServer ? (
            <Button
              color="secondary"
              size="sm"
              onClick={handleGenerateFromSpec}
              disabled={isGenerating || !spec?.pathname}
              data-testid="mock-response-generate-from-spec-btn"
            >
              {isGenerating ? 'Generating...' : t('MOCK_SERVER.GENERATE_FROM_API_SPEC')}
            </Button>
          ) : null}

          {isSpecServer && responses.length > 0 ? (
            <Button
              color="secondary"
              size="sm"
              onClick={handleSyncWithSpec}
              disabled={!spec?.pathname}
              data-testid="mock-response-sync-spec-btn"
            >
              {t('MOCK_SERVER.SYNC_WITH_SPEC')}
            </Button>
          ) : null}
        </div>

        {responses.length > 0 ? (
          <MockSearchInput
            className="response-search"
            value={searchQuery}
            onChange={setSearchQuery}
            placeholder={t('MOCK_SERVER.SEARCH_BY_NAME_METHOD_OR_ENDPOINT')}
            data-testid="mock-response-search-input"
          />
        ) : null}
      </div>

      <ListGroup
        maxWidth="100%"
        items={filteredResponses}
        getKey={(response) => response.uid}
        emptyState={{
          icon: <IconServer2 size={22} stroke={1.5} aria-hidden="true" />,
          title: responses.length ? t('MOCK_SERVER.NO_MATCHING_MOCK_RESPONSES') : t('MOCK_SERVER.NO_MOCK_RESPONSES_YET'),
          text: responses.length
            ? 'No mock response matches your search.'
            : isSpecServer
              ? 'Generate them from your API spec, or create one manually and add rules to match requests.'
              : 'Create one to define the routes and responses this mock server serves.'
        }}
        renderItem={(response) => (
          <ListGroup.Item
            leading={<IconServer2 size={14} stroke={1.5} className="response-item-icon" aria-hidden="true" />}
            actions={(
              <>
                <ActionIcon
                  label={t('MOCK_SERVER.COPY_MOCK_URL')}
                  onClick={() => handleCopyUrl(response)}
                  data-testid={`mock-response-copy-${response.uid}`}
                >
                  <IconCopy size={15} stroke={1.5} aria-hidden="true" />
                </ActionIcon>
                <ActionIcon
                  label={t('MOCK_SERVER.DELETE_MOCK_RESPONSE_2')}
                  onClick={() => setDeletingResponse(response)}
                  data-testid={`mock-response-delete-${response.uid}`}
                >
                  <IconTrash size={15} stroke={1.5} aria-hidden="true" />
                </ActionIcon>
              </>
            )}
            className="response-item"
          >
            <button
              type="button"
              className="response-item-open"
              onClick={() => openResponseTab(response)}
              data-testid={`mock-response-open-${response.uid}`}
            >
              <div className="response-item-name">{response.name}</div>
              <div className="response-item-endpoint">
                {(response.request?.method || 'GET').toUpperCase()} {response.request?.url}
              </div>
              <div className="response-item-rules">
                {response.rules?.conditions?.length
                  ? t('MOCK_SERVER.RULE_COUNT_WITH_OPERATOR', { count: response.rules.conditions.length, operator: response.rules.operator || 'AND' })
                  : t('MOCK_SERVER.NO_RULES_DEFAULT_MATCH')}
              </div>
            </button>
          </ListGroup.Item>
        )}
      />
    </StyledWrapper>
  );
};

export default MockResponsesList;
