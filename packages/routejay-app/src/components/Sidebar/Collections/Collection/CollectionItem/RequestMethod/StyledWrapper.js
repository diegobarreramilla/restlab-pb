import styled from 'styled-components';

const Wrapper = styled.div`
  font-family: var(--ui-mono);
  font-size: var(--t-font-size-xs);
  letter-spacing: 0.02em;
  display: flex;
  align-self: stretch;
  align-items: center;
  min-width: 34px;
  flex-shrink: 0;

  span {
    position: relative;
    top: 1px;
  }

  .method-get {
    color: var(--t-request-methods-get);
  }
  .method-post {
    color: var(--t-request-methods-post);
  }
  .method-put {
    color: var(--t-request-methods-put);
  }
  .method-delete {
    color: var(--t-request-methods-delete);
  }
  .method-patch {
    color: var(--t-request-methods-patch);
  }
  .method-options {
    color: var(--t-request-methods-options);
  }
  .method-head {
    color: var(--t-request-methods-head);
  }
  .method-grpc {
    color: var(--t-request-grpc);
  }
  .method-ws {
    color: var(--t-request-ws);
  }
  .method-graphql {
    color: var(--t-request-gql);
  }
`;

export default Wrapper;
