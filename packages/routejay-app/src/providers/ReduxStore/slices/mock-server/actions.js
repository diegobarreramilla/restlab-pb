import { saveMockResponse } from 'providers/ReduxStore/slices/mock-server/index';
import { syncMockResponseEditorSaved } from 'providers/ReduxStore/slices/collections';
import { updateTabMeta } from 'providers/ReduxStore/slices/tabs';
import { resolveMockResponseLocation, getMockResponseNameError, getMockResponseDescriptionError } from 'utils/mock-server/mock-responses';
import { findMockServerInstance } from 'utils/mock-server/mock-server-instances';
import { mockResponseFromEditorItem } from 'utils/mock-server/mock-responses/editor';
import i18n from 'src/i18n';

export const saveMockResponseEditor = (responseUid) => async (dispatch, getState) => {
  const state = getState();
  const editor = state.collections.mockResponseEditors[responseUid];
  if (!editor) {
    throw new Error(i18n.t('ERRORS.MOCK_RESPONSE_DRAFT_NOT_FOUND'));
  }

  const instance = findMockServerInstance(state, editor.mockServerUid);
  if (!instance) {
    throw new Error(i18n.t('ERRORS.MOCK_SERVER_NOT_FOUND'));
  }

  const mockResponse = mockResponseFromEditorItem(editor.item, responseUid, editor.rules, editor.savedMockResponse);
  const validationError = getMockResponseNameError(mockResponse.name)
    || getMockResponseDescriptionError(mockResponse.description);
  if (validationError) {
    throw new Error(validationError);
  }

  const { workspaces, activeWorkspaceUid } = state.workspaces;
  const activeWorkspace = workspaces.find((workspace) => workspace.uid === activeWorkspaceUid) || null;
  const result = await dispatch(saveMockResponse({
    ...resolveMockResponseLocation(instance, workspaces, activeWorkspace),
    response: mockResponse
  })).unwrap();

  dispatch(syncMockResponseEditorSaved({
    responseUid,
    mockResponse: result.response
  }));
  dispatch(updateTabMeta({
    uid: responseUid,
    tabName: result.response.name,
    responseName: result.response.name
  }));

  return result.response;
};
