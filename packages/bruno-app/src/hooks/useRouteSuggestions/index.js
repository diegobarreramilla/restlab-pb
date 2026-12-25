import { useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import { buildCollectionRoutes, matchRoutes } from 'utils/openapi-routes';
import { canLookFor, discoveredRoutes, hostOf, lookForRoutes, serverOriginOf } from 'utils/openapi-routes/discovery';
import { getAllVariables } from 'utils/collections';
import { interpolateUrl } from 'utils/url';
import i18n from 'src/i18n';

const NAVIGATION_KEYS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter', 'Escape', 'Tab', 'Shift', 'Control', 'Alt', 'Meta'];

const LOOKUP_FAILURES = {
  'not-found': (host) => i18n.t('ROUTES.LOOKUP_NOT_FOUND', { host }),
  'unreachable': (host) => i18n.t('ROUTES.LOOKUP_UNREACHABLE', { host }),
  'strict-network': () => i18n.t('ROUTES.LOOKUP_STRICT_NETWORK')
};

const renderRouteHint = (li, _data, completion) => {
  const { route, showSource } = completion;

  const method = document.createElement('span');
  method.className = 'CodeMirror-hint-route-method';
  method.setAttribute('data-method', route.method);
  method.textContent = route.method;

  const path = document.createElement('span');
  path.className = 'CodeMirror-hint-route-path';
  path.textContent = route.path;

  const name = document.createElement('span');
  name.className = 'CodeMirror-hint-route-name';
  name.textContent = showSource && route.source ? `${route.name} · ${route.source}` : route.name;

  li.innerHTML = '';
  li.classList.add('CodeMirror-hint-route');
  li.setAttribute('data-testid', 'route-suggestion');
  li.append(method, path, name);
};

const renderLookupHint = (li, _data, completion) => {
  li.innerHTML = '';
  li.classList.add('CodeMirror-hint-route', 'CodeMirror-hint-route-lookup');
  li.setAttribute('data-testid', completion.testId);
  li.textContent = completion.label;
};

// While a `{` is open the variable suggestions own the list, whether it was opened with one brace or two.
const isTypingVariable = (textBeforeCursor) => textBeforeCursor.lastIndexOf('{') > textBeforeCursor.lastIndexOf('}');

/**
 * Suggests routes while a path is typed in the URL bar. They come from the OpenAPI descriptions at hand
 * (`specRoutes`), from the requests the collection already has, and from the server itself once the user
 * asks it with the "Look for routes on ..." row. Choosing a route hands it to `onPick`. `onLinkProject`,
 * when given, is offered as a row that lets the user point at the folder of the project's code.
 */
const useRouteSuggestions = ({ editorRef, enabled, specRoutes, collection, item, method, onPick, onLinkProject }) => {
  const latest = useRef({});
  latest.current = { specRoutes, collection, item, method, onPick, onLinkProject };
  // The routes of the collection, worked out again only when its requests change.
  const ownRoutes = useRef({ items: null, skipUid: null, routes: [] });
  const routeHint = useRef(null);

  useEffect(() => {
    const editor = editorRef.current?.editor;
    if (!editor || !enabled) return;

    const collectionRoutes = () => {
      const { collection: current, item: currentItem } = latest.current;
      const cached = ownRoutes.current;
      if (cached.items !== current.items || cached.skipUid !== currentItem.uid) {
        ownRoutes.current = {
          items: current.items,
          skipUid: currentItem.uid,
          routes: buildCollectionRoutes(current.items, { skipUid: currentItem.uid, source: current.name })
        };
      }
      return ownRoutes.current.routes;
    };

    const originOf = (typedUrl) => {
      const { collection: current, item: currentItem } = latest.current;
      return serverOriginOf(typedUrl, (text) => interpolateUrl({ url: text, variables: getAllVariables(current, currentItem) }));
    };

    const show = (cm) => {
      const cursor = cm.getCursor();
      const typedUrl = cm.getValue();
      if (cursor.ch !== typedUrl.length || isTypingVariable(typedUrl)) return;

      const origin = originOf(typedUrl);
      // What the server says about itself comes first: it is more complete than what was read from code.
      const described = [...discoveredRoutes(origin), ...latest.current.specRoutes];
      const matches = matchRoutes([...described, ...collectionRoutes()], typedUrl, { method: latest.current.method });

      const showSource = new Set(matches.map((route) => route.source)).size > 1;
      const list = matches.map((route) => ({
        text: route.path,
        route,
        showSource,
        render: renderRouteHint,
        hint: () => latest.current.onPick(route, typedUrl)
      }));

      // Reading the project's code and asking the server are offered while no complete description covers
      // what is typed; the server only once. With no route to show they are offered only as the path starts
      // (the "/" right after the host): a list that opened on every key would cover the request pane.
      const isDescribed = matches.some((route) => !route.fromCollection && !route.isPartial);
      const path = typedUrl.replace(/^[a-z][a-z0-9+.-]*:\/\//i, '').replace(/^[^/]*/, '');
      const hasStartedPath = matches.length > 0 ? path.length > 0 : path === '/';
      if (!isDescribed && hasStartedPath && latest.current.onLinkProject) {
        list.push({ text: '', label: i18n.t('ROUTES.LINK_PROJECT'), testId: 'route-link-project', render: renderLookupHint, hint: () => latest.current.onLinkProject() });
      }
      if (!isDescribed && hasStartedPath && canLookFor(origin)) {
        list.push({ text: '', label: i18n.t('ROUTES.LOOK_ON', { host: hostOf(origin) }), testId: 'route-lookup', render: renderLookupHint, hint: () => lookUp(cm, origin) });
      }
      if (!list.length) {
        // A route list left from the previous key would offer what no longer applies, and sit over the pane.
        // Only this list is closed: the editor's other completions (variables) are not ours to close.
        if (routeHint.current && cm.state.completionActive === routeHint.current) {
          routeHint.current.close();
        }
        routeHint.current = null;
        return;
      }

      cm.showHint({
        hint: () => ({ list, from: { line: 0, ch: 0 }, to: cursor }),
        completeSingle: false
      });
      routeHint.current = cm.state.completionActive || null;
    };

    const lookUp = async (cm, origin) => {
      const host = hostOf(origin);
      // Choosing the row took the focus for a moment. A server that answers before it is back got no list.
      cm.focus();
      const { routes, error } = await lookForRoutes(origin, { collection: latest.current.collection });
      if (error) {
        toast((LOOKUP_FAILURES[error] || LOOKUP_FAILURES['not-found'])(host));
        return;
      }
      toast.success(i18n.t('ROUTES.LOOKUP_FOUND', { count: routes.length, host }));
      if (cm.hasFocus()) show(cm);
    };

    const suggest = (cm, event) => {
      // A key combination is a shortcut (such as the one that opens the variable list), not typing.
      if (NAVIGATION_KEYS.includes(event.key) || event.ctrlKey || event.metaKey || event.altKey) return;
      show(cm);
    };

    editor.on('keyup', suggest);
    return () => editor.off('keyup', suggest);
  }, [editorRef, enabled]);
};

export default useRouteSuggestions;
