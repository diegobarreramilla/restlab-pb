import { lazyScreen } from 'utils/lazy-screen';

export const RunnerResults = lazyScreen(() => import('components/RunnerResults'));
export const CollectionSettings = lazyScreen(() => import('components/CollectionSettings'));
export const Preferences = lazyScreen(() => import('components/Preferences'));
export const OpenAPISyncTab = lazyScreen(() => import('components/OpenAPISyncTab'));
export const MockServerDashboard = lazyScreen(() => import('components/MockServer/MockServerDashboard'));
export const JourneyMap = lazyScreen(() => import('components/Journey/Map'));

// The screens behind the title bar modules, fetched when the module bar shows so a module opens without waiting.
export const preloadModuleScreens = () => {
  [CollectionSettings, OpenAPISyncTab, MockServerDashboard, RunnerResults, JourneyMap, Preferences].forEach((screen) => screen.preload());
};
