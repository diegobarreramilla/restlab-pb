import { IconX } from '@tabler/icons';
import Button from 'ui/Button';
import HiddenValueText from 'components/HiddenValueText';
import StyledWrapper from './StyledWrapper';
import { useTranslation } from 'react-i18next';
import i18n from 'src/i18n';

// The main process titles each section in English for its own logs and tests; the interface picks the
// translation from the section's id (the open tab's section by its content type, a message by who wrote it).
const SECTION_TITLE_KEYS = {
  'instructions': 'AI_PREVIEW.SECTION_INSTRUCTIONS',
  'notice': 'AI_PREVIEW.SECTION_NOTICE',
  'request': 'AI_PREVIEW.SECTION_REQUEST',
  'variables': 'AI_PREVIEW.SECTION_VARIABLES',
  'requests': 'AI_PREVIEW.SECTION_REQUESTS',
  'active-content': 'AI_PREVIEW.SECTION_ACTIVE_CONTENT',
  'other-content': 'AI_PREVIEW.SECTION_OTHER_CONTENT'
};

const sectionTitle = (section, t) => {
  if (section.kind === 'conversation') {
    return t('AI_PREVIEW.SECTION_MESSAGE', { context: section.role === 'user' ? 'USER' : 'ASSISTANT' });
  }
  const key = SECTION_TITLE_KEYS[section.id];
  if (!key) return section.title;
  return t(key, { context: section.contentType?.toUpperCase().replace(/-/g, '_') });
};

export const formatTokens = (tokens) => {
  if (tokens < 1000) return String(tokens);
  return `${(tokens / 1000).toFixed(1).replace(/\.0$/, '')}k`;
};

// Each place where something was held back counts once, even when it is the same value shown twice
// (an API key in the URL and again in the parameter list), so the wording says "places", not "values".
export const describeHidden = (count) => {
  if (count === 0) return i18n.t('AI_PREVIEW.NOTHING_HIDDEN');
  return i18n.t('AI_PREVIEW.HIDDEN_IN_PLACES', { count });
};

/**
 * What would be sent to the AI provider, section by section. It only displays a preview that the
 * main process already built with the same code as the real request; it never builds one itself.
 *
 * With `onConfirm` it becomes a review step and asks for approval; without it, it is a read-only
 * look that the user can close. A host that already has its own way back (a Back button, say) can
 * pass `showClose={false}` so the panel does not offer a second one.
 */
const AiContextPreview = ({
  preview,
  error,
  isLoading = false,
  title,
  confirmLabel,
  showClose = true,
  onConfirm,
  onClose
}) => {
  const { t } = useTranslation();
  const heading = title || t('AI_PREVIEW.TITLE');
  const isReview = typeof onConfirm === 'function';
  const canConfirm = isReview && !isLoading && !error && Boolean(preview);

  return (
    <StyledWrapper role="region" aria-label={heading} data-testid="ai-context-preview">
      <div className="ctx-header">
        <div className="ctx-heading">
          <span className="ctx-title">{heading}</span>
          {preview && (
            <span className="ctx-summary" data-testid="ai-context-preview-summary" title={t('AI_PREVIEW.HIDDEN_COUNT_HINT')}>
              {`${t('AI_PREVIEW.ABOUT_TOKENS', { tokens: formatTokens(preview.totals.approximateTokens) })} · ${describeHidden(preview.totals.hidden)}`}
            </span>
          )}
        </div>
        {!isReview && showClose && (
          <button
            type="button"
            className="ctx-close"
            onClick={onClose}
            aria-label={t('AI_PREVIEW.CLOSE')}
            data-testid="ai-context-preview-close"
          >
            <IconX size={14} />
          </button>
        )}
      </div>

      <div className="ctx-body">
        {isLoading && <div className="ctx-state">{t('AI_PREVIEW.PREPARING')}</div>}
        {!isLoading && error && <div className="ctx-state is-error" role="alert">{error}</div>}

        {!isLoading && !error && preview && preview.sections.map((section) => (
          <details
            key={section.id}
            className="ctx-section"
            open={section.kind === 'conversation'}
            data-testid={`ai-context-section-${section.id}`}
          >
            <summary>
              <span className="ctx-section-title">{sectionTitle(section, t)}</span>
              <span className="ctx-section-meta">
                {t('AI_PREVIEW.CHARACTERS', { count: section.characters, formatted: section.characters.toLocaleString('en-US') })}
                {section.hidden > 0 && <span className="ctx-section-hidden">{` · ${t('AI_PREVIEW.SECTION_HIDDEN', { count: section.hidden })}`}</span>}
              </span>
            </summary>
            <pre className="ctx-section-text">{section.hidden > 0 ? <HiddenValueText text={section.text} /> : section.text}</pre>
          </details>
        ))}

        {!isLoading && !error && preview && preview.onDemand.length > 0 && (
          <details className="ctx-on-demand" data-testid="ai-context-on-demand">
            <summary className="ctx-on-demand-title">{t('AI_PREVIEW.ON_DEMAND')}</summary>
            <ul>
              {preview.onDemand.map((tool) => (
                <li key={tool.name}>
                  <code>{tool.name}</code>
                  {tool.summary}
                </li>
              ))}
            </ul>
          </details>
        )}
      </div>

      {isReview && (
        <div className="ctx-footer">
          <Button variant="ghost" color="secondary" size="sm" rounded="sm" onClick={onClose} data-testid="ai-context-preview-cancel">
            {t('AI_PREVIEW.CANCEL')}
          </Button>
          <Button size="sm" rounded="sm" disabled={!canConfirm} onClick={onConfirm} data-testid="ai-context-preview-confirm">
            {confirmLabel || t('AI_PREVIEW.SEND')}
          </Button>
        </div>
      )}
    </StyledWrapper>
  );
};

export default AiContextPreview;
