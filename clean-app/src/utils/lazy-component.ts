import { createElement, use, type ComponentType } from 'react';

type Loader<P> = () => Promise<ComponentType<P>>;

const preloaders = new Set<() => Promise<unknown>>();

/**
 * Loads a component the first time it renders, like React.lazy, with two differences:
 * once its code has loaded it renders at once, with no Suspense fallback, and it can be
 * preloaded. Dispatchers use it so a tool loads only the code of the mode it shows.
 */
export function lazyComponent<P extends object>(loader: Loader<P>): ComponentType<P> & {
  preload: () => Promise<ComponentType<P>>;
} {
  // React's use() returns at once, without suspending, for a promise marked as fulfilled.
  type TrackedPromise = Promise<ComponentType<P>> & {
    status?: 'fulfilled';
    value?: ComponentType<P>;
  };
  let pending: TrackedPromise | null = null;
  const preload = () => {
    if (!pending) {
      const promise: TrackedPromise = loader();
      promise.then((component) => {
        promise.status = 'fulfilled';
        promise.value = component;
      });
      pending = promise;
    }
    return pending;
  };
  preloaders.add(preload);

  function LazyComponent(props: P) {
    // use() runs on every render, so the hook order stays the same before and after loading.
    const Component = use(preload() as Promise<ComponentType<P>>);
    return createElement(Component, props);
  }
  LazyComponent.preload = preload;
  return LazyComponent;
}

/** Loads every component made with lazyComponent so far. Tests call it before rendering. */
export function preloadAllLazyComponents(): Promise<unknown[]> {
  return Promise.all(Array.from(preloaders, (preload) => preload()));
}
