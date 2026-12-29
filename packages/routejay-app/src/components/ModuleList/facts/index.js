import { useSelector } from 'react-redux';
import { useTranslation } from 'react-i18next';
import { mapOf } from 'utils/journey';
import { findEnvironmentInCollection } from 'utils/collections';
import useGitCurrentBranch from 'hooks/useGitCurrentBranch';
import MockServerFact from 'components/MockServer/MockServerFact';

const EnvironmentFact = ({ collection }) => {
  const { t } = useTranslation();
  return findEnvironmentInCollection(collection, collection.activeEnvironmentUid)?.name || t('MODULE_LIST.NO_ENVIRONMENT');
};

const JourneyFact = ({ collection }) => {
  const { t } = useTranslation();
  const { total, loose } = mapOf(collection);
  return total > loose.length ? t('JOURNEY.FACT_LINKED', { count: total - loose.length }) : null;
};

const SpecificationFact = ({ collection }) => {
  const { t } = useTranslation();
  const openApi = useSelector((state) => state.openapiSync?.collectionUpdates?.[collection.uid]);
  if (!openApi) return null;
  if (openApi.error) return <span className="bad">{t('MODULE_LIST.ERROR')}</span>;
  return t(openApi.hasUpdates ? 'MODULE_LIST.CHANGED' : 'MODULE_LIST.UP_TO_DATE');
};

const RunnerFact = ({ collection }) => {
  const { t } = useTranslation();
  const { info, items = [] } = collection.runnerResult || {};
  if (info?.status === 'started') return t('MODULE_LIST.RUNNING');
  if (!items.length) return null;
  const failed = items.filter(({ status, testStatus, assertionStatus }) => [status, testStatus, assertionStatus].some((one) => ['error', 'fail'].includes(one))).length;
  return failed ? <span className="bad">{t('MODULE_LIST.FAILED', { count: failed })}</span> : t('MODULE_LIST.PASSED', { count: items.length });
};

const GitFact = ({ collection }) => useGitCurrentBranch(collection.pathname) || null;

/**
 * What each module says of itself beside its name, by module. To give one to a module add its component here: it
 * gets the open collection and answers a few words, or null to stay silent.
 */
export const MODULE_FACTS = {
  journey: JourneyFact,
  environments: EnvironmentFact,
  specification: SpecificationFact,
  simulator: MockServerFact,
  runner: RunnerFact,
  git: GitFact
};
