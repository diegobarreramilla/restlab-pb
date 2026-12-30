import { useSyncExternalStore } from 'react';
import { isJavaScriptFormatterReady, subscribeToJavaScriptFormatter } from 'utils/prettify-javascript';

/** Whether prettier has loaded, so a view that formats JavaScript renders again when it arrives. */
const useJavaScriptFormatter = () => useSyncExternalStore(subscribeToJavaScriptFormatter, isJavaScriptFormatterReady);

export default useJavaScriptFormatter;
