import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useSelector, useDispatch, useStore } from 'react-redux';
import { selectCollections, selectActiveWorkspace } from 'src/selectors/collections';
import { selectTabByUid } from 'src/selectors/tab';
import {
  IconSearch,
  IconX,
  IconFolder,
  IconBox,
  IconFileText
} from '@tabler/icons';
import { flattenItems, isItemARequest, isItemAFolder, findParentItemInCollection } from 'utils/collections';
import { addTab, focusTab } from 'providers/ReduxStore/slices/tabs';
import { expandCollection } from 'providers/ReduxStore/slices/collections';
import { mountCollection, revealItemInSidebar, revealTabInSidebar } from 'providers/ReduxStore/slices/collections/actions';
import { getDefaultRequestPaneTab } from 'utils/collections';
import { normalizePath } from 'utils/common/path';
import { normalizeQuery, isValidQuery, highlightText, sortResults, getTypeLabel, getItemPath } from './utils/searchUtils';
import { SEARCH_TYPES, MATCH_TYPES, SEARCH_CONFIG } from './constants';
import { useTranslation } from 'react-i18next';
import { MODULES, PALETTE_COMMANDS, isCommandAvailable } from 'src/commands';
import useKeybindingDisplayText from 'hooks/useKeybindingDisplayText';
import StyledWrapper from './StyledWrapper';
import Trans from 'src/i18n/Trans';

const COMMAND_PREFIX = '>';

const isCommandQuery = (searchQuery) => searchQuery.trimStart().startsWith(COMMAND_PREFIX);

