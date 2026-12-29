import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useDispatch, useSelector } from 'react-redux';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import Modal from 'components/Modal';
import { updateRequestTests } from 'providers/ReduxStore/slices/collections';
import { updateRequestPaneTab } from 'providers/ReduxStore/slices/tabs';
import { checkCode, describeCheck, hasCheck, withCheck } from 'utils/response-check';
import { secretValuesOf } from 'utils/response-check/secret-values';
import StyledWrapper from './StyledWrapper';
import useAnswers from './useAnswers';

/** «This is right»: writes in the request's Tests a check made from the answer on screen, after showing it. */
const ResponseCheckModal = ({ item, collection, onClose }) => {
  const { t } = useTranslation();
  const dispatch = useDispatch();
  const globalEnvironments = useSelector((state) => state.globalEnvironments);
  const { answers, error, method, isRepeatable } = useAnswers({ item, collection });
  const [withValues, setWithValues] = useState(true);
  const [choices, setChoices] = useState({});
  const tests = (item.draft?.request || item.request).tests;

  const otherStatus = answers?.find((answer) => answer.status !== answers[0].status)?.status;
  const check = useMemo(
    () => (answers && otherStatus === undefined ? describeCheck({ answers, choices, withValues, secretValues: secretValuesOf({ collection, globalEnvironments }) }) : null),
    [answers, otherStatus, choices, withValues, collection, globalEnvironments]
  );
  const code = check ? checkCode(check, t('RESPONSE_CHECK.TEST_NAME')) : '';

  const add = () => {
    dispatch(updateRequestTests({ tests: withCheck(tests, code), itemUid: item.uid, collectionUid: collection.uid }));
    dispatch(updateRequestPaneTab({ uid: item.uid, requestPaneTab: 'tests' }));
    toast.success(t('RESPONSE_CHECK.ADDED'));
    onClose();
  };

  const describeAnswers = () => {
    if (!answers) return t('RESPONSE_CHECK.SENDING');
    if (error) return t('RESPONSE_CHECK.REPEAT_FAILED', { message: error });
    if (otherStatus !== undefined) return t('RESPONSE_CHECK.STATUS_DIFFERS', { first: answers[0].status, second: otherStatus });
    return isRepeatable ? t('RESPONSE_CHECK.REPEATED') : t('RESPONSE_CHECK.NOT_REPEATED', { method });
  };

  return createPortal(
    <Modal
      size="lg"
      title={t('RESPONSE_CHECK.TITLE')}
      confirmText={t(hasCheck(tests) ? 'RESPONSE_CHECK.REPLACE' : 'RESPONSE_CHECK.ADD')}
      confirmDisabled={!check}
      handleConfirm={add}
      handleCancel={onClose}
      dataTestId="response-check"
    >
      <StyledWrapper>
        <p className="check-hint">{t('RESPONSE_CHECK.INTRO')}</p>
        <p role="status" data-testid="response-check-status">{describeAnswers()}</p>

        {check ? (
          <>
            {check.isCut ? <p className="check-hint">{t('RESPONSE_CHECK.IS_CUT')}</p> : null}

            {check.values.length ? (
              <section>
                <label className="check-row">
                  <input type="checkbox" checked={withValues} onChange={(event) => setWithValues(event.target.checked)} data-testid="response-check-with-values" />
                  <span>{t('RESPONSE_CHECK.WITH_VALUES')}</span>
                </label>
                <p className="check-hint">{t('RESPONSE_CHECK.WITH_VALUES_HINT')}</p>
                {withValues ? (
                  <fieldset className="check-values" aria-label={t('RESPONSE_CHECK.VALUES')}>
                    {check.values.map(({ path, value, chosen }) => (
                      <label key={path} className="check-row">
                        <input type="checkbox" checked={chosen} onChange={(event) => setChoices({ ...choices, [path]: event.target.checked })} data-testid={`response-check-value-${path}`} />
                        <span className="check-path">{path}</span>
                        <span className="check-value">{JSON.stringify(value)}</span>
                      </label>
                    ))}
                  </fieldset>
                ) : null}
              </section>
            ) : null}

            {check.loose.length ? (
              <section>
                <div className="check-title">{t('RESPONSE_CHECK.LOOSE')}</div>
                <ul className="check-loose" data-testid="response-check-loose">
                  {check.loose.map(({ path, reason }) => (
                    <li key={`${path} ${reason}`}><span className="check-path">{path}</span> <span className="check-hint">{t(`RESPONSE_CHECK.REASON_${reason.toUpperCase()}`)}</span></li>
                  ))}
                </ul>
              </section>
            ) : null}

            <section>
              <div className="check-title">{t('RESPONSE_CHECK.CODE')}</div>
              <pre className="check-code" tabIndex={0} data-testid="response-check-code">{code}</pre>
            </section>
          </>
        ) : null}
      </StyledWrapper>
    </Modal>,
    document.body
  );
};

export default ResponseCheckModal;
