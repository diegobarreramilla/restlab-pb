import { useDispatch } from 'react-redux';
import { addTab } from 'providers/ReduxStore/slices/tabs';
import { getDefaultRequestPaneTab } from 'utils/collections';

/** Opens a request in its tab, or goes to it when it is already open. */
const useOpenRequest = (collectionUid) => {
  const dispatch = useDispatch();
  return (item) => dispatch(addTab({
    uid: item.uid,
    collectionUid,
    requestPaneTab: getDefaultRequestPaneTab(item),
    type: item.type,
    pathname: item.pathname
  }));
};

export default useOpenRequest;
