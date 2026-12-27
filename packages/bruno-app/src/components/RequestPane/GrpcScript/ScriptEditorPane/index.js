import React, { useRef } from 'react';
import get from 'lodash/get';
import { useSelector } from 'react-redux';
import CodeEditor from 'components/CodeEditor';
import { TabsContent } from 'components/Tabs';
import { useTheme } from 'providers/Theme';
import { usePersistedState } from 'hooks/usePersistedState';
import { useFocusErrorLine } from 'hooks/useFocusErrorLine';

/**
 * One script editor pane inside the gRPC Script tab. `scriptType` is the hook's phase name
 * (`before-call-start`), which doubles as the tab value and the phase that error traces are
 * reported against.
 */
const ScriptEditorPane = ({ item, collection, scriptType, value, onEdit, onRun, onSave, showHintsFor, isActive }) => {
  const editorRef = useRef(null);
  const { displayedTheme } = useTheme();
  const preferences = useSelector((state) => state.app.preferences);
  const [scroll, setScroll] = usePersistedState({ key: `request-${scriptType}-scroll-${item.uid}`, default: 0 });

  useFocusErrorLine({
    uid: item.uid,
    editorRef,
    scriptPhase: scriptType,
    isVisible: isActive
  });

  return (
    <TabsContent value={scriptType} className="mt-2" dataTestId={`${scriptType}-script-editor`}>
      <div className="relative h-full">
        <CodeEditor
          ref={editorRef}
          collection={collection}
          item={item}
          docKey={`script:${scriptType}`}
          value={value || ''}
          theme={displayedTheme}
          font={get(preferences, 'font.codeFont', 'default')}
          fontSize={get(preferences, 'font.codeFontSize')}
          onEdit={onEdit}
          mode="javascript"
          onRun={onRun}
          onSave={onSave}
          showHintsFor={showHintsFor}
          scriptType={scriptType}
          initialScroll={scroll}
          onScroll={setScroll}
        />
      </div>
    </TabsContent>
  );
};

export default ScriptEditorPane;