const GlobalSearchModal = ({ isOpen, onClose, onRunCommand }) => {
  const { t } = useTranslation();
  const shortcutText = useKeybindingDisplayText();
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [results, setResults] = useState([]);
  const inputRef = useRef(null);
  const resultsRef = useRef(null);
  const debounceTimeoutRef = useRef(null);
  const dispatch = useDispatch();

  const store = useStore();
  const activeWorkspace = useSelector(selectActiveWorkspace);

  // Intentional whole-array subscription: the search renders results derived
  // from every collection, and the modal is only mounted while open, so it is
  // never on the keystroke path.
  const allCollections = useSelector(selectCollections);

  const collections = useMemo(() => {
    if (!activeWorkspace) return allCollections;

    const workspacePaths = new Set(
      activeWorkspace.collections?.map((wc) => normalizePath(wc.path)) || []
    );
    return allCollections.filter((c) => workspacePaths.has(normalizePath(c.pathname)));
  }, [activeWorkspace, allCollections]);

  const createCollectionResults = () => {
    const collectionResults = collections.map((collection) => ({
      type: SEARCH_TYPES.COLLECTION,
      item: collection,
      name: collection.name,
      path: collection.name,
      matchType: MATCH_TYPES.COLLECTION,
      collectionUid: collection.uid
    }));

    collectionResults.sort((a, b) => a.name.localeCompare(b.name));
    return collectionResults;
  };

  const searchInCollections = (searchTerms, enablePathMatch) => {
    const results = [];

    collections.forEach((collection) => {
      // Search collection name
      if (searchTerms.every((term) => collection.name.toLowerCase().includes(term))) {
        results.push({
          type: SEARCH_TYPES.COLLECTION,
          item: collection,
          name: collection.name,
          path: collection.name,
          matchType: MATCH_TYPES.COLLECTION,
          collectionUid: collection.uid
        });
      }

      // Search collection items
      const flattenedItems = flattenItems(collection.items);
      flattenedItems.forEach((item) => {
        const itemPath = getItemPath(item, collection, findParentItemInCollection);
        const itemPathLower = itemPath.toLowerCase();

        if (isItemARequest(item)) {
          // add an optional check for the item name to prevent a crash if it doesn’t exist.
          const nameMatch = searchTerms.every((term) => (item.name || '').toLowerCase().includes(term));
          const urlMatch = searchTerms.every((term) => (item.request?.url || '').toLowerCase().includes(term));
          const pathMatch = enablePathMatch && searchTerms.every((term) => itemPathLower.includes(term));

          if (nameMatch || urlMatch || pathMatch) {
            // Check if this is a gRPC request and get the method type
            const isGrpcRequest = item.request?.type === 'grpc';

            let method = item.request?.method || '';

            if (isGrpcRequest) {
              // For gRPC requests, use the methodType
              const methodType = item.request?.methodType || 'UNARY';
              method = methodType.toLowerCase().replace(/[_]/g, '-');
            }

            results.push({
              type: SEARCH_TYPES.REQUEST,
              item,
              name: item.name,
              path: itemPath,
              matchType: nameMatch ? MATCH_TYPES.REQUEST : urlMatch ? MATCH_TYPES.URL : MATCH_TYPES.PATH,
              method,
              collectionUid: collection.uid
            });
          }
        } else if (isItemAFolder(item)) {
          const nameMatch = searchTerms.every((term) => item.name.toLowerCase().includes(term));
          const pathMatch = enablePathMatch && searchTerms.every((term) => itemPathLower.includes(term));

          if (nameMatch || pathMatch) {
            results.push({
              type: SEARCH_TYPES.FOLDER,
              item,
              name: item.name,
              path: itemPath,
              matchType: nameMatch ? MATCH_TYPES.FOLDER : MATCH_TYPES.PATH,
              collectionUid: collection.uid
            });
          }
        }
      });
    });

    return results;
  };

  const searchCommands = (searchQuery) => {
    const terms = searchQuery.trimStart().slice(COMMAND_PREFIX.length).toLowerCase().split(/\s+/).filter(Boolean);
    const state = store.getState();
    return PALETTE_COMMANDS
      .filter((command) => isCommandAvailable(command, state))
      .map((command) => ({
        type: SEARCH_TYPES.COMMAND,
        item: command,
        name: t(command.label),
        path: t(MODULES[command.module])
      }))
      .filter((result) => terms.every((term) => `${result.name} ${result.path}`.toLowerCase().includes(term)));
  };

  const performSearch = (searchQuery) => {
    if (isCommandQuery(searchQuery)) {
      setResults(searchCommands(searchQuery));
      setSelectedIndex(0);
      return;
    }

    const normalizedQuery = normalizeQuery(searchQuery);

    if (!normalizedQuery) {
      setResults(createCollectionResults());
      return;
    }

    if (!isValidQuery(normalizedQuery)) {
      setResults([]);
      return;
    }

    const searchTerms = normalizedQuery.toLowerCase().split(/[\s\/]+/).filter(Boolean);
    if (!searchTerms.length) {
      setResults([]);
      return;
    }

    const enablePathMatch = normalizedQuery.includes('/');
    const searchResults = searchInCollections(searchTerms, enablePathMatch);
    const sortedResults = sortResults(searchResults);

    setResults(sortedResults);
    setSelectedIndex(0);
  };

  const debouncedSearch = useCallback((searchQuery) => {
    // Clear existing timeout
    if (debounceTimeoutRef.current) {
      clearTimeout(debounceTimeoutRef.current);
    }

    // Set new timeout
    debounceTimeoutRef.current = setTimeout(() => {
      performSearch(searchQuery);
    }, SEARCH_CONFIG.DEBOUNCE_DELAY);
  }, [collections]); // Depend on collections to recreate when they change

  const expandItemPath = (result) => {
    const collection = collections.find((c) => c.uid === result.collectionUid);
    if (!collection) return;

    ensureCollectionIsMounted(collection);

    if (collection.collapsed) {
      dispatch(expandCollection(collection.uid));
    }

    if (result.type === SEARCH_TYPES.COLLECTION) return;

    dispatch(revealItemInSidebar({
      collectionUid: collection.uid,
      itemUid: result.item.uid,
      expandTarget: result.type === SEARCH_TYPES.FOLDER
    }));
  };

  const ensureCollectionIsMounted = (collection) => {
    if (!collection || collection.mountStatus === 'mounted') return;
    dispatch(mountCollection({
      collectionUid: collection.uid,
      collectionPathname: collection.pathname,
      routejayConfig: collection.routejayConfig
    }));
  };

  const handleKeyNavigation = (e) => {
    const handlers = {
      ArrowDown: () => {
        e.preventDefault();
        setSelectedIndex((prev) => prev < results.length - 1 ? prev + 1 : 0);
      },
      ArrowUp: () => {
        e.preventDefault();
        setSelectedIndex((prev) => prev > 0 ? prev - 1 : results.length - 1);
      },
      Enter: () => {
        e.preventDefault();
        if (results[selectedIndex]) {
          handleResultSelection(results[selectedIndex]);
        }
      },
      Escape: () => {
        e.preventDefault();
        onClose();
      },
      PageDown: () => {
        e.preventDefault();
        setSelectedIndex((prev) => Math.min(prev + 5, results.length - 1));
      },
      PageUp: () => {
        e.preventDefault();
        setSelectedIndex((prev) => Math.max(prev - 5, 0));
      },
      Home: () => {
        e.preventDefault();
        setSelectedIndex(0);
      },
      End: () => {
        e.preventDefault();
        setSelectedIndex(results.length - 1);
      }
    };

    const handler = handlers[e.key];
    if (handler) handler();
  };

  const handleResultSelection = (result) => {
    if (result.type === SEARCH_TYPES.COMMAND) {
      onClose();
      onRunCommand(result.item.id);
      return;
    }

    const targetCollection = collections.find((c) => c.uid === result.collectionUid);
    ensureCollectionIsMounted(targetCollection);

    expandItemPath(result);

    if (result.type === SEARCH_TYPES.REQUEST) {
      // Only needed at click time; no reason to subscribe the modal to tabs.
      const existingTab = selectTabByUid(store.getState(), result.item.uid);

      if (existingTab) {
        dispatch(focusTab({ uid: result.item.uid }));
      } else {
        dispatch(addTab({
          uid: result.item.uid,
          collectionUid: result.collectionUid,
          requestPaneTab: getDefaultRequestPaneTab(result.item),
          type: result.item.type,
          pathname: result.item.pathname
        }));
      }

      dispatch(revealTabInSidebar(result.item.uid));
    } else if (result.type === SEARCH_TYPES.FOLDER) {
      dispatch(addTab({
        uid: result.item.uid,
        collectionUid: result.collectionUid,
        type: 'folder-settings',
        pathname: result.item.pathname
      }));
    } else if (result.type === SEARCH_TYPES.COLLECTION) {
      dispatch(addTab({
        uid: result.item.uid,
        collectionUid: result.collectionUid,
        type: 'collection-settings'
      }));
    }

    onClose();
  };

  const handleQueryChange = (e) => {
    const newQuery = e.target.value;
    setQuery(newQuery);

    if (newQuery.trim() && !isCommandQuery(newQuery)) {
      debouncedSearch(newQuery);
    } else {
      // For empty queries, search immediately to show collections
      performSearch(newQuery);
    }
  };

  const clearSearch = () => {
    // Clear any pending debounced search
    if (debounceTimeoutRef.current) {
      clearTimeout(debounceTimeoutRef.current);
    }

    setQuery('');
    setResults([]);
  };

  // Initialize modal when opened
  useEffect(() => {
    if (isOpen) {
      const timeoutId = setTimeout(() => inputRef.current?.focus(), SEARCH_CONFIG.FOCUS_DELAY);
      setQuery('');
      performSearch('');
      setSelectedIndex(0);

      return () => clearTimeout(timeoutId);
    } else {
      // Clear any pending debounced search when modal closes
      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
      }
    }
  }, [isOpen]);

  // Auto-scroll selected item into view
  useEffect(() => {
    if (resultsRef.current && results.length > 0) {
      const selectedElement = resultsRef.current.children[selectedIndex];
      selectedElement?.scrollIntoView({
        behavior: SEARCH_CONFIG.SCROLL_BEHAVIOR,
        block: SEARCH_CONFIG.SCROLL_BLOCK
      });
    }
  }, [selectedIndex, results]);

  // Cleanup debounce timeout on unmount or modal close
  useEffect(() => {
    return () => {
      if (debounceTimeoutRef.current) {
        clearTimeout(debounceTimeoutRef.current);
      }
    };
  }, []);

  const getResultIcon = (type) => {
    const iconMap = {
      [SEARCH_TYPES.COLLECTION]: IconBox,
      [SEARCH_TYPES.FOLDER]: IconFolder,
      [SEARCH_TYPES.REQUEST]: IconFileText
    };
    const IconComponent = iconMap[type] || IconFileText;
    return <IconComponent size={18} stroke={1.5} />;
  };

  if (!isOpen) return null;

  return (
    <StyledWrapper>
      <div
        className="command-k-overlay"
        onClick={onClose}
        role="dialog"
        aria-modal="true"
        aria-labelledby="search-modal-title"
        aria-describedby="search-modal-description"
      >
        <div className="command-k-modal" onClick={(e) => e.stopPropagation()}>
          <h1 id="search-modal-title" className="sr-only">{t('GLOBAL_SEARCH.GLOBAL_SEARCH')}</h1>
          <p id="search-modal-description" className="sr-only">
            {t('GLOBAL_SEARCH.SEARCH_THROUGH_COLLECTIONS_REQUESTS_FOLDERS_AND')}
          </p>
          <div aria-live="polite" aria-atomic="true" className="sr-only">
            {results.length > 0 && query
              ? t('GLOBAL_SEARCH.RESULTS_FOUND', { count: results.length })
              : query && results.length === 0
                ? t('GLOBAL_SEARCH.NO_RESULTS_FOUND')
                : ''}
          </div>
          <div className="command-k-header">
            <div className="search-input-container">
              <IconSearch size={20} className="search-icon" aria-hidden="true" />
              <input
                ref={inputRef}
                type="text"
                placeholder={t('GLOBAL_SEARCH.SEARCH_COLLECTIONS_REQUESTS_OR_DOCUMENTATION')}
                value={query}
                onChange={handleQueryChange}
                onKeyDown={handleKeyNavigation}
                className="search-input"
                autoComplete="off"
                autoCorrect="off"
                autoCapitalize="off"
                spellCheck="false"
                aria-label={t('GLOBAL_SEARCH.SEARCH_COLLECTIONS_REQUESTS_OR_DOCUMENTATION_2')}
                aria-expanded={results.length > 0}
                aria-controls="search-results"
                aria-activedescendant={results.length > 0 ? `search-result-${selectedIndex}` : undefined}
                role="combobox"
                aria-autocomplete="list"
                data-testid="global-search-input"
              />
              {query && (
                <button
                  onClick={clearSearch}
                  className="clear-button"
                  aria-label={t('GLOBAL_SEARCH.CLEAR_SEARCH_QUERY')}
                  type="button"
                >
                  <IconX size={16} aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <div
            className="command-k-results"
            ref={resultsRef}
            id="search-results"
            role="listbox"
            aria-label={t('GLOBAL_SEARCH.SEARCH_RESULTS')}
          >
            {results.length === 0 && isCommandQuery(query) ? (
              <div className="no-results">
                <p>{t('PALETTE.NO_COMMANDS', { query: query.trimStart().slice(COMMAND_PREFIX.length).trim() })}</p>
              </div>
            ) : results.length === 0 && query ? (
              <div className="no-results">
                <p>
                  {t('GLOBAL_SEARCH.NO_RESULTS_FOUND_FOR', { query })}
                  <br />
                  <span className="block mt-2">
                    <Trans i18nKey="GLOBAL_SEARCH.THE_ITEM_MIGHT_NOT_EXIST_YET" components={{ c0: <strong /> }} />
                  </span>
                </p>
              </div>
            ) : results.length === 0 ? (
              <div className="empty-state">
                <p>
                  {t('GLOBAL_SEARCH.NO_COLLECTIONS_ARE_CURRENTLY_MOUNTED_OR')}
                  <br />
                  <span className="block mt-2">
                    {t('GLOBAL_SEARCH.MOUNT_A_COLLECTION_VIA_THE_SIDEBAR')}
                  </span>
                </p>
              </div>
            ) : (
              results.map((result, index) => {
                const isSelected = index === selectedIndex;
                if (result.type === SEARCH_TYPES.COMMAND) {
                  const shortcut = shortcutText(result.item.keyBindings?.[0]);
                  return (
                    <div
                      key={result.item.id}
                      id={`search-result-${index}`}
                      className={`result-item command-item ${isSelected ? 'selected' : ''}`}
                      onClick={() => handleResultSelection(result)}
                      data-selected={isSelected}
                      data-type={result.type}
                      data-testid={`palette-command-${result.item.id}`}
                      role="option"
                      aria-selected={isSelected}
                      tabIndex={-1}
                    >
                      <span className="command-name">{result.name}</span>
                      <span className="command-module">{result.path}</span>
                      <span className="command-shortcut">{shortcut}</span>
                    </div>
                  );
                }
                const typeLabel = getTypeLabel(result.type);

                return (
                  <div
                    key={`${result.type}-${result.item.id || result.item.uid}-${index}`}
                    id={`search-result-${index}`}
                    className={`result-item ${isSelected ? 'selected' : ''}`}
                    onClick={() => handleResultSelection(result)}
                    data-selected={isSelected}
                    data-type={result.type}
                    role="option"
                    aria-selected={isSelected}
                    aria-label={`${result.name}, ${typeLabel || result.type}${result.method ? `, ${result.method}` : ''}`}
                    tabIndex={-1}
                  >
                    <div className="result-icon">
                      {getResultIcon(result.type)}
                    </div>
                    <div className="result-content">
                      <div className="result-info">
                        <div className="result-name">
                          {highlightText(result.name, query)}
                        </div>
                        <div className={`result-path ${result.type === SEARCH_TYPES.REQUEST ? 'is-url' : ''}`}>
                          {result.type === SEARCH_TYPES.REQUEST
                            ? highlightText(result.item.request?.url || '', query)
                            : highlightText(result.path, query)}
                        </div>
                      </div>
                      <div className="result-badges">
                        {result.type === SEARCH_TYPES.REQUEST && result.method && (
                          <span
                            className={`method-badge ${result.method.toLowerCase()}`}
                            aria-label={t('GLOBAL_SEARCH.HTTP_METHOD', { replace: result.method.toUpperCase().replace(/-/g, ' ') })}
                          >
                            {result.method.toUpperCase().replace(/-/g, ' ')}
                          </span>
                        )}
                        {typeLabel && (
                          <div className="result-type" aria-label={t('GLOBAL_SEARCH.ITEM_TYPE', { typeLabel })}>
                            {typeLabel}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="command-k-footer">
            <div className="keyboard-hints" role="region" aria-label={t('GLOBAL_SEARCH.KEYBOARD_SHORTCUTS')}>
              <span aria-label={t('GLOBAL_SEARCH.USE_UP_AND_DOWN_ARROWS_TO')}>
                <span className="keycap" aria-hidden="true">↑</span>
                <span className="keycap" aria-hidden="true">↓</span>
                <span className="hint-label">{t('GLOBAL_SEARCH.TO_NAVIGATE')}</span>
              </span>
              <span aria-label={t('GLOBAL_SEARCH.PRESS_ENTER_TO_SELECT')}>
                <span className="keycap" aria-hidden="true">↵</span>
                <span className="hint-label">{t('GLOBAL_SEARCH.TO_SELECT')}</span>
              </span>
              <span aria-label={t('GLOBAL_SEARCH.PRESS_ESCAPE_TO_CLOSE')}>
                <span className="keycap" aria-hidden="true">esc</span>
                <span className="hint-label">{t('GLOBAL_SEARCH.TO_CLOSE')}</span>
              </span>
              <span>
                <span className="keycap" aria-hidden="true">{COMMAND_PREFIX}</span>
                <span className="hint-label">{t('PALETTE.COMMANDS_HINT')}</span>
              </span>
            </div>
          </div>
        </div>
      </div>
    </StyledWrapper>
  );
};

export default GlobalSearchModal;
