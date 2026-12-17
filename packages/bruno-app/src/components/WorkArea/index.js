import React, { useMemo } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import classnames from 'classnames';
import RequestTabPanel from 'components/RequestTabPanel';
import TabPanelErrorBoundary from 'components/RequestTabPanel/TabPanelErrorBoundary';
import AppPreviewKeepAlive from 'components/AppPreviewKeepAlive';
import { PaneTabContext } from 'hooks/usePaneTab';
import { focusOtherPane } from 'providers/ReduxStore/slices/tabs';
import { selectActiveTabUid, selectSplit } from 'src/selectors/tab';
import StyledWrapper from './StyledWrapper';

const TabPanel = ({ tabUid }) => (
  <TabPanelErrorBoundary key={tabUid} tabUid={tabUid}>
    <RequestTabPanel key={tabUid} />
  </TabPanelErrorBoundary>
);

const Pane = ({ tabUid, focused, position }) => {
  const dispatch = useDispatch();
  const pane = useMemo(() => ({ tabUid, focused }), [tabUid, focused]);

  return (
    <PaneTabContext.Provider value={pane}>
      <div
        className={classnames('pane', { focused })}
        data-testid={position ? `work-area-pane-${position}` : undefined}
        onMouseDownCapture={focused ? undefined : () => dispatch(focusOtherPane())}
      >
        <TabPanel tabUid={tabUid} />
      </div>
    </PaneTabContext.Provider>
  );
};

// The request area. Split, it shows two panes side by side or stacked; the tab bar and the shortcuts act
// on the focused one. The single pane is the first pane under the same key, so splitting keeps the open
// request mounted, with its editors and scroll.
const WorkArea = () => {
  const activeTabUid = useSelector(selectActiveTabUid);
  const split = useSelector(selectSplit);

  if (!split) {
    return (
      <StyledWrapper data-testid="work-area">
        <Pane key="first" tabUid={activeTabUid} focused />
        <div className="app-preview-area">
          <AppPreviewKeepAlive />
        </div>
      </StyledWrapper>
    );
  }

  const panes = [
    { tabUid: split.otherTabUid, focused: false },
    { tabUid: activeTabUid, focused: true }
  ];
  if (!split.otherFirst) panes.reverse();
  const sideBySide = split.orientation === 'vertical';

  return (
    <StyledWrapper
      data-testid="work-area"
      className={classnames('split', sideBySide ? 'side-by-side' : 'stacked')}
    >
      <Pane key="first" position="first" {...panes[0]} />
      <Pane key="second" position="second" {...panes[1]} />
      <div className={classnames('app-preview-area', split.otherFirst ? 'focused-second' : 'focused-first')}>
        <AppPreviewKeepAlive />
      </div>
    </StyledWrapper>
  );
};

export default WorkArea;
