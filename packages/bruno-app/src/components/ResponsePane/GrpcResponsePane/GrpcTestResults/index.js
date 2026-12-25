import React, { useState, useRef } from 'react';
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
import i18n from 'src/i18n';

export const buildGrpcTestSections = (item) => [
  { key: 'beforeCallStart', title: i18n.t('RESPONSE_PANE.BEFORE_CALL_START_TESTS'), results: item.beforeCallStartTestResults || [] },
  { key: 'beforeMessageSend', title: i18n.t('RESPONSE_PANE.BEFORE_MESSAGE_SEND_TESTS'), results: item.beforeMessageSendTestResults || [] },
  { key: 'afterMessageReceive', title: i18n.t('RESPONSE_PANE.AFTER_MESSAGE_RECEIVE_TESTS'), results: item.afterMessageReceiveTestResults || [] },
  { key: 'afterCallEnd', title: i18n.t('RESPONSE_PANE.AFTER_CALL_END_TESTS'), results: item.afterCallEndTestResults || [] }
];

const groupResultsByMessage = (results) => {
  const groups = [];

  for (const result of results) {
    const last = groups[groups.length - 1];
    if (last && last.messageIndex === result.messageIndex) {
      last.results.push(result);
      continue;
    }
    groups.push({ messageIndex: result.messageIndex, results: [result] });
  }

  return groups;
};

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

const ResultItem = ({ result }) => (
  <div className="test-result-item" data-testid="test-result-item">
    <ResultIcon status={result.status} />
    <span className={result.status === 'pass' ? 'test-success' : 'test-failure'}>
      {result.description}
    </span>
    <ErrorMessage error={result.error} />
  </div>
);

const GrpcTestSection = ({ sectionKey, title, results, isExpanded, onToggle }) => {
  const { t } = useTranslation();
  if (results.length === 0) return null;

  const passedCount = results.filter((result) => result.status === 'pass').length;
  const failedCount = results.length - passedCount;

  return (
    <div className="mb-4" data-testid={`grpc-test-section-${sectionKey}`}>
      <div
        className="font-medium test-summary flex items-center cursor-pointer hover:bg-opacity-10 hover:bg-gray-500 rounded py-2"
        onClick={onToggle}
      >
        <span className="dropdown-icon mr-2 flex items-center">
          {isExpanded
            ? <IconChevronDown size={18} stroke={1.5} />
            : <IconChevronRight size={18} stroke={1.5} />}
        </span>
        <span className="flex-grow">
          {t('RESPONSE_PANE.PASSED_FAILED', { title, length: results.length, passedCount, failedCount })}
        </span>
      </div>
      {isExpanded && groupResultsByMessage(results).map((group) => (
        <div key={group.messageIndex ?? 'call'}>
          {group.messageIndex !== undefined && (
            <div className="message-group-label ml-5" data-testid={`grpc-test-message-group-${group.messageIndex}`}>
              {t('RESPONSE_PANE.MESSAGE_NUMBER', { number: group.messageIndex + 1 })}
            </div>
          )}
          <ul className="ml-5">
            {group.results.map((result) => (
              <li key={result.uid} className="py-1">
                <ResultItem result={result} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
};

export const countGrpcTestResults = (sections) =>
  sections.reduce((total, section) => total + section.results.length, 0);

const GrpcTestResults = ({ item, sections }) => {
  const { t } = useTranslation();
  const wrapperRef = useRef(null);
  const [scroll, setScroll] = usePersistedState({ key: `grpc-response-tests-scroll-${item?.uid}`, default: 0 });
  useTrackScroll({ ref: wrapperRef, selector: '.response-tab-content', onChange: setScroll, initialValue: scroll });

  const [userToggledSections, setUserToggledSections] = useState({});

  const isSectionExpanded = (section) => userToggledSections[section.key] ?? section.results.length > 0;

  const toggleSection = (section) => {
    setUserToggledSections({
      ...userToggledSections,
      [section.key]: !isSectionExpanded(section)
    });
  };

  if (!countGrpcTestResults(sections)) {
    return <div>{t('RESPONSE_PANE.NO_TESTS_FOUND')}</div>;
  }

  return (
    <StyledWrapper className="flex flex-col" ref={wrapperRef}>
      {sections.map((section) => (
        <GrpcTestSection
          key={section.key}
          sectionKey={section.key}
          title={section.title}
          results={section.results}
          isExpanded={isSectionExpanded(section)}
          onToggle={() => toggleSection(section)}
        />
      ))}
    </StyledWrapper>
  );
};

export default GrpcTestResults;
