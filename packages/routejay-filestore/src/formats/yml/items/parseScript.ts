import type { Item as RoutejayItem } from '@routejay/schema-types/collection/item';
import type { ScriptFile } from '@opencollection/types/collection/item';
import { uuid } from '../../../utils';

const parseScript = (ocScript: ScriptFile): RoutejayItem => {
  const routejayItem: RoutejayItem = {
    uid: uuid(),
    type: 'js',
    seq: 1,
    name: 'Script',
    tags: [],
    request: null,
    settings: null,
    fileContent: ocScript.script || '',
    root: null,
    items: [],
    examples: [],
    filename: null,
    pathname: null
  };

  return routejayItem;
};

export default parseScript;
