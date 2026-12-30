import React, { useState, useEffect, useRef } from 'react';
import ResponseCheckModal from 'components/ResponseCheckModal';
import Button from 'ui/Button';
import StyledWrapper from './StyledWrapper';
import { usePersistedState } from 'hooks/usePersistedState';
import { useTrackScroll } from 'hooks/useTrackScroll';
import {
  IconChevronDown,
  IconChevronRight,
  IconCircleCheck,
  IconCircleX
} from '@tabler/icons';
import { useTranslation } from 'react-i18next';

const ResultIcon = ({ status }) => {
  const { t } = useTranslation();
  return (
    <span
      data-testid={status === 'pass' ? 'test-result-icon-pass' : 'test-result-icon-fail'}
      className={`inline-flex items-center ${status === 'pass' ? 'test-success' : 'test-failure'}`}
    >
      {status === 'pass' ? (
        <IconCircleCheck size={14} className="mr-1" aria-label={t('RESPONSE_PANE.TEST_PASSED')} />
      ) : (
        <IconCircleX size={14} className="mr-1" aria-label={t('RESPONSE_PANE.TEST_FAILED')} />
      )}
    </span>
  );
};

const ErrorMessage = ({ error }) => error && (
  <>
    <br />
    <span className="error-message pl-8" role="alert">
      {error}
    </span>
  </>
);

const ResultItem = ({ result, type }) => {
  const { t } = useTranslation();
  return (
    <div className="test-result-item" data-testid="test-result-item">
      <ResultIcon status={result.status} />
      <span className={result.status === 'pass' ? 'test-success' : 'test-failure'}>
        {type === 'assertion'
          ? `${result.lhsExpr}: ${result.rhsExpr}`
          : result.description}
      </span>
      <ErrorMessage error={result.error} />
    </div>
  );
};

const TestSection = ({
  title,
  results,
  isExpanded,
  onToggle,
  type = 'test',
  section
}) => {
  const { t } = useTranslation();
  const passedResults = results.filter((result) => result.status === 'pass');
  const failedResults = results.filter((result) => result.status === 'fail');

  if (results.length === 0) return null;

  return (
    <div className="mb-4">
      <div
        className="font-medium test-summary flex items-center cursor-pointer hover:bg-opacity-10 hover:bg-gray-500 rounded py-2"
        data-testid={`test-summary-${section}`}
        onClick={onToggle}
      >
        <span className="dropdown-icon mr-2 flex items-center">
          {isExpanded
            ? <IconChevronDown size={18} stroke={1.5} />
            : <IconChevronRight size={18} stroke={1.5} />}
        </span>
        <span className="flex-grow">
          {t('RESPONSE_PANE.PASSED_FAILED_2', { title, length: results.length, length2: passedResults.length, length3: failedResults.length })}
        </span>
      </div>
      {isExpanded && (
        <ul className="ml-5">
          {results.map((result) => (
            <li key={result.uid} className="py-1">
              <ResultItem result={result} type={type} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

const TestResults = ({ item, collection, results, assertionResults, preRequestTestResults, postResponseTestResults }) => {
  const { t } = useTranslation();
  results = results || [];
  assertionResults = assertionResults || [];
  preRequestTestResults = preRequestTestResults || [];
  postResponseTestResults = postResponseTestResults || [];

  const wrapperRef = useRef(null);
  const [scroll, setScroll] = usePersistedState({ key: `response-tests-scroll-${item?.uid}`, default: 0 });
  useTrackScroll({ ref: wrapperRef, selector: '.response-tab-content', onChange: setScroll, initialValue: scroll });

  const [showsResponseCheck, setShowsResponseCheck] = useState(false);
  const [expandedSections, setExpandedSections] = useState({
    preRequest: true,
    tests: true,
    postResponse: true,
    assertions: true
  });

  useEffect(() => {
    setExpandedSections({
      preRequest: preRequestTestResults.length > 0,
      tests: results.length > 0,
      postResponse: postResponseTestResults.length > 0,
      assertions: assertionResults.length > 0
    });
  }, [results.length, assertionResults.length, preRequestTestResults.length, postResponseTestResults.length]);

  const toggleSection = (section) => {
    setExpandedSections({
      ...expandedSections,
      [section]: !expandedSections[section]
    });
  };

  if (!results.length && !assertionResults.length && !preRequestTestResults.length && !postResponseTestResults.length) {
    const canCheckResponse = collection && ['http-request', 'graphql-request'].includes(item?.type) && !item.response?.error && !item.response?.stream;
    return (
      <div className="flex flex-col items-start gap-3">
        {t('RESPONSE_PANE.NO_TESTS_FOUND')}
        {canCheckResponse ? (
          <Button type="button" size="sm" variant="outline" color="secondary" onClick={() => setShowsResponseCheck(true)} data-testid="tests-this-is-right">
            {t('RESPONSE_CHECK.ADD_FIRST')}
          </Button>
        ) : null}
        {showsResponseCheck ? <ResponseCheckModal item={item} collection={collection} onClose={() => setShowsResponseCheck(false)} /> : null}
      </div>
    );
  }

  return (
    <StyledWrapper className="flex flex-col" ref={wrapperRef}>
      <TestSection
        title={t('RESPONSE_PANE.PRE_REQUEST_TESTS')}
        results={preRequestTestResults}
        isExpanded={expandedSections.preRequest}
        onToggle={() => toggleSection('preRequest')}
        type="test"
        section="preRequest"
      />

      <TestSection
        title={t('RESPONSE_PANE.POST_RESPONSE_TESTS')}
        results={postResponseTestResults}
        isExpanded={expandedSections.postResponse}
        onToggle={() => toggleSection('postResponse')}
        type="test"
        section="postResponse"
      />

      <TestSection
        title={t('COMMON.TESTS')}
        results={results}
        isExpanded={expandedSections.tests}
        onToggle={() => toggleSection('tests')}
        type="test"
        section="tests"
      />

      <TestSection
        title={t('RESPONSE_PANE.ASSERTIONS')}
        results={assertionResults}
        isExpanded={expandedSections.assertions}
        onToggle={() => toggleSection('assertions')}
        type="assertion"
        section="assertions"
      />
    </StyledWrapper>
  );
};

export default TestResults;
