import { useSelector } from 'react-redux';
import useProjectRoutes from 'hooks/useProjectRoutes';

/** Which code of the linked server answered a request. It is there for any answer of a collection with a linked project. */
const useDiagnosis = ({ item, collection }) => {
  const project = useProjectRoutes(collection);
  const port = useSelector((state) => state.codeTrace.ports[collection.uid]);
  const trace = useSelector((state) => state.codeTrace.sends[item.uid]);
  const { response } = item;
  const isHttp = ['http-request', 'graphql-request'].includes(item.type);

  return { isAvailable: Boolean(isHttp && project?.projectPath && response && !response.stream), port, trace };
};

export default useDiagnosis;
